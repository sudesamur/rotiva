set -e
node scripts/demo-server.js &
pid=$!
trap 'kill $pid' EXIT
sleep .5
python scripts/browser.py > s2/browser.log
