import { createOffice, DESKS } from './scene.js';
import { renderDashboard, renderLog, duration } from './dashboard.js';

const $ = (id) => document.getElementById(id);
const NAME = Object.fromEntries(DESKS.map((d) => [d.role, d.name]));
const COLOR = Object.fromEntries(DESKS.map((d) => [d.role, `#${d.color.toString(16).padStart(6, '0')}`]));
const VIEWS = ['office', 'dashboard', 'log'];

let state = { now: Date.now(), bootedAt: Date.now(), sessions: [], agents: [], log: [] };
// Số liệu Dashboard lấy từ /api/stats theo bộ lọc; bộ lọc được nhớ giữa các lần mở.
let statsData = { stats: {}, toolCounts: {}, runs: [], projects: [], since: null };
const filter = { range: '7', project: '', ...JSON.parse(localStorage.getItem('ao-filter') || '{}') };
let clockOffset = 0; // chênh giữa đồng hồ server và trình duyệt
let selected = null;
let view = 'office';

const office = createOffice($('scene'), $('labels'), (role) => {
  selected = role === selected ? null : role;
  render();
});

$('filter-clear').addEventListener('click', () => {
  selected = null;
  render();
});

const serverNow = () => Date.now() + clockOffset;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

// ---------- điều hướng ----------

function route() {
  const wanted = location.hash.slice(1);
  view = VIEWS.includes(wanted) ? wanted : 'office';
  for (const v of VIEWS) $(`view-${v}`).hidden = v !== view;
  for (const a of document.querySelectorAll('#nav a')) {
    if (a.dataset.view === view) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  office.setPaused(view !== 'office');
  $('tip').hidden = true;
  render();
  if (view === 'dashboard') loadStats();
}

// ---------- số liệu Dashboard ----------

function drawDashboard() {
  // Không vẽ lại khi đang rê chuột xem chi tiết, kẻo tooltip biến mất.
  if (view !== 'dashboard' || !$('tip').hidden) return;
  for (const b of document.querySelectorAll('#f-range button')) b.setAttribute('aria-pressed', String(b.dataset.range === filter.range));
  const select = $('f-project');
  const names = ['', ...new Set([...statsData.projects, filter.project].filter(Boolean))];
  if (select.options.length !== names.length || names.some((n, i) => select.options[i].value !== n)) {
    select.replaceChildren(...names.map((n) => new Option(n || 'Tất cả dự án', n)));
  }
  select.value = filter.project;
  renderDashboard(state, serverNow(), statsData);
  tick();
}

async function loadStats() {
  const q = new URLSearchParams();
  const now = serverNow();
  if (filter.range === 'today') q.set('from', new Date(now).setHours(0, 0, 0, 0));
  else if (filter.range !== 'all') q.set('from', Math.floor(now - Number(filter.range) * 86400000));
  if (filter.project) q.set('project', filter.project);
  try {
    statsData = await (await fetch(`/api/stats?${q}`)).json();
  } catch {
    return; // mất kết nối: giữ số liệu cũ, lần sau thử lại
  }
  drawDashboard();
}

// Gom nhiều sự kiện dồn dập thành một lần hỏi số liệu.
let statsTimer = null;
function scheduleStats() {
  statsTimer ??= setTimeout(() => {
    statsTimer = null;
    loadStats();
  }, 700);
}

function setFilter(patch) {
  Object.assign(filter, patch);
  localStorage.setItem('ao-filter', JSON.stringify(filter));
  loadStats();
}
$('f-range').addEventListener('click', (e) => {
  const range = e.target.closest('button')?.dataset.range;
  if (range) setFilter({ range });
});
$('f-project').addEventListener('change', (e) => setFilter({ project: e.target.value }));
window.addEventListener('hashchange', route);

// ---------- trang Văn phòng ----------

// Một dòng trong danh sách; `item` là subagent hoặc phiên PM đã chuẩn hóa.
function row(item) {
  const li = el('li', 'item');
  li.style.setProperty('--role', COLOR[item.role]);
  const top = el('div', 'top');
  const dot = el('span', 'dot');
  dot.dataset.status = item.status;
  const time = el('span', 'time');
  time.dataset.start = item.startedAt;
  if (item.endedAt) time.dataset.end = item.endedAt;
  top.append(dot, el('span', 'name', item.name), time);
  li.append(top);
  if (item.task) li.append(el('div', 'task', item.task));
  const meta = [item.project, item.detail].filter(Boolean).join(' · ');
  if (meta) li.append(el('div', 'meta', meta));
  if (item.summary) li.append(el('div', 'meta', item.summary));
  return li;
}

function fill(list, items, emptyText) {
  list.replaceChildren(...(items.length ? items.map(row) : [el('li', 'empty', emptyText)]));
}

function tick() {
  const now = serverNow();
  for (const node of document.querySelectorAll('.time')) {
    const end = node.dataset.end ? Number(node.dataset.end) : now;
    node.textContent = duration(end - Number(node.dataset.start));
  }
  $('uptime').textContent = duration(now - state.bootedAt);
}

function render() {
  const { agents, sessions } = state;

  // Trạng thái từng bàn (cập nhật cả khi đang ở trang khác để quay lại là đúng ngay).
  for (const { role } of DESKS) {
    if (role === 'pm') {
      const working = sessions.filter((s) => s.status === 'working');
      const waiting = sessions.some((s) => s.status === 'waiting');
      const failed = sessions.some((s) => s.status === 'error');
      const status = working.length ? 'running' : waiting || failed ? 'error' : 'idle';
      const detail = working.length > 1 ? `Đang chạy ×${working.length}` : working.length ? undefined : waiting ? 'Đang chờ bạn' : !failed && sessions.length ? `Đang nghỉ · ${sessions.length} phiên` : undefined;
      office.setStatus('pm', status, detail, working[0]?.prompt);
      continue;
    }
    const mine = agents.filter((a) => a.role === role);
    const running = mine.filter((a) => a.status === 'running');
    const status = running.length ? 'running' : mine.length ? 'done' : 'idle';
    const detail = running.length > 1 ? `Đang chạy ×${running.length}` : undefined;
    office.setStatus(role, status, detail, running[0]?.task);
  }
  office.setSelected(selected);

  const agentItems = agents.map((a) => ({
    role: a.role,
    name: a.role === 'other' ? a.type : NAME[a.role],
    status: a.status,
    startedAt: a.startedAt,
    endedAt: a.endedAt,
    task: a.task,
    project: a.project,
    detail: [a.lastTool && a.status === 'running' ? `đang dùng ${a.lastTool}` : null, a.tools ? `${a.tools} lần gọi công cụ` : null, a.errors ? `${a.errors} lỗi công cụ` : null]
      .filter(Boolean)
      .join(' · '),
    summary: a.summary,
  }));
  const pmItems = sessions
    .filter((s) => s.status !== 'idle')
    .map((s) => ({
      role: 'pm',
      name: s.status === 'waiting' ? 'PM · đang chờ bạn' : 'PM',
      status: s.status === 'working' ? 'running' : 'error',
      startedAt: s.turnStartedAt || s.startedAt,
      task: (s.status === 'waiting' && s.waitingFor) || s.prompt,
      project: s.project,
      detail: s.lastTool ? `đang dùng ${s.lastTool}` : '',
    }));

  const running = [...pmItems, ...agentItems].filter((i) => i.status === 'running' || i.status === 'error');
  const done = agentItems.filter((i) => i.status === 'done');

  // Thanh trên cùng.
  $('n-running').textContent = running.filter((i) => i.status === 'running').length;
  $('n-done').textContent = done.length;
  $('n-sessions').textContent = sessions.length;

  if (view === 'office') {
    const visible = (item) => !selected || item.role === selected;
    fill($('list-running'), running.filter(visible), 'Chưa có ai đang chạy.');
    fill($('list-done'), done.filter(visible), 'Chưa có việc nào hoàn thành.');
    $('filter').hidden = !selected;
    $('filter-name').textContent = selected ? NAME[selected] : '';
  } else if (view === 'dashboard') {
    drawDashboard();
    scheduleStats();
  } else {
    renderLog(state);
  }
  tick();
}

// ---------- kết nối ----------

function connect() {
  const source = new EventSource('/stream');
  const conn = $('conn');
  source.onopen = () => {
    conn.dataset.on = 'true';
    conn.textContent = 'đã kết nối';
  };
  // Giao diện vừa được build lại → tải lại trang để dùng bản mới.
  source.addEventListener('reload', () => location.reload());
  let serverBoot = null;
  source.onmessage = (e) => {
    const next = JSON.parse(e.data);
    // Server vừa khởi động lại (có thể mang code mới) → tải lại cho khớp.
    if (serverBoot && next.bootedAt !== serverBoot) return location.reload();
    serverBoot = next.bootedAt;
    state = { ...state, ...next };
    clockOffset = state.now - Date.now();
    render();
  };
  source.onerror = () => {
    // EventSource tự kết nối lại; chỉ cần báo cho người xem biết.
    conn.dataset.on = 'false';
    conn.textContent = 'mất kết nối';
  };
}

route();
connect();
setInterval(tick, 1000);
// Dòng thời gian cần trôi theo giờ khi có vai đang chạy.
setInterval(() => {
  if (view === 'dashboard' && state.agents.some((a) => a.status === 'running')) loadStats();
}, 5000);
