#!/usr/bin/env bash
# Prints the `runs-on` value as JSON: Noodle when it answers, GitHub's own machine in
# every other case (off, asleep, busy, no permission, GitHub API down). It never fails.
#
# GitHub cannot list an idle Noodle: Noodle registers a runner only once a job waits
# for it. So this queues a tiny job for Noodle (noodle-check.yml) and sees whether it
# starts. A running Noodle takes one in 3 to 40 seconds, or about 70 on a busy Mac; WAIT is how long to give it.
#   REPO=owner/name REF=main GH_TOKEN=<token with actions: write> scripts/pick-runner.sh
set -uo pipefail
WAIT=${WAIT:-120}
EVERY=${EVERY:-4}
API="${GITHUB_API_URL:-https://api.github.com}/repos/$REPO/actions"
call() { curl -sf --max-time 10 -H "Authorization: Bearer ${GH_TOKEN:-}" -H "Accept: application/vnd.github+json" "$@"; }
use_github() {
  echo "$1 Using GitHub." >&2
  echo '"ubuntu-latest"'
  exit 0
}

check="check-${GITHUB_RUN_ID:-local}-${GITHUB_RUN_ATTEMPT:-1}-$RANDOM"
call -X POST "$API/workflows/noodle-check.yml/dispatches" \
  -d "$(jq -n --arg ref "${REF:-main}" --arg id "$check" '{ref: $ref, inputs: {id: $id}}')" >/dev/null ||
  use_github "Could not ask Noodle."

run=""
end=$((SECONDS + WAIT))
while [ "$SECONDS" -lt "$end" ]; do
  sleep "$EVERY"
  found=$(call "$API/workflows/noodle-check.yml/runs?event=workflow_dispatch&per_page=30" |
    jq -r --arg id "$check" '[.workflow_runs[] | select(.display_title | endswith($id))][0] | select(. != null) | "\(.id) \(.status) \(.conclusion)"' 2>/dev/null)
  read -r id status conclusion <<<"$found"
  run=${id:-$run}
  case "${status:-}" in
    in_progress) ;;
    completed) [ "${conclusion:-}" = success ] || use_github "Noodle's test job failed." ;;
    *) continue ;;
  esac
  echo "Noodle answered. Using it." >&2
  echo '["self-hosted","noodle"]'
  exit 0
done

# Otherwise the test job would wait in the queue until Noodle is next switched on.
[ -n "$run" ] && call -X POST "$API/runs/$run/cancel" >/dev/null
use_github "Noodle did not answer in $WAIT seconds."
