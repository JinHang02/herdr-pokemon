#!/bin/sh
# Stands in for an agent: reports each state given (working, blocked, done, idle), the next one at each Enter.
for state; do
  printf '\033]7501;state=%s:app=claude-code\033\\%s\n' "$state" "$state"
  read -r _
done
