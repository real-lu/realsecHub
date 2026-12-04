#!/usr/bin/env bash
# 一键部署：同步代码到云服务器 → 安装依赖 → 构建 → pm2 重载
# 用法：scripts/deploy.sh            只更新代码
#      scripts/deploy.sh --with-data 顺带把本地 sqlite 快照同步到服务器 .data/（会短暂停服）
set -euo pipefail

# 无论从哪个目录调用，都切到项目根目录（rsync 的 ./ 和密钥路径都依赖这一点）
cd "$(dirname "$0")/.."

# 部署目标不进 git：DEPLOY_HOST / DEPLOY_USER 写在被忽略的 .env 里；也可用环境变量临时覆盖
env_value() { grep -E "^$1=" .env 2>/dev/null | head -1 | cut -d= -f2-; }
DEPLOY_HOST="${DEPLOY_HOST:-$(env_value DEPLOY_HOST)}"
DEPLOY_USER="${DEPLOY_USER:-$(env_value DEPLOY_USER)}"
if [[ -z "$DEPLOY_HOST" ]]; then
  echo "缺少部署目标：请在 .env 里配置 DEPLOY_HOST（和可选的 DEPLOY_USER，默认 root）" >&2
  exit 1
fi
SERVER="${SERVER:-${DEPLOY_USER:-root}@$DEPLOY_HOST}"
KEY="${KEY:-.data/ssh/ecs_ed25519}"
REMOTE_DIR="${REMOTE_DIR:-/var/www/personal-hub}"

SSH_OPTS=(-i "$KEY" -o UserKnownHostsFile=.data/ssh/known_hosts -o BatchMode=yes -o ConnectTimeout=15)
RSYNC_E="ssh -i $KEY -o UserKnownHostsFile=.data/ssh/known_hosts -o BatchMode=yes"

with_data=0
[[ "${1:-}" == "--with-data" ]] && with_data=1

echo '==> 同步代码（不含 node_modules/.output/.data/.env）'
rsync -az --delete -e "$RSYNC_E" \
  --exclude node_modules --exclude .output --exclude .nuxt --exclude .git \
  --exclude .data --exclude .memsearch --exclude .DS_Store \
  --exclude '.env' --exclude '.env.*' \
  --exclude .npmrc --exclude pnpm-workspace.yaml --exclude '*.log' \
  ./ "$SERVER:$REMOTE_DIR/"

if (( with_data )); then
  echo '==> 同步本地 sqlite 快照到服务器 .data/'
  SNAP="$(mktemp -d)"
  for db in .data/*.db; do sqlite3 "$db" "VACUUM INTO '$SNAP/$(basename "$db")'"; done
  if [[ -f .data/content/contents.sqlite ]]; then
    mkdir -p "$SNAP/content"
    sqlite3 .data/content/contents.sqlite "VACUUM INTO '$SNAP/content/contents.sqlite'"
  fi
  ssh "${SSH_OPTS[@]}" "$SERVER" "cd $REMOTE_DIR && pm2 stop hub >/dev/null 2>&1 || true"
  rsync -az -e "$RSYNC_E" "$SNAP/" "$SERVER:$REMOTE_DIR/.data/"
  rm -rf "$SNAP"
fi

echo '==> 服务器：锁文件里 7 条华为云镜像地址改成国内镜像（幂等）'
ssh "${SSH_OPTS[@]}" "$SERVER" "cd $REMOTE_DIR && sed -i 's#https://mirrors.huaweicloud.com/repository/npm/#https://registry.npmmirror.com/#g' pnpm-lock.yaml"

echo '==> 服务器：安装依赖 + 构建'
ssh "${SSH_OPTS[@]}" "$SERVER" "cd $REMOTE_DIR && export npm_config_registry=https://registry.npmmirror.com && pnpm install --frozen-lockfile --reporter=append-only 2>&1 | tail -4 && pnpm build 2>&1 | tail -4"

echo '==> 服务器：pm2 重载并保存进程列表'
ssh "${SSH_OPTS[@]}" "$SERVER" "cd $REMOTE_DIR && if pm2 describe hub >/dev/null 2>&1; then pm2 reload hub; else pm2 start node --name hub --cwd $REMOTE_DIR -- --env-file=.env .output/server/index.mjs; fi && pm2 save"

echo '==> 完成'
