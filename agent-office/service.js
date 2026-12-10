// Cài Agent Office thành dịch vụ nền của macOS (launchd): tự chạy khi đăng nhập, tự bật lại nếu chết.
//   npm run service:install     cài và khởi động
//   npm run service:uninstall   dừng và gỡ
//   npm run service:status      xem có đang chạy không
// Dịch vụ dùng cổng 4317, trùng với `npm start` / `npm run dev`: muốn chạy tay thì gỡ dịch vụ trước.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const LABEL = 'com.agent-office.server';
const here = path.dirname(fileURLToPath(import.meta.url));
const plist = path.join(os.homedir(), 'Library', 'LaunchAgents', `${LABEL}.plist`);
const domain = `gui/${process.getuid()}`;
const logFile = path.join(here, 'data', 'server.log');

const xml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const launchctl = (...args) => execFileSync('launchctl', args, { stdio: 'pipe' }).toString();
const loaded = () => {
  try {
    launchctl('print', `${domain}/${LABEL}`);
    return true;
  } catch {
    return false;
  }
};

const command = process.argv[2];

if (process.platform !== 'darwin') {
  console.error('Lệnh này chỉ dùng cho macOS.');
  process.exit(1);
}

if (command === 'install') {
  if (!fs.existsSync(path.join(here, 'dist', 'index.html'))) {
    console.error('Chưa có giao diện đã build. Chạy `npm run build` trước.');
    process.exit(1);
  }
  fs.mkdirSync(path.dirname(logFile), { recursive: true });
  fs.mkdirSync(path.dirname(plist), { recursive: true });
  fs.writeFileSync(
    plist,
    `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${LABEL}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${xml(process.execPath)}</string>
    <string>${xml(path.join(here, 'server.js'))}</string>
  </array>
  <key>WorkingDirectory</key><string>${xml(here)}</string>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>10</integer>
  <key>StandardOutPath</key><string>${xml(logFile)}</string>
  <key>StandardErrorPath</key><string>${xml(logFile)}</string>
</dict>
</plist>
`,
  );
  if (loaded()) launchctl('bootout', `${domain}/${LABEL}`);
  launchctl('bootstrap', domain, plist);
  console.log(`Đã cài dịch vụ ${LABEL}.`);
  console.log(`  Mở:   http://127.0.0.1:${process.env.PORT || 4317}`);
  console.log(`  Log:  ${logFile}`);
  console.log(`  Node: ${process.execPath}  (đổi phiên bản Node thì chạy lại lệnh cài)`);
} else if (command === 'uninstall') {
  if (loaded()) launchctl('bootout', `${domain}/${LABEL}`);
  fs.rmSync(plist, { force: true });
  console.log(`Đã gỡ dịch vụ ${LABEL}. Dữ liệu trong data/ còn nguyên.`);
} else if (command === 'status') {
  console.log(loaded() ? `Dịch vụ ${LABEL} đang được nạp.` : `Dịch vụ ${LABEL} chưa cài hoặc đã dừng.`);
  console.log(fs.existsSync(plist) ? `  File: ${plist}` : '  Chưa có file plist.');
} else {
  console.error('Dùng: node service.js install | uninstall | status');
  process.exit(1);
}
