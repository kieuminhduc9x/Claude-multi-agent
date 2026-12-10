#!/usr/bin/env bash
# Đóng gói bộ cấu hình đội AI Agent + Agent Office trên Mac này để mang sang Mac khác.
# Chỉ ĐỌC ~/.claude và ~/Claude, không sửa gì. Kết quả: một file .tar.gz.
#
# Dùng:
#   bash ~/Claude/setup/export.sh                 # ra ~/Desktop/claude-setup-<ngày>.tar.gz
#   bash ~/Claude/setup/export.sh /đường/dẫn/ra.tar.gz
#
# KHÔNG đóng gói: phiên, lịch sử, credentials, plugins, channels (token Telegram),
# projects/ (memory), .env, node_modules, data/ (CSDL Agent Office), dist/.
set -euo pipefail

CLAUDE_DIR="$HOME/.claude"
WORK_DIR="$HOME/Claude"
OUT="${1:-$HOME/Desktop/claude-setup-$(date +%Y%m%d-%H%M).tar.gz}"

[ -d "$CLAUDE_DIR" ] || { echo "Không thấy $CLAUDE_DIR"; exit 1; }
[ -d "$WORK_DIR" ]   || { echo "Không thấy $WORK_DIR"; exit 1; }

STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT
B="$STAGE/claude-setup"
mkdir -p "$B/dot-claude" "$B/Claude"

echo "==> Lấy cấu hình từ $CLAUDE_DIR"
for f in CLAUDE.md settings.json keybindings.json; do
  [ -f "$CLAUDE_DIR/$f" ] && cp "$CLAUDE_DIR/$f" "$B/dot-claude/$f" && echo "    $f"
done
for d in agents themes; do
  [ -d "$CLAUDE_DIR/$d" ] && cp -R "$CLAUDE_DIR/$d" "$B/dot-claude/$d" && echo "    $d/"
done

# Skill: chỉ lấy thư mục thật do mình viết. Bỏ symlink (do Orca / `npx skills` cài),
# thư mục 'synced' (claude.ai tự đồng bộ) và '.trash'.
mkdir -p "$B/dot-claude/skills"
SKIPPED_SKILLS=()
for s in "$CLAUDE_DIR"/skills/*; do
  name="$(basename "$s")"
  if [ -L "$s" ] || [ "$name" = "synced" ] || [ ! -d "$s" ]; then
    SKIPPED_SKILLS+=("$name"); continue
  fi
  cp -R "$s" "$B/dot-claude/skills/$name" && echo "    skills/$name/"
done
[ ${#SKIPPED_SKILLS[@]} -gt 0 ] && echo "    (bỏ qua skill không phải của mình: ${SKIPPED_SKILLS[*]})"

echo "==> Lấy thư mục $WORK_DIR (bỏ node_modules, data, dist, file bí mật)"
rsync -a \
  --exclude 'node_modules/' --exclude 'data/' --exclude 'dist/' \
  --exclude '.DS_Store' --exclude '.env' --exclude '.env.*' \
  --exclude '*.local.json' --exclude '*.pem' --exclude '*.key' \
  "$WORK_DIR/" "$B/Claude/"

# Thông tin nguồn để script cài biết cần đổi đường dẫn home nào.
cat > "$B/MANIFEST" <<EOF
SOURCE_HOME=$HOME
CREATED=$(date -u +%Y-%m-%dT%H:%M:%SZ)
SKIPPED_SKILLS=${SKIPPED_SKILLS[*]:-}
EOF
cp "$WORK_DIR/setup/install.sh" "$B/install.sh"
chmod +x "$B/install.sh"

echo "==> Đóng gói"
mkdir -p "$(dirname "$OUT")"
COPYFILE_DISABLE=1 tar -czf "$OUT" -C "$STAGE" claude-setup

echo
echo "Xong: $OUT ($(du -h "$OUT" | cut -f1))"
echo "Chép file này sang Mac mới, rồi trên Mac đó chạy:"
echo "  tar -xzf $(basename "$OUT") && bash claude-setup/install.sh --dry-run"
echo "  bash claude-setup/install.sh"
