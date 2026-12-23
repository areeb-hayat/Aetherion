#!/bin/sh
# Development build only: put the open campaign at war. sh scripts/play/war.sh IND PAK
node "$(dirname "$0")/d.mjs" "js import('/src/store/diplomacyStore.ts').then(m=>{const d=m.useDiplomacyStore.getState();d.addCasusBelli('$1','$2','testing');const r=d.act('declare_war','$2');return [r,Object.keys(m.useDiplomacyStore.getState().wars)]})"
