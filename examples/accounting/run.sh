#!/bin/sh
set -eu
for name in mtn telecel; do
  hledger -f "$name.csv" print >"$name.journal"
  hledger -f "$name.journal" check
  hledger -f "$name.journal" balance
  hledger -f "$name.journal" print -O csv >"$name.report"
done
python3 verify_hledger.py
