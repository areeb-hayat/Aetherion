#!/bin/sh
# Development build only: bring the map close to a province by name and take a picture. sh scripts/play/near.sh Sialkot shot-name [close|mid]
node "$(dirname "$0")/d.mjs" "js (async()=>{const w=(await import('/src/store/worldStore.ts')).useWorldStore.getState().provinces;const p=[...w.values()].find(q=>q.name==='$1');(await import('/src/map/mapControl.ts')).mapControl.focus(p.centroid[0],p.centroid[1],'${3:-close}');return p.id})()" "wait 3000" "shot $2"
