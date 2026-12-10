// Chế độ phát triển: sửa file nào thì phần tương ứng tự chạy lại.
//   - server.js đổi  → Node tự khởi động lại server (dữ liệu dựng lại từ data/events.jsonl)
//   - src/, index.html đổi → Vite build lại dist/, server báo trình duyệt tự tải lại trang
// Chạy: npm run dev

import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const vite = path.join(here, 'node_modules', 'vite', 'bin', 'vite.js');

const children = [
  spawn(process.execPath, [vite, 'build', '--watch', '--logLevel', 'warn'], { cwd: here, stdio: 'inherit' }),
  spawn(process.execPath, ['--watch', 'server.js'], { cwd: here, stdio: 'inherit' }),
];

let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill();
  process.exit(code);
}

// Một trong hai tiến trình chết thì dừng cả cặp, để không chạy lệch nhau.
for (const child of children) child.on('exit', (code) => stop(code ?? 0));
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
