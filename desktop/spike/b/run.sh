set -u
blood build || exit 1
./b &
server=$!
sleep 1
curl -sS -i -X POST http://127.0.0.1:18431/ingest -H 'content-type: application/json' -H 'X-Source: curl-proof' -d '{"user":"dimas@example.com"}'
echo
curl -sS -i -X POST http://127.0.0.1:18431/ingest -H 'content-type: application/json' -d 'not json'
echo
lsof -nP -iTCP:18431 -sTCP:LISTEN
kill "$server"
