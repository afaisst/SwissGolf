#!/bin/sh
# Double-click to host a SwissGolf game for the other computers on the same Wi-Fi.
cd "$(dirname "$0")" || exit 1
if command -v caffeinate >/dev/null 2>&1; then exec caffeinate -i perl multiplayer/host.pl "$@"; fi   # keeps the Mac awake meanwhile
exec perl multiplayer/host.pl "$@"
