#!/bin/sh
set -eu
cd "$(dirname "$0")"
./backend/check.sh
(cd frontend && npm test && npm run build)
