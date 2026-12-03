#!/usr/bin/env bash
set -euo pipefail
# Report locations only. The scan intentionally covers common high-confidence signatures.
signature='-----BEGIN ([A-Z]+ )*PRIVATE KEY-----|AKIA[0-9A-Z]{16}|ASIA[0-9A-Z]{16}|gh[pousr]_[a-zA-Z0-9]{30,}|github_pat_[a-zA-Z0-9_]{30,}'
found=0
while IFS= read -r revision; do
  if git grep -IlE -e "$signature" "$revision" -- . ':(exclude)scripts/check-history.sh'; then
    found=1
  fi
done < <(git rev-list --all)
exit "$found"
