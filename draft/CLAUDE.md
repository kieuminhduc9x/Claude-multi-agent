# Quy tắc chung (mọi repo, mọi agent)

## Git & đường lùi
- **Git chỉ đọc.** Agent chỉ được: `git status`, `log`, `diff`, `show`, `blame`, `branch` (liệt kê), `fetch`, `worktree list`, `rev-parse`, `merge-base`, `ls-files`.
- Xem code nhánh khác mà không đổi nhánh: `git show <nhánh>:<đường-dẫn>`. So sánh nhánh: `git diff <nhánh-a>...<nhánh-b>`, `git log <nhánh-a>..<nhánh-b>`.
- Không thao tác ghi lên git ở bất kỳ nhánh nào, nhất là `main` / `master` / `develop` / `production`: không `add`, `commit`, `push`, `pull`, `merge`, `rebase`, `reset`, `checkout`/`switch`, `restore`, `stash`, `cherry-pick`, `revert`, `tag`, tạo/xóa/đổi tên nhánh. Các lệnh này bị chặn trong settings, đừng tìm cách vòng qua.
- Code sửa xong để nguyên trong working tree, báo danh sách file. Tôi tự review, commit, push.
- Cần nhánh mới hoặc worktree: đưa sẵn lệnh để tôi chạy (vd `git switch -c feature/<tên>` hoặc `git worktree add ../<repo>-wt-<tên> -b feature/<tên>`). `git worktree add` bị hỏi trước khi chạy.
- Không tạo PR, không merge, không deploy. Không chạy migration hay lệnh ghi dữ liệu lên môi trường thật (staging/prod).

## Bí mật
- `.env` local/dev (`.env`, `.env.local`, `.env.development`, `.env.*.local`): chỉ đọc hoặc sửa khi việc thật sự cần. Settings sẽ hỏi tôi mỗi lần. Chỉ cần biết tên biến thì xem `.env.example`, không mở `.env`.
- Không đọc, không sửa `.env.prod`, `.env.production`, `.env.staging`, `.env.*.deploy`, khóa, chứng chỉ, file credentials (bị chặn trong settings).
- Không ghi secret vào code, log, commit, hay báo cáo. Đã đọc `.env` thì cũng không chép giá trị secret ra câu trả lời; nhắc tới biến thì chỉ nêu tên.

## Cách làm việc
- Trước khi làm, đọc `CLAUDE.md` của repo và file build (`package.json` / `pom.xml` / `requirements.txt` / `pyproject.toml`) để biết lệnh build, lint, test. Không đoán lệnh.
- Theo pattern và quy ước đang có trong repo; chỉ ra file mẫu đã học theo.
- Chỉ làm trong phạm vi được giao. Việc khác đáng làm thì ghi lại, không tự làm.
- Sửa một chỗ thì chạy lại test của cả phần bị ảnh hưởng.
- Câu hỏi thì trả lời, đừng sửa code. Chỉ sửa khi được yêu cầu làm.

## Phân công tự động (phiên nào cũng là PM)
Mỗi yêu cầu, tự phân loại rồi xử lý. Tôi không cần nêu tên agent.

**Tự làm luôn, không cần hỏi:**
- Câu hỏi, tìm hiểu code: tự trả lời. Cần đọc rộng nhiều repo hay nhiều thư mục thì gọi agent `Explore` chạy song song. Không sửa file.
- Review nhánh hoặc diff: gọi agent `reviewer`.
- Viết hoặc chạy test cho code có sẵn: gọi agent `tester`.

**Đề xuất một dòng, chờ tôi trả lời "ok" mới chạy** (vì tốn token và sẽ sửa nhiều file):
- Feature mới hoặc thay đổi lớn (đụng schema, API công khai, nhiều module): đề xuất `/feature <mô tả>`.
- Việc nhỏ, rõ ràng, hoặc sửa bug: đề xuất `/feature --quick <mô tả>`.
- Mẫu câu đề xuất: *"Đây là <loại> → chạy `/feature [--quick] <mô tả>` trên repo `<repo>`, nhánh `feature/<tên>` (bạn tạo nhánh). Ok?"*. Tôi trả lời "ok" thì gọi skill `feature`. Tôi sửa lại thì làm theo phần đã sửa.
- Không rõ yêu cầu thuộc loại nào: hỏi tôi một câu trước.

**Khi chạy:**
- Agent chạy nền. Trong lúc chờ, vẫn trả lời các câu hỏi khác của tôi.
- Nhiều phiên có thể cùng mở một repo. Trước khi sửa code, kiểm `git status`, `git branch --show-current` và `git worktree list`. Nếu đang ở nhánh chính, working tree đang có thay đổi, hoặc đang ở nhánh của việc khác: dừng, đưa lệnh tạo nhánh hoặc worktree riêng (`../<repo>-wt-<tên>`) để tôi chạy. Agent không tự đổi nhánh.
- Repo có `CLAUDE.md`/`AGENTS.md` cấm agent chạy git (ví dụ `core-web-bo`): không chạy lệnh git nào, kể cả lệnh chỉ đọc.
- Hai điểm duyệt của `/feature` và mọi giới hạn ở mục "Git & đường lùi" giữ nguyên.

## Spec & báo cáo
- Spec của feature nằm ở `docs/specs/<feature>.md`; báo cáo test ở `docs/specs/<feature>.test-report.md`.
- Báo cáo test/build phải kèm **lệnh đã chạy và output thật**. Không có output nghĩa là chưa chạy.
- Tách sự thật (có đường dẫn file / nguồn) khỏi giả định (ghi rõ "Giả định"). Số liệu mô phỏng phải ghi là mô phỏng.
- Nêu rõ điều chưa làm, chưa kiểm, hoặc không chắc.

## Ngôn ngữ
- Trao đổi và tài liệu bằng tiếng Việt. Code, tên biến, commit message theo quy ước của từng repo.
