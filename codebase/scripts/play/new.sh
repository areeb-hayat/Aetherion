#!/bin/sh
# Start a campaign by real clicks: sh scripts/play/new.sh India
node "$(dirname "$0")/d.mjs" "text New game" "wait 1500" "js document.querySelector('input').focus()" "type $1" "wait 700" "text $1" "wait 700" "text Begin" "wait 8000" "text Start" "wait 500"
