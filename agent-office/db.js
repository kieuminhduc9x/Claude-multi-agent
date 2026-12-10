// Lưu trữ bằng SQLite (node:sqlite có sẵn trong Node, không cần cài thêm).
//   events      — sự kiện đã rút gọn, dùng để dựng lại trạng thái "đang diễn ra" khi khởi động (giữ 30 ngày)
//   runs        — mỗi lượt chạy của một vai (subagent)
//   turns       — mỗi lượt làm việc của PM (phiên Claude chính)
//   tool_calls  — mỗi lần gọi công cụ (failed = 1 là một lần báo lỗi)
// Ba bảng sau phục vụ Dashboard: lọc theo ngày và dự án bằng SQL, giữ 365 ngày.
// Cột demo = 1 đánh dấu dữ liệu của kịch bản giả để xóa riêng được.

import { DatabaseSync } from 'node:sqlite';

const DAY = 24 * 3600 * 1000;
export const EVENT_RETAIN_MS = 30 * DAY;
const HISTORY_RETAIN_MS = 365 * DAY;

export function openDb(file) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY, t INTEGER NOT NULL, demo INTEGER NOT NULL DEFAULT 0, json TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS events_t ON events (t);
    CREATE TABLE IF NOT EXISTS runs (
      agent_id TEXT PRIMARY KEY, role TEXT, type TEXT, session_id TEXT, project TEXT, task TEXT,
      started_at INTEGER NOT NULL, ended_at INTEGER, tools INTEGER DEFAULT 0, errors INTEGER DEFAULT 0,
      tok_in INTEGER DEFAULT 0, tok_out INTEGER DEFAULT 0, tok_cache INTEGER DEFAULT 0,
      summary TEXT, lost INTEGER DEFAULT 0, demo INTEGER NOT NULL DEFAULT 0);
    CREATE INDEX IF NOT EXISTS runs_started ON runs (started_at);
    CREATE TABLE IF NOT EXISTS turns (
      id INTEGER PRIMARY KEY, session_id TEXT, project TEXT, prompt TEXT,
      started_at INTEGER NOT NULL, ended_at INTEGER, failed INTEGER DEFAULT 0,
      tok_in INTEGER DEFAULT 0, tok_out INTEGER DEFAULT 0, tok_cache INTEGER DEFAULT 0,
      demo INTEGER NOT NULL DEFAULT 0);
    CREATE INDEX IF NOT EXISTS turns_started ON turns (started_at);
    CREATE TABLE IF NOT EXISTS tool_calls (
      t INTEGER NOT NULL, role TEXT, project TEXT, tool TEXT, failed INTEGER DEFAULT 0, demo INTEGER NOT NULL DEFAULT 0);
    CREATE INDEX IF NOT EXISTS tool_calls_t ON tool_calls (t);
  `);

  const q = {
    addEvent: db.prepare('INSERT INTO events (t, demo, json) VALUES (?, ?, ?)'),
    events: db.prepare('SELECT t, json FROM events WHERE t >= ? ORDER BY id'),
    saveRun: db.prepare(`
      INSERT INTO runs (agent_id, role, type, session_id, project, task, started_at, ended_at, tools, errors,
                        tok_in, tok_out, tok_cache, summary, lost, demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (agent_id) DO UPDATE SET
        task = excluded.task, ended_at = excluded.ended_at, tools = excluded.tools, errors = excluded.errors,
        tok_in = excluded.tok_in, tok_out = excluded.tok_out, tok_cache = excluded.tok_cache,
        summary = excluded.summary, lost = excluded.lost`),
    runTokens: db.prepare('UPDATE runs SET tok_in = ?, tok_out = ?, tok_cache = ? WHERE agent_id = ?'),
    turnStart: db.prepare('INSERT INTO turns (session_id, project, prompt, started_at, demo) VALUES (?, ?, ?, ?, ?)'),
    turnEnd: db.prepare(`
      UPDATE turns SET ended_at = ?, failed = ?
      WHERE id = (SELECT id FROM turns WHERE session_id = ? AND ended_at IS NULL ORDER BY id DESC LIMIT 1)`),
    turnTokens: db.prepare(`
      UPDATE turns SET tok_in = tok_in + ?, tok_out = tok_out + ?, tok_cache = tok_cache + ?
      WHERE id = (SELECT id FROM turns WHERE session_id = ? ORDER BY id DESC LIMIT 1)`),
    toolCall: db.prepare('INSERT INTO tool_calls (t, role, project, tool, failed, demo) VALUES (?, ?, ?, ?, ?, ?)'),
  };

  const range = 'BETWEEN ? AND ? AND (? IS NULL OR project = ?)';
  const s = {
    runs: db.prepare(`
      SELECT role, COUNT(*) runs, SUM(ended_at IS NOT NULL) done,
             SUM(CASE WHEN ended_at IS NOT NULL THEN ended_at - started_at ELSE 0 END) totalMs,
             SUM(tok_in) tin, SUM(tok_out) tout, SUM(tok_cache) tcache
      FROM runs WHERE started_at ${range} GROUP BY role`),
    turns: db.prepare(`
      SELECT COUNT(*) runs, SUM(ended_at IS NOT NULL) done,
             SUM(CASE WHEN ended_at IS NOT NULL THEN ended_at - started_at ELSE 0 END) totalMs,
             SUM(tok_in) tin, SUM(tok_out) tout, SUM(tok_cache) tcache
      FROM turns WHERE started_at ${range}`),
    toolsByRole: db.prepare(`
      SELECT role, SUM(failed = 0) tools, SUM(failed = 1) errors FROM tool_calls WHERE t ${range} GROUP BY role`),
    toolsByName: db.prepare(`
      SELECT tool, COUNT(*) n FROM tool_calls WHERE failed = 0 AND t ${range} GROUP BY tool ORDER BY n DESC LIMIT 12`),
    recentRuns: db.prepare(`
      SELECT agent_id id, role, type, project, task, started_at startedAt, ended_at endedAt, tools, errors, lost
      FROM runs WHERE started_at ${range} ORDER BY started_at DESC LIMIT 80`),
    projects: db.prepare(`
      SELECT project FROM (SELECT project FROM runs UNION SELECT project FROM turns)
      WHERE project IS NOT NULL ORDER BY project`),
    since: db.prepare('SELECT MIN(t) t FROM (SELECT MIN(started_at) t FROM runs UNION ALL SELECT MIN(started_at) FROM turns)'),
  };

  return {
    addEvent: (t, demo, json) => q.addEvent.run(t, demo ? 1 : 0, json),
    events: (cutoff) => q.events.all(cutoff),

    saveRun(a) {
      const tok = a.tokens || {};
      q.saveRun.run(
        a.id, a.role, a.type, a.sessionId, a.project ?? null, a.task ?? null, a.startedAt, a.endedAt ?? null,
        a.tools || 0, a.errors || 0, tok.input || 0, tok.output || 0, tok.cache || 0,
        a.summary ?? null, a.lost ? 1 : 0, a.demo ? 1 : 0,
      );
    },
    runTokens: (id, tok) => q.runTokens.run(tok.input, tok.output, tok.cache, id),
    turnStart: (sid, project, prompt, t, demo) => q.turnStart.run(sid, project ?? null, prompt ?? null, t, demo ? 1 : 0),
    turnEnd: (sid, t, failed) => q.turnEnd.run(t, failed ? 1 : 0, sid),
    turnTokens: (sid, tok) => q.turnTokens.run(tok.input, tok.output, tok.cache, sid),
    toolCall: (t, role, project, tool, failed, demo) => q.toolCall.run(t, role, project ?? null, tool ?? '?', failed ? 1 : 0, demo ? 1 : 0),

    // Số liệu cho Dashboard trong khoảng [from, to], tùy chọn lọc theo dự án.
    stats({ from = 0, to = Number.MAX_SAFE_INTEGER, project = null } = {}) {
      const args = [from, to, project, project];
      const blank = () => ({ runs: 0, done: 0, totalMs: 0, tools: 0, errors: 0, tokens: { input: 0, output: 0, cache: 0 } });
      const fill = (row) => ({
        ...blank(),
        runs: row.runs || 0,
        done: row.done || 0,
        totalMs: row.totalMs || 0,
        tokens: { input: row.tin || 0, output: row.tout || 0, cache: row.tcache || 0 },
      });
      const stats = {};
      for (const row of s.runs.all(...args)) stats[row.role] = fill(row);
      stats.pm = fill(s.turns.get(...args));
      for (const row of s.toolsByRole.all(...args)) {
        stats[row.role] ??= blank();
        stats[row.role].tools = row.tools || 0;
        stats[row.role].errors = row.errors || 0;
      }
      return {
        stats,
        toolCounts: Object.fromEntries(s.toolsByName.all(...args).map((r) => [r.tool, r.n])),
        runs: s.recentRuns.all(...args).map((r) => ({ ...r, status: r.endedAt ? 'done' : 'running', lost: Boolean(r.lost) })),
        projects: s.projects.all().map((r) => r.project),
        since: s.since.get().t,
      };
    },

    // Đóng những gì còn "mở" nhưng không còn ai theo dõi (server đã tắt giữa chừng).
    closeOrphans(liveAgentIds, liveSessionIds) {
      const keepA = new Set(liveAgentIds);
      for (const { agent_id } of db.prepare('SELECT agent_id FROM runs WHERE ended_at IS NULL').all()) {
        if (!keepA.has(agent_id)) db.prepare("UPDATE runs SET ended_at = started_at, lost = 1, summary = 'Không rõ kết quả: server đã tắt trước khi vai này báo xong.' WHERE agent_id = ?").run(agent_id);
      }
      const keepS = new Set(liveSessionIds);
      for (const { id, session_id } of db.prepare('SELECT id, session_id FROM turns WHERE ended_at IS NULL').all()) {
        if (!keepS.has(session_id)) db.prepare('UPDATE turns SET ended_at = started_at WHERE id = ?').run(id);
      }
    },

    purge(now) {
      db.prepare('DELETE FROM events WHERE t < ?').run(now - EVENT_RETAIN_MS);
      db.prepare('DELETE FROM runs WHERE started_at < ?').run(now - HISTORY_RETAIN_MS);
      db.prepare('DELETE FROM turns WHERE started_at < ?').run(now - HISTORY_RETAIN_MS);
      db.prepare('DELETE FROM tool_calls WHERE t < ?').run(now - HISTORY_RETAIN_MS);
    },

    deleteDemo() {
      for (const table of ['events', 'runs', 'turns', 'tool_calls']) db.exec(`DELETE FROM ${table} WHERE demo = 1`);
    },
    deleteAll() {
      for (const table of ['events', 'runs', 'turns', 'tool_calls']) db.exec(`DELETE FROM ${table}`);
    },
    close: () => db.close(),
  };
}
