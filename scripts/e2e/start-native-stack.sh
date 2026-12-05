#!/bin/bash
# Starts the native e2e stack (no docker). Idempotent.
up(){ (echo > /dev/tcp/127.0.0.1/$1) 2>/dev/null; }
up 11434 || { setsid nohup /tmp/ollama/bin/ollama serve > /tmp/ollama.log 2>&1 < /dev/null & }
up 6379 || { setsid nohup /tmp/redis-7.2.6/src/redis-server --port 6379 --save '' > /tmp/redis.log 2>&1 < /dev/null & }
python3 -c "import pgserver; pgserver.get_server('/tmp/pgdata', cleanup_mode=None)" 2>/dev/null
sleep 3
cd ~/DRS-AI
export JWT_SECRET=e2e-test-secret JWT_REFRESH_SECRET=e2e-refresh REDIS_URL=redis://127.0.0.1:6379 REDIS_HOST=127.0.0.1
up 3002 || (cd router && OLLAMA_URL=http://127.0.0.1:11434 OLLAMA_MODEL=smollm2:135m PORT=3002 setsid nohup node dist/index.js > /tmp/router.log 2>&1 < /dev/null &)
up 3001 || (cd auth && DB_HOST=/tmp/pgdata DB_USER=postgres DB_PASSWORD= PORT=3001 setsid nohup node dist/index.js > /tmp/auth.log 2>&1 < /dev/null &)
up 3000 || (cd gateway && PORT=3000 setsid nohup node dist/index.js > /tmp/gateway.log 2>&1 < /dev/null &)
sleep 8
for p in 11434 6379 3002 3001 3000; do up $p && echo "$p up" || echo "$p DOWN"; done
