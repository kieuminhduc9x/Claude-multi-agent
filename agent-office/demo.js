// Gửi sự kiện giả mô phỏng một lượt /feature để xem giao diện mà không cần chạy đội thật.
//   node demo.js           chạy kịch bản (khoảng 25 giây)
//   node demo.js --fast    chạy nhanh gấp 10 lần
//   node demo.js --clear   xóa dữ liệu giả
// Dữ liệu giả được đánh dấu riêng trong cơ sở dữ liệu; --clear chỉ xóa phần đó, dữ liệu thật còn nguyên.

const BASE = `http://127.0.0.1:${process.env.PORT || 4317}`;
const fast = process.argv.includes('--fast');
const sleep = (ms) => new Promise((r) => setTimeout(r, fast ? ms / 10 : ms));

const post = (path, body) =>
  fetch(BASE + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });

const session = { session_id: 'demo-session', cwd: '/demo/core-api' };
const send = (hook_event_name, extra = {}) => post('/event', { ...session, hook_event_name, ...extra });

let n = 0;
async function launch(type, task) {
  const agent = { agent_id: `demo-${type}-${++n}`, agent_type: type };
  await send('PreToolUse', { tool_name: 'Agent', tool_input: { subagent_type: type, description: task } });
  await send('SubagentStart', agent);
  return agent;
}
async function work(agent, tools, gap = 900) {
  for (const tool_name of tools) {
    await sleep(gap);
    await send('PreToolUse', { ...agent, tool_name });
  }
}
const finish = (agent, msg) => send('SubagentStop', { ...agent, last_assistant_message: msg });

if (process.argv.includes('--clear')) {
  await post('/reset');
  console.log('Đã xóa dữ liệu giả; dữ liệu thật còn nguyên.');
  process.exit(0);
}

await post('/reset');
await send('UserPromptSubmit', { prompt: '/feature xuất báo cáo doanh thu ra Excel' });

const ba = await launch('ba', 'Viết spec xuất báo cáo Excel');
await work(ba, ['Read', 'Grep', 'Write']);
await finish(ba, 'Đã viết docs/specs/xuat-bao-cao-excel.md: 3 user story, 7 AC, 2 câu hỏi mở.');

const architect = await launch('architect', 'Thiết kế kỹ thuật và chia task');
await work(architect, ['Read', 'Glob', 'Read', 'Edit']);
await finish(architect, 'Bổ sung mục 8–11: 4 task, không đổi schema.');

const dev = await launch('dev', 'Hiện thực T-1 đến T-4');
await work(dev, ['Read', 'Edit', 'Write', 'Bash', 'Edit', 'Bash']);
await finish(dev, 'Xong 4 task, 5 commit. Test: 42 passed, 0 failed.');

const [tester, reviewer] = await Promise.all([
  launch('tester', 'Đối chiếu AC và chạy test'),
  launch('reviewer', 'Review diff nhánh feature'),
]);
await Promise.all([
  work(tester, ['Read', 'Write', 'Bash', 'Bash'], 1100),
  work(reviewer, ['Bash', 'Read', 'Grep'], 1000),
]);
await finish(reviewer, 'DUYỆT KÈM GHI CHÚ: 0 mục phải sửa, 2 mục nên sửa.');
await sleep(1500);
await finish(tester, 'ĐẠT: 7/7 AC có test, 49 passed.');

await sleep(1200);
await send('Stop');
console.log('Xong kịch bản. Chạy `node demo.js --clear` để xóa dữ liệu giả.');
