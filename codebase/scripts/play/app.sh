#!/bin/sh
# Open the desktop app beside the player's own: its own web data, its own save folder, a port to drive it by (scripts/play/d.mjs).
# Usage: sh scripts/play/app.sh [path to the exe, default the debug build on the dev server] [clean]
exe="${1:-src-tauri/target/debug/aetherion.exe}"; here="$(cd "$(dirname "$0")/../../.." && pwd -W)"; own="$here/.scratch/app"
[ "$2" = clean ] && rm -rf "$own"; mkdir -p "$own/saves" "$own/web"
WEBVIEW2_USER_DATA_FOLDER="$own/web" AETHERION_SAVE_DIR="$own/saves" WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS="--remote-debugging-port=9333 --force_high_performance_gpu" exec "$exe"
