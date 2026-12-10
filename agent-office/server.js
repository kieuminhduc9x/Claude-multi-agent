// Server sự kiện cho Agent Office.
// Nhận JSON từ hooks của Claude Code (POST /event), giữ trạng thái "đang diễn ra" trong bộ nhớ,
// đẩy xuống trình duyệt qua SSE (GET /stream) và phục vụ giao diện đã build (dist/).
// Chỉ nghe trên 127.0.0.1. Dữ liệu nằm trong data/agent-office.db (SQLite, xem db.js): khi khởi động,
// server phát lại các sự kiện gần đây để dựng lại trạng thái, nên tắt mở không mất số liệu.
// Số token được cộng từ file lịch sử phiên (chỉ đọc các trường usage, không đọc nội dung hội thoại).

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb, EVENT_RETAIN_MS } from './db.js';
import { loadConfig, notify, DEFAULT_CONFIG } from './notify.js';

const PORT = Number(process.env.PORT || 4317);
const HOST = '127.0.0.1';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(HERE, 'dist');
const ROLES = ['ba', 'architect', 'dev', 'tester', 'reviewer'];
const ROLE_NAME = { pm: 'PM', ba: 'BA', architect: 'Architect', dev: 'Dev', tester: 'Tester', reviewer: 'Reviewer', other: 'Agent' };
const KEEP_FINISHED = 40;
const MAX_BODY = 5 * 1024 * 1024;
const STALE_MS = 10 * 60 * 1000;

const sessions = new Map(); // session_id -> phiên Claude chính (PM)
const agents = new Map(); // agent_id -> subagent
const pending = new Map(); // session_id -> các lần gọi Agent chưa khớp với SubagentStart
const clients = new Set();

const bootedAt = Date.now();
const log = [];
const LOG_MAX = 200;

let db = null; // null = không lưu (ví dụ khi được import để kiểm thử mà chưa bật)
let config = structuredClone(DEFAULT_CONFIG);
let replaying = false;
// Thời điểm của sự kiện đang xử lý; khi phát lại thì là giờ gốc của sự kiện đó.
let clockNow = Date.now();

// Nơi ghi số liệu lịch sử. Khi đang phát lại thì không ghi (các bảng đã có sẵn dữ liệu đó).
const store = () => (db && !replaying ? db : null);
const isDemo = (sid) => String(sid || '').startsWith('demo-');

function note(role, kind, text) {
  log.unshift({ t: clockNow, role, kind, text });
  if (log.length > LOG_MAX) log.length = LOG_MAX;
}

// Thông báo macOS; không báo khi đang phát lại hoặc với dữ liệu giả.
function alert(kind, sid, title, body) {
  if (replaying || isDemo(sid) || !config.notify[kind]) return;
  notify(title, body);
}

const clip = (s, n) => {
  if (typeof s !== 'string') return undefined;
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n - 1) + '…' : t;
};

const roleOf = (type) => {
  const t = String(type || '').toLowerCase();
  return ROLES.includes(t) ? t : 'other';
};

// ---------- token ----------

// Cộng usage trong một file lịch sử (.jsonl). Một câu trả lời bị tách thành nhiều dòng
// cùng message.id nên chỉ tính mỗi id một lần. `sidechain` = chỉ lấy dòng của subagent hay không.
async function sumTokens(file, sidechain) {
  const total = { input: 0, output: 0, cache: 0 };
  let text;
  try {
    text = await fs.promises.readFile(file, 'utf8');
  } catch {
    return null;
  }
  const seen = new Set();
  for (const line of text.split('\n')) {
    if (!line.includes('"usage"')) continue;
    let row;
    try {
      row = JSON.parse(line);
    } catch {
      continue;
    }
    const u = row.message?.usage;
    const id = row.message?.id;
    if (!u || !id || seen.has(id)) continue;
    if (sidechain !== undefined && Boolean(row.isSidechain) !== sidechain) continue;
    seen.add(id);
    total.input += u.input_tokens || 0;
    total.output += u.output_tokens || 0;
    total.cache += (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
  }
  return total;
}

// Token của một subagent: đọc file lịch sử riêng của nó nếu hook cho biết đường dẫn.
async function loadAgentTokens(agent, e) {
  const candidates = [
    e.agent_transcript_path,
    e.transcript_path && e.agent_id
      ? path.join(path.dirname(e.transcript_path), e.session_id || '', 'subagents', `agent-${e.agent_id}.jsonl`)
      : null,
  ].filter(Boolean);
  for (const file of candidates) {
    const tokens = await sumTokens(file);
    if (!tokens) continue;
    handle({ hook_event_name: '_AgentTokens', session_id: agent.sessionId, agent_id: agent.id, tokens });
    broadcast();
    return;
  }
}

// Token của phiên chính (PM): đọc lại cả file mỗi lần phiên dừng.
async function loadSessionTokens(s, file) {
  const tokens = await sumTokens(file, false);
  if (!tokens) return;
  handle({ hook_event_name: '_SessionTokens', session_id: s.id, tokens });
  broadcast();
}

// ---------- vòng đời vai và lượt ----------

function startAgent(e, now) {
  const sid = e.session_id || 'unknown';
  const type = e.agent_type || 'unknown';
  const id = e.agent_id || `${sid}:${now}:${agents.size}`;

  // Lấy mô tả việc từ lần gọi công cụ Agent gần nhất cùng loại trong phiên này.
  const queue = pending.get(sid) || [];
  let i = queue.findIndex((p) => p.type === type);
  if (i < 0) i = queue.findIndex((p) => !p.type);
  const launch = i >= 0 ? queue.splice(i, 1)[0] : null;

  const agent = {
    id,
    type,
    role: roleOf(type),
    sessionId: sid,
    project: sessions.get(sid)?.project,
    status: 'running',
    task: launch?.task,
    startedAt: now,
    lastSeen: now,
    tools: 0,
    errors: 0,
    demo: isDemo(sid),
  };
  agents.set(id, agent);
  store()?.saveRun(agent);
  note(agent.role, 'start', agent.task ? `Bắt đầu: ${agent.task}` : `Bắt đầu (${type})`);
  return agent;
}

function finishAgent(agent, now, summary) {
  if (agent.status !== 'running') return;
  agent.status = 'done';
  agent.endedAt = now;
  if (summary) agent.summary = summary;
  store()?.saveRun(agent);
  note(agent.role, 'done', `Xong sau ${Math.round((now - agent.startedAt) / 1000)}s${summary ? ` — ${summary}` : ''}`);
  if (!agent.lost) alert('agentDone', agent.sessionId, `${ROLE_NAME[agent.role]} đã xong`, agent.task || summary || '');
}

function startTurn(s, now, prompt) {
  s.inTurn = true;
  s.status = 'working';
  s.turnStartedAt = now;
  if (prompt !== undefined) s.prompt = prompt;
  store()?.turnStart(s.id, s.project, s.prompt, now, s.demo);
}

function endTurn(s, now, failed = false) {
  if (!s.inTurn) return;
  s.inTurn = false;
  store()?.turnEnd(s.id, now, failed);
}

function prune() {
  const finished = [...agents.values()]
    .filter((a) => a.status !== 'running')
    .sort((a, b) => b.endedAt - a.endedAt);
  for (const a of finished.slice(KEEP_FINISHED)) agents.delete(a.id);
}

// ---------- lưu và dựng lại ----------

// Chỉ giữ những trường cần để dựng lại trạng thái, chữ thì cắt ngắn như khi hiển thị.
function reduce(e, t) {
  const r = { t, hook_event_name: e.hook_event_name, session_id: e.session_id };
  if (e.cwd) r.cwd = path.basename(e.cwd);
  for (const key of ['agent_id', 'agent_type', 'tool_name', 'tokens']) if (e[key] != null) r[key] = e[key];
  if ((e.tool_name === 'Agent' || e.tool_name === 'Task') && e.tool_input) {
    r.tool_input = { subagent_type: e.tool_input.subagent_type, description: clip(e.tool_input.description, 120) };
  }
  if (e.prompt) r.prompt = clip(e.prompt, 140);
  if (e.message) r.message = clip(e.message, 160);
  if (e.last_assistant_message) r.last_assistant_message = clip(e.last_assistant_message, 240);
  return r;
}

function persist(e, t) {
  if (!db || replaying) return;
  try {
    db.addEvent(t, isDemo(e.session_id), JSON.stringify(reduce(e, t)));
  } catch (err) {
    console.error('Không ghi được dữ liệu:', err.message);
  }
}

function clearState() {
  sessions.clear();
  agents.clear();
  pending.clear();
  log.length = 0;
}

// Sau khi phát lại: những gì "đang chạy" nhưng đã im lặng lâu thì coi như đã kết thúc
// lúc server không nghe được (server tắt giữa chừng nên lỡ mất sự kiện báo xong).
function settle(now) {
  for (const a of agents.values()) {
    if (a.status !== 'running' || now - a.lastSeen < STALE_MS) continue;
    clockNow = a.lastSeen;
    a.lost = true;
    finishAgent(a, a.lastSeen, 'Không rõ kết quả: server đã tắt trước khi vai này báo xong.');
  }
  for (const s of sessions.values()) {
    if (now - s.updatedAt > 24 * 3600 * 1000) sessions.delete(s.id);
    else if (s.status !== 'idle' && now - s.updatedAt > STALE_MS) {
      endTurn(s, s.updatedAt);
      s.status = 'idle';
    }
  }
  prune();
  db?.closeOrphans(
    [...agents.values()].filter((a) => a.status === 'running').map((a) => a.id),
    [...sessions.values()].filter((s) => s.inTurn).map((s) => s.id),
  );
}

// Dựng lại trạng thái trong bộ nhớ từ các sự kiện đã lưu.
function rebuild() {
  clearState();
  if (!db) return 0;
  const now = Date.now();
  db.purge(now);
  const rows = db.events(now - EVENT_RETAIN_MS);
  replaying = true;
  for (const row of rows) {
    try {
      handle(JSON.parse(row.json), row.t);
    } catch {
      // Bỏ qua dòng hỏng.
    }
  }
  replaying = false;
  settle(now);
  return rows.length;
}

function enablePersistence(dir) {
  fs.mkdirSync(dir, { recursive: true });
  db = openDb(path.join(dir, 'agent-office.db'));
  config = loadConfig(path.join(dir, 'config.json'));
  return rebuild();
}

// ---------- xử lý sự kiện ----------

function handle(e, at) {
  const now = at ?? Date.now();
  clockNow = now;
  const ev = e.hook_event_name;
  const sid = e.session_id || 'unknown';
  if (!ev) return false;

  // Sự kiện nội bộ: số token vừa đọc được từ lịch sử phiên.
  if (ev === '_AgentTokens') {
    const a = agents.get(e.agent_id);
    if (a) a.tokens = e.tokens;
    store()?.runTokens(e.agent_id, e.tokens);
    persist(e, now);
    return true;
  }
  if (ev === '_SessionTokens') {
    const known = sessions.get(sid);
    if (known) {
      // File lịch sử được đọc lại cả phiên mỗi lần, nên chỉ cộng phần tăng thêm vào lượt gần nhất.
      const prev = known.tokens || { input: 0, output: 0, cache: 0 };
      store()?.turnTokens(sid, {
        input: Math.max(0, e.tokens.input - prev.input),
        output: Math.max(0, e.tokens.output - prev.output),
        cache: Math.max(0, e.tokens.cache - prev.cache),
      });
      known.tokens = e.tokens;
      persist(e, now);
    }
    return true;
  }

  let s = sessions.get(sid);
  if (!s && ev !== 'SessionEnd') {
    s = { id: sid, project: e.cwd ? path.basename(e.cwd) : '?', status: 'idle', startedAt: now, demo: isDemo(sid) };
    sessions.set(sid, s);
  }
  if (s) s.updatedAt = now;

  const agent = e.agent_id ? agents.get(e.agent_id) || startAgent(e, now) : null;
  if (agent) agent.lastSeen = now;
  const role = agent ? agent.role : 'pm';

  switch (ev) {
    case 'UserPromptSubmit':
      endTurn(s, now);
      startTurn(s, now, clip(e.prompt, 140));
      note('pm', 'start', `Nhận việc (${s.project}): ${s.prompt || ''}`);
      break;
    case 'Stop':
      endTurn(s, now);
      s.status = 'idle';
      note('pm', 'done', `Dừng lượt (${s.project})`);
      alert('turnDone', sid, `PM đã xong lượt · ${s.project}`, clip(e.last_assistant_message, 140) || s.prompt || '');
      if (e.transcript_path && !replaying) loadSessionTokens(s, e.transcript_path);
      break;
    case 'StopFailure':
      endTurn(s, now, true);
      s.status = 'error';
      note('pm', 'error', `Lượt bị lỗi (${s.project})`);
      alert('error', sid, `Lượt bị lỗi · ${s.project}`, s.prompt || '');
      break;
    case 'Notification': {
      // Claude Code báo đang cần người dùng: xin quyền chạy công cụ, hoặc chờ trả lời.
      const message = clip(e.message, 160) || 'Claude đang chờ bạn';
      if (!agent) {
        s.status = 'waiting';
        s.waitingFor = message;
      }
      note(role, 'wait', `Chờ bạn (${s.project}): ${message}`);
      alert('needsInput', sid, `Claude cần bạn · ${s.project}`, message);
      break;
    }
    case 'SessionEnd':
      if (s) endTurn(s, now);
      sessions.delete(sid);
      pending.delete(sid);
      for (const a of agents.values()) if (a.sessionId === sid) finishAgent(a, now);
      break;
    case 'SubagentStart':
      // `agent` đã được tạo ở trên nếu có agent_id; nếu không thì tạo ở đây.
      if (!agent) startAgent(e, now);
      break;
    case 'SubagentStop': {
      const a = agent || startAgent(e, now);
      finishAgent(a, now, clip(e.last_assistant_message, 240));
      if (!replaying) loadAgentTokens(a, e);
      break;
    }
    case 'PreToolUse':
      store()?.toolCall(now, role, s.project, e.tool_name, false, s.demo);
      if (agent) {
        agent.lastTool = e.tool_name;
        agent.tools += 1;
      } else {
        if (e.tool_name === 'Agent' || e.tool_name === 'Task') {
          const queue = pending.get(sid) || [];
          queue.push({ type: e.tool_input?.subagent_type, task: clip(e.tool_input?.description, 120) });
          pending.set(sid, queue.slice(-20));
        }
        s.lastTool = e.tool_name;
        // Có hoạt động trở lại: hết chờ. Nếu chưa ở trong lượt nào (server bật giữa chừng) thì mở lượt mới.
        if (s.inTurn) s.status = 'working';
        else startTurn(s, now);
      }
      break;
    case 'PostToolUseFailure':
      store()?.toolCall(now, role, s.project, e.tool_name, true, s.demo);
      if (agent) agent.errors += 1;
      note(role, 'error', `Công cụ ${e.tool_name || '?'} báo lỗi`);
      break;
    default:
      return false;
  }
  prune();
  persist(e, now);
  return true;
}

const snapshot = () => ({
  now: Date.now(),
  bootedAt,
  persisted: Boolean(db),
  roles: ROLES,
  log,
  sessions: [...sessions.values()],
  agents: [...agents.values()].sort((a, b) => b.startedAt - a.startedAt),
});

function broadcast() {
  const data = `data: ${JSON.stringify(snapshot())}\n\n`;
  for (const res of clients) res.write(data);
}

// ---------- HTTP ----------

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function serveStatic(req, res) {
  const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = path.normalize(path.join(DIST, urlPath === '/' ? 'index.html' : urlPath));
  if (!file.startsWith(DIST)) {
    res.writeHead(403).end();
    return;
  }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, 'index.html');
  if (!fs.existsSync(file)) {
    res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Chưa có giao diện. Chạy `npm run build` trong thư mục agent-office rồi tải lại.');
    return;
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new Error('too large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const json = (res, body) => {
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
};

// Số liệu Dashboard: ?from=<ms>&to=<ms>&project=<tên>
function statsFor(url) {
  const p = new URL(url, 'http://x').searchParams;
  const num = (key) => (p.get(key) && Number.isFinite(Number(p.get(key))) ? Number(p.get(key)) : undefined);
  const empty = { stats: {}, toolCounts: {}, runs: [], projects: [], since: null };
  return db ? db.stats({ from: num('from'), to: num('to'), project: p.get('project') || null }) : empty;
}

const server = http.createServer(async (req, res) => {
  const route = `${req.method} ${req.url.split('?')[0]}`;

  if (route === 'POST /event') {
    try {
      const changed = handle(JSON.parse(await readBody(req)));
      if (changed) broadcast();
      res.writeHead(204).end();
    } catch (err) {
      if (!(err instanceof SyntaxError)) console.error('Lỗi xử lý sự kiện:', err.message);
      res.writeHead(400).end();
    }
    return;
  }

  // /reset        : xóa dữ liệu giả (demo) — dữ liệu thật còn nguyên.
  // /reset?all=1  : xóa toàn bộ dữ liệu.
  if (route === 'POST /reset') {
    if (req.url.includes('all=1')) db?.deleteAll();
    else db?.deleteDemo();
    rebuild();
    broadcast();
    res.writeHead(204).end();
    return;
  }

  if (route === 'GET /state') return json(res, snapshot());
  if (route === 'GET /api/stats') return json(res, statsFor(req.url));

  if (route === 'GET /stream') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });
    res.write(`data: ${JSON.stringify(snapshot())}\n\n`);
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }

  if (req.method === 'GET') return serveStatic(req, res);
  res.writeHead(404).end();
});

setInterval(() => {
  for (const res of clients) res.write(': ping\n\n');
}, 25000).unref();

// Khi giao diện được build lại (npm run dev), báo các trình duyệt đang mở tự tải lại trang.
function watchDist() {
  let timer = null;
  try {
    fs.watch(DIST, { recursive: true }, () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!fs.existsSync(path.join(DIST, 'index.html'))) return; // đang build dở
        for (const res of clients) res.write('event: reload\ndata: {}\n\n');
      }, 400);
    });
  } catch {
    // Chưa có dist/ hoặc hệ thống không hỗ trợ theo dõi: bỏ qua, tải lại tay vẫn được.
  }
}

// Chỉ mở cổng khi chạy trực tiếp (`node server.js`); khi được import để kiểm thử thì không.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = process.env.AGENT_OFFICE_DATA || path.join(HERE, 'data');
  const restored = enablePersistence(dir);
  watchDist();
  server.on('error', (err) => {
    console.error(err.code === 'EADDRINUSE' ? `Cổng ${PORT} đang được dùng (dịch vụ nền hoặc một server khác đang chạy?).` : err.message);
    process.exit(1);
  });
  server.listen(PORT, HOST, () => {
    console.log(`Agent Office: http://${HOST}:${PORT}`);
    console.log(`Dữ liệu: ${path.join(dir, 'agent-office.db')} (phát lại ${restored} sự kiện)`);
  });
}

export { handle, snapshot, sumTokens, enablePersistence, statsFor };
