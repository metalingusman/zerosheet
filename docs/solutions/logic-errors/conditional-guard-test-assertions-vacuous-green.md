---
title: Conditional guards around test assertions let the suite pass vacuously
date: 2026-12-13
category: logic-errors
module: src/lib/reticleFitCheck.test.ts
problem_type: test_failure
component: testing_framework
severity: medium
symptoms:
  - "The bigShiftXl case in src/lib/reticleFitCheck.test.ts wrapped its fix-ladder assertions inside `if (bigRes.fit.status === 'full')` and `if (fix)` guards"
  - "The suite reported green, but a regression flipping the occlusion class or dropping the offered fix would silently skip every inner expectation"
  - "The scenario is deterministic and evaluates today to status 'full' with an offsetAction, so the guards always passed and the vacuity stayed invisible"
  - "The test had replaced an earlier test that asserted the same expectations unconditionally, so the diff weakened the pin while looking like it strengthened coverage"
root_cause: logic_error
resolution_type: test_fix
tags: [vacuous-green, test-assertions, conditional-guards, vitest, reticle-fit-check, proof-tests]
related_components: [development_workflow]
---

# Conditional guards around test assertions let the suite pass vacuously

## Problem

A unit test that wraps its assertions in `if` statements — even around deterministic, pure-function results — passes whenever the guard is false, so it stops pinning the behavior its name promises. This is the same "a check that cannot fail is not a check" family as `update-goldens-self-compare-vacuous-green.md` (docs/solutions/logic-errors/), but a different mechanism: there the harness compared against a file it had just written; here assertions sit behind if-branches that a future regression can make unreachable.

## Symptoms

- `src/lib/reticleFitCheck.test.ts` (bigShiftXl case, the only local pin that a fully-occluded XL Alt Ammo sheet falls to the shooting-distance fix ladder) asserted `expect(bigRes.fit.status).toBe('full')` nowhere; instead the fix-ladder expectations ran only `if (bigRes.fit.status === 'full')`, and inside that only `if (fix)`.
- A future change to the candidate search or the POA-anchored clamp that made the scenario resolve to `'partial'`, or that dropped the offered fix entirely, would skip every inner assertion and the suite would stay green while the promised behavior disappeared.

## What Didn't Work

- Trusting a green suite as evidence the pin was live. The validator pass in the code review for this branch confirmed the guard by probe, not by the suite.
- This was not the first near-miss with the shape in this repo. The December 13 planning round's doc review flagged a plan claim that would have made the whole feature a silent no-op for separated-cell Alt Ammo — any test written against that misdescribed path would have been an assertion inside a guard that is never true (same vacuity shape). And in the December 7–8 Alt Ammo clicks run, the fixture set had exactly one Pure G1 raster fixture, so a banner-content change was about to ship "zero-diff green" with effectively no visual coverage. Green is only as strong as the branch that actually executed.

## Solution

Make the assertions unconditional — assert the precondition directly, then the payload (applied on branch `feat/alt-ammo-aiming-mark-sizing`, pending its PR):

```ts
// Before — silently skipped if a regression changed the status or dropped the fix
expect(bigRes.fit.aimingMarkAction).toBeNull();
if (bigRes.fit.status === 'full') {
  const fix = bigRes.fit.offsetAction ?? bigRes.fit.combinedAction;
  if (fix) {
    expect(fix!.patch.zeroMode).toBeUndefined();
    expect(fix!.patch.altTargetDistanceYds ?? fix!.patch.layoutMode).toBeDefined();
  }
}

// After — every expectation must run or fail
expect(bigRes.fit.aimingMarkAction).toBeNull();
expect(bigRes.fit.status).toBe('full');
const bigFix = bigRes.fit.offsetAction ?? bigRes.fit.combinedAction;
expect(bigFix).not.toBeNull();
expect(bigFix!.patch.zeroMode).toBeUndefined();
expect(bigFix!.patch.altTargetDistanceYds ?? bigFix!.patch.layoutMode).toBeDefined();
```

If a fixture does not produce the state the test claims to pin, fix the fixture (tune the measured inputs) rather than skipping the assertion.

## Why This Works

The scenario is fully deterministic (pure functions, no clock or I/O), so the guarded state is a property of the code under test, not of the environment. Asserting it directly converts the pin from "if the behavior still exists, check it" into "the behavior exists, and here is its shape" — the same loud-failure principle the goldens doc applies to write-then-compare flows.

## Prevention

- **Never wrap assertions in `if`/`??` fallbacks for state the test itself claims to pin.** Assert the state (`expect(status).toBe('full')`), then assert the payload. The only legitimate branches in a test are over genuinely environment-dependent data, and even those need an explicit "this branch ran" assertion.
- **Recommended automated check (not yet in this repo, which runs no lint tool):** an ESLint setup with `vitest/no-conditional-expect` (or equivalent Biome rule) over `src/**/*.test.ts` and `fidelity/**/*.spec.ts` would flag this class mechanically at authoring time.
- **For proof tests the pipeline protects** (`proof-test:` pins in ce-work/ce-simplify), review every assertion that a diff moved *inside* a conditional as a weakening of the pin, even when the suite stays green.
- Cross-link lineage: `update-goldens-self-compare-vacuous-green.md` (self-referential goldens) and `playwright-lazy-chunk-body-and-response-teardown.md` (assertion proved the wrong thing) — three false-green mechanisms: write-then-compare, wrong-proof, skipped-branch.
