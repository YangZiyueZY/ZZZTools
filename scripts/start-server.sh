#!/usr/bin/env bash
# 幂等启动本地镜像服务器（默认 8099，监听 0.0.0.0，局域网可访问）
set -u
PORT=${1:-8099}

# 优先用 systemd 用户服务
if systemctl --user list-unit-files 2>/dev/null | grep -q '^zzz-mirror.service'; then
  systemctl --user start zzz-mirror.service 2>/dev/null || true
  for i in $(seq 1 20); do
    sleep 0.3
    curl -sS --noproxy '*' -o /dev/null --max-time 2 "http://127.0.0.1:${PORT}/" && { echo "server up via zzz-mirror.service on ${PORT}"; exit 0; }
  done
fi

# 回退：直接起一个后台进程
if curl -sS --noproxy '*' -o /dev/null --max-time 2 "http://127.0.0.1:${PORT}/"; then
  echo "server already up on ${PORT}"; exit 0
fi
cd /home/kingdove/米哈游工具/zzztool || exit 1
HOST=${HOST:-0.0.0.0} nohup node scripts/serve.mjs "${PORT}" > /tmp/serve.log 2>&1 &
for i in $(seq 1 20); do
  sleep 0.3
  if curl -sS --noproxy '*' -o /dev/null --max-time 2 "http://127.0.0.1:${PORT}/"; then
    echo "server started on ${PORT} (LAN URL: http://$(hostname -I | awk '{print $1}'):${PORT}/)"; exit 0
  fi
done
echo "server failed to start"; tail -5 /tmp/serve.log; exit 1
