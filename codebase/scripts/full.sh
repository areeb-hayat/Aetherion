#!/bin/sh
# The whole suite: sections shared out among workers, then the timing sections alone. Prints failures and totals. Usage: sh scripts/full.sh [workers]
d=node_modules/.cache/aetherion/full; n="${1:-8}"; rm -rf "$d"; mkdir -p "$d/claims"
for i in $(seq 1 "$n"); do node --expose-gc scripts/check.mjs --share "$d/claims" > "$d/part$i.log" 2>&1 & sleep 0.2; done; wait
[ "$2" = "quick" ] || node --expose-gc scripts/check.mjs --timing > "$d/timing.log" 2>&1
grep -h "^ *FAIL\|threw" "$d"/*.log; grep -H "checks in" "$d"/*.log
