#!/usr/bin/env bash
set -Eeuo pipefail

# Delete only the explicitly approved, already-merged historical branches.
# Safe by default: pass --execute to perform deletion.

REPO="cyberimmunity-edu/sbd-architecture-redesign-exercise"
DEFAULT_BRANCH="main"

BRANCHES=(
  "agent-process-improvements-plan"
  "chore/fast-agent-checks"
  "chore/p0-finalize-issue5-audit"
  "chore/p0-reconcile-ssot-audit-issue5"
  "ci/run-make-check-on-github-actions"
  "docs/clarify-dp-scenario-v1-decisions"
  "docs/formalize-dp-scenario-v1-semantics"
  "docs/goal-standard-issue26"
  "docs/issue-12-audit-refresh-main-1f79aac"
  "docs/p0-docs-inventory"
  "docs/prepare-issue-5-sdd-plan"
  "docs/sdd-issue-11-closeout"
  "docs/sdd-remediation-acceptance-sync"
  "docs/spec-014-canvas-add-entry"
  "docs/sync-plans-after-pr-19"
  "docs/zai-sdd-gate-stabilization-goal"
  "feat/dp-scenario-preservation"
)

EXECUTE=false
case "${1:---dry-run}" in
  --dry-run) EXECUTE=false ;;
  --execute) EXECUTE=true ;;
  -h|--help)
    echo "Usage: $0 [--dry-run|--execute]"
    echo "Default is --dry-run. Requires gh CLI authentication with repository admin/push rights."
    exit 0
    ;;
  *)
    echo "Unknown option: $1" >&2
    echo "Usage: $0 [--dry-run|--execute]" >&2
    exit 2
    ;;
esac

command -v gh >/dev/null 2>&1 || { echo "ERROR: GitHub CLI (gh) is required." >&2; exit 1; }
gh auth status >/dev/null
gh repo view "$REPO" --json nameWithOwner,defaultBranchRef >/dev/null

deleted=0
skipped=0
failed=0

for branch in "${BRANCHES[@]}"; do
  if [[ "$branch" == "$DEFAULT_BRANCH" ]]; then
    echo "REFUSE: refusing to delete default branch: $branch" >&2
    failed=$((failed + 1))
    continue
  fi

  # Confirm that the exact branch still exists.
  if ! gh api "repos/$REPO/branches/$branch" >/dev/null 2>&1; then
    echo "SKIP: branch does not exist: $branch"
    skipped=$((skipped + 1))
    continue
  fi

  # Require at least one merged PR whose head branch matches this exact name.
  # Do not delete a branch merely because it is old or has no open PR.
  merged_prs="$(gh pr list --repo "$REPO" --state merged --head "$branch" --json number --jq 'length')"
  if [[ ! "$merged_prs" =~ ^[0-9]+$ ]] || (( merged_prs < 1 )); then
    echo "SKIP: no merged PR found for branch: $branch" >&2
    skipped=$((skipped + 1))
    continue
  fi

  if [[ "$EXECUTE" == false ]]; then
    echo "DRY-RUN: would delete $branch (merged PR confirmed)"
    continue
  fi

  if gh api --method DELETE "repos/$REPO/git/refs/heads/$branch" >/dev/null; then
    echo "DELETED: $branch"
    deleted=$((deleted + 1))
  else
    echo "ERROR: failed to delete $branch" >&2
    failed=$((failed + 1))
  fi
done

echo
if [[ "$EXECUTE" == false ]]; then
  echo "Dry-run complete. No branches were deleted. Run with --execute to apply."
else
  echo "Cleanup complete: deleted=$deleted skipped=$skipped failed=$failed"
fi

(( failed == 0 )) || exit 1
