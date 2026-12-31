set -u
blood build g.background.main -o build/background || exit 1
build/background &
bg=$!
sleep 1
curl -sS -X POST http://127.0.0.1:18432/v1/logs -H 'content-type: application/json' -d '{"n":1}'
echo
sleep 2
curl -sS -X POST http://127.0.0.1:18432/v1/logs -H 'content-type: application/json' -d '{"n":2}'
echo
wait $bg
echo background rc=$?
