# Sprint planning: AI Dev Process improvements

**Initiative:** [Issue #13](https://github.com/cyberimmunity-edu/sbd-architecture-redesign-exercise/issues/13)  
**Agent goal:** [ai-dev-process-agent-goal.md](../architecture/ai-dev-process-agent-goal.md)  
**Source analysis:** [ai-dev-process-improvements-hints.md](../ai-dev-process-improvements-hints.md)  
**Status:** revalidated against main on 22.12.2026. CI-1 is delivered by merged PR #19 (`69aa341`); remaining items retain proposed status until verified individually. Sprint dates/commitments require owner scheduling.

## Sprint A — fast feedback and diagnosability (P0)

**Goal:** reduce agent iteration friction and make failures easy to diagnose without weakening gates.

- P-2: named-group FAIL output in SDD checker.
- P-1: stage start/end/timing, concise final summary, retained full log and bounded rotation.
- S-1: introduce make quick as inner loop, retaining full make check as release/phase gate.
- T-1: review and implement coverage gate if it is meaningful and maintainable.
- Update Makefile contract tests, AGENTS.md and testing docs in the same PR(s).
- Capture baseline and after measurements.

**Exit criteria:** all selected changes pass relevant checks; full make check is still enforced; logs/evidence are discoverable; agent instructions accurately describe quick/full workflow.

## Sprint B — CI baseline and test report usability (P0/P1)

**CI-1 baseline completed:** PR #19 merged to `main`; remaining Sprint B items are still pending.

**Goal:** independent, repeatable PR/push validation and actionable test artifacts.

- [x] CI-1: PR/push workflow runs `make check` on pull requests and main; merged as [PR #19](https://github.com/cyberimmunity-edu/sbd-architecture-redesign-exercise/pull/19), CI run `make check (Node 24)` succeeded before merge. Perf remains part of the full `make check` gate; nightly/conditional policy is not introduced.
- Upload logs, junit/report artifacts on failures.
- P-3/P-4/P-5: dev logging, Playwright reporters and artifact index.
- CI-2: CI-run URL in evidence template.
- S-4 lightweight task classes remain owner-decision item, not automatic scope.

**Exit criteria:** CI runs against intended events, required checks are visible, failures retain evidence, docs/templates match actual pipeline.

## Sprint C — test reliability and SDD traceability (P1)

**Goal:** make test coverage claims and SDD completion statuses mechanically verifiable.

- Gradually raise E2E worker count after measuring race/flaky behavior.
- T-2: test checksum mechanism; define generation/update governance first.
- T-3: shared E2E helpers and async lint.
- T-4: negative fixtures/tests for SDD checker.
- T-5/S-1: AC-to-test traceability and machine-readable spec lifecycle.
- S-2/S-3: progress and test-plan templates.
- S-5: file-claim conflict/expiry check if concurrent work justifies it.

**Exit criteria:** negative cases fail for the expected reasons; claimed implemented tests exist; spec lifecycle and evidence links validate; speed gains do not compromise determinism.

## Sprint D — policy and agent context improvements (P2, gated)

**Goal:** improve maintainability of agent instructions and multi-agent operation only where justified.

- T-6 flaky summary/policy.
- S-4 change classes and lightweight workflow only after explicit owner approval.
- A-1/A-2: AGENTS entrypoint and role-based reading paths only after SSOT review.
- Git worktree only after concurrency pain is demonstrated.
- S-5 file-claims validation if not completed earlier.

**Exit criteria:** owner decisions recorded; no duplicated/competing normative source; agent routes are clear and tested; deferred items carry rationale and trigger.

## Scheduling policy

- This is a sequence of candidate sprint goals, not a dated commitment or claim that work is underway.
- Each sprint must be decomposed into small issues/PRs with dependencies and capacity before assigning dates.
- Revalidate source hints against current repository state before implementation.
- Keep Issue #13 as initiative tracker and update checkboxes/status/evidence continuously.
- Preserve Constitution K-01…K-09, SSOT, full-gate quality, runtime boundaries and honest evidence.
