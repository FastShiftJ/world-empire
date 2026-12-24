#!/bin/sh
# Runs the soak test for several countries in parallel, four processes at a time.
cd "$(dirname "$0")/.." || exit 1
OUT="${TMPDIR:-/tmp}/world-empire-test"; mkdir -p "$OUT"
printf '%s\n' "DEU,USA,NGA passive" "SAU,BRA,IND passive" "MLT,UKR,JPN passive" "DEU,USA,AFG active" "SAU,BRA,IND active" "MLT,UKR,JPN active" |
  xargs -P 4 -I{} sh -c 'set -- $1; node test/sim.mjs "$1" "${ROUNDS:-60}" "$2" > "$0/$2-$1.txt" 2>&1 || { echo "FAILED $1 $2"; tail -8 "$0/$2-$1.txt"; exit 1; }' "$OUT" {}
code=$?
node tools/i18n.mjs || code=1
node test/i18n.mjs || code=1
grep -hE 'start:|end |wars|war:|FAILED|hold|OVER' "$OUT"/active-*.txt "$OUT"/passive-*.txt
exit $code
