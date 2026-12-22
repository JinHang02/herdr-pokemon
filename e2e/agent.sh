#!/bin/sh
# Stands in for an agent: reports each state given (working, blocked, done, idle), the next one at each Enter. With a
# script beside it, an Enter runs that instead, as an agent runs its hooks.
for state; do
  printf '\033]7501;state=%s:app=claude-code\033\\%s\n' "$state" "$state"
  while read -r _ && [ -f "$0.call" ]; do
    mv "$0.call" "$0.now"
    sh "$0.now"
  done
done
