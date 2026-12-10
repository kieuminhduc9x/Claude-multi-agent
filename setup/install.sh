#!/usr/bin/env bash
# Cài bộ cấu hình đội AI Agent + Agent Office lên Mac mới, từ gói do export.sh tạo.
# Chạy từ thư mục đã giải nén:   bash claude-setup/install.sh [tùy chọn]
#
# Tùy chọn:
#   --dry-run          Chỉ in ra sẽ làm gì, không ghi gì.
#   --no-orca          Bỏ hooks / statusLine / theme của Orca (Mac mới không dùng Orca).
#   --no-agent-office  Không npm install / build Agent Office.
#   --service          Cài Agent Office chạy nền (launchd) sau khi build.
#   --dest DIR         Nơi đặt thư mục làm việc (mặc định ~/Claude).
#
# Trước khi ghi, mọi file sẽ bị ghi đè được sao lưu vào ~/claude-setup-backup-<thời gian>/.
# settings.json đã có sẵn thì được GỘP (giữ quyền/hook cũ, thêm của gói), không thay hẳn.
set -euo pipefail

DRY=0; NO_ORCA=0; NO_AO=0; SERVICE=0; DEST="$HOME/Claude"
while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) DRY=1 ;;
    --no-orca) NO_ORCA=1 ;;
    --no-agent-office) NO_AO=1 ;;
    --service) SERVICE=1 ;;
    --dest) DEST="$2"; shift ;;
    -h|--help) sed -n '2,14p' "$0"; exit 0 ;;
    *) echo "Tùy chọn lạ: $1"; exit 1 ;;
  esac
  shift
done

SRC="$(cd "$(dirname "$0")" && pwd)"
CLAUDE_DIR="$HOME/.claude"
[ -d "$SRC/dot-claude" ] && [ -f "$SRC/MANIFEST" ] || { echo "Chạy script này từ thư mục gói đã giải nén (có dot-claude/ và MANIFEST)."; exit 1; }
SOURCE_HOME="$(grep '^SOURCE_HOME=' "$SRC/MANIFEST" | cut -d= -f2-)"
SKIPPED_SKILLS="$(grep '^SKIPPED_SKILLS=' "$SRC/MANIFEST" | cut -d= -f2-)"

say()  { printf '\n==> %s\n' "$*"; }
run()  { if [ $DRY = 1 ]; then echo "    [dry-run] $*"; else "$@"; fi; }
warn() { printf '    ! %s\n' "$*"; }

# ---------- 1. Kiểm tra môi trường ----------
say "Kiểm tra môi trường"
[ "$(uname)" = "Darwin" ] || warn "Không phải macOS: thông báo và dịch vụ nền của Agent Office sẽ không chạy."

if command -v claude >/dev/null 2>&1; then
  echo "    Claude Code: $(claude --version 2>/dev/null | head -1)"
else
  warn "Chưa có lệnh 'claude'. Cài: curl -fsSL https://claude.ai/install.sh | bash  (rồi chạy 'claude' để đăng nhập)"
fi

if ! command -v node >/dev/null 2>&1; then
  echo "    Chưa có Node.js. Cài Node >= 22.5 (vd: brew install node) rồi chạy lại."; exit 1
fi
NODE_V="$(node -p 'process.versions.node')"
if ! node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=5)?0:1)'; then
  echo "    Node $NODE_V quá cũ, Agent Office cần >= 22.5 (dùng node:sqlite). Nâng cấp rồi chạy lại."; exit 1
fi
echo "    Node: $NODE_V"
[ -d "$HOME/.orca" ] || [ $NO_ORCA = 1 ] || warn "Không thấy ~/.orca. Nếu Mac này không dùng Orca, nên chạy lại với --no-orca (hook của Orca tự bỏ qua nên để lại cũng không hỏng)."
echo "    Home nguồn: $SOURCE_HOME  ->  home mới: $HOME"
echo "    Thư mục làm việc: $DEST"

# ---------- 2. Sao lưu ----------
BACKUP="$HOME/claude-setup-backup-$(date +%Y%m%d-%H%M%S)"
say "Sao lưu file sẽ bị ghi đè vào $BACKUP"
TO_BACKUP=()
for p in CLAUDE.md settings.json keybindings.json agents themes; do
  [ -e "$CLAUDE_DIR/$p" ] && TO_BACKUP+=("$CLAUDE_DIR/$p")
done
for s in "$SRC"/dot-claude/skills/*; do
  [ -e "$s" ] || continue
  [ -e "$CLAUDE_DIR/skills/$(basename "$s")" ] && TO_BACKUP+=("$CLAUDE_DIR/skills/$(basename "$s")")
done
if [ ${#TO_BACKUP[@]} -gt 0 ]; then
  run mkdir -p "$BACKUP/dot-claude/skills"
  for p in "${TO_BACKUP[@]}"; do
    rel="${p#$CLAUDE_DIR/}"
    echo "    ~/.claude/$rel"
    run cp -R "$p" "$BACKUP/dot-claude/$rel"
  done
fi
if [ -d "$DEST" ]; then
  echo "    $DEST (bỏ node_modules)"
  run mkdir -p "$BACKUP"
  run tar -czf "$BACKUP/Claude.tar.gz" --exclude node_modules -C "$(dirname "$DEST")" "$(basename "$DEST")"
fi
[ ${#TO_BACKUP[@]} -eq 0 ] && [ ! -d "$DEST" ] && echo "    (chưa có gì để sao lưu)"

# ---------- 3. Chép cấu hình vào ~/.claude ----------
say "Chép cấu hình vào ~/.claude"
run mkdir -p "$CLAUDE_DIR/skills"
for f in CLAUDE.md keybindings.json; do
  [ -f "$SRC/dot-claude/$f" ] && { echo "    $f"; run cp "$SRC/dot-claude/$f" "$CLAUDE_DIR/$f"; }
done
for d in agents themes; do
  [ "$d" = themes ] && [ $NO_ORCA = 1 ] && continue   # theme hiện có chỉ là theme của Orca
  [ -d "$SRC/dot-claude/$d" ] && { echo "    $d/"; run mkdir -p "$CLAUDE_DIR/$d"; run cp -R "$SRC/dot-claude/$d/." "$CLAUDE_DIR/$d/"; }
done
for s in "$SRC"/dot-claude/skills/*; do
  [ -d "$s" ] || continue
  n="$(basename "$s")"; echo "    skills/$n/"
  run rm -rf "$CLAUDE_DIR/skills/$n"
  run cp -R "$s" "$CLAUDE_DIR/skills/$n"
done

# ---------- 4. Gộp settings.json ----------
say "Gộp settings.json"
export SRC_SETTINGS="$SRC/dot-claude/settings.json" DST_SETTINGS="$CLAUDE_DIR/settings.json"
export SOURCE_HOME NEW_HOME="$HOME" NO_ORCA DRY
node - <<'JS'
const fs = require('fs');
const { SRC_SETTINGS, DST_SETTINGS, SOURCE_HOME, NEW_HOME, NO_ORCA, DRY } = process.env;
if (!fs.existsSync(SRC_SETTINGS)) { console.log('    (gói không có settings.json)'); process.exit(0); }
let txt = fs.readFileSync(SRC_SETTINGS, 'utf8');
if (SOURCE_HOME && SOURCE_HOME !== NEW_HOME) txt = txt.split(SOURCE_HOME).join(NEW_HOME);
const inc = JSON.parse(txt);
const isOrca = (h) => /ORCA_|\.orca\//.test(JSON.stringify(h));

if (NO_ORCA === '1') {
  for (const ev of Object.keys(inc.hooks || {})) {
    inc.hooks[ev] = inc.hooks[ev]
      .map(g => ({ ...g, hooks: (g.hooks || []).filter(h => !isOrca(h)) }))
      .filter(g => g.hooks.length);
    if (!inc.hooks[ev].length) delete inc.hooks[ev];
  }
  if (inc.statusLine && isOrca(inc.statusLine)) delete inc.statusLine;
  if (typeof inc.theme === 'string' && inc.theme.includes('orca')) delete inc.theme;
  console.log('    Đã bỏ phần của Orca (hooks, statusLine, theme)');
}

let out = inc;
if (fs.existsSync(DST_SETTINGS)) {
  const cur = JSON.parse(fs.readFileSync(DST_SETTINGS, 'utf8'));
  out = { ...cur, ...inc };
  // permissions: hợp các danh sách, không trùng
  const perm = { ...(cur.permissions || {}), ...(inc.permissions || {}) };
  for (const k of ['allow', 'deny', 'ask']) {
    const a = [...(cur.permissions?.[k] || []), ...(inc.permissions?.[k] || [])];
    if (a.length) perm[k] = [...new Set(a)];
  }
  out.permissions = perm;
  // hooks: hợp theo từng sự kiện, bỏ nhóm trùng y hệt
  const hooks = { ...(cur.hooks || {}) };
  for (const [ev, groups] of Object.entries(inc.hooks || {})) {
    const seen = new Set((hooks[ev] || []).map(g => JSON.stringify(g)));
    hooks[ev] = [...(hooks[ev] || []), ...groups.filter(g => !seen.has(JSON.stringify(g)))];
  }
  if (Object.keys(hooks).length) out.hooks = hooks;
  out.enabledPlugins = { ...(cur.enabledPlugins || {}), ...(inc.enabledPlugins || {}) };
  console.log('    Đã có settings.json -> gộp (quyền và hook cũ được giữ)');
} else {
  console.log('    Chưa có settings.json -> dùng bản trong gói');
}
const p = out.permissions || {};
console.log(`    permissions: allow ${p.allow?.length || 0}, deny ${p.deny?.length || 0}, ask ${p.ask?.length || 0}; hooks: ${Object.keys(out.hooks || {}).length} sự kiện`);
if (DRY === '1') console.log('    [dry-run] không ghi settings.json');
else fs.writeFileSync(DST_SETTINGS, JSON.stringify(out, null, 2) + '\n');
JS

# ---------- 5. Chép thư mục làm việc ----------
say "Chép thư mục làm việc vào $DEST"
run mkdir -p "$DEST"
run cp -R "$SRC/Claude/." "$DEST/"

# ---------- 6. Đổi đường dẫn home cũ trong file văn bản ----------
if [ -n "$SOURCE_HOME" ] && [ "$SOURCE_HOME" != "$HOME" ]; then
  say "Đổi $SOURCE_HOME -> $HOME trong file cấu hình"
  export ROOTS="$CLAUDE_DIR/CLAUDE.md:$CLAUDE_DIR/agents:$CLAUDE_DIR/skills:$DEST"
  node - <<'JS'
const fs = require('fs'), path = require('path');
const { ROOTS, SOURCE_HOME, NEW_HOME, DRY } = process.env;
const exts = new Set(['.md', '.json', '.js', '.sh', '.txt', '.html']);
const skip = new Set(['node_modules', 'data', 'dist', '.git']);
let n = 0;
const walk = (p) => {
  if (!fs.existsSync(p)) return;
  const st = fs.lstatSync(p);
  if (st.isSymbolicLink()) return;
  if (st.isDirectory()) { for (const e of fs.readdirSync(p)) if (!skip.has(e)) walk(path.join(p, e)); return; }
  if (!exts.has(path.extname(p))) return;
  const t = fs.readFileSync(p, 'utf8');
  if (!t.includes(SOURCE_HOME)) return;
  n++; console.log('    ' + p);
  if (DRY !== '1') fs.writeFileSync(p, t.split(SOURCE_HOME).join(NEW_HOME));
};
ROOTS.split(':').forEach(walk);
if (!n) console.log('    (không có file nào chứa đường dẫn cũ)');
JS
fi

# ---------- 7. Agent Office ----------
AO="$DEST/agent-office"
if [ $NO_AO = 0 ] && [ -f "$AO/package.json" ]; then
  say "Cài và build Agent Office"
  if [ -f "$AO/package-lock.json" ]; then run npm --prefix "$AO" ci; else run npm --prefix "$AO" install; fi
  run npm --prefix "$AO" run build
  if [ $SERVICE = 1 ]; then
    say "Cài Agent Office chạy nền (launchd)"
    run npm --prefix "$AO" run service:install
  fi
fi

# ---------- 8. Việc còn lại ----------
say "Xong. Việc bạn tự làm tiếp:"
cat <<EOF
    1. Mở 'claude' và đăng nhập tài khoản Claude của Mac này (nếu chưa).
    2. Kiểm tra: trong 'claude' gõ /agents (thấy ba, architect, dev, tester, reviewer) và /feature.
    3. Agent Office: cd "$AO" && npm start  rồi mở http://127.0.0.1:4317
       (hoặc chạy lại script với --service để chạy nền). Phiên Claude mở SAU khi cài mới gửi sự kiện.
    4. Skill không có trong gói (cài lại nếu cần): ${SKIPPED_SKILLS:-không có}
       - orca-*, orchestration: đi kèm khi cài Orca.  - find-skills: npx skills add find-skills
    5. Plugin Telegram: token không được mang theo, chạy /telegram:configure lại.
    6. Muốn ~/.claude thành git repo như máy cũ: git -C ~/.claude init  (rồi tự commit).
EOF
[ ${#TO_BACKUP[@]} -gt 0 ] || [ -d "$BACKUP" ] && echo "    Bản sao lưu: $BACKUP"
[ $DRY = 1 ] && echo && echo "(Đây là dry-run, chưa ghi gì. Bỏ --dry-run để cài thật.)"
exit 0
