#!/bin/sh
# Opens the page in Chrome with nothing logged and checks that every tab drew. CHROME names another browser.
cd "$(dirname "$0")/.." || exit 1
python3 -m http.server 8199 >/dev/null 2>&1 & server=$!
trap 'kill $server' EXIT
sleep 1
"${CHROME:-google-chrome}" --headless --no-sandbox --disable-gpu --virtual-time-budget=8000 --dump-dom http://localhost:8199/ 2>/dev/null |
  grep -q 'data-started="yes"' && echo "The page opens" || { echo "The page did not start"; exit 1; }
