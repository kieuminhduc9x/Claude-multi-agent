# Hướng dẫn sử dụng đội AI Agent và Agent Office

> Viết ngày 10/12/2026, dựa trên `NOTES.md` và các file trong `draft/`, `agent-office/`.
> Những chỗ ghi **(chưa thử)** là phần chưa ai chạy thật, có thể còn lỗi.

Thư mục `~/Claude` có 2 thứ (cộng thư mục `setup/` để mang cả bộ sang Mac khác, xem Phần 2b):

| Phần | Là gì | Nằm ở đâu khi chạy |
|---|---|---|
| **Đội AI Agent** | 5 "nhân viên" AI (BA, Architect, Dev, Tester, Reviewer) + lệnh `/feature` để điều phối | Đã cài vào `~/.claude/` (bản gốc ở `draft/`) |
| **Agent Office** | Trang web 3D + dashboard theo dõi đội đang làm gì, tốn bao nhiêu token | `agent-office/`, chạy ở http://127.0.0.1:4317 |

Ý tưởng: **bạn chỉ giao việc và bấm duyệt, AI làm phần còn lại.** Bạn giữ 2 nút: duyệt spec, và tự push/merge PR.

---

## Phần 1. Dùng đội AI Agent

### 1.1. Kiểm tra đã cài chưa

Mở Terminal, chạy:

```bash
ls ~/.claude/agents          # phải thấy: architect.md ba.md dev.md reviewer.md tester.md
ls ~/.claude/skills/feature  # phải thấy: SKILL.md
cat ~/.claude/CLAUDE.md      # quy tắc chung cho mọi repo
```

Trong Claude Code, gõ `/agents` để xem danh sách agent đã nhận.

Nếu thiếu, chép lại từ bản nháp:

```bash
cp ~/Claude/draft/agents/*.md ~/.claude/agents/
mkdir -p ~/.claude/skills/feature && cp ~/Claude/draft/skills/feature/SKILL.md ~/.claude/skills/feature/
cp ~/Claude/draft/CLAUDE.md ~/.claude/CLAUDE.md
```

Phần quyền (`draft/settings-permissions.json`) phải **gộp tay** vào mục `permissions` của `~/.claude/settings.json`, đừng ghi đè cả file (trong đó còn hooks của Orca và Agent Office).

### 1.2. Đội gồm ai

```
BẠN (giao việc, duyệt spec, tự push & merge)
 └── PM = phiên Claude Code chính, nơi bạn gõ lệnh
      ├── ba         viết spec: user story, tiêu chí chấp nhận, API, edge case   (opus, không code)
      ├── architect  thiết kế kỹ thuật, chia task, đánh giá ảnh hưởng           (opus, không code)
      ├── dev        viết code + unit test trên nhánh riêng                     (sonnet)
      ├── tester     viết/chạy test, báo bug kèm output thật                    (sonnet, chỉ sửa file test)
      └── reviewer   soát lỗi logic, bảo mật, quy ước                          (opus, chỉ đọc)
```

Agent không gắn với ngôn ngữ nào: chúng tự đọc `CLAUDE.md`, `package.json` / `pom.xml` / `requirements.txt` của repo để biết lệnh build và test.

### 1.3. Chuẩn bị một repo (làm 1 lần mỗi repo)

```bash
cd ~/duong-dan/toi/repo
git status          # working tree phải sạch, /feature sẽ dừng nếu còn thay đổi chưa commit
claude              # mở Claude Code
```

Trong Claude Code gõ `/init` để tạo `CLAUDE.md` cho repo. Đọc lại, sửa cho đúng lệnh build/test/lint. File này càng rõ thì đội càng ít đoán sai và càng đỡ tốn token.

### 1.4. Chạy một feature

**Chế độ đầy đủ** (feature vừa và lớn):

```
/feature Thêm nút xuất báo cáo doanh thu ra Excel ở trang Báo cáo
```

Luồng chạy:

1. **BA** viết `docs/specs/<feature>.md` (mục 1–7).
2. **Architect** bổ sung thiết kế và kế hoạch task (mục 8–11).
3. ⏸ **Điểm duyệt 1.** PM dừng lại, trình spec. Bạn đọc file spec rồi trả lời "duyệt" hoặc nói cần sửa gì. Chưa duyệt thì Dev không chạy.
4. **Bạn** tạo nhánh theo lệnh PM đưa (`git switch -c feature/<feature>`). **Dev** code theo spec, để thay đổi trong working tree, **không commit**.
5. **Tester** và **Reviewer** chạy song song.
6. Nếu có lỗi: Dev sửa, kiểm lại. **Tối đa 2 vòng**, quá thì PM dừng hỏi bạn.
7. PM viết mô tả PR vào `docs/specs/<feature>.pr.md`.
8. ⏸ **Điểm duyệt 2.** PM đưa danh sách file và commit message gợi ý kèm lệnh, **bạn tự chạy**:
   ```bash
   git add <các file>
   git commit -m "..."
   git push -u origin feature/<feature>
   gh pr create --base <nhánh-gốc> --title "..." --body-file docs/specs/<feature>.pr.md
   ```
   Rồi bạn review và merge PR trên GitHub.

**Chế độ nhanh** (việc nhỏ, rõ ràng, chỉ Dev → Tester):

```
/feature --quick Sửa lỗi nút Lưu bị disable khi form hợp lệ ở trang Hồ sơ
```

Nếu giữa chừng thấy việc to hơn dự kiến (đụng schema, API công khai, nhiều module), PM sẽ đề nghị chuyển sang chế độ đầy đủ.

### 1.5. Gọi riêng từng agent

Không bắt buộc chạy cả đội. Trong Claude Code có thể nhờ thẳng:

```
Dùng agent reviewer review nhánh hiện tại so với main
Dùng agent ba viết spec cho tính năng đăng nhập bằng Google, chưa cần code
Dùng agent tester viết test cho src/utils/price.ts
```

Hoặc gõ `@` rồi chọn tên agent.

Từ ngày 10/12, bạn không cần nêu tên agent nữa: phiên tự phân công (mục 1.11). Cách gọi theo tên vẫn dùng được khi muốn chỉ định chính xác.

### 1.6. Giao việc sao cho tốt (công thức 5 dòng)

```
Mục tiêu:      Người dùng xuất được doanh thu tháng ra file .xlsx
Người nhận:    Kế toán, mở bằng Excel
Mẫu tham chiếu: Làm giống nút "Xuất CSV" ở src/pages/orders/Export.vue
Giới hạn:      Không đổi API backend, không thêm thư viện nặng
Cách duyệt:    Bấm nút ra file đúng cột, có test cho hàm format số
```

Có mẫu tham chiếu là quan trọng nhất: agent học theo code sẵn có thay vì tự nghĩ ra kiểu mới.

### 1.7. Các lớp an toàn đang bật

- **Git chỉ đọc cho agent.** Được tự chạy: `git status`, `log`, `diff`, `show`, `blame`, `branch` (liệt kê), `fetch`, `worktree list`. Xem nhánh khác bằng `git show <nhánh>:<file>`, so sánh bằng `git diff <a>...<b>`, không checkout.
- **Chặn hẳn:** `git add/commit/push/pull/merge/rebase/reset/checkout/switch/restore/stash/cherry-pick/revert/clean`, tạo/xóa/đổi tên nhánh, tạo/xóa tag, sửa remote, `gh pr create/merge/checkout`, publish, deploy, `kubectl`, `terraform apply`, migrate prod….
- **Hỏi bạn trước:** `git worktree add`, lệnh migrate, **đọc hoặc sửa `.env` local/dev** (`.env`, `.env.local`, `.env.development`, `.env.*.local`).
- **Tự làm không hỏi:** sửa/tạo file, đọc file, build/lint/test (`npm`, `yarn`, `pnpm`, `mvn`, `gradle`, `node`, `python3`…).
- Dev để code trong working tree, bạn tự review và commit.
- **Chặn hẳn đọc và sửa:** `.env.prod`, `.env.production`, `.env.staging`, `.env.*.deploy`, `*.pem`, `*.key`, `~/.ssh`, `~/.aws/credentials`, `credentials.json`, `secrets/`. Lệnh `cat .env*` cũng bị chặn, Claude phải dùng công cụ đọc file nên luôn hiện hộp hỏi.

**Về `.env` local/dev** *(mở từ 18/12/2026)*: khi bạn bấm cho phép, nội dung file (kể cả mật khẩu, khóa trong đó) được gửi lên Anthropic như phần còn lại của cuộc trò chuyện. Chỉ bấm khi việc cần thật. Claude không chép giá trị secret ra câu trả lời, báo cáo hay commit, chỉ nêu tên biến. Dev thêm hoặc đổi biến thì sửa cả `.env.example`. Mỗi luật `.env` được viết 2 dạng: `**/.env…` (chỉ áp dụng trong thư mục đang mở phiên) và `//**/.env…` (áp dụng ở mọi đường dẫn, kể cả khi phiên ở `~/Claude` đọc file của repo khác). Đã kiểm ngày 18/12 bằng file giả: `.env.production` bị chặn sau khi thêm dạng `//**/`, trước đó vẫn đọc được. Muốn khóa lại như cũ: chuyển 16 luật `Read(...)`/`Edit(...)` của `.env` trong mục `ask` của `~/.claude/settings.json` sang mục `deny`.

Các luật chặn `*.pem`, `*.key`, `*.p12`, `credentials.json`, `secrets/**` cũng đã có thêm dạng `//**/` (ngày 18/12). Đã kiểm bằng file giả trong thư mục tạm: cả 3 loại đều bị chặn. Bản `settings.json` trước lần sửa này: `~/.claude/settings.json.bak-2026-12-18-abs`.

**Còn hở:** luật `Read(...)` chỉ chặn công cụ đọc file của Claude. Lệnh shell như `head`, `tail`, `less`, `grep` lên file khóa hoặc `.env` vẫn có thể đọc được, hiện chỉ chặn `cat .env*` **(chưa sửa)**. Bản `settings.json` trước khi đổi: `~/.claude/settings.json.bak-2026-12-18-env`.
- Mỗi việc một nhánh do bạn tạo; agent không bao giờ commit, nhất là lên `main` / `master` / `develop` / `production`.
- Báo cáo test phải dán **output thật**. Không có output là chưa chạy.

**Đừng** chạy Claude với `--dangerously-skip-permissions`, nó tắt hết các lớp trên.

### 1.8. Sửa agent

Sửa trực tiếp trong `~/.claude/agents/<tên>.md` (đổi model, giới hạn tool, thêm quy tắc), rồi **bạn tự** lưu lại lịch sử (Claude không được commit):

```bash
git -C ~/.claude commit -am "Sửa agent tester: ..."
```

Sửa xong nhớ chép sang bản gốc, nếu không thì lần cài lại ở mục 1.1 sẽ ghi đè mất thay đổi:

```bash
cp ~/.claude/agents/*.md ~/Claude/draft/agents/
```

Repo nào cần agent khác đi thì đặt file cùng tên trong `<repo>/.claude/agents/`, nó sẽ ghi đè bản chung cho riêng repo đó. **Đừng** đưa kiến thức nghiệp vụ vào agent chung, hãy dùng `docs/domain/` (mục 1.10).

### 1.9. Chi phí

- Mỗi agent đọc lại context từ đầu, nên chạy cả đội tốn **gấp vài lần** một phiên thường.
- Việc nhỏ: dùng `--quick` hoặc làm thẳng trong phiên chính, đừng gọi cả đội.
- Xem mức dùng: `/usage`, `/cost`, `/context` trong Claude Code, hoặc `npx ccusage daily` ngoài Terminal.
- Code được gửi lên Anthropic: kiểm tra quy định công ty trước khi dùng cho repo công ty.

### 1.10. Kiến thức nghiệp vụ (bảo hiểm và các domain khác)

*Thêm ngày 10/12/2026.*

Agent dùng chung cho mọi repo nên **không chứa kiến thức nghiệp vụ**. Kiến thức nghiệp vụ đặt trong từng repo:

```
<repo>/
├── CLAUDE.md                  ← thêm dòng: "Kiến thức nghiệp vụ: xem docs/domain/insurance.md"
└── docs/domain/
    └── insurance.md           ← thuật ngữ, vòng đời, quy tắc kỹ thuật, điểm phải hỏi khi spec thiếu
```

Cả 5 agent đều có quy tắc ở bước 1: *nếu repo có `docs/domain/*.md` thì đọc và áp dụng; không có thì không giả định domain nào*. Tài liệu domain chỉ giúp hiểu thuật ngữ và phát hiện chỗ spec còn thiếu. Agent không dùng nó để tự đặt ra quy tắc tính phí hay viện dẫn luật.

**Làm cho một repo bảo hiểm:**

```bash
cd ~/duong-dan/repo-bao-hiem
git switch -c feature/insurance-domain-docs
mkdir -p docs/domain && cp ~/Claude/draft/domain/insurance.md docs/domain/insurance.md
# thêm 1 dòng trỏ tới file vào CLAUDE.md của repo, rồi commit
```

Bản gốc nằm ở `~/Claude/draft/domain/insurance.md`. Nội dung hiện có:

| Phần | Gồm gì |
|---|---|
| Thuật ngữ | Hợp đồng, bên mua bảo hiểm, người được bảo hiểm, người thụ hưởng, quyền lợi bổ sung (rider), miễn thường, đồng chi trả, thời gian chờ, sửa đổi bổ sung, bồi thường, hoa hồng, tái bảo hiểm, các khái niệm nhân thọ |
| Vòng đời | Các trạng thái của hợp đồng và hồ sơ bồi thường, không nhảy cóc, không xóa cứng |
| Quy tắc kỹ thuật | Không dùng `float` cho tiền; ngày hiệu lực, cách tính tuổi, múi giờ; kiểm tra quyền lợi; idempotency; audit trail; dữ liệu cá nhân (Nghị định 13/2023) |
| Bắt buộc hỏi | Làm tròn, phí hoàn khi hủy, biên ngày, cách tính tuổi, thời gian chờ, điều khoản loại trừ, thứ tự áp dụng miễn thường và đồng chi trả, thuế |

Viết ở mức chung cho thị trường Việt Nam. Các văn bản pháp lý và nhận xét về VAT **chưa đối chiếu với văn bản gốc**. Đội chỉ làm một mảng (sức khỏe, xe, nhân thọ…) thì nên bổ sung riêng cho mảng đó.

**Thêm domain khác:** viết `docs/domain/<ten>.md` trong repo đó theo cùng khung, không cần sửa agent.

**Kết quả chạy thử (10/12/2026):** gọi agent `ba` trên 2 repo thử dựng trong thư mục tạm, cùng một kiểu yêu cầu "hủy và hoàn tiền":

| Repo | Có `docs/domain/` | Kết quả |
|---|---|---|
| Hợp đồng bảo hiểm | Có | Đọc `insurance.md`. Đưa công thức phí hoàn và cách làm tròn vào câu hỏi **chặn**, không tự chọn mặc định. Có tiêu chí cho idempotency, audit, không xóa cứng. Hỏi loại sản phẩm (nhân thọ thì có 21 ngày cân nhắc). Không viện dẫn luật. |
| Bán hàng | Không | Không đọc tài liệu domain nào, spec không có thuật ngữ bảo hiểm nào (đã kiểm bằng `grep`). |

Agent nhận đúng dòng mới ngay trong phiên đang mở, không cần khởi động lại. Chưa thử với `architect`, `dev`, `tester`, `reviewer` và chưa thử trên repo bảo hiểm thật **(chưa thử)**.

### 1.11. Phân công tự động và chạy nhiều phiên cùng lúc

*Thêm ngày 10/12/2026. Quy tắc nằm ở mục "Phân công tự động" trong `~/.claude/CLAUDE.md`.*

**Phiên nào cũng là PM.** Bạn mở `claude` ở đâu cũng được (Terminal riêng, terminal trong IDE, extension) và nói tự nhiên. Phiên tự phân loại yêu cầu:

| Bạn nói | Phiên làm gì |
|---|---|
| Câu hỏi, tìm hiểu code ("dms-core gọi core-api ở đâu?") | Tự trả lời. Cần đọc rộng thì gọi `Explore` chạy song song. Không sửa file. |
| "Review nhánh này" | Gọi `reviewer` luôn |
| "Viết test cho …" | Gọi `tester` luôn |
| Feature hoặc thay đổi lớn | **Đề xuất một dòng**: *"Đây là feature → chạy `/feature …` trên repo X, nhánh `feature/…`. Ok?"*. Bạn trả lời `ok` thì mới chạy. |
| Sửa bug hoặc việc nhỏ | Đề xuất `/feature --quick …`, chờ `ok` |
| Không rõ thuộc loại nào | Hỏi lại một câu |

Feature cần chờ `ok` vì `ba` và `architect` chạy model opus (tốn token) và quy trình sẽ tạo nhánh. Hai điểm duyệt của `/feature` (duyệt spec, bạn tự push/PR) vẫn giữ nguyên.

**Hỏi tiếp trong lúc agent chạy.** Agent chạy nền, nên trong lúc chờ bạn vẫn hỏi tiếp được ngay trong phiên đó, hoặc sang phiên khác.

**Nhiều phiên cùng một repo.** Trước khi sửa code, phiên kiểm `git status` và `git worktree list`. Nếu repo đang bẩn hoặc đang ở nhánh của việc khác, phiên đưa lệnh tạo worktree riêng `../<repo>-wt-<tên>` để bạn chạy (agent không tự tạo nhánh hay đổi nhánh). Ví dụ:

```bash
cd ~/Project-tasco/core-web-bo
git worktree add ../core-web-bo-wt-ten-viec -b feature/ten-viec
```

**Cách bố trí nên dùng:**

```bash
# Cửa sổ 1: phiên làm việc dài, bọc tmux để lỡ đóng cửa sổ vẫn chạy
tmux new -s work          # vào lại: tmux attach -t work
cd ~/Project-backend/dms-core && claude

# Cửa sổ 2 hoặc terminal trong IDE: hỏi đáp thoải mái
claude
```

Mở Agent Office (Phần 2) để xem mọi phiên trên một màn hình và nhận thông báo khi phiên chờ bạn duyệt.

**Lưu ý:**
- Agent thuộc về phiên đã gọi nó. Đóng phiên thì việc dừng, nên việc dài phải chạy trong `tmux`, đừng để trong terminal của IDE (đóng IDE là mất).
- Gặp lệnh cần hỏi quyền là phiên đứng chờ, không tự chạy tiếp. Đừng dùng `--dangerously-skip-permissions`.
- Muốn biết tiến độ của phiên khác: hỏi trong phiên bất kỳ *"liệt kê các phiên Claude đang chạy và hỏi phiên ở <thư mục> đang làm tới đâu"*, hoặc đọc file kết quả trong `docs/specs/`.
- Chưa dùng Orca hay một "tổng đài" chung. Chỉ cân nhắc khi thường xuyên chạy từ 3 việc song song trở lên.

**Kiểm chứng:** quy tắc phân công chưa chạy thử trên việc thật **(chưa thử)**, xem Phần 3 mục 7.

---

## Phần 2. Dùng Agent Office (theo dõi đội bằng giao diện)

### 2.1. Cách hoạt động

```
Claude Code (hooks) ──POST /event──▶ server.js (127.0.0.1:4317) ──SSE──▶ trình duyệt (3D + dashboard)
                                          └── lưu SQLite: agent-office/data/agent-office.db
```

Hooks đã được cài vào `~/.claude/settings.json` ngày 10/12. Chỉ những phiên Claude Code **mở sau lúc đó** mới gửi sự kiện. Server tắt thì hooks tự bỏ qua, không làm chậm Claude.

### 2.2. Yêu cầu

- **Node 22.5 trở lên** (vì dùng `node:sqlite` có sẵn). Kiểm tra: `node -v`.
- Lần đầu: `cd ~/Claude/agent-office && npm install`.

### 2.3. Chạy

```bash
cd ~/Claude/agent-office
npm run build     # build giao diện (cần chạy lại sau mỗi lần sửa src/)
npm start         # chạy server
```

Mở http://127.0.0.1:4317. Có 3 trang trên thanh menu:

- **Văn phòng**: căn phòng 3D, mỗi agent là một nhân vật. Ngủ gật khi rảnh, gõ phím khi đang làm, ăn mừng khi xong.
- **Dashboard**: số lượt, thời gian, số lần gọi tool, lỗi, token theo từng vai. Lọc theo Hôm nay / 7 ngày / 30 ngày / Tất cả và theo dự án.
- **Nhật ký**: các sự kiện gần nhất.

Muốn thấy dữ liệu thật: để server chạy, mở một Terminal khác, vào repo bất kỳ, mở `claude` và chạy `/feature ...`.

### 2.4. Xem thử bằng dữ liệu giả

Không cần chạy đội thật:

```bash
npm run demo              # chạy kịch bản giả, xem trên trình duyệt
node demo.js --fast       # nhanh gấp 10
node demo.js --clear      # xóa dữ liệu giả (dữ liệu thật giữ nguyên)
```

### 2.5. Khi đang sửa code giao diện

```bash
npm run dev
```

Tự build lại khi sửa `src/`, tự khởi động lại server khi sửa `server.js`, trình duyệt tự tải lại **(phần tự tải lại chưa thử)**.

### 2.6. Thông báo macOS

Server hiện thông báo khi: Claude đang chờ bạn, PM xong một lượt, một lượt bị lỗi **(chưa thử thật)**. Bật tắt trong `agent-office/data/config.json` (tạo ra sau lần chạy đầu):

```json
{ "notify": { "needsInput": true, "turnDone": true, "error": true, "agentDone": false } }
```

Sửa xong phải khởi động lại server.

### 2.7. Chạy nền luôn (không cần mở Terminal)

```bash
npm run service:install     # cài dịch vụ launchd, tự chạy khi đăng nhập
npm run service:status
npm run service:uninstall   # gỡ (phải gỡ trước khi dùng npm run dev, vì trùng cổng 4317)
```

**(Chưa thử.)**

### 2.8. Dữ liệu

- Lưu ở `agent-office/data/agent-office.db`. Sự kiện giữ 30 ngày, thống kê giữ 365 ngày.
- Xóa dữ liệu giả: `curl -X POST http://127.0.0.1:4317/reset`
- Xóa **toàn bộ**: `curl -X POST "http://127.0.0.1:4317/reset?all=1"`

### 2.9. Lỗi thường gặp

| Hiện tượng | Cách xử lý |
|---|---|
| `Cổng 4317 đang được dùng` | Dịch vụ nền đang chạy (`npm run service:uninstall`) hoặc còn server cũ |
| Lỗi `node:sqlite` | Nâng Node lên 22.5+ |
| Trang trắng / giao diện cũ | Chạy `npm run build` rồi tải lại |
| Không thấy agent nào | Phiên Claude mở trước khi cài hooks → mở phiên mới; kiểm tra hooks còn trong `~/.claude/settings.json` (Orca có thể ghi đè) |
| Agent đang chạy mà hiện "không rõ kết quả" | Server khởi động lại khi agent im quá 10 phút, bình thường |

Giới hạn hiện tại: chỉ biết agent "đang chạy / đã xong", không biết agent thất bại; token của subagent chưa thử với dữ liệu thật.

---

## Phần 2b. Mang sang Mac khác (tài khoản Claude khác cũng được)

Hai script trong `setup/`. Cấu hình không gắn với tài khoản, nên Mac mới đăng nhập tài khoản nào cũng dùng được.

**Trên Mac này:**
```bash
bash ~/Claude/setup/export.sh
```
Tạo `~/Desktop/claude-setup-<ngày>.tar.gz` (khoảng 100 KB). Gói gồm: `CLAUDE.md`, `agents/`, skill `feature`, `settings.json`, `keybindings.json`, theme từ `~/.claude`, và cả thư mục `~/Claude` (bỏ `node_modules`, `data`, `dist`, file `.env`). **Không** gồm: phiên, lịch sử, đăng nhập, memory (`projects/`), plugin, token Telegram, dữ liệu Agent Office.

**Trên Mac mới** (cần Node 22.5+ và đã cài Claude Code):
```bash
tar -xzf claude-setup-*.tar.gz
bash claude-setup/install.sh --dry-run    # xem trước, không ghi gì
bash claude-setup/install.sh              # cài thật
```
Tùy chọn: `--no-orca` (Mac mới không dùng Orca: bỏ hooks, status line, theme của Orca), `--service` (cài Agent Office chạy nền), `--no-agent-office`, `--dest <thư mục>` (mặc định `~/Claude`).

Script cài sẽ: kiểm tra Node và lệnh `claude`; sao lưu file sắp bị ghi đè vào `~/claude-setup-backup-<thời gian>/`; chép cấu hình vào `~/.claude`; **gộp** `settings.json` nếu máy mới đã có (giữ quyền và hook cũ, thêm của gói; khóa trùng như `model` lấy theo gói); đổi đường dẫn `/Users/<tên cũ>` thành home mới; chép `~/Claude`; chạy `npm ci` và `npm run build` cho Agent Office. Cuối cùng in danh sách việc tự làm (đăng nhập, cài lại skill của Orca / `find-skills`, `/telegram:configure`, `git init ~/.claude` nếu muốn).

Đã thử: export trên máy này; cài vào một thư mục home giả (home trống, home có sẵn `settings.json`, có và không `--no-orca`, cả bước npm build). **Chưa thử** trên một Mac thật khác và với `--service`.

### Lưu trên GitHub

Thư mục `~/Claude` được quản lý bằng git, remote là https://github.com/kieuminhduc9x/Claude-multi-agent (repo **public**: ai cũng xem được). File `.gitignore` ở gốc bỏ qua `node_modules`, `dist`, `agent-office/data` (DB), `.env`, khóa, token và file của macOS. Agent chỉ được chạy git đọc, nên commit và push do bạn tự làm:

```bash
cd ~/Claude
git status                 # xem file nào sẽ lên
git add -A && git commit -m "mô tả thay đổi"
git push
```

Trước khi push, xem `git status` để chắc không có file bí mật. Lấy về Mac khác: `git clone https://github.com/kieuminhduc9x/Claude-multi-agent.git ~/Claude`, rồi chạy `npm ci && npm run build` trong `agent-office/` (hoặc dùng `setup/install.sh` như trên).

---

## Phần 3. Việc nên làm tiếp

1. Chạy thử Agent Office: `npm run build && npm start`, rồi `npm run demo`, xem giao diện có ổn không.
2. Chọn một repo nhỏ, chạy `/init`, rồi thử `/feature --quick <việc nhỏ>` trong lúc mở Agent Office.
3. Sau đó thử `/feature` đầy đủ với một feature thật.
4. Quyết định status line: giữ của Orca hay bọc thêm.
5. Cân nhắc `git init` thư mục `~/Claude` để có đường lùi khi sửa `agent-office`.
6. Chép `draft/domain/insurance.md` vào repo bảo hiểm thật (mục 1.10), rồi thử `/feature` trên repo đó để kiểm tra cả `dev`, `tester`, `reviewer`.
7. Thử phân công tự động (mục 1.11): mở phiên mới ở `dms-core` và nói một việc nhỏ **không nêu tên agent**. Kiểm xem phiên có đề xuất đúng loại và chờ `ok` không, có đề xuất worktree khi repo bẩn không. Mở Agent Office song song.
8. Sau 1–2 tuần dùng ổn: cân nhắc bỏ bước chờ `ok` cho `--quick`.
