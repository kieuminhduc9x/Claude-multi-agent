// Trang Dashboard và Nhật ký: thẻ số liệu, bảng theo vai, biểu đồ thanh, dòng thời gian.
// Mọi nội dung đều đặt bằng textContent vì có chứa chữ do người dùng / agent viết ra.

import { DESKS } from './scene.js';

const $ = (id) => document.getElementById(id);
const NAME = Object.fromEntries(DESKS.map((d) => [d.role, d.name]));
const COLOR = Object.fromEntries(DESKS.map((d) => [d.role, `#${d.color.toString(16).padStart(6, '0')}`]));
const STATUS_TEXT = { idle: 'Đang nghỉ', running: 'Đang chạy', done: 'Đã xong', error: 'Lỗi' };
const KIND_TEXT = { start: 'Bắt đầu', done: 'Kết thúc', error: 'Lỗi', wait: 'Chờ bạn' };

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

export function duration(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  return m < 60 ? `${m}p ${String(s % 60).padStart(2, '0')}s` : `${Math.floor(m / 60)}g ${String(m % 60).padStart(2, '0')}p`;
}

const compact = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}tr` : n >= 1e4 ? `${Math.round(n / 1e3)}k` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : String(n));
const tokensOrDash = (t) => (t && t.input + t.output + t.cache > 0 ? compact(t.output) : '—');
const clock = (t) => new Date(t).toLocaleTimeString('vi-VN', { hour12: false });

// ---------- tooltip dùng chung ----------

const tip = $('tip');
function bindTip(node, lines) {
  node.addEventListener('pointerenter', () => {
    tip.replaceChildren(...lines.map((l, i) => el('div', i ? '' : 'tip-title', l)));
    tip.hidden = false;
  });
  node.addEventListener('pointermove', (e) => {
    const pad = 14;
    const w = tip.offsetWidth;
    const x = e.clientX + pad + w > window.innerWidth ? e.clientX - pad - w : e.clientX + pad;
    tip.style.left = `${Math.max(4, x)}px`;
    tip.style.top = `${e.clientY + pad}px`;
  });
  node.addEventListener('pointerleave', () => (tip.hidden = true));
}

// ---------- các khối ----------

function roleStatus(state, role) {
  if (role === 'pm') {
    if (state.sessions.some((s) => s.status === 'working')) return 'running';
    return state.sessions.some((s) => s.status === 'error' || s.status === 'waiting') ? 'error' : 'idle';
  }
  const mine = state.agents.filter((a) => a.role === role);
  return mine.some((a) => a.status === 'running') ? 'running' : mine.length ? 'done' : 'idle';
}

function statusCell(status, text) {
  const td = el('td');
  const dot = el('i', 'dot');
  dot.dataset.status = status;
  td.append(dot, ` ${text || STATUS_TEXT[status]}`);
  return td;
}

function roleCell(role, label) {
  const td = el('td', 'role');
  const swatch = el('i', 'swatch');
  swatch.style.background = COLOR[role] || 'var(--idle)';
  td.append(swatch, label || NAME[role] || role);
  return td;
}

function table(target, headers, rows, emptyText) {
  const thead = el('thead');
  const tr = el('tr');
  headers.forEach((h) => tr.append(el('th', h.num ? 'num' : '', h.label)));
  thead.append(tr);
  const tbody = el('tbody');
  if (!rows.length) {
    const td = el('td', 'empty', emptyText);
    td.colSpan = headers.length;
    const row = el('tr');
    row.append(td);
    tbody.append(row);
  }
  rows.forEach((cells) => {
    const row = el('tr');
    cells.forEach((c, i) => row.append(c instanceof Node ? c : el('td', headers[i].num ? 'num' : '', c)));
    tbody.append(row);
  });
  target.replaceChildren(thead, tbody);
}

// Biểu đồ thanh ngang một màu: độ dài = độ lớn, nhãn và giá trị bằng chữ thường.
function bars(target, items, format, emptyText) {
  const max = Math.max(...items.map((i) => i.value), 0);
  if (!max) {
    target.replaceChildren(el('p', 'empty', emptyText));
    return;
  }
  target.replaceChildren(
    ...items.map((item) => {
      const row = el('div', 'bar-row');
      const track = el('div', 'bar-track');
      const fill = el('div', 'bar-fill');
      fill.style.width = `${Math.max(1.5, (item.value / max) * 100)}%`;
      track.append(fill);
      row.append(el('span', 'bar-label', item.label), track, el('span', 'bar-value', format(item.value)));
      bindTip(row, [item.label, format(item.value), ...(item.extra || [])]);
      return row;
    }),
  );
}

function timeline(target, runs, now) {
  if (!runs.length) {
    target.replaceChildren(el('p', 'empty', 'Không có lượt chạy nào trong khoảng đã chọn.'));
    return;
  }
  const start = Math.min(...runs.map((a) => a.startedAt));
  const span = Math.max(now - start, 10000);
  const roles = DESKS.map((d) => d.role).filter((r) => runs.some((a) => a.role === r));

  const body = el('div', 'tl');
  for (const role of roles) {
    const lane = el('div', 'tl-lane');
    for (const a of runs.filter((r) => r.role === role)) {
      const end = a.endedAt || now;
      const bar = el('div', 'tl-bar');
      bar.dataset.status = a.status;
      bar.style.left = `${((a.startedAt - start) / span) * 100}%`;
      bar.style.width = `max(6px, ${((end - a.startedAt) / span) * 100}%)`;
      bindTip(bar, [
        `${a.role === 'other' ? a.type : NAME[role]} — ${STATUS_TEXT[a.status]}`,
        a.task || '(không có mô tả)',
        `${clock(a.startedAt)} → ${a.endedAt ? clock(a.endedAt) : 'đang chạy'} · ${duration(end - a.startedAt)}`,
        `${a.tools} lần gọi công cụ${a.errors ? ` · ${a.errors} lỗi` : ''}`,
        ...(a.project ? [`Dự án: ${a.project}`] : []),
        ...(a.lost ? ['Không rõ kết quả (server đã tắt giữa chừng)'] : []),
      ]);
      lane.append(bar);
    }
    const row = el('div', 'tl-row');
    row.append(roleCellDiv(role), lane);
    body.append(row);
  }
  const axis = el('div', 'tl-axis');
  axis.append(el('span', '', clock(start)), el('span', '', `khoảng ${duration(span)}`), el('span', '', clock(now)));
  const legend = el('div', 'legend');
  for (const status of ['running', 'done']) {
    const item = el('span');
    const dot = el('i', 'dot');
    dot.dataset.status = status;
    item.append(dot, ` ${STATUS_TEXT[status]}`);
    legend.append(item);
  }
  target.replaceChildren(legend, body, axis);
}

function roleCellDiv(role) {
  const div = el('div', 'tl-name');
  const swatch = el('i', 'swatch');
  swatch.style.background = COLOR[role];
  div.append(swatch, NAME[role]);
  return div;
}

// ---------- vẽ cả trang ----------

// `data` là kết quả của /api/stats cho khoảng thời gian và dự án đang chọn;
// `state` là trạng thái đang diễn ra (ai đang chạy, phiên nào đang mở).
export function renderDashboard(state, now, data) {
  const stats = data.stats || {};
  const toolCounts = data.toolCounts || {};
  const teamRoles = DESKS.map((d) => d.role).filter((r) => r !== 'pm');
  const sum = (key) => teamRoles.reduce((n, r) => n + (stats[r]?.[key] || 0), 0);
  const running = state.agents.filter((a) => a.status === 'running').length;
  const done = sum('done');
  const totalMs = sum('totalMs');
  const allTools = DESKS.reduce((n, d) => n + (stats[d.role]?.tools || 0), 0);
  const allErrors = DESKS.reduce((n, d) => n + (stats[d.role]?.errors || 0), 0);
  const tokenOut = DESKS.reduce((n, d) => n + (stats[d.role]?.tokens?.output || 0), 0);

  const kpis = [
    ['Vai đang chạy', running, `${state.sessions.filter((s) => s.status === 'working').length} phiên PM đang làm`],
    ['Lượt đã xong', done, `trên ${sum('runs')} lượt đã giao`],
    ['Thời gian TB mỗi lượt', done ? duration(totalMs / done) : '—', done ? `tổng ${duration(totalMs)}` : 'chưa có lượt nào xong'],
    ['Lần gọi công cụ', compact(allTools), `${Object.keys(toolCounts).length} loại công cụ`],
    ['Lỗi công cụ', allErrors, allTools ? `${((allErrors / allTools) * 100).toFixed(1)}% số lần gọi` : 'chưa có lần gọi nào'],
    ['Token đầu ra', tokenOut ? compact(tokenOut) : '—', tokenOut ? 'cả PM và các vai' : 'chưa đọc được từ lịch sử phiên'],
  ];
  $('kpis').replaceChildren(
    ...kpis.map(([label, value, sub]) => {
      const tile = el('div', 'kpi');
      tile.append(el('span', 'kpi-label', label), el('b', 'kpi-value', value), el('span', 'kpi-sub', sub));
      return tile;
    }),
  );

  const day = (t) => new Date(t).toLocaleString('vi-VN', { hour12: false, dateStyle: 'short', timeStyle: 'short' });
  $('data-note').textContent = state.persisted
    ? `Số liệu được lưu trong agent-office/data/agent-office.db và giữ 365 ngày${data.since ? `; dữ liệu cũ nhất từ ${day(data.since)}` : ''}. Thẻ "Vai đang chạy" và bảng phiên luôn là hiện tại, không theo bộ lọc. Token đọc từ file lịch sử phiên, cập nhật khi một vai hoặc một lượt kết thúc.`
    : 'Server đang chạy ở chế độ không lưu: số liệu sẽ mất khi tắt.';

  timeline($('timeline'), data.runs || [], now);

  table(
    $('role-table'),
    [{ label: 'Vai' }, { label: 'Trạng thái' }, { label: 'Lượt', num: true }, { label: 'Đã xong', num: true }, { label: 'TB mỗi lượt', num: true }, { label: 'Tổng thời gian', num: true }, { label: 'Công cụ', num: true }, { label: 'Lỗi', num: true }, { label: 'Token ra', num: true }],
    DESKS.map(({ role }) => {
      const s = stats[role] || {};
      return [roleCell(role), statusCell(roleStatus(state, role)), s.runs || 0, s.done || 0, s.done ? duration(s.totalMs / s.done) : '—', s.totalMs ? duration(s.totalMs) : '—', s.tools || 0, s.errors || 0, tokensOrDash(s.tokens)];
    }),
  );

  bars(
    $('chart-time'),
    DESKS.map(({ role }) => ({ label: NAME[role], value: stats[role]?.totalMs || 0, extra: [`${stats[role]?.done || 0} lượt đã xong`] })).filter((i) => i.value),
    duration,
    'Chưa có lượt nào hoàn thành.',
  );

  bars(
    $('chart-tools'),
    Object.entries(toolCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([label, value]) => ({ label, value })),
    (n) => `${n} lần`,
    'Chưa có lần gọi công cụ nào.',
  );

  table(
    $('session-table'),
    [{ label: 'Dự án' }, { label: 'Trạng thái' }, { label: 'Việc gần nhất' }, { label: 'Công cụ gần nhất' }, { label: 'Mở từ', num: true }, { label: 'Token ra', num: true }],
    state.sessions.map((s) => [
      s.project,
      s.status === 'waiting' ? statusCell('error', 'Chờ bạn') : statusCell(s.status === 'working' ? 'running' : s.status),
      (s.status === 'waiting' && s.waitingFor) || s.prompt || '—',
      s.lastTool || '—',
      clock(s.startedAt),
      tokensOrDash(s.tokens),
    ]),
    'Không có phiên nào đang mở.',
  );
}

export function renderLog(state) {
  table(
    $('log-table'),
    [{ label: 'Giờ' }, { label: 'Vai' }, { label: 'Loại' }, { label: 'Nội dung' }],
    (state.log || []).map((e) => [clock(e.t), roleCell(e.role), statusCell(e.kind === 'start' ? 'running' : e.kind === 'done' ? 'done' : 'error', KIND_TEXT[e.kind] || e.kind), e.text]),
    'Chưa có sự kiện nào.',
  );
}
