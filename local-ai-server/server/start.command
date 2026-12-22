#!/bin/sh
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0 : 1)" 2>/dev/null; then
 echo "Install Node.js LTS 22+ from https://nodejs.org/en/download and try again."
 exit 1
fi
exec node gateway.cjs
