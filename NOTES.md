# Đội AI Agent phát triển phần mềm — ghi chú bàn giao

> Tóm tắt từ phiên Claude Code trước (thư mục `~/Project-backend`, 2026-12).
> Mở thư mục này rồi bảo Claude: "đọc NOTES.md và làm tiếp".

## 1. Nguồn ý tưởng
Ebook "Xây dựng đội ngũ nhân sự AI Agent tự động 90%" (Kiên Trần, file `~/Documents/Ebook-Xay-dung-doi-ngu-AI-Agent-Kien-Tran.pdf`).
Ý chính: bạn chỉ **giao việc + bấm duyệt**, AI làm ~90%. 12 nguyên tắc rút gọn:

1. Bắt đầu từ mục tiêu, không chỉ giao đầu việc
2. Duyệt kế hoạch trước khi cho chạy
3. Đưa mẫu cho AI học theo
4. Một "file Brand" chung cho mọi agent
5. Tự động ~90%, người giữ quyền bấm duyệt
6. Người quản lý kiểm tra bằng mắt
7. Sửa một chỗ, kiểm cả hệ thống
8. Tách câu hỏi khỏi câu lệnh
9. Mọi việc đều có đường lùi
10. Số liệu có nguồn, mô phỏng ghi rõ
11. Chia việc, chạy song song
12. Việc đi ra ngoài (đăng, gửi, deploy) cần người thật bấm

Công thức giao việc 5 dòng: **Mục tiêu · Người nhận · Mẫu tham chiếu · Giới hạn · Cách duyệt**.

## 2. Ánh xạ sang Claude Code

| Ebook | Claude Code |
|---|---|
| Nhân sự AI | Subagent `~/.claude/agents/<tên>.md` |
| Giám đốc quản lý | Phiên Claude chính (điều phối) |
| File Brand | `CLAUDE.md` (chung: `~/.claude/CLAUDE.md`; riêng repo: `<repo>/CLAUDE.md`) |
| Duyệt kế hoạch | Plan mode (Shift+Tab) |
| Chạy song song | Nhiều subagent / git worktree / Orca |
| Đường lùi | Mỗi task một nhánh git, không push thẳng main |
| Người thật bấm nút | Permissions chặn push/deploy; bạn tự merge PR |
| Kiểm trước khi duyệt | Hooks chạy lint/test |

## 3. Cấu hình đã chốt (chưa tạo file)

**Phạm vi:** cấp user (`~/.claude/`) → dùng chung mọi repo. Repo nào cần đặc thù thì đặt agent trùng tên trong `<repo>/.claude/agents/` để ghi đè.

**Đội:**
```
BẠN (giao việc, duyệt spec, duyệt PR)
 └── PM = phiên Claude chính
      ├── BA (gộp luôn PO) → user story, tiêu chí chấp nhận, spec API, edge case   [opus, chỉ đọc + ghi docs]
      ├── Architect        → thiết kế kỹ thuật, chia task, đánh giá ảnh hưởng     [opus, chỉ đọc + ghi docs]
      ├── Dev              → code theo spec + unit test                           [sonnet]
      ├── Tester           → viết/chạy test, báo bug kèm output thật              [sonnet, chỉ sửa file test]
      └── Reviewer         → review bug, bảo mật, quy ước                         [opus, chỉ đọc]
```

**Luồng `/feature <mô tả>`:** BA → Architect → ⏸ bạn duyệt spec/kế hoạch → Dev (nhánh mới) → Tester + Reviewer song song → tạo PR, ⏸ bạn duyệt & tự merge.
- `/feature --quick`: chỉ Dev → Tester (cho việc nhỏ, rõ ràng).
- Tối đa **2 vòng** Tester báo lỗi → Dev sửa; quá thì dừng hỏi.
- Bàn giao giữa các vai qua file: spec ở `docs/specs/<feature>.md`, báo cáo test, mô tả PR.

**Agent viết không phụ thuộc stack:** tự đọc `CLAUDE.md`, `package.json` / `pom.xml` / `requirements.txt` của repo để biết lệnh build/test.
(Các repo hiện có: chủ yếu Node, có Java/Maven `orgforge`, Python; hầu hết chưa có `CLAUDE.md` → chạy `/init` trong từng repo.)

**Settings (`~/.claude/settings.json`) — chặn:** `git push`, lệnh deploy, migration prod, đọc `.env` / file secret.
**`~/.claude/CLAUDE.md` chung:** không push/merge, mỗi task một nhánh, spec ở `docs/specs/`, không đọc `.env`, báo cáo test phải kèm output thật.

## 4. Chi phí & lưu ý
- Gói thuê bao → chạm giới hạn sử dụng nhanh hơn; API key → trả theo token. Xem bằng `/status`, `/usage`, `/cost`.
- Mỗi subagent đọc lại context từ đầu → một feature chạy cả đội tốn gấp vài lần phiên đơn.
- Tiết kiệm: model theo vai, không dùng đội cho việc nhỏ, `--quick`, giới hạn 2 vòng sửa, `CLAUDE.md` repo rõ ràng.
- Code gửi lên Anthropic → kiểm tra quy định công ty. Không dùng `--dangerously-skip-permissions`.
- AI có thể viết test khớp với code sai → luôn đòi output test thật; 2 điểm duyệt không được bỏ.
- Bộ cấp user ảnh hưởng mọi repo → nên đưa `~/.claude/agents` vào git (dotfiles).

## 5. Theo dõi trực quan (chọn sau)
1. Có sẵn: `/usage`, `/cost`, `/context`, **status line** (`/statusline`).
2. `npx ccusage daily | session | blocks --live` — thống kê token/chi phí từ lịch sử local.
3. OpenTelemetry → Prometheus + Grafana (`CLAUDE_CODE_ENABLE_TELEMETRY=1`, `OTEL_METRICS_EXPORTER=otlp`, `OTEL_EXPORTER_OTLP_ENDPOINT=...`). Gói Team/Enterprise có Analytics trên console.
4. Orca — xem các agent/worktree chạy song song.
5. Tự dựng dashboard: token/chi phí theo vai, theo feature, số vòng sửa.

Đề xuất bắt đầu: **status line + ccusage**.

## 6. Việc tiếp theo
> 2026-12-09: đã **cài** 5 agent, skill `/feature`, `CLAUDE.md` chung và quy tắc quyền vào `~/.claude/` (bản gốc ở `draft/`).
> `git push` bị **chặn hẳn** (deny); `gh pr create/merge`, `git merge`, lệnh migrate thì hỏi. Sao lưu: `~/.claude/settings.json.bak-2026-12-09`.
> Chưa chạy thử `/feature` trên repo thật. `statusLine` và `hooks` đang do Orca cài — không ghi đè.
> `~/.claude` đã là git repo cục bộ (commit `ea437f4`), chưa có remote.

- [x] Tạo 5 agent trong `~/.claude/agents/` — nháp: `draft/agents/*.md`
- [x] Tạo skill `/feature` (có `--quick`) trong `~/.claude/skills/` — nháp: `draft/skills/feature/SKILL.md`
- [x] Tạo `~/.claude/CLAUDE.md` + quy tắc chặn trong `~/.claude/settings.json` — nháp: `draft/CLAUDE.md`, `draft/settings-permissions.json` (gộp vào `permissions`, giữ nguyên `allow`)
- [ ] Cấu hình status line (đang bị Orca chiếm — cần quyết: giữ Orca hay bọc thêm)
- [x] Đưa `~/.claude/agents`, `skills` vào git — repo cục bộ ngay tại `~/.claude` (nhánh `main`, chưa có remote); `.gitignore` chỉ cho theo dõi `CLAUDE.md`, `agents/`, `skills/feature/`. Sửa agent xong nhớ `git -C ~/.claude commit -am "..."`
- [ ] Chạy `/init` cho các repo đang dùng
- [ ] Chạy thử `/feature --quick` trên một repo thật

## 7. Agent Office — giao diện 3D theo dõi đội (2026-12-09)
Thư mục `agent-office/`. Luồng: hooks Claude Code → `POST /event` → `server.js` (Node, không phụ thuộc, chỉ nghe `127.0.0.1:4317`, giữ trạng thái trong bộ nhớ) → SSE `/stream` → giao diện three.js (Vite, vanilla, không React).

- Chạy: `npm start` trong `agent-office/` rồi mở `http://127.0.0.1:4317`. Sửa giao diện xong phải `npm run build`.
- Xem thử không cần đội thật: `npm run demo` (`node demo.js --clear` để xóa).
- **Trạng thái:** người dùng đã tự chạy bản đầu và chê giao diện chán. 2026-12-10 đã làm lại `src/scene.js` thành diorama (phòng có tường, cửa sổ, kệ sách, đồng hồ, bảng kanban; nhân vật có mặt, ngủ gật / gõ phím / ăn mừng + pháo giấy; đổ bóng mềm; camera trực giao). `npm run build` qua nhưng **Claude chưa nhìn thấy bản mới** (không được phép khởi động server xem thử) — chờ người dùng chạy và nhận xét.
- **Hooks đã cài** (2026-12-10) vào `~/.claude/settings.json` cho 8 sự kiện, bên cạnh hooks của Orca; chạy nền (`async`), server tắt thì lệnh tự bỏ qua. Sao lưu: `~/.claude/settings.json.bak-2026-12-10-hooks`. Chỉ phiên Claude Code mở sau thời điểm này mới gửi sự kiện. Nếu Orca ghi lại phần hooks thì cần kiểm tra mục của Agent Office còn không.
- Giới hạn đã biết: vai chỉ có "đang chạy / đã xong" (hook không báo subagent thất bại, chỉ đếm lỗi công cụ); chưa có token/chi phí theo vai.
- 2026-12-10: thêm thanh menu trên cùng và 3 trang (`#office` Văn phòng, `#dashboard` Dashboard, `#log` Nhật ký). Server giữ thêm số liệu cộng dồn theo vai (lượt, thời gian, công cụ, lỗi, token), đếm công cụ và 200 sự kiện gần nhất; tất cả trong bộ nhớ, mất khi tắt server. Token đọc từ file lịch sử phiên: phần của PM đã thử trên file thật, phần của subagent dựa vào đường dẫn hook cung cấp và **chưa thử với subagent thật**. Logic thống kê đã thử bằng sự kiện giả; giao diện mới **chưa được Claude nhìn thấy**. Đổi `server.js` thì phải khởi động lại server.
- 2026-12-10: **lưu dữ liệu ra đĩa.** Mỗi sự kiện được rút gọn rồi nối vào `agent-office/data/events.jsonl` (đổi chỗ bằng biến `AGENT_OFFICE_DATA`); khi khởi động server phát lại file để dựng lại trạng thái và thống kê, giữ 30 ngày. Sự kiện demo (`session_id` bắt đầu bằng `demo-`) không được ghi; `POST /reset` chỉ bỏ dữ liệu demo, `POST /reset?all=1` mới xóa file thật. Vai còn "đang chạy" nhưng im lặng quá 10 phút lúc khởi động lại được đánh dấu kết thúc "không rõ kết quả". Đã thử tắt/mở bằng thư mục tạm; **chưa chạy với hooks thật**.
- 2026-12-10: **chế độ tự chạy lại.** `npm run dev` (file `dev.js`) chạy song song `node --watch server.js` và `vite build --watch`; server theo dõi `dist/` và báo trình duyệt tự tải lại, trình duyệt cũng tự tải lại khi thấy server vừa khởi động lại. `npm start` vẫn là chế độ chạy thường, không tự chạy lại. Đã thử phần tự build khi sửa file; phần server tự khởi động lại và trình duyệt tự tải lại **chưa thử** (Claude không được phép khởi động server).
- 2026-12-10: **tầng 1 (chạy ổn định).**
  - Lưu trữ chuyển sang SQLite `agent-office/data/agent-office.db` (module `db.js`, dùng `node:sqlite` có sẵn): bảng `events` (phát lại khi khởi động, giữ 30 ngày), `runs`, `turns`, `tool_calls` (giữ 365 ngày). File `events.jsonl` không còn dùng. Dữ liệu demo có cột `demo = 1`; `POST /reset` chỉ xóa phần demo, `?all=1` xóa hết.
  - Dashboard lấy số từ `GET /api/stats?from=&to=&project=`, có bộ lọc Hôm nay / 7 ngày / 30 ngày / Tất cả và theo dự án (tên thư mục repo). Chưa lọc theo feature.
  - Thông báo macOS (`notify.js`, qua `osascript`): Claude cần bạn (hook `Notification`), PM xong lượt, lượt lỗi; từng vai xong thì mặc định tắt. Bật tắt trong `agent-office/data/config.json` (tạo khi server chạy lần đầu, sửa xong phải khởi động lại). Chưa có Telegram.
  - Hook `Notification` đã thêm vào `~/.claude/settings.json` (sao lưu `settings.json.bak-2026-12-10-hooks2`).
  - Dịch vụ nền: `npm run service:install | service:uninstall | service:status` (launchd, `~/Library/LaunchAgents/com.agent-office.server.plist`). **Chưa cài** — để người dùng tự chạy. Dịch vụ dùng cổng 4317 nên phải gỡ trước khi `npm run dev`.
  - Đã thử: ghi/mở lại/lọc bằng thư mục tạm. **Chưa thử:** thông báo macOS thật, lệnh cài dịch vụ, giao diện bộ lọc trên trình duyệt.

## 8. Mang sang Mac khác (2026-12-10)
`setup/export.sh` đóng gói `~/.claude` (CLAUDE.md, agents, skill feature, settings.json, keybindings, themes) + `~/Claude` (bỏ node_modules/data/dist/.env) thành `~/Desktop/claude-setup-<ngày>.tar.gz`. `setup/install.sh` (đi kèm trong gói) trên Mac mới: kiểm Node >= 22.5, sao lưu vào `~/claude-setup-backup-<tg>/`, gộp settings.json, đổi đường dẫn home, `npm ci && npm run build`. Cờ: `--dry-run --no-orca --service --no-agent-office --dest`. Đã thử với HOME giả; chưa thử trên Mac thật khác, chưa thử `--service`. Hướng dẫn: HUONG-DAN.md Phần 2b.
