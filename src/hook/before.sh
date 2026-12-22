# Before a command only the start of a test or a build matters. One of these words is in every one the game knows, so for
# any other Node, some 30 ms of work, needn't start.
i=$(cat)
case "$i" in
  *test* | *build* | *lint* | *typecheck* | *tsc* | *ruff* | *mypy* | *pyright* | *make* | *gradle* | *mvn* | *cargo* | \
  *jest* | *mocha* | *rspec* | *phpunit* | *tox* | *nox* | *npm* | *yarn* | *bun* | *vet*)
    printf %s "$i" | node "${0%/*}/hook.mjs" ;;
esac
