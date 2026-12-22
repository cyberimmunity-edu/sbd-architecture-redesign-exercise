# Intermediate Goal: Stabilize the SDD Gate and Complete Issue #5 Preparation

**Date:** 2026-12-22  
**Target:** Z.ai implementation agent  
**Scope:** SDD checker, Issue #5 specification quality, and PR #23 only  
**Mode:** Diagnostic and corrective; no product implementation

## Context

Work on Issue #5 (DP Scenario Preservation v1) has become inefficient because successive CI runs have failed on repeated SDD checker findings involving references to existing Acceptance Criteria (ACs).

The observed loop has been:

1. Edit one phrase in the specification.
2. Run the full CI.
3. Discover another instance of the same class of checker finding.
4. Make another local wording change.
5. Repeat.

This is not an acceptable working method. The agent must identify and address the root cause, then validate the complete specification before spending another CI run.

## Objective

In one bounded iteration, eliminate the root cause of recurring SDD-gate failures, validate the complete Issue #5 specification, and leave PR #23 ready for review with a successful full CI run.

**Do not implement Issue #5 functionality as part of this goal.**

## Work package

### 1. Diagnose the SDD checker

Inspect `scripts/check_sdd.mjs` and the relevant self-tests.

Determine:

- how Requirement IDs and AC IDs are declared and extracted;
- how references to previously declared IDs are recognized;
- why references inside criterion text are being treated as duplicate declarations;
- whether the same parsing defect can affect other identifier types or specification sections;
- whether the root cause is in the checker, the specification format, or both.

Do not stop after identifying the next offending phrase in the current document.

### 2. Fix the root cause safely

Prefer a clear distinction between:

- an identifier declaration;
- a reference to an existing identifier;
- an ordinary textual mention of an identifier.

The checker must enforce uniqueness of declarations without rejecting valid references.

Add focused positive and negative self-tests that demonstrate both sides of the contract. Preserve all existing SDD protections, including required sections, metadata, uniqueness, traceability, and completeness. Do not weaken or bypass the gate to obtain a green result.

If a safe generic fix is not possible without changing the SDD format contract, stop and submit a concrete proposal with examples and impact instead of independently changing the constitution or SSOT.

### 3. Validate the entire Issue #5 specification

Review the complete file:

`.specify/specs/001-dp-scenario-preservation/spec.md`

Check:

- unique declarations and valid references for all IDs;
- consistency between acceptance criteria and the technical validation semantics;
- required SDD sections and metadata;
- consistency with the owner's accepted decisions;
- internal contradictions and unresolved product questions;
- compliance with the project constitution and SSOT registry.

Do not alter the owner's accepted product decisions without explicit approval.

### 4. Run local checks before CI

Before pushing the final changes, run:

1. the SDD checker;
2. all relevant SDD checker self-tests, including negative tests;
3. `make quick`;
4. a focused diff review for scope, accidental edits, and formatting;
5. a check that `make check` still includes E2E and performance tests.

The full `make check` must remain the required GitHub CI gate. Local `make quick` is an efficiency aid, not a substitute for full CI.

### 5. Complete PR #23

- Continue in the existing PR #23 branch; do not create a parallel PR for the same changes.
- Keep the diff limited to the checker, its tests, and necessary specification corrections.
- Preserve all previously approved semantics.
- Push only after the local checks above pass.
- Wait for the full GitHub Actions run to finish and verify its result.
- Do not merge the PR unless the repository's normal approval process explicitly authorizes it.

## Non-goals and constraints

- Do not implement Issue #5.
- Do not change the DP/DA architecture model.
- Do not change the existing semantics of `validateSequencesRows`, E-601, E-605, or import-time `matchDomain` fallback.
- Do not add lineage fields or a persisted lineage contract.
- Do not introduce a new UI or validation panel.
- Do not remove or skip CI checks.
- Do not perform unrelated refactoring.
- Do not rewrite owner-approved product decisions.

## Definition of Done

This goal is complete only when all of the following are evidenced:

1. The root cause of the repeated checker failures is identified and documented.
2. The root cause is fixed, rather than merely editing the next failing phrase.
3. Regression tests cover valid references and duplicate declarations.
4. The complete Issue #5 specification passes the SDD checker.
5. All relevant SDD checker self-tests pass.
6. `make quick` passes locally.
7. Full GitHub CI, including `make check`, passes on PR #23.
8. PR #23 contains a focused, coherent diff with no unrelated changes.
9. A concise completion report links the evidence for each item.

## Required completion report

Provide:

- Root cause.
- Changed files and rationale.
- Checker behavior changed.
- Tests added and their purpose.
- Local check results.
- Link to the successful full CI run.
- Remaining limitations and risks.
- Explicit confirmation that application functionality and owner-approved product semantics were not changed.

## Stop conditions

Stop and report rather than expanding scope if:

- the fix requires changing the constitution, SSOT contract, or approved SDD workflow;
- the specification contains a genuine product ambiguity not covered by the owner's decisions;
- the checker cannot safely distinguish declarations from references without a format migration;
- full CI exposes an unrelated failure.

Do not silently broaden this goal. Escalate the specific decision or follow-up task required.
