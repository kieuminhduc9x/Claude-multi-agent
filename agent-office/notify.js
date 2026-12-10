// Thông báo của macOS (Notification Center) qua osascript. Chữ được truyền dưới dạng tham số,
// không ghép vào mã AppleScript, nên nội dung lạ không thể biến thành lệnh.

import { execFile } from 'node:child_process';
import fs from 'node:fs';

export const DEFAULT_CONFIG = {
  notify: {
    needsInput: true, // Claude đang chờ bạn (xin quyền, chờ trả lời)
    turnDone: true, // PM vừa xong một lượt
    error: true, // một lượt bị lỗi
    agentDone: false, // từng vai báo xong (dễ ồn nên mặc định tắt)
  },
};

// Đọc cấu hình; nếu chưa có file thì tạo sẵn để người dùng sửa.
export function loadConfig(file) {
  try {
    const user = JSON.parse(fs.readFileSync(file, 'utf8'));
    return { notify: { ...DEFAULT_CONFIG.notify, ...(user.notify || {}) } };
  } catch {
    try {
      fs.writeFileSync(file, JSON.stringify(DEFAULT_CONFIG, null, 2) + '\n', { flag: 'wx' });
    } catch {
      // File đã có nhưng hỏng, hoặc không ghi được: dùng mặc định.
    }
    return structuredClone(DEFAULT_CONFIG);
  }
}

const SCRIPT = ['-e', 'on run argv', '-e', 'display notification (item 2 of argv) with title (item 1 of argv)', '-e', 'end run'];
let last = { key: '', at: 0 };

export function notify(title, body = '') {
  if (process.platform !== 'darwin') return;
  // Bỏ thông báo trùng lặp dồn dập (cùng nội dung trong 5 giây).
  const key = `${title}|${body}`;
  const now = Date.now();
  if (key === last.key && now - last.at < 5000) return;
  last = { key, at: now };
  execFile('osascript', [...SCRIPT, title, body || ' '], () => {});
}
