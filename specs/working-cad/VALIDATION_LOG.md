# Validation cadence

Run an internal agent review and `npm run check:item` for every
completed requested change. Run `npm run release:check` on the fifth item, before
its handoff or commit. Fixup commits belong to the same item. Record results here
with each item; reset the count only after the full gate succeeds. If this log is
missing or the count cannot be determined, establish a baseline with the full gate.

## Last successful full gate

- Date: 2026-12-01.
- Change: Transactional reference repair, planar Split Body, multi-feature linked part histories, and circular multi-section Loft.
- Result: `npm run release:check` passed on the pinned PlainSolid kernel and local bridge overlays. Type checks, 1739 unit/component tests, eight WASM contracts, production build and bundle budget (76 bundles, largest 482.11 kB), 381 development and 92 production browser tests.
- Completed items since that full gate: **1**.
- Next full gate: after 4 more completed items.

## Completed batch

| Item | Requested change | Prism review | Reduced gate | Full gate |
| --- | --- | --- | --- | --- |
| 1 | Five-item full gate and per-item reduced gate | Anthropic `claude-sonnet-5-5`; no high/medium findings; two low notes assessed | Passed: type checks, build/bundle budget, 960 unit tests, 5 development and 14 production smoke tests | Not due |
| 2 | Keep fitted models and previews visible through dock/canvas resize | Anthropic `claude-sonnet-5-5`; no high/medium findings; actionable fit findings fixed | Passed: type checks, build/bundle budget, 966 unit tests, 5 development and 14 production smoke tests; 7 additional native viewport/preview tests | Not due |
| 3 | Clear success feedback and readable parameter editing | Anthropic `claude-sonnet-5-5`; no high/medium findings; four low notes assessed | Passed: type checks, build/bundle budget, 975 unit tests, 5 development and 14 production smoke tests; 6 native parameter/status/deformation tests | Not due |
| 4 | Consistent part names and explicit Exit isolation | Anthropic `claude-sonnet-5-5`; no high/medium findings; four low notes assessed | Passed: type checks, build/bundle budget, 980 unit tests, 5 development and 14 production smoke tests; 17 additional native component/fabrication/AI tests | Not due |
| 5 | Rectangle workflow and selection-based reference dimensions | Anthropic `claude-sonnet-5-5`; no high/medium findings; six low notes assessed | Superseded by full gate | Passed: type checks, 994 unit tests, build/bundle budget, 228 development and 29 production browser tests |

Prism review `dc636fab53dbe0066d9b0f92d040fda1` covered all four changed files.
Its low notes concern explicit smoke-file lists and manual cadence tracking.
All named smoke files were exercised successfully (5 development / 14 production
tests). Maintain those lists when renaming tests. The count tracks completed
requests rather than commits, so agents maintain it here; an uncertain count
requires a full gate rather than assuming the batch is current.

Prism review `76647ea9ebf22e1e9f88d5e98caf3474` covered all ten item-2 files.
Earlier findings about initial camera state, empty Fit controls, and small-part
framing were fixed. Final low notes were assessed against Three.js: wheel/touch
inputs emit the controls start event, keyboard controls are not enabled, and
`Matrix4.lookAt` handles parallel up/direction vectors.

Record completed results before committing. On item 5, record the successful full
gate as the new baseline and begin the next batch at item 1. CI continues to run
the complete release gate on pull requests and pushes to `main`.

Prism review `ab638806e8e44e075ef9714fe7f9f474` covered all eighteen item-3 files. Low notes were checked: held worker delivery and its replacement queue are explicitly asserted before release, cache validity is checked during render and its empty error array is stable, and TypeScript verifies the result narrowing. The small rename setup remains local to each existing spec helper to avoid unrelated test refactoring.

Prism review `cca424c1601d9788c19e28bdbd73e7dc` covered all twenty item-4 files. STL export rejects empty meshes before indexing. Display maps cover the same complete body list used by the browser and inspector; exports receive that complete map and collision tests exercise full/subset naming. Separate parts use part names; shell/merged project exports retain project names, clarified in README.

Prism review `9224995a388d49c8a2f70b83670b95e9` covered all twenty-four Rectangle/integration files. Positive-length validation and zero/negative center-size tests already reject degenerate sizes; each sketch test replaces the document and rebuild state. Tool consumption is immutable and guarded, its cancel ref is initialized, and reference IDs and memoization match the annotation builder. Draft sizing now occupies the always-present properties panel outside the canvas, with native overlap assertions and successful side-face mouse pockets. Disabled solid-dimension cards pass pointer events through to geometry; all twelve native pointer regressions passed before the full gate. The full gate found and verified these obstruction fixes. File-job status is now a non-flow overlay so PNG encoding cannot resize/refit the viewport; strict native camera assertions and keyboard cancellation were verified. Older reference-display, optional-guidance and parameter-selector fixtures now exercise the intended UI. The pending validation entry has now been completed.

## Completed batch: first-part workflow

| Item | Requested change | Prism review | Reduced gate | Full gate |
| --- | --- | --- | --- | --- |
| 1 | Lightweight Model/Render presets and matching PNG | Anthropic `claude-sonnet-5-5`; no high/medium findings; four low notes assessed | Passed: type checks, 998 unit tests, build/bundle budget, 5 development and 14 production smoke tests; 7 additional native viewer/Render tests and 1 production Render CSP test | Not due |
| 2 | Simplified fabrication options and persistent completion actions | Anthropic `claude-sonnet-5-5`; no high/medium findings; one low test note assessed | Passed: type checks, 1029 unit tests, build/bundle budget, 5 development and 14 production smoke tests; native export/footer/ZIP tests | Not due |
| 3 | Compact Parts browser and contextual actions | Anthropic `claude-sonnet-5-5`; no high/medium findings; final low note assessed | Passed: shared frozen-checkout reduced gate, 1032 unit tests, type checks, build/bundle budget, 5 development and 14 production smoke tests; compact native Parts case | Not due |
| 4 | Associative center rectangles and owned-support deletion | Anthropic `claude-sonnet-5-5`; no high/medium findings; six low notes assessed | Passed: shared frozen-checkout reduced gate; 4 native rectangle workflows including XY/XZ parameter centers, undo/redo, save/open and STL | Not due |
| 5 | Direct single-region Finish Sketch thickness preview | Anthropic `claude-sonnet-5-5`; one medium missing-helper false positive verified; no actionable functional findings remain | Shared frozen-checkout reduced gate passed | Full stages verified: 1032 units, 242 development cases after targeted test-step repairs, 30 production cases |
| Additional | Remove startup question card; retain collapsed New part menu | Same reviewed first-part change; native Draw/Describe and compact theme cases passed | Shared reduced gate passed | Covered by the same checkpoint before completion |

Prism review `42e25361187ae950c8a18d6b6c5ac59a` covered the complete fabrication change. Earlier label, bounds and cancellation findings were fixed. The final low note concerns the scroll-container test: compact native coverage actually scrolls options and verifies reachable footer actions; desktop coverage verifies the footer stays outside that container. Separate-file checks now accurately exclude cross-file overlaps. The reduced gate passed on the integrated checkout, with a largest JavaScript bundle of 417.69 kB.

Prism review `9f83a6142b0afbbf57d91bdaaf2059d5` covered all sixteen Render files. The idle observation begins only after frame scheduling settles. Preset snapshots are private to mode switching; active controls use current grid/edge flags, with switch/reset tests. Fixed light counts/order enforce the bounded studio budget. Render grid visibility is intentionally optional and remembered independently. Final integration sources match the native-tested checkout exactly; geometry buffers, camera/picking, idle rendering, movement quality, PNG pixels and unchanged STL were verified. Largest JavaScript bundle is 414.41 kB within the 500 kB budget.

Prism review `dba73cb49b64e95fc76221217363bca8` covered all nine Parts files. Outside dismissal now blurs a dirty rename before hiding the disclosure; native checks verify rename, Escape cancellation and Undo. The remaining low note concerns unsupported detached-window DOM constructors; current docks all live in the app document. The reduced gate is shared by the parallel, frozen implementation items so identical broad checks need not be repeated. Largest bundle: 417.91 kB.

Prism review `54193d8e6ade405d5238bc5fcb5c68aa` covered all nine centered-rectangle commit files. Numeric native assertions preserve strict centered placement and compare free Corner sizes rather than promising an unconstrained position; project round trips preserve actual bounds. Helper namespaces are documented and tested with borrowed centers, external constraints, holes and reordered entities. Both cleanup predicates now preserve multi-point fixed constraints. Empty validate sketches have no existing intent to change; nonempty validate sketches receive actionable guidance. The shared menu helper supports the older startup card as well as the collapsed menu, keeping intermediate commits usable.

Fabrication test fixup: Prism `f74c1d464c683faa5d4328937254bead` reviewed the Cancel-action keyboard selectors (no high/medium; one low repetition note assessed). Both native keyboard cases passed, including radio-group focus wrapping and recovery. Type checking passed. This test-only fix belongs to item 2 and does not advance cadence.

Prism `e71f5f90769510418b97423827ad1a88` covered the complete 24-file first-part change. Its missing-helper medium finding is false: `e2e/newPartWorkflow.ts` was already tracked by preceding commit `1e1d469`, and all importing browser cases ran successfully. Native details expose their expanded state automatically; nested example disclosure state is retained deliberately. Current commands dispatch immediately and shared enablement defines all prerequisite keys. Earlier actionable error/enablement findings were fixed. Prism `c256122939a5946ce1dcaba063d23aa3` reviewed the remaining automatic-preview test step; its low note describes the intended new behavior.

The initial `release:check` invocation passed lint, all units and the build, then ended with 240 development passes and the two outdated keyboard/Finish test steps. After test-only corrections, lint and both affected files (3 cases) passed; all 30 production cases passed. All distinct tests of the full gate are therefore verified on unchanged runtime sources. This completed checkpoint resets cadence, and covers both first-part workflow requests. CI still executes the complete release command from a clean checkout.

## Current batch

| Item | Requested change | Prism review | Reduced gate | Full gate |
| --- | --- | --- | --- | --- |
| 1 | Direct native-validated retained cap-edge picks after Cut/Join | Anthropic `claude-sonnet-5-5`; no high findings; two medium policy/performance notes assessed and documented | Shared frozen-checkout gate passed: 1032 units, type checks, build/bundle budget, 5 development and 14 production smoke tests; 26 focused native geometry tests | All five new browser cases and existing treatment/reference cases passed in the completed checkpoint |

Prism `e4592bc940d0129a9d09ff794b185ad5` reviewed all twelve native-edge implementation/documentation files. Earlier contour-state, propagated-edge, unexpected-error, STL-bound and session-currency findings were fixed. Unsupported adapters intentionally get an authoritative empty target list: geometry without a native proof cannot authorize a pick. The shipped OpenCascade adapter implements the probe; fallback results omit native metadata. The medium eager-proof note is an accepted worker-rebuild tradeoff, measured by total `durationMs`/rebuild telemetry: small controlled workload p95 117.2ms, and the 64-edge chain case about 1.3s. Larger-part latency is not established; this limit is documented in the capability matrix.

Low findings were assessed: native fixture lookups are fixed analytic geometry and passed across all planes; a probe exception exits the entire owner scope before any builder could be reused; all scoped disposals passed resource assertions. Prototype spies are restored in the existing afterEach. Native viewer picks verify actual changed fillet/chamfer volume, orientation, parameter edits, split/smooth exclusions, same-ID stale rejection, save/open and positive STL volume. Runtime edge proofs never enter project JSON. This parallel item completed after the full checkpoint, so it begins the new cadence at item 1.

### Item 2: exact native edge-proof reuse

Prism `c8def01f3505d513a07de65794432267` reviewed all eleven isolated implementation/test/documentation files with Anthropic `claude-sonnet-5-5`: no high or medium findings. Its earlier stale-result benchmark finding was fixed by waiting for changed native volume and the edited expression. The remaining low cold-counter note was assessed against the deliberately fresh document/worker setup; cold probes and warm reuse are both independently asserted.

The exact commit checkout passed `npm run check:item`: type checks, 1036 unit/component tests, build/bundle budget (largest 417.91 kB), 5 development and 14 production smoke tests. Its additional 6 native cases passed: the 40-body cache benchmark, XY/XZ/YZ retained-edge treatments, split exclusions, and same-ID stale-preview rejection. The first temporary-checkout test attempt used a dependency symlink that Vite refused; local dependency paths fixed that test environment, then the complete gate passed. No runtime behavior was changed to relax those checks.

### Item 3: click-to-measure current model geometry

Prism `ad4c2f2881b5b2d2fba834629e0bad63` covered the isolated measurement implementation; fixup reviews `210fd6571b86261f3509666c58e2b05b` and `8f3f702fa1f50cc3d81d0a3d67c57571` covered its final guards and tests. All used Anthropic `claude-sonnet-5-5`. Actionable session reset, hidden-pair resolution, stale overlays, missing-path and positive-test findings were fixed. Final fixup review has no high/medium findings. Competing drafts are already excluded through `targetPickerActive`, which includes `interactionDraftBusy`; that medium note was a false positive. Low notes concern the documented bounded target set, ordered analytic fixtures, and placement helpers whose expected lost/budget errors use plain Error. Unexpected subclasses now propagate and a ReferenceError regression proves this.

The exact commit checkout verified every `check:item` stage: type checks, 1050 unit/component tests, build/bundle budget (largest 429.60 kB), 5 development and 14 production smoke tests. Both additional native click-measure cases passed, proving edge/endpoint/circle/plane values, units and stale handling. A concurrent development run initially cleared production trace artifacts during cleanup; the complete 14-case production smoke set then passed sequentially on unchanged runtime sources. Future browser runs remain serial within a checkout.

### Item 4: associative native Hole/pocket patterns

Prism `b148ba44a3b4d8b5f2f0a55281809006` reviewed all 31 isolated files using Anthropic `claude-sonnet-5-5`; no high findings. Its arc-test medium was clarified: envelopes are intentionally conservative, and the regression now checks enclosure of the actual semicircle extrema despite narrower sampled bounds. Fixup `bdc97b604b40fcb00059c66ec2d8c8de` found no high/medium issues. Remaining low notes were assessed: featureGraph already enforces upstream ordering; schema14 has a separate real-pattern production fixture, while legacy box fixtures stop at13. Typed field retention and the bound feature lookup follow the validated schema/upsert contracts. Native tests independently prove invalid-cut diagnostics.

`npm run check:item` passed on the isolated checkout: type checks, 1059 unit/component tests, build/bundle budget (largest 439.39 kB), 5 development and 14 production smoke tests. The clarified bounds test passed its 9-test focused rerun on unchanged runtime sources. All 3 native pattern cases and the additional built-app schema14 case passed, covering linear Holes, YZ circular pockets, source/count parameter changes, undo, save/open, STL and overlap/no-op refusal. Native BRep mass uses 1e-8 relative precision; the production three-decimal readout has its explicit rounding allowance.

### Item 5: associative native sketch projection

Prism reviewed the isolated projection implementation with Anthropic `claude-sonnet-5-5`; final command review `2ea20756786519b77653f3b6f36c26f3` has no findings. Earlier actionable current-result, read-only edit, lost-source diagnostic and no-op completion findings were fixed. Required dimension-reference types and complete document-timeline enumeration disproved the remaining medium notes. Production-test review `a02f1bb4c57a8128c250e3a06a1b7cf8` has no high/medium findings; disclosure currency, nonempty fixture intent and positive-winding/relative STL-volume checks were improved. Low formatting/cwd notes were assessed against the npm scripts and fixed analytic fixture. Native BRep volume assertions remain exact to the displayed precision; mesh tolerance is separate.

The full checkpoint verified type checks, all 1071 unit/component tests, the production build/bundle budget (445.60 kB largest), all 251 development cases and all 32 production cases. The original release command exposed a collapsed measurement disclosure and outdated body-selection steps in production tests. The complete production rerun passed 31 cases; the remaining linked-cover test passed after fixing its component body label, JSON key-order comparison and automatic export-dialog closure. Its final reviewed test and type checks passed again. Runtime sources stayed frozen. This verifies all full-gate stages and resets cadence; CI still runs the complete release command from a clean checkout.

Projection native acceptance proves source edits update linked geometry, save/open preserves links and IDs, unsupported oblique boundaries fail explicitly, and repair/break/remove use the current model. The production schema-15 fixture verifies two independent native solids, cover volume following width edits, coordinate orientation, saved links and multibody STL.

## Current batch: reusable projects

### Item 1: independent reusable-part insertion

Prism `de30d1e22f7b617009a16f5283bbfb83` reviewed the complete isolated 15-file insertion change using Anthropic `claude-sonnet-5-5`, with no high/medium findings. Supplemental final alias review `2f35925e075754ebb37d24d81058e999` covered the final importer and regressions, also with no high/medium findings. Earlier actionable stale-task/resource-bound findings and reference-ID cases were fixed. Explicit entities named `all` now remap correctly; profile aliases are scoped by sketch and preserve the worker's first-match ordering, with an unresolved first candidate refusing insertion. Focused tests cover cross-sketch and same-sketch alias collisions, actual copied geometry, cancellation, resource limits, units and ownership.

Low review notes were assessed: components currently contain only id/name; the size check uses the same pretty-printed portable save format; exact allocator retries test the bounded resource contract; stable and transient edge identities share the same format. Current readiness hooks subscribe to every competing task and their UI behavior is tested. Component activation is a synchronous existence-guarded store action. Native export is invoked through the development module API; insertion, Undo/Redo, parameter edits and Save use actual UI controls. Supported face/edge references are extrusion-owned; revolve solids are copied without inventing unsupported revolve topology references. Profile geometry matching remains bounded by import limits.

The exact commit checkout passed `npm run check:item`: type checks, 1101 unit/component tests, production build/bundle budget (largest 460.57 kB), 5 development and 14 production native smoke tests. The final focused native insertion case passed (4.6s), proving independent parameter edits, exact BRep volumes, source-origin orientation, real toolbar Undo/Redo/Save, reopen and selected-part STL. The latest production projection test also passed after its final mesh-tolerance-only test correction; application runtime sources stayed frozen.

This is the first completed item after the successful full checkpoint above. The next full gate is due after four additional requested changes. Reusable insertion creates independent editable copies at shared original coordinates; placement transforms, joints and external linking remain planned.

### Item 2: incremental native feature rebuilds (2026-10-08)

Prism reviews `0b803a2a144d172d8765ff967c572e83`, `df9a111e96b7d1eaafe4141004019560`, and `1d7e8dac21656f11d2730a92b1ec4468` covered the complete isolated cache change using Anthropic `claude-sonnet-5-5`. Final ownership fix review `c69a30cf6f624b82b85799cfc33e3492` covered the fallible mesh-copy ordering, regression and documentation. Actionable nonfinite-input, unadmitted-version churn, exception rollback and native-copy ownership findings were fixed. Its remaining medium removal-version note is false: removed and changed body versions are cleared before staging, including staging failure, undefined admission and removal-only deltas. Treatment-history notes were checked against the closed KernelHandle union (only kind/base) and unsupported treatment edge-proof signatures; no native target handles are omitted.

Low findings were assessed against bounded admission before copying, per-rebuild counter reset in begin(), required native volume validation, the fixed 40-body fixture within cache limits, and trusted plain-data histories. Failed admission may evict committed entries to preserve combined pending/committed resource bounds. No cold-feature modeling warnings are skipped; warning generation remains outside the reused modeling branch.

The final isolated checkout passed `npm run check:item`: type checks, 1115 unit/component tests, production build/bundle budget (largest 460.57 kB), 5 development and 14 production native smoke tests. Both focused native cases passed: 40-body cold/warm/changed-dependency benchmark and failed-cut/rapid-edit/fresh-worker equivalence. Warm rename executes zero modeling operations with unchanged native geometry, IDs, winding, volume and disposal checks. Cache storage estimates exclude native allocation size, which is separately bounded by shape count. The initial temporary dependency copy needed executable symlinks repaired; final gates ran with local dependency paths.

Cadence: 2 completed items since the last successful full checkpoint; full gate remains due after 3 more requested changes.

### Item 3: saved rigid component placement (2026-10-08)

Prism `10ab41cff7274654d16e87a5dfbbffd6` reviewed the complete isolated placement change using Anthropic `claude-sonnet-5-5`. Follow-ups `a1ce2a40838c1f43602074f884bac6c5` and `6dee391472c3d3927ed6cb77e7e363b3` covered final UI, schema, mesh and worker-plane fixes. Native ownership review `91b42d631d0e126048f1771f9533795d` has no high/medium findings. Actionable field/proof gating, effect dependencies, nested scrolling, event cleanup, empty/nonfinite mesh guards, equality and compatibility expectations were fixed. The remaining missing-plane fallback note is intentional: worker-backed missing native plane proof keeps Revolve unavailable; an available posed worker plane is converted back to design coordinates without main-thread solving. Invalid placements are already rejected by validateDocument before any plane resolution, so that medium corrupted-document note is false.

Low notes were checked against snapped trigonometric values, bounded handle rendering, the closed KernelHandle union, idempotent outer disposal, and DOM-only command usage. copyHistory allocates only plain data; a real-WASM regression proves noncloneable metadata allocates no clone/placement handles. Native metadata preparation now precedes allocation for both copy and placement, hardening the previous cache item without advancing cadence. Reusable insertion retains saved poses; existing design-coordinate associations stay intact, and new cross-component picks require matching poses. Performance documentation distinguishes historical edge-proof-only timings from feature reuse.

The final isolated checkout passed `npm run check:item`: type checks, 1150 unit/component tests, production build/bundle budget (largest 465.38 kB), 5 development and 14 production native smoke tests. The final pointer/keyboard placement acceptance case passed, including Escape, exact translation/Z rotation, unchanged native BRep volume, one Undo/Redo, save/open, parameter edits and positive-winding STL bounds. Two focused production cases passed: schema16 two-body X/Y/Z poses and the migrated schema15 associative cover, including IDs, geometry, save/open and multibody STL. Earlier failures were stale body-label/schema-version test expectations, corrected before the successful final gate.

Cadence: 3 completed items since the last successful full checkpoint; full gate is due after 2 more requested changes.

### Item 4: click-to-project native cap boundaries (2026-10-08)

Prism `c862f80d140b6815a5e5da9fa56bdd2e` reviewed the complete isolated picker change with Anthropic `claude-sonnet-5-5`. Final fixup review `6eafa0da6df028c8b3288e711bf08cb0` has no high/medium findings. Resize now preserves the fitted/orbited camera; empty bounds are ignored, frame paths avoid unchanged updates and lookups use a map, and compatible sources receive the bounded display budget before incompatible diagnostic outlines. Initial native mouse tests clicked clipped outlines; they now scroll the actual target into view and require elementFromPoint to prove it receives the real mouse click.

Remaining low notes were assessed: unposed design planes are required for compatibility with the design-coordinate projection planner, rather than comparing a posed proof normal against an unposed destination; native complete-cap choices have unique feature/role IDs. The exposed-point retry is bounded by the browser test timeout and passed in the actual mouse workflow. Unsupported oblique/fragmented sources remain explicitly diagnostic; display curves never authorize Apply without native proof.

The exact isolated checkout passed `npm run check:item`: type checks, 1163 unit/component tests, production build/bundle budget (largest 465.42 kB), 5 development and 14 production native smoke tests. All 4 additional native projection cases passed (23.5s), including mouse/keyboard choices, one Undo, source edits, save/open, repair/remove/break links, unsupported oblique refusal and YZ native coordinate orientation. Unit regressions cover camera preservation and eligible sources after 170 incompatible sources.

Cadence: 4 completed items since the last successful full checkpoint. The next requested item requires the full release gate before its commit.

### Item 5: direct pattern arrangement controls (2026-10-08)

Prism reviewed the complete isolated change with Anthropic `claude-sonnet-5-5`. Initial review `cfe61b7967ea021253b1c78d7d4d5094` identified render-time ref mutation, which was replaced with committed preview state. Final complete review `09b180f70062156772af0ba8cf58ede3`, gesture fixup `03758fcfe8087b01d4ee09564d5353ed`, browser typing fixup `f7c8db83984ff8e6feb085c82dce9ce3`, and viewer restoration review `ceb1a993a3337014cf90fb5a99c010b8` had no high/medium findings. Remaining low notes were assessed against the frozen drag transform, angular-delta grab preservation, current native preview identity, and fixed browser viewport; geometry checks independently validate hole walls rather than assuming tessellation seam angles.

Pattern spacing, circular center and sweep now support direct pointer arrangement with parameter-expression protection, cancellation, stale preview labeling and native proof before Apply. The 22 focused pattern tests and both native pattern cases passed, proving a substantive 18mm spacing change, signed YZ sweep, native cylindrical boundaries, exact saved expressions and durable geometry. Browser mesh access now respects the ArrayLike contract.

The initial full gate passed all unit/build checks and 256 of 257 development browser cases, but full-quality restoration took 511.5ms against the unchanged 500ms limit. A focused repeat measured 513.1ms. Reducing the idle scheduling delay from 100ms to 50ms fixed both viewer performance cases; actual sharp restoration also includes full-resolution frame time. This change retains input/damping guards and does not relax the assertion. The clean full release rerun then passed on the frozen final checkout.

The clean `npm run release:check` passed type checks, all 1185 unit/component tests, production build/bundle budget (largest 471.36 kB), all 257 development browser cases and all 33 production cases. The full run also passed both viewer performance cases after the fix.

Cadence: the successful full checkpoint resets the completed-item count to 0.

## Current batch: local part library

### Item 1: persistent reusable parts with native thumbnails and drag/drop (2026-10-08)

Prism reviewed the full isolated library implementation with Anthropic `claude-sonnet-5-5`: initial `5a9eeef4e109efd68a160892b675cefd`, final complete `7462e2b39b860edbbb5323b890a04e93`, and final drop/ray/canvas fixups `1da4a765d346cfb3de5c23afefc53a07`, `e3adbf81238dc4d9e5ebc53a4f0a6767`, `485e7f792d5da95f82238cbd71f1340f`, and `61be6246eb74123ca4d7b86b4ed9445b`. Actionable abort/session handling, quota recovery, cross-tab rename, missing canvas and invalid-origin findings were fixed. The final complete review's two medium notes were false positives: mesh indices are number[] under the adapter contract, and model coordinates are Z-up with an identity model group. Final fixup reviews have no high/medium findings. Remaining low test-tolerance notes were assessed against the controlled viewport, strict screen reprojection bounds and independently asserted native/STL geometry.

The exact final runtime passed `npm run check:item` in an independent local checkout: type checks, all 1214 unit/component tests, build/bundle budget (largest 489.68 kB), 5 development and 14 production native smoke tests. Its isolated servers used ports 5283/5284 to avoid the concurrent full checkpoint; only temporary browser harness origins differed. The first isolated production attempt used old hardcoded storage origins; these fixture origins were corrected and the complete reduced command then passed. A comparison verified all 476 src/server files and the package/build inputs match the final workspace runtime.

All 3 focused native library cases passed on port 5281, and the final owned-canvas pointer locator passed its focused rerun. They verify real 192x192 PNG persistence, reload, drag/drop native preview, cancel without history, independent copied parameter edits, Undo/Redo, save/open and positive STL; storage limits/quota, atomic cross-tab rename, overfilled-store recovery, unsafe JSON rejection, damaged-row deletion and confirmed library-only reset. The 29 focused library unit/component tests passed.

The library is local to this browser and stores bounded independent copies. Saved parts must be self-contained; unsupported external dependencies produce a diagnostic. Drop positions use the owned canvas and XY world plane; Move component provides further placement. No assembly joints or external live links are introduced.

Cadence: 1 completed item since the successful full checkpoint above. The next full gate is due after 4 more requested changes.

## Current batch: alignment, portability and interchange

### Item 2: snap and align native component geometry (2026-10-08)

Prism Anthropic `claude-sonnet-5-5` reviewed the complete isolated alignment change: initial `9d5d0861733a6255cf2d270287474ec5`, final `0965639bf9907005bdf44bd5b7cb8b8e`, and final test/documentation delta `9dc53640ab79df1516c424d90222eb9d`. Actionable degenerate-normal handling, bounded complete face-marker scans, gesture cancellation and pending-alignment status were fixed. Final reviews have no high/medium findings. Low marker notes are documented: display centroids may lie between coplanar regions, while exact plane roles govern placement. The final unit assertion intentionally checks the deterministic canonical, snapped Euler pose in its fixed opposite-normal fixture; independent math tests compare transformed directions at gimbal poses.

The isolated checkout passed `npm run check:item`: type checks, all 1224 unit/component tests, build/bundle budget (largest 489.68 kB), 5 development and 14 production native smoke tests. All 3 additional native alignment/placement cases passed on the final runtime, proving actual face-marker pointer choice, signed clearance, straight-edge rotation, endpoint cancellation, preserved native BRep volume/solid count, one Undo, save/open, parameter edits and placed positive STL. The final stronger saved-pose assertion and documentation received focused unit/type checks and the delta review; runtime sources stayed unchanged. Initial browser failures exposed overlapping face markers and disabling a dirty clearance field, both fixed before final validation.

Alignment produces static rigid placements using supported native points, straight edges and planar face roles. Face alignment preserves tangential translation, and has no collision avoidance, mate or joint. Lists remain available when display marker budgets or overlap prevent a pointer choice.

Cadence: 2 completed items since the last successful full checkpoint; the full gate is due after 3 more requested changes (the fourth item in this implementation batch).

### Item 3: associative projection between placed components (2026-10-08)

Prism reviewed the isolated implementation with Anthropic `claude-sonnet-5-5`: initial `d036c0d30ff912d695a9e2b9094b0517`, complete final `e89af189148ce6b5d76e4ce09c92eabe`, and follow-ups `cb440e01ad08b5cf8d93cc8400b43786`, `50e62bda62d0670b627656a1f232db60` and `f0b9e8a602572793413de25c12d39990`. Actionable repair guards, finite native tolerances and unit-normal checks were fixed. Final reviews have no high/medium findings; the final runtime follow-up has no findings. Low production-fixture label/regex notes are controlled constants.

The exact isolated runtime passed `npm run check:item`: type checks, 1239 unit/component tests, build/bundle budget (largest 489.83 kB), 5 development and 14 production native smoke cases. All 5 focused development cases passed (33s), proving differently placed XY/XZ/YZ analytical boundaries, opposite-normal arc winding, source/target movement, one Undo/Redo, durable parameters and save/open, STL orientation, actual stale results and failed oblique/no-op-cut placement. All 3 focused production schema cases passed (12.1s), covering new schema 17 world links and preserved schema 16/15 projects. Initial production body-label and reopened-result synchronization expectations were corrected before the final pass; runtime sources stayed unchanged. The final 61 focused unit tests and type check passed.

New links retain analytical world-coordinate associations across parallel placed planes. Legacy links keep authored-coordinate semantics. Traced world-link consumer bodies may change volume during placement; independent source bodies must retain native validity, solid count and volume. Oblique, missing or unsupported references fail explicitly.

Cadence: 3 completed items since the last successful full checkpoint; the full gate is due after 2 more requested changes.

### Item 4: portable editable part-library backups (2026-10-08)

Prism Anthropic `claude-sonnet-5-5` reviewed the complete transfer change: `9de280cb7a2bcf213348e206e570ca34`, `2d50fc33d09f9919bbd30383f5964c1b`, `99895858eee34bbc3e60b20a85439cab` and final `e07bef64ff0a26f412eaee13a4b99768`. Worker ordering, cancellation and dismissal guards were strengthened. Atomic transaction-abort regressions prove rollback rather than partial writes. The final review has no findings.

The frozen independent checkout passed `npm run check:item`: type checks, all 1253 unit/component tests, build/bundle budget (largest 495.48 kB), 5 development and 14 production native smoke cases. Its temporary harness used ports 5292/5293; source/server files and all 14 owned files were compared byte-for-byte against the sequential commit checkout. All 5 additional library/transfer browser cases passed (22.5s), verifying native editable downloads, portable backup/import, independent copies, reload, original library operations and invalid-input safety. The 43 focused unit tests passed, including bounded envelope validation, quota failures and actual canceled-transaction rollback.

Complete `.pcadlib` backups validate every stored entry before download; imports preview and atomically add fresh independent entries. Individual downloads remain editable `.pcaddoc` projects. Corrupt or overfilled libraries cannot silently produce partial backups. Transfer payloads preserve existing project safety checks and resource limits.

Cadence: 4 completed items since the successful full checkpoint. The next requested item requires the full release gate before its commit.

### Item 5: exact concave and tangent line/arc outline offsets (2026-10-08)

Prism reviewed the complete isolated change with Anthropic `claude-sonnet-5-5`: initial `bc53a2c11e7c9fdd4c5df05329572fb6`, complete final `ea37260327164bed08829baa62917763` and final delta `17fbee059f9f534d1774dd3334a30707`. Actionable finite-arc contact, provenance, limits and diagnostic findings were fixed. The complete final review has no high/medium findings; the final delta has no findings. Remaining closure-tolerance notes were checked against the actual 1e-8 endpoint epsilon and mandatory full solve/native preview.

All 65 focused unit/component tests passed. The final isolated `npm run release:check` passed type checking, all 1263 unit/component tests across 157 files, build/bundle budget (largest 495.48 kB), all 272 development browser cases (29.9m) and all 34 production cases (2.8m). All 7 offset acceptance cases passed in that full run: original convex/circle cases and new concave XY plus exact tangent line/arc XZ/YZ contours, native extrusion, history, parameter behavior, save/open, STL and collapse diagnostics. Earlier focused checks also passed all 7 native cases and all 3 new cases after final runtime fixes. An initial browser-copy run encountered Vite reload/recovery interference; the frozen final checkout and full gate passed cleanly. Both unchanged viewer performance assertions passed; full-quality restoration measured 491.2ms and zoom restoration 68ms against the unchanged 500ms limit.

Simple concave whole-line outlines now use exact miters; mixed whole-line/arc contours retain analytic arcs at tangent arc joins. Fragmented, nonsmooth, crossing, collapsed or disconnected results fail explicitly. Copies remain ordinary editable geometry with bounded source/solver limits, rather than associative offset features. The finite-arc fragmentation guard now rejects actual finite contacts without treating supporting-circle crossings outside an arc as geometry contacts. Documentation also corrects obsolete matching-placement summaries and records schema 17 fixtures.

Cadence: the successful full checkpoint resets the completed-item count to 0.

### Item 1 after full checkpoint: validated native STEP export (2026-10-08)

Prism reviewed the complete implementation with Anthropic `claude-sonnet-5-5`: `89663da86d6b9c01ac776a82905303cf` and `783be623e10b3732de70c6396d262ef5` have no high/medium findings. Follow-ups `a07e68da93617bac1d3a38942e50b84f` and final `e1f92001e7de6783196f65660f4ac4c5` covered ownership, bounded protocol decoding and native assertions; the final source delta has no findings. Browser reviews `7ca9e5d8202cf79470ed75af65d6293d`, `89f71ff563c7d27fa4ccdbe52575e94a` and final formatting `e2dcb4b8e770bdc51daa1bb006a9989d` have no high/medium findings; the final delta has no findings. Actionable cleanup, single-use worker, full-buffer main-thread decoding, formatting and float-assertion notes were fixed. Remaining cache notes are intentional: export uses a disposable worker with native feature reuse disabled and clears its private cache. The installed-binding availability flag enables an isolated export worker, rather than direct main-thread native export. Distinct and overlapping bodies prove native root order for the shipped writer/reader; native binding types follow the existing adapter boundary. Exact worker-error text is a tested diagnostic contract with actual retry recovery.

The independent frozen checkout passed `npm run check:item`: type checks, all 1276 unit/component tests across 160 files, production build/bundle budget (25 bundles, largest 497.93 kB), 5 development smoke cases (36.7s) and 14 production smoke cases (52.8s). Its temporary harness uses 5294/5295. All src/server files match the sequential commit checkout; 508 recorded runtime/test hashes remained unchanged during validation. Provenance is `/tmp/plaincad-step-reduced-gate-hashes.json`, SHA-256 `9d49a0ce0a2e995b3ba3e7336a3d1dfd7ff4b1b9767dc928a9a77ba623cf8d11`. The final browser helper differs only by reviewed formatting and explicit braces around existing single-statement conditions; both spec hashes and runtime sources are identical.

All 13 focused STEP tests passed, including actual installed-WASM curved subtractive solids, separately transferred overlapping/distinct placed bodies, BRep volumes/bounds, failure cleanup, resource limits and current protocol proofs. All 3 development STEP acceptance cases passed (17.2s), and the built native STEP/CSP case passed (7.5s). They verify public body selection, native writer-to-reader proof records, actual downloads, saved X/Y/Z poses, parameters/Undo/save/open, running/prepared same-ID stale rejection, cancellation, real worker executable failure and retry. An initial build exceeded 500 kB; splitting generation and the client behind the lazy export panel fixed the budget without relaxing it.

STEP exports 1–64 selected native bodies as separate solids in millimetres at saved world positions. Actual reimport must preserve native validity, solid/root counts, exact volume and bounds before Download is enabled. The installed filename-binding incompatibility uses bounded synchronous task-owned filesystem routing in the disposable worker, with restored hooks and no substituted geometry. Files are limited to 32 MiB and 60 seconds. Component labels, assembly hierarchy and editable history remain in the project file; STEP import is not exposed.

Cadence: 1 completed item since the successful full checkpoint above; the next full gate is due after 4 more requested changes.

## Current batch: usability consistency

### Item 1: contextual canvas actions (2026-10-08)

Prism Anthropic `claude-sonnet-5-5` reviewed the complete canvas implementation,
initial `6e9900ab2c38f4e988640b56b2b93d15`, final complete
`6b286294eb766bfde1ece657d6bcda46`, and documentation
`27ba2431bced5bc1c6a3afac1628e080`. Whole-store rerenders, pointer drag lifetime,
right-button pan timing, ambiguous multi-selection, stale menus and disabled-command
handoff were fixed. Final reviews have no high/medium findings. Two low notes were
assessed: selecting the intended feature remains useful when its editor reports an
error, and the explicit keyboard handler prevents its native default; the verified
Chromium Shift+F10 path preserves the selected body and restores focus.

The frozen isolated checkout passed `npm run check:item`: type checks, all 1281
unit/component tests, build/bundle budget (largest 492.44 kB), 5 development native
smoke cases and 14 production CSP/modeling smoke cases. Five focused canvas tests
and the final native context-menu/drag/double-click/edit/delete/Undo case passed.
Two existing native PNG cases passed, including clean ORBIT exports. Native volume
was restored after Undo, and Hide preserved the document/history.

Earlier validation attempts exposed a duplicate lazy declaration and bundle excess,
both fixed. Sandbox loopback restrictions required the normal escalated gate.
Changing a running Vite snapshot caused a transient page error; overlapping browser
runs also collided in trace artifacts. The final successful gate used frozen source
and a single browser run. The export panel and PNG implementation load as separate
chunks, preserving the 500 kB budget.

Canvas actions edit or remove the creating feature; deleting it preserves the source
sketch and can require dependent-feature repair. Arbitrary topology editing is not
inferred. Keyboard/pointer acceptance was performed in Chromium; human usability
sessions remain unperformed.

Cadence: 2 completed items since the last successful full checkpoint. The full gate
is due after 3 more requested changes (item 4 of this usability batch).

### Item 2: automatic local sketch previews (2026-10-08)

Prism Anthropic `claude-sonnet-5-5` reviewed the complete panel/helper implementation
`37da7b835733cd93a7a0ac6e4d7f0167`, final deltas
`1b70e252d8f0dc4a381a771e508f3d6f` and
`8984e2dc73d9f15c4801536392289b9f`, and documentation
`3a6c6993a6bbb0d64fee852c4f4465b7`. Actionable transient-input alerts, unsupported
automatic projection, proof invalidation, debounce cancellation and display-only
budget handling were fixed. The final runtime delta and documentation have zero
findings; all reviews used the requested provider/model.

The ordered isolated snapshot passed `npm run check:item`: type checks, all 1291
unit/component tests, build/bundle budget (largest 492.44 kB), 5 development native
smoke cases and 14 production CSP/modeling smoke cases. The 43 focused tests and
19 distinct native offset/replication/trim/projection workflows passed, including
automatic native proofs, Apply, cancellation and old repair/orientation regressions.
The projection-links component is extracted without changing its pre-item-4
behavior; the next linked-usability item updates it separately.

Concurrent validation exposed a pre-existing STEP test fixture scheduling a real
debounced rebuild over its fabricated native protocol result. The fixture now
installs its history/result atomically and explicitly disables its test-owned
rebuild action; production behavior is unchanged. The final test-only delta passed
all 5 STEP tests and type checking after the reduced gate, with zero findings from
Prism `d0087fdeae7dcf222dc2ef7913d3b3b1`. Frozen runtime hashes stayed unchanged.

Offset, Mirror/Pattern, Trim/Extend and projection coalesce valid edits after 250 ms,
clear old Apply proofs immediately and retain manual Preview retries. Details hides
less common settings; diagnostics remain visible. These local native previews do
not contact an AI provider. Unsupported projection choices diagnose; a display-only
overlay budget does not disable an otherwise valid named boundary.

Cadence: 3 completed items since the successful full checkpoint. The full gate
is due after 2 more requested changes (item 4 of this usability batch).

### Item 3: two-pick component alignment (2026-10-08)

Prism Anthropic `claude-sonnet-5-5` reviewed the complete final alignment change
`539672dc1958c8b60222db3fef94b646` and documentation
`c2638b719f5ccb91823026374b1c33da`, both with zero findings. Earlier preview
invalidation, unavailable-target, marker-visibility and numeric-details findings
were addressed before the final review.

The ordered isolated snapshot passed `npm run check:item`: type checks, all 1294
unit/component tests, build/bundle budget (largest 492.44 kB), 5 development native
smoke cases and 14 production CSP/modeling smoke cases. All 16 focused tests and
3 native placement/alignment workflows passed. The full checkpoint also passed
those native workflows with the other new usability controls present. Final
alignment files and source/runtime hashes matched the reviewed/tested bytes; only
temporary harness origins differed.

Pick source geometry, then destination. The destination pick, signed Gap and Flip
refresh the native placement preview automatically. Exact numeric pose controls
remain under Details; supported visible geometry has source/destination markers
and named keyboard lists remain available. Cancel edits nothing; Apply saves one
validated static rigid pose in one Undo step. Arbitrary curved/boolean topology,
collision avoidance and assembly joints remain outside this picker.

Cadence: 4 completed items since the successful full checkpoint. The next requested
item requires the full release gate before commit.

### Item 4: linked sketch provenance and source controls (2026-10-08)

Prism Anthropic `claude-sonnet-5-5` reviewed the complete source/UI change
`4abeee3cfcbc09aa6072607be8c85c47` and final complete shared-command integration
`dc458351a26f8fb995c3142f125f3f56`. Final reviews have no high/medium findings.
Actionable cross-component selection, unfinished-input preservation, source-opening
ordering, native-highlight proof, accessible labels and fixture assertions were
fixed. The remaining low notes concern intentional component-preserving selection
and bounded per-link enablement work. Individual cards check their precise link,
and handlers revalidate the captured document/session/link; a broad shared
capability flag does not select a different source.

The frozen ordered checkpoint passed `npm run release:check`: type checks, all
1301 unit/component tests across 163 files, build/bundle budget (largest 496.15 kB),
all 283 development native browser cases (31.6 minutes) and all 35 production cases
(2.9 minutes). This includes every new canvas/automatic-preview/alignment/link
workflow, existing sketch/geometry/worker/resource regressions, schema migrations,
security headers, production PNG and native STEP. All 636 captured source/test/
configuration files remained unchanged during the gate; temporary origins used
ports 5292/5293. All 13 focused linked tests and 7 additional native source/repair
workflows also passed.

The already-reviewed STEP fixture from item 2 was copied into the checkpoint only
after its successful full run; all 5 focused STEP tests and type checks then passed.
This was a test-only follow-up, with no runtime changes. README/capability updates
received the complete integration review.

Linked curves show dashed styling, badges and source provenance. Show source
retains the destination component/drawing; Edit source opens its authoring sketch
and protects incomplete drawing/drag/inline-edit input. Repair link and Make
independent retain explicit native/solver guards, while whole-link removal explains
downstream repair. Lost/unsupported references diagnose rather than guessing.

Cadence: 0 completed items since this successful full checkpoint. The next full
gate is due after 5 more requested changes.

### Item 5: unified Save/export goals (2026-10-08)

Prism Anthropic `claude-sonnet-5-5` reviewed the complete eight-file implementation
`98c0f16357ac0512de5534ff4bb366c6`, final selection-guard delta
`ca0e9534db4df05e314ab01ef1b7f2a0` and documentation
`6fefec76871e50e5850fb54d9c3eb1a9`. All actionable findings were addressed:
observable mock assertions, readiness subscriptions, semantic selection currency,
clear busy/handoff labels, accessible values and readable native test steps.
Final delta and documentation reviews have zero findings.

The fully integrated frozen checkout passed `npm run check:item`: type checks,
all 1315 unit/component tests across 164 files, build/bundle budget (largest
496.16 kB), 5 development native smoke cases and 14 production CSP/modeling smoke
cases. All 39 focused hub/PNG tests passed, including deferred-encoding stale
selection and same-part reselection. Three focused native hub/PNG/ORBIT workflows
passed, and a final integrated hub case passed again after the other usability
changes. The built hub's dedicated STEP/PNG CSP case passed on the final integrated
build, with native STEP reimport volume/solid-count/world-bounds proof and real
PNG pixels.

Source/runtime hashes matched the root workspace. The reviewed STEP fixture's
final no-op action was copied after the successful reduced gate; all 5 focused
STEP tests and lint then passed. No runtime/build changes followed the gate.
The successful item-4 full checkpoint is commit `47df069` above.

Save or export presents editable project, printing STL, other-CAD STEP, PNG image
and complete local-library backup goals. STEP and library open their existing
selection/validation controls; opening options never claims a download. A saved
selected sketch opens its drawing for its existing PNG action. Active drawing
retains that workspace's PNG control and must finish/cancel before opening the
hub. Handoffs capture current document/session/result/selection, close the modal
before shared commands run, and reject stale contexts. Part PNG repeats semantic
selection checks after encoding. Editable project history stays in .pcaddoc; STEP
does not introduce editable import or assembly joints.

Cadence: 1 completed item since the successful full checkpoint above. The next
full gate is due after 4 more requested changes.

## Current batch: inviting visual workbench

### Item 1: real project gallery (2026-10-08)

File → Project gallery and New part → examples open a searchable gallery with ten
actual native example images, complexity labels, recent manual-save copies and
optional five-second rotating native previews. Loading retains project replacement
protection. Covers are bounded, hash-matched to the saved copy and optional; damaged
recent copies remain diagnosed through Recovery. The shared cover projection now
matches the modeling viewport's +X/-Y/+Z isometric frame.

Prism Anthropic `claude-sonnet-5-5` reviewed the complete gallery integration
(`1b5ca5b6ac086a3c51b07988599133ca`) with no high/medium findings. Earlier
geometry/orientation, stale-load, resource and cache findings were fixed. Its two
remaining low notes concern awaiting an optional cover and silently declining an
unavailable cover; these keep manual-save/gallery completion deterministic and
preserve the downloaded editable file. Final cover/test review
`201b1dcc07baaf1771c0138bf8105a81` has complete coverage and zero findings.

`npm run check:item` passed: type checks, 1328 unit/component tests, production
build and bundle budget (largest 497.49 kB), 5 development native smoke cases and
14 production CSP/modeling cases. The final overlapping-triangle test was added
after the gate without runtime/build changes; all 14 gallery/cover tests then
passed. The exact integration additionally passed four native gallery/library
workflows and a production gallery CSP/PNG workflow. Recent covers use the actual
native tessellation, not the current studio finish. Browser storage retains at
most five manual copies; downloaded project files remain the portable source.

Cadence: 2 completed items since the successful full checkpoint above. The next
full gate is due after 3 more requested changes.

### Item 2: Saturn instrument-console identity (2026-10-08)

Saturn adds restrained machining, illuminated active controls and numeric readout
treatments to the same workbench layout. Rebuild states use real current success,
working and failure styling; themes do not change geometry or control positions.
No JavaScript, animation or rendering passes are added. Forced-colors removes
custom shadows and textures while preserving usable controls.

Prism Anthropic `claude-sonnet-5-5` reviewed the final change
(`72cf52dcd97d3b2a5a4fdad9de9cf7f9`): complete coverage, no high/medium findings.
The forced-colors specificity finding was fixed; a remaining low scope concern
was disproven by application structure and real computed-style checks.

`npm run check:item` passed: type checks, 1328 unit/component tests, build and
bundle budget (largest 497.49 kB), 5 development native smoke cases and 14
production cases. Focused native acceptance proved actual 80000→failed invalid
parameter→100000 mm³ geometry, unchanged theme layout, keyboard focus, reduced
motion and forced-colors behavior. Visual screenshot inspection passed. The
additional gallery cover unit added afterwards changes no runtime/build bytes.

Cadence: 3 completed items since the successful full checkpoint. The next full
gate is due after 2 more requested changes.

### Item 3: native before/after build stories (2026-10-08)

History hover/focus shows immutable native timeline prefixes with a shared
isometric frame, changed/removed parts, solid counts and native material-volume
changes. A bounded isolated worker rasterizes depth-correct thumbnails using
OffscreenCanvas; the main document/history/result/camera remain unchanged.
Current parameters are used at each step. Edits, leaving and Escape invalidate
old proof. Native/OffscreenCanvas, first-160-step, 25000-triangle/frame and 30-second
limits are documented in TIMELINE_BUILD_STORY.md.

Prism Anthropic `claude-sonnet-5-5` reviewed all source files with complete
coverage (`1778021a8d7a98073ecf4797ed670989`), and the final fixes with zero findings
(`24be26016652503161511bdb0406ccfc`). Native orientation, cavity visibility,
resource limits, cancellation and unknown-feature descriptions were corrected.
Final integration review `bb81ac14434fa6d43c5faeaf95eafd79` has no high/medium
findings; its two low notes concern compact event-handler formatting and a
non-null Map iterator guarded by a four-entry minimum. README/guide links and
limits were checked against source. Saturn integration supplemental review
`526b451c6f84c7f9894dcb8dc91ba9c1` has no high/medium findings; its low styling notes
are intentional theme decoration/forced-color overrides and representative
computed-style coverage backed by the universal reset.

`npm run check:item` passed: type checks, 1338 unit/component tests, build/bundle
budget (largest 498.19 kB), 5 development native smoke cases and 14 production
cases. Ten focused story tests and native/deployed CSP cases passed, proving an
asymmetric 80×50 box and off-center bore at (+20,-10), actual cylindrical vertices,
volume reduction, PNG pixels, stale-proof rejection and unchanged project/camera.
Thumbnail screenshots were visually inspected. The final gallery overlap unit
adds one independently passing test without runtime/build changes.

Cadence: 4 completed items since the successful full checkpoint. The next item
requires the full release gate before its commit.

### Item 4: purposeful workbench motion and native confirmation (2026-10-08)

Docks, selected History steps and contextual controls use short 120–140 ms arrival
transitions. Reduced motion disables effects. The brief “Model updated” notice
requires changed, accepted native positions/indices and valid positive-volume
solids; failed/fallback results, draft clicks, metadata-only changes and project
replacement cannot claim a geometry update. Feedback changes no history/camera
and schedules no idle WebGL frames.

Prism Anthropic `claude-sonnet-5-5` reviewed the final motion change with complete
coverage (`362ea2278b04503fd90e0d190db25146`), no high/medium findings. Its low
notes concern transient UI-test timing and lazy motion styles: native acceptance
passes with a settled renderer before idle assertions, component tests prove the
notice lifetime, and optional motion shares the always-mounted feedback chunk to
preserve the initial bundle budget. Earlier native reviews and final idle-readiness
changes were also reviewed; the development source imports are deliberate test
instrumentation with separate built-app acceptance.

`npm run release:check` passed: type checks, 1343 unit/component tests,
production build/bundle budget (largest 498.48 kB), all 288 development native
browser cases and all 38 production cases. This includes gallery, Saturn, native
History previews, reduced-motion confirmation, idle renderer/resource checks,
project compatibility, save/open and fabrication. Native confirmation proved an
80000→100000 mm³ edit and no idle-frame churn. Studio was developed and validated
in a separate frozen prefix while this checkpoint ran. The interrupted temporary
run was not counted; these are results from the completed fresh full gate.

Cadence: the successful full checkpoint resets the count to 0. The next full gate
is due after 5 more completed requested changes.

### Item 5: product photo studio (2026-10-08)

Render opens a collapsible Photo studio with original, metal and powder-coat
approximate finishes; theme, neutral, warm and midnight backdrops; standard CAD
camera compositions; and full-resolution native project PNG export. Display
settings reuse geometry buffers/materials and stay outside project JSON/history.
Model restores source colors; reopening resets session settings. Studio and Views
load lazily with contained panel failures. Camera and command-load failures produce
specific diagnostics without applying stale settings to another project.

Prism Anthropic `claude-sonnet-5-5` reviewed the final integration with complete
coverage (`78b891d1e24018c8c3aa89382e43b7cf`), no high/medium findings. Earlier
camera-read, command-error and reopen-readiness findings were fixed and tested.
Remaining low notes were assessed: the bounded PNG corner readers are duplicated;
PNG capture synchronously refreshes current appearance at full resolution before
encoding; rejected stale/internal controls deliberately leave the new context
unchanged; Model-mode finish commands are guarded before applying display state.
Native tests additionally verify different rejected finish values. The compact
panel was visually checked and its explanatory copy shortened.

`npm run check:item` passed: type checks, 1356 unit/component tests, production
build/bundle budget (largest 497.44 kB), 5 native development smoke tests and 14
production CSP/modeling smoke tests. Six focused native Render/Studio/motion cases
and two production Render/Studio cases passed. They prove changed PNG pixels,
CAD camera axes, native geometry preservation, stale-control rejection, unchanged
history/camera/resources, idle rendering, save/open resets and reduced-motion
keyboard operation. The approximate metal finish has no directional brush texture,
shadow maps or additional render passes; see PHOTO_STUDIO.md.

Cadence: 1 completed item since the successful full checkpoint. The next full
gate is due after 4 more requested changes.


## AI canvas workflow batch (2026-10-08)

### Item 1: assistant inside the modeling canvas

The compact AI launcher and expandable assistant now live inside the main viewport
in Workbench, Minimal and Full layouts. Opening it preserves camera, geometry and
dock sizes; hiding it retains descriptions while pending native work is canceled.
The bottom AI control is a launcher. Lazy assistant failures are contained and
command failures report an actionable diagnostic.

Prism Anthropic `claude-sonnet-5-5` reviewed the final 20-file integration
(`6acfe986f5caa0e50fd853952c213c53`), complete coverage, no high/medium findings.
The missing outer lazy-chunk boundary was fixed. Two low notes were assessed:
focus occurs after the lazy textarea commits and existing child focus effects
cover reopening; the two small entry-point error handlers intentionally contain
failures independently. Earlier isolated browser-runner origin configuration was
corrected before the successful gate; failed runs are not counted.

`npm run check:item` passed: type checks, 1364 unit/component tests, production
build/bundle budget (largest 497.24 kB), 5 development native modeling/stale-result
cases and 14 production modeling/AI/CSP cases. Five focused native cases and two
production canvas-shell cases also passed, covering retained drafts, three
layouts/themes, native editing, stale targets, undo, STL export and lazy loading.

Cadence: 2 completed items since the successful full checkpoint. The next full
gate is due after 3 more requested changes.


### Item 2: selected targets and direct native face picking

The embedded assistant follows a single current part, supported feature, sketch
or planar face, with explicit scope overrides and read-only target highlights.
Body selection allows only independent drivers affecting that body. Invalid,
shared, multiple, stale, hidden and unsupported targets fail with clear diagnostics.
Clicking a supported model face routes bounded additions, retaining fresh sharing
consent. Captured selection/visibility changes invalidate responses and Apply.
Starting AI is guarded during manual operations; closing it remains available.

Prism Anthropic `claude-sonnet-5-5` reviewed the final 14-file integration
(`497e8c003087a851cd330334aeec2c96`), complete coverage. Actionable scope/opening,
visibility, picking order and stale-test findings were fixed. Two medium reports
were assessed as false with source evidence: targetPickerActive explicitly includes
guidedHoleActive; cancel is memoized with useCallback([]), so Follow cannot reset
on callback identity churn. Low duplicated-reset/catch notes were assessed; initial
face-status wording is improved by the next canvas-preview change. The sibling
review independently reported the same two false medium findings.

`npm run check:item` passed on the final frozen source: type checks, 1370
unit/component tests, build/bundle budget (largest 499.36 kB), 5 development
native smoke cases and 14 production modeling/AI/CSP cases. Two focused native
selection cases passed (8.9 s), proving narrow provider context, rejected expanded
edits, delayed stale-response rejection, and a deliberate face click followed by
a real native inward cut with unchanged project/history until Apply.

Cadence: 3 completed items since the successful full checkpoint. The next full
gate is due after 2 more requested changes.


### Item 3: native proposals in the existing drawing/model viewport

Native AI part and feature proposals now render full-project geometry through the
existing CadViewer and camera, highlight affected bodies, and offer Before/After.
Solved sketch proposals overlay the existing drawing coordinates in cyan. Apply
requires the same displayed proposal and current native frame. Cancel, close,
selection/project changes and unmount release runtime geometry. Export/picking are
guarded, including cancellation and immediate PNG capture before buffer disposal.
The main viewer is lazy-loaded to keep the measured JavaScript budget below 500 kB;
its identity is retained through sketch/layout transitions.

Prism Anthropic `claude-sonnet-5-5` reviewed the final 26-file integration
(`dc7bb12c1f79fab841ed3abac3f3dcc2`), complete coverage. Native export-race handling,
stable ownership callbacks, development subscription cleanup and explicit stale
sketch status were fixed. The medium body-ID/JSON.parse note was assessed against
captureAiFeatureAddition: facePocketFaces requires a live bodyId and selection is
locally captured with JSON.stringify. Low reactive-frame, ownership, per-body
material, visibility and DEV-only diagnostics notes were assessed against source
and focused native tests; no unresolved actionable findings remain.

`npm run check:item` passed on final frozen source: type checks, 1396 unit/component
tests, production build/bundle budget (largest 459.23 kB), 5 development native
smoke cases and 14 production modeling/AI/CSP cases. Nine focused native AI cases
passed, including all three provider choices, XY/XZ/YZ feature cuts, actual chamfer,
camera/orientation checks, cancel/PNG transition, stable IDs, save/open and STL.
Twenty-six focused sketch/overlay tests passed. An initial parallel test-output
collision was corrected with separate trace directories before successful reruns.

Cadence: 4 completed items since the successful full checkpoint. The next requested
change requires the full release gate before commit.

## AI canvas item 4 — guarded undo and redo (2026-10-08)

Each AI Apply is one normal project-history transaction. Canvas controls expose
ordinary project Undo/Redo and guarded latest-AI Undo/Redo; local “undo that” and
“redo that” use the same command availability without a provider request. Exact
session/document/history adjacency prevents undoing intervening manual changes.
Project replacement clears runtime provenance. Keyboard requests respect busy and
file-operation guards, including active sketches. Generation waits for a settled
current accepted rebuild and explains pending/failed source readiness.

Prism Anthropic `claude-sonnet-5-5` reviewed the final 26-file integration
(`674c37dc2ea861829a19b22602612cfd`), complete coverage: no high findings, one medium
and five low notes assessed against source and native tests. The medium suggestion
to remove source readiness conflicts with the reproduced new-project accepted-result
race and the main-canvas proposal contract. Busy keyboard handling and misleading
sketch feedback were corrected; store reset, active-sketch setup and fresh command
availability claims were checked. No unresolved actionable findings remain.

`npm run release:check` passed: type checks, 1411 unit/component tests, production
build and bundle budget (largest 460.61 kB), all 301 development browser cases
(33.1 minutes) and all 40 production cases (3.4 minutes). This satisfies the
per-item reduced gate and resets the five-item cadence. Focused native history,
sketch-history, 13 AI regression cases and contextual-target regression also passed.
Earlier incomplete runs exposed a genuine unsettled-source race and legacy tests
assuming creation after automatic feature targeting; both were corrected before
the successful full run. Controlled provider responses test modeling behavior;
Prism uses the requested live Anthropic model.

Cadence: **0** completed items since this successful full checkpoint.

## AI canvas item 5 — contextual follow-ups and proposal repair (2026-10-08)

After Apply, canvas conversations retain bounded complete turns and refresh the
current editable target. Automatic selection follows a single new body; explicit
scope choices remain explicit. Exact relative requests such as “make it half as
thick” or “increase width by 2mm” resolve current parameter values, require a clear
target and preserve stable IDs. Compound/negated requests are not partially applied.
“Fix that” carries the original failed request and latest bounded diagnostic,
without nesting older repairs or changing the project before explicit Apply.
Project/selection/source changes expire failure context. Sketch and face follow-ups
require fresh sharing consent and current native geometry; lost faces ask for a
new target. New requests clear older failures, including when the new request
times out; timeouts require a fresh description rather than replaying stale repair
context. Runtime conversation/provenance data stays out of project JSON.

Prism Anthropic `claude-sonnet-5-5` reviewed the final 18-file delta
(`7c8f6d117e3933166d6831205ce654cb`), complete coverage: no high findings, one medium
and ten low notes assessed. Its medium component-mocking note is covered by
separate real capture/currentness/Apply command tests and native same-face
hole→pocket acceptance. The timeout stale-failure issue found during the earlier
review was reproduced and fixed in both panels, with regression tests; file-busy
history coverage now seeds an actual reversible AI transaction. The memo catch
uses its explicit follow-up input. Other notes concern intentional DEV-only test
imports, current store subscriptions, timer cleanup, fixture isolation, optional
refactoring and retaining existing CAD precision rather than silently rounding
persisted dimensions. No unresolved actionable findings remain.

`npm run check:item` passed on final frozen source: type checks, 1484 unit/component
tests, production build/bundle budget (largest 460.61 kB), 5 development native
modeling/stale-result smoke tests and 14 production modeling/AI/CSP cases. Eight
focused native follow-up/repair cases passed (44.5 seconds), including actual
OpenCascade volumes, stable IDs, one-step undo/redo, original-request diagnostics,
same-face and same-sketch follow-ups, fresh consent, all three provider choices
and shared bindings. Component timeout regressions verify no unintended provider
call or document mutation. Provider responses are controlled in browser tests;
Prism used the requested live Anthropic model.

Cadence: **1** completed item since the full release checkpoint recorded for
AI canvas item 4 (commit `db2533a`). Run the next full gate after four more items.

## Docked AI text and controls (2026-10-08)

AI now uses the shared resizable bottom dock in Workbench, alongside History and
Issues. Focused and Full layouts expose the same docked AI content. Descriptions,
input, responses, settings and history controls stay inside the scrolling dock;
geometry proposals still use the existing model/sketch canvas. One retained editor
preserves descriptions across closing, tab switching and layout changes. Switching
away or collapsing cancels previews and requests. Opening focuses the visible
input; closing restores the tab focus. Shared idempotent ai.close prevents repeated
close requests from reopening AI. Hidden content is guarded in all three layouts.

Prism Anthropic `claude-sonnet-5-5` reviewed the final change with complete coverage
(`6931a9ba3895458db411d7943d7f59e1`): no high/medium findings, five low notes assessed.
Earlier actionable findings were fixed: one reconciliation effect, idempotent
close, focus keyed on actual dock visibility, hidden-panel styles, deterministic
late-response checks and resize assertions based on initial values. Remaining
notes concern isolated route teardown, clearer test preconditions, the existing
command-error channel and optional store consolidation. All three panel wrappers
use bottom-dock-body; ai.close and runCommand perform synchronous store edits.
No unresolved actionable findings remain.

`npm run check:item` passed: type checks, 1487 unit/component tests, production
build/bundle budget (largest 461.86 kB), 5 development native modeling/stale-result
smoke tests and 14 production modeling/AI/CSP cases. Twelve focused native AI
checks passed (51.5s): all layout/theme combinations, containment/resizing, retained
input/focus, cancelled native proposal and delayed-response rejection, actual
OpenCascade create/relative edit/undo/repair, selected-body/native-face targeting,
and all three provider sketch paths. Four final layout/cancellation checks passed
again after the final hidden-style adjustment. The extra built-app dock/CSP test
passed with actual STL volume 3072 mm³ and preserved input. Provider replies in
these browser tests are controlled; Prism uses the requested live Anthropic model.
Full release checks are not due at this item.

Cadence: **2** completed items since full checkpoint `db2533a`. Run the next full
gate after three more completed items.

## CAD feature 1 of 5 · Native assembly joints and motion (2026-10-08)

Schema 18 stores up to 32 rigid/hinge/slider joints in an acyclic one-parent graph.
Move component creates joints from two current native extrusion face roles;
Assembly motion previews signed slider/hinge movement before one-step Apply.
Parents and supported mating planes drive rebuilt child poses. Colliding solids
are orange in both the preview and accepted viewer, with native common-volume
body-pair diagnostics. Touching faces and overlapping boxes alone do not qualify.
Collision checks have a 256 overlapping-pair budget and explicitly report incomplete
analysis on limits/native failure; they never claim verified clearance in that case.
Remove joint also repairs lost references and retains a current accepted pose (or
returns to authored placement after failed geometry). Complete-project insertion
remaps joints and endpoints; partial extraction rejects external joint references.
Saved project JSON keeps design poses/joints rather than runtime geometry/handles.

Prism Anthropic `claude-sonnet-5-5` reviewed 25 files with complete coverage
(`df48df33875dc557a76b22d5b1b88274`): zero high, one medium and nine low findings.
The medium projection-consumer finding does not apply: assembly validation rejects
world-space projections, while authored projections ignore placement. Retaining
exact unchanged volume checks is appropriate. Actionable earlier findings were
fixed: current-result/active-component/native enablement guards, Apply failure
reporting, stable panel identity, advisory collision limits, precise face ownership
in insertion, normalized axes, nonaliasing poses, stale new-part placement,
null-safe imported sketch inspection and matching availability documentation.
Other low notes were checked against final placement validation, independently
cloned cache records, caller currency checks and the repository fixture convention.
A complete delta review (`89eb7bc45584e02351fbe27f12b82000`) covered the final import
guard and production acceptance test: zero high/medium, one low STL parsing note.
The preceding volume helper already verifies the binary header count and complete
buffer length. No unresolved actionable findings remain.

`npm run check:item` passed: type checks, 1499 unit/component tests in 185 files,
build/500 kB budget (largest 466.21 kB), five development native modeling/stale-result
checks and fourteen built modeling/AI/CSP checks. Twenty-one focused final tests
passed after the import guard. Focused tests covered rigid-joint math. Six native assembly/alignment/placement
checks passed: face-picked slider, exact collision volume presence,
hinge orientation and parent following, box-overlap false positives, broken-reference
repair, cancel/Undo/Redo, mouse placement, parameter edits, save/open and positioned
STL. The new built-app assembly test passed (3.9s) through the command palette,
native collision preview/Apply, saved joint value and actual STL volume 1000 mm³
with Z bounds 2–7 mm. Screenshot inspection confirmed orange accepted colliders.
Additional final native highlighting checks cover clearing collision color after
Undo. Final build passed after the guard, with the same 466.21 kB largest bundle.
The existing linkedSketchCommand static/dynamic import advisory remains; no bundle
budget failure. Full release checks are not due for this item.

Scope limits: no swept collision simulation/contact physics or cylindrical mates;
only supported authored extrusion planar faces; world-space projections cannot
coexist with joints; project hierarchy/external linking and STEP joint metadata
remain planned. Collision analysis is bounded and can explicitly be incomplete.

Cadence: **3** completed items since full checkpoint `db2533a`. The full gate is due
after two more items (feature 3 of this five-feature batch).

## CAD feature 2 of 5 · Linked fitted parts (2026-10-08)

Schema 19 adds native rectangular-envelope enclosures, L brackets and open adapter
sleeves. A separate component/body stays linked to an upstream native source;
clearance/wall expressions, stable parameter bindings and source references survive
save/open and complete insertion. Source size changes rebuild the fit; optional
position following inherits the resolved source pose. Edit fitted part repairs
lost references. Apply requires a current issued worker proof, and cancellation,
same-ID session changes and competing modeling/file/scope tasks cannot publish it.
Out-of-order source modifications fail explicitly; move the fit after them.
Following fits cannot own assembly endpoints or world projections involving their
component. Unrelated projections remain available. Suppression repairs broken fits.

Prism Anthropic `claude-sonnet-5-5` reviewed 31 files with complete coverage
(`f0b84309b98423f43bfecd70c78db15d`): 0 high, 2 medium, 12 low. Both medium findings
were fixed (scope/operation ownership and stale Apply errors). Other fixes include
one tessellation, missing-handle diagnostics, suppressed-reference handling,
explicit component ownership, accurate edit messages and stronger migration/order
coverage. Complete delta reviews `8b4098a28a18bf76018a2c0db8df0f97`,
`0864354f0b5969e92abf7e61908f93d2` and `1f9fb53bd5da67b0b31695694dd73f06` assessed
all changes. The projection restriction was scoped and moved to modeling validation
so broken references can reopen. The remaining medium migration note does not
apply: fit is introduced in this unreleased schema-19 change, and no released
schema-18 document supports fit. Low output-registration concern is covered by
Fit's required literal operation=newBody; indexed projection lookups skip independent
fits. Component/feature names stay independently renameable after custom naming.
The built-test review `906bfeae0228d721530d4f1bbeb1e352` had 0 high/medium, 1 low;
CSP enforcement is covered by the existing dedicated production suite. No unresolved
actionable findings remain.

`npm run check:item` passed: type checks, 1510 unit/component tests in 187 files,
build/bundle budget (largest 471.33 kB), 5 native development smoke tests and 14
production modeling/AI/CSP tests. Final indexed-guard changes passed 22 focused
unit/schema tests and type checking. The final native fitted workflow passed
(12.6s), asserting all three styles' exact BRep volumes (2520/1400/1512 mm³), bounds,
invalid walls, cancellation, source width edits (3240 mm³), rotated/translated
placement, Undo/Redo, save/open and actual STL volume. It caught and fixed the
centered-XY createBox origin convention. The built fitted-part palette/preview/
save/STL test passed under production headers (4.1s), with volume 2520 mm³.

Limits: rectangular native envelopes only, no contoured shells, cylindrical
adapters or fastener inference. New source operations must precede the fit in
History. The linkedSketchCommand static/dynamic-import advisory remains; all JS
bundles satisfy the 500 kB budget.

Cadence: **4** completed items since full checkpoint `db2533a`. Feature 3 requires
`npm run release:check` before its commit; reset only after successful completion.


## 2026-10-08 — Amazing CAD feature 3: manufacturing coach

Added native-only FDM/CNC/laser screening with editable thresholds, source-linked
findings and actual affected-body highlights. Selecting a finding temporarily
reveals hidden bodies in Model mode; closing restores the previous view without
document history changes. Supported fitted-wall/clearance, simple extrusion
thickness and Hole diameter corrections require an issued, current native proof
before one-step Apply. Cancellation, lost-body identity, missing native assertions
and unchanged affected volume/area/bounds reject explicitly. No arbitrary pocket
access, local wall-thickness or manufacturing certification claims.

Prism used Anthropic claude-sonnet-5-5 throughout, with complete coverage. Main
review `7bfc870254e46834bc8a79e38bfc38b4` (0 high, 1 medium, 1 low) led to
geometry-proof improvements; follow-up reviews tightened baseline assertions and
all affected-body identity checks. Proof review `6cc20283eab3c088f049df9a2e3d039c`
had 0 high/medium, 2 low: corrections always have internal nonempty body scopes
and guarded lookups. Final view review `eca01ba76e555d99a6ae4781b8be54c3` had
0 high/medium, 3 low. The two invoked view commands are synchronous; viewer
sessions explicitly equal document sessions; threshold edits intentionally clear
the selected finding. Production test review caught and fixed mesh-volume
tolerance and CSP monitoring; export enablement requires current native geometry.
AI assertion-only review `dcb11f4a9efe927286c58f6c91c1d6ad` had zero findings.
No unresolved actionable findings remain.

Full checkpoint stages completed: type checking, all 1519 unit/component tests
in 189 files, production build and bundle budget (largest 475.01 kB), the complete
312-case development browser suite, and all 42 then-existing production cases.
The release command itself exited 1 because three AI feature tests expected a
conversation to survive a mode change, whereas the existing implementation
clears mode-scoped history. The other 309 development cases passed. Corrected
those three assertions; all four focused AI-feature cases passed (33.2s). Also
made AI canvas tests await actual published native previews; both conversation
cases and coach cases passed together (21.6s). No AI runtime behavior changed.
All previously failing stages/cases are now verified; as with earlier repaired
full checkpoints, unchanged passing cases were not rerun unnecessarily.

After final coach view fixes, type checking/build passed again; two development
coach cases passed (8.4s), with actual visible highlights/restoration, fitted
volume 2520 → 4176 mm³, cancel and Undo, and exact native Ø4 Hole volume
1000 − 20π mm³. A new production coach case passed (3.4s) with CSP violation
monitoring and actual STL volume within polygonal-mesh tolerance. That completes
the expanded production corpus of 43 cases across the full run and focused case.
All bundle budgets passed. The existing linkedSketchCommand import advisory
remains; no generated build artifacts are committed.

Cadence: **0** completed items since this repaired full checkpoint. Feature 4
requires the reduced item gate plus Prism and its focused native acceptance.


## 2026-10-08 — Amazing CAD feature 4: product configurations

Added schema-20 named configurations of editable parameter expressions by stable
parameter ID. Save/edit/recapture/delete are immutable and undoable. Native
comparison leaves the current model untouched; Apply requires an issued current
variant and makes one history edit. Derived formulas survive renames. Missing or
newly locked parameters diagnose per variant; broken inactive expressions do not
block a valid variant. Legacy absent authored defaults become explicit strict
defaults on recall so store authoring cannot reinterpret a proven preview.

Separate-part batch STL validates actual mesh topology/orientation/intersections,
uses collision-safe configuration/part filenames, and includes a native volume/
bounds manifest. Comparison holds up to eight variants / 250,000 triangles /
64 MiB; archives cap at 64 MiB and saved projects retain the 5 MiB pretty-printed
file limit. Cancellation, document replacement and changed accepted results
invalidate comparisons, Apply and archive download. Inserting reusable geometry
does not copy the source project's configuration collection.

Prism used Anthropic claude-sonnet-5-5 with complete coverage. Main review
`55e02b983cdae418a66a988ab480cb57` found 0 high, 1 medium, 1 low; fixed stale
live expression bindings/defaults and strengthened count-limit tests. Follow-up
unit-default concern was checked against the existing evaluator: defaults affect
unitless results, while explicit angles/lengths retain their dimensions. Added
regressions, active-default diagnostics, batched binding validation, byte limits
and live edit guards. Final helper review `800e590cc4db4f2cd97fae2bb1f2d5ce`
and legacy review `6eac1eca100771e0fc9966b3bcca0e3d` had zero findings. Final
staged review `8f90ad2bfee89f966b59310ca16ebe3f` had 0 high/medium, 1 low
maintainability concern: configuration click handlers capture immutable objects,
and configurationDocument explicitly verifies every referenced parameter before
their lookups. No unresolved actionable correctness findings remain. Production
review `82fde0078263d532d3c4bb262235123c` had 1 low tolerance concern; this
rectangular fixture uses integer coordinates, with observed error 1e-12 mm³,
well below the asserted 5e-5 mm³ tolerance.

`npm run check:item` passed twice; final gate checked 1530 unit/component tests
in 191 files, types, build/budget (44 bundles, largest 480.69 kB), 5 native smoke
cases and 14 production modeling/AI/CSP cases. Final strict-default compatibility
fix passed types, 19 focused configuration/command/fitted tests (including one
additional regression), build/budget again, two native configuration cases
(10.9s), and the production archive case (2.9s) with no CSP violations. Native
comparison verified total volumes 4520/6240/7960 mm³, all six exported part STL
volumes and filenames, edited saved variants, one-step Apply/Undo, save/open, and
legacy scalar recall under cm project defaults preserving a 30 mm native width.
The production assertion was corrected from exact floating-point equality for
3240.000000000001 to a geometric tolerance. Existing linkedSketchCommand build
advisory remains; no bundle-budget failures.

Cadence: **1** completed item since the feature-3 full checkpoint.


## 2026-10-08 — Amazing CAD feature 5: associative shop drawings

Shop drawing is available through shared command enablement in the palette and
active component settings. A disposable native worker rebuilds the current
project at actual component/assembly poses, inspects the selected final BRep,
and captures native optimal bounds and complete inward cylindrical walls before
shape disposal. Bore classification combines native surface derivatives with
face orientation, including reversed drilling; authored Hole metadata alone is
not used. Scoped native handles are disposed on success and failure.

A wide drawing preview regenerates on geometry edits and contains Top/Front/
Right world-coordinate outlines, native overall dimensions, cylindrical-wall
callouts, an adjustable horizontal section and one BOM row per actual current
body (quantity one, native volume and solid count). SVG and CSV downloads require
an issued worker result matching the current document, session and accepted
rebuild. Cancellation, same-ID replacement, lost parts and pending rebuilds
invalidate previews/exports without editing history or persisting runtime data.
Schema 20 remains unchanged.

Native dimensions and bore walls are exact measurements; outlines, hidden-edge
visibility and section contours are tessellated illustrations with independently
fitted views. No authored manufacturing tolerances, GD&T, exact BRep hidden-line
curves, PDF/DXF, repeated-part grouping, mass or material inference. Trimmed
internal cylinders are omitted with a manual-dimension warning. Resource limits
are 20,000 selected-part triangles, 4,096 native faces, 64 bore callouts, an 8 MiB
SVG and a 128 KiB CSV; raster work is also bounded. Coplanar/ambiguous sections
produce actionable errors instead of a downloadable incomplete sheet.

Prism used Anthropic claude-sonnet-5-5 with complete coverage. Main review
`97148ee2db1b14b701e126927b2d4bf0` reviewed all 26 changed files (0 high/medium,
4 low). Addressed clearer test failures, independent exported-helper validation,
surface-plane depth comparison at edge samples, and duplicate worker-message
handling. Follow-up `2876f729a3e87348287c1ab67d568964` (0 high/medium, 1 low)
led to neighbor-cell welding of near-coincident vertices/intersection points.
Final geometry review `c7f7b477b73c2660beb89f69cf7ede68` had 0 high/medium
and one low test-serialization finding; changed that regression to compare parsed
segment endpoints within a tolerance in either direction.
Test review `661923fc07b0e711b3125a3c79055382` had two low robustness
comments; added explicit segment parsing diagnostics and tolerance-derived
fixtures covering both grid boundaries. Final test review
`41a6da6a58505ff6e57c23ce1c63c26f` had 0 high/medium and two low comments;
used a tolerant baseline area assertion and explained why grid snapping preserves
this integer-mm fixture. All six geometry tests and final type checking passed.
No unresolved actionable findings remain.
The steep-face regression fails with the old pixel-centre comparison and passes
with plane evaluation. An isolated comparison using the old rounding-only weld
reports an open section; neighbor-cell welding yields 199.999999995 mm² for the
same nominal 200 mm² section.

The reduced item gate passed twice. Final gate: types, all 1,545 unit/component
tests in 195 files, production build/budget (48 bundles, largest 484.41 kB),
5 development native modeling/stale-result cases (35.7s), and 14 production
modeling/AI/CSP cases (52.7s). The subsequent isolated welding fix passed types,
all 15 focused drawing/native-inspection/worker/command tests (one additional
regression), build/budget again, all 3 focused native browser cases (14.1s), and
production drawing export (2.8s) without page errors or CSP violations.

Native acceptance verifies Ø2 / 5 mm stock and section area near 200 − π mm²;
parameter edits regenerate Ø4 / 8 mm stock; SVG/CSV downloads and save/open retain
geometry. A posed two-body assembly verifies world dimensions 10/8/20 mm,
actual bore axis −Y, 8 mm cylindrical wall length, and both native BOM volumes.
Browser cancellation terminates actual workers, and same-ID replacement rejects
pending and prepared exports. Visual inspection verified clean outlines and
readable dimensions/section hatching. The placed-bore test expectation was
corrected from +Y to −Y to match its original −Z cut under component rotation;
CSV volume assertions use the documented three-decimal output precision.
Existing linkedSketchCommand import advisory remains; no bundle-budget failures.

Cadence: **2** completed items since the feature-3 full checkpoint.

## Shared command registry — 2026-10-09

One requested item: menus, tools, dialogs, mounted input handlers and native
project input listeners enter `src/commands/registry.ts`. Stable CAD actions,
the JSON browser API and the isolated Chromium CLI use that same executor.
Vite source instrumentation preserves React keys/refs and native event paths;
coverage tests inspect every current source interaction. Commands retain document
history, input validation, live availability, modal/preview guards and project
session checks. Download receipts distinguish initiation from actual CLI saves.

Prism reviews used Anthropic `claude-sonnet-5-5` throughout. Initial review
`3b6cb7db03f7fe8766a2b50e1c766419` covered all 23 initial files. Subsequent
reviews fixed nested/spread/optional-listener rewriting, source maps, listener
lifecycle, field event delivery, import outcomes, error propagation and native
availability. Review `a719c4b195cc8ff58184af98a9e102a1` covered the final
runtime/guard changes; its absent-custom-callback finding was fixed and tested.
Final review `9074e361f2a2bbb999bbc19e2cb9875f` covered six final files,
with 0 high, 2 medium and 1 low findings. Its medium hypotheses were checked:
`elementState` explicitly excludes password/file values, no provider-key input
exists, and credentials remain in the server environment; `file.openProject.run`
is declared async and its returned promise is awaited before checking replacement.
The public production browser API is intentional and its trusted-session boundary
is documented. The low duplicated-validation note does not change behavior: the
outer check validates before mutation and the inner check uses those same args.
No actionable review findings remain. Earlier circular-chunk concerns were fixed
by keeping app registration with the entry and separating leaf runtime/state,
recipes and icon modules; the build has no circular chunk warnings and production
startup/native flows pass under CSP.

Focused validation passed: type checking, 19 command unit/component tests in four
files, and 5 native command/measurement browser tests. An early full attempt found
parameter edits were blocked during read-only measurement picking; the guard was
fixed to preserve that workflow while rejecting competing drafts. The complete
release gate then passed on frozen runtime sources: types, all 1565 tests in 199
files, the production build and 500 kB budget, all 320 development cases (35.1m),
and all 48 production cases (3.6m). This full gate also satisfies the reduced gate.
The existing linkedSketchCommand static/dynamic import advisory remains; there
are no bundle-budget failures.

Three new acceptance cases run in both development and production: UI/JSON edits
share history and exact native volume; CLI parameter edits, undo, project save/open,
STL and drawing SVG/CSV downloads use real files; native pointer commands cancel
a drag, draw a non-template rectangle and apply a valid positive-Z extrusion with
volume matching its actual bounds. Existing release workflows verify every major
UI family, stale worker results, persistence, analytic geometry and fabrication.

Limits: generated interaction IDs/targets require live discovery; custom callback
proofs are local and agents use mounted DOM controls; native gestures require a
browser input driver; the CLI runs an isolated browser; built-in AI recipes remain
bounded while external agents can use the shared command interface. Execute
automation interactions sequentially and wait explicitly for native results or
downloads. A full gate was run early because this item changes UI routing across
the application. Cadence resets to **0** completed items since this checkpoint.

## 2026-10-09 — Item 1: stable semantic CAD commands

Added strict typed cad.* handlers for parameters, components/placements, sketch
creation/drawing/construction/driving dimensions/deletion, extrude/revolve, scoped
holes, and supported native fillet/chamfer references. Mouse drawing and legacy
parameter edits invoke the same handlers. Successful semantic command execution
is observable for recording; observer failures are isolated and unavailable JSON
results retain accepted-edit evidence. Native rebuild remains authoritative.

Prism Anthropic claude-sonnet-5-5 reviewed all 17 original changed files in
8687a269aaf123f446379bbc4e26a16d; scoped final semantic review
df64c0bf4a1db2ceb6da2d3bb4408766 had no high/medium findings. Integration/fix
reviews 84cfc6d79b4b00984ce7f6e77693758b and
6db76f127fe78db0874b4c2476a1c959 covered recording and existing tests. Fixed
accepted-result evidence, obsolete implementation-spy tests, rectangle constraints,
canvas DTO validation and meaningful curved-geometry bounds. The delegated CAD
binding is synchronous and throws validation/store failures; hypothetical async
handler concerns do not apply. Macro recording filters the semantic catalog, so
the enclosing legacy wrapper is not recorded twice. Chunk leaf ownership is
intentional; production startup and native geometry are exercised.

The reduced gate passed: lint, 1618 unit/component tests in 208 files, build and
500 kB budget (54 bundles, largest 478.73 kB), 5 development native smoke cases and
14 production/CSP cases. The updated stale-expression state assertions also
passed all 9 status-feedback tests. Additional semantic acceptance in development
and production verifies exact OpenCascade volume/solid count, scoped holes, XZ
revolve orientation, real volume-changing edge treatments, placements, parameter
edits, save/open and Undo. Displayed radial mesh bounds use 0.03 mm tolerance;
BRep volume and planar coordinates retain tight numeric assertions.

An integrated-build circular-chunk warning comes from the concurrently developed
command-agent context importing the entry-owned project codec; it belongs to an
uncommitted later feature and will be removed before that feature's gate/commit.
The existing linkedSketch static/dynamic import advisory remains.

Cadence: **1** completed item since the last full gate; the full gate is due on
the fifth item in this batch.

## 2026-10-09 — Item 2: transactional command plans

Bounded semantic plans create private native candidates, compare Before/After in
the existing viewport and commit once through document history. Alias/backward
result references resolve as JSON. Each edit while active modeling features exist
requires native validity/solid-count/volume proof; later deletion cannot hide
failed modeling. Cancel/failure preserve accepted geometry. Source/session,
selection, component and accepted-rebuild changes invalidate the proof. Sketch-
only/empty candidates and fitting proposed geometry are supported. Apply/cancel
share registry guards, and accepted semantic steps can be recorded.

Prism Anthropic claude-sonnet-5-5 review
c79d351c1229ff6a8f18894b4cdec49d covered all 18 original files. Fixed its
foreign-preview ownership, stale acceptance coverage, availability and dock
retention findings; added action error/busy guards and preserved existing detail
drafts. Fix review 16fb84b707d17d123c1d69664568dc0c covered 10 files; its only
medium finding assumes a missing useCadStore import, which already exists at
WorkbenchDetailsDock line 8 and passes TypeScript/native checks. The earlier
test-only Prism e674e3a4bfdb2de4379bb0606cfe4aed timing concern was fixed with an
explicit worker-start wait. No actionable findings remain.

The final reduced gate passed: lint, 1626 unit/component tests in 209 files, build
and bundle budget (54 bundles, largest 487.73 kB), 5 development native smoke
cases and 14 production/CSP cases. Focused plan/retention units passed 19 tests.
Additional native acceptance covers non-template offset profiles, scoped cuts,
exact volume/orientation, main-canvas Fit, private staging, Apply/one Undo,
cancellation and stale sessions in development and production. The development
case forces a same-ID external project replacement while a real outstanding
native proof exists, without cancelling first; it verifies automatic invalidation,
rejected old Apply and unchanged accepted volume. This uses a controlled Vite
module test hook, not a production agent bypass.

Classifying the pure project codec with CAD leaves resolves the concurrent AI
context circular chunk warning. No circular chunk warnings remain; the existing
linkedSketch static/dynamic import advisory remains. Cadence: **2**; full gate
is due after three more completed items.

## Command automation item 3: built-in AI command agent

The existing AI dock now includes Command agent for Anthropic, OpenAI and Google.
Explicit consent covers bounded editable-project context and conversation; stale
responses or project changes cannot apply old plans. Trusted server command schemas
restrict proposals to twelve semantic CAD steps. Local native preview precedes
Apply, including main task-panel Apply, and records guarded AI Undo/Redo provenance.

Prism Anthropic `claude-sonnet-5-5` reviewed provider/client/panel integration and
follow-up patches (704f7b1237846c6f841821234af42fdf,
531f2c5b8dfd0ef5f4c82d2c54b874a5, d610cc91f75e5c9be4014d6edcc84d1b).
Fixed endpoint routing, stale conversation ownership, Escape handling and incomplete
snapshots. Root integration review 5f6f18f8384a44357078326812858fa0 found one low
observer-failure note; added a visible normal-Undo diagnostic and regression.
Follow-up 551df8539e4849b520b33f2a231edd6a assumed missing owner typing and warned
about mutable runtime frames. `owner` is explicitly typed, assigned only after
ready proof, and consumed by the synchronous Apply observer; it is never durable
document data or an owner-based UI selector. Error reporting clearly states the
change succeeded. No actionable functional findings remain. Native test/helper
reviews c388adff547bf728a9432ba594cbe19c,
0c23a8dd5cb3a91be8c78ff1bc4bd172, e6e9911f9e9462edb30c25e8707045f9 passed.

Final reduced gate: lint, 1630 tests in 209 files, production build/budget
(54 bundles, largest 488.15 kB), 5 development native smoke tests and 14 production
smoke tests passed. An initial run overlapped new macro-test edits; the frozen
checkout rerun passed completely. Focused provenance/plan tests passed 24 tests.
Additional AI acceptance passed in development and production: clarification,
consent, native main-panel Apply, exact volume and guarded AI Undo/Redo. Provider
transports are covered with mocks. Optional fixture-only live provider calls await
explicit data-sharing approval after automatic review rejected the outbound test.
Cadence: **3**; full gate due after two more items.

## Command automation item 4: recorded modeling workflows

Added the retained Automation bottom dock and shared `macro.*` recording, local
naming/library, adjustable primitive inputs, bounded versioned JSON import/export
and canonical native plan replay. Recording excludes navigation and camera moves.
Only declared CAD references are automatically rebound; authored names/expressions
remain intact. Project replacement immediately discards recording/unsaved drafts.

Prism Anthropic `claude-sonnet-5-5` reviewed the implementation and integration:
f3a01c0d44b5c538e64c3b0436287921, 18c20161ee64d9f5283768dde868ccca,
319ae80d21363a47e67e8c0b20b54a23, 40ef338d5e04e8f74862a072fc6412a5,
0189b76721c3f15ab3f2cd89359ac2a7 and 40dbc7897caa8d05e5d353c3c702a506.
Fixed overwrite/substitution validation, independent preview guards, immediate
session invalidation, shared UI availability and accidental literal rewriting.
Follow-up c8dac3a73d66ea4bc0398a45fec36f88 warns that imported explicit string
result references can derive names or expressions; this is intentional. The plan
engine resolves them, strictly checks actual schemas/expressions and validates
native geometry before Apply. There is no validation bypass. Dock-test review
4ee5eaabdd60ca8d610e91647ca3a84f low asynchronous concerns do not apply to its
synchronous close/focus and actual hidden attributes; cleanup is failure safe.
Documentation review 95d0690a238d972bf52c0d1f8e79c7f3 prompted current-session/ID
clarification and consistent examples; the complete macro example passes the real
validator. Test review 246e243ba1ba4b1f2fc7a5827345b589 covers the helper and both
wrappers; its medium assumes a 30-second timeout, while both configs specify 90.
No actionable findings remain.

Final reduced gate passed: lint, 1633 tests in 209 files, build/budget
(56 bundles, largest 497.84 kB), 5 development native smoke cases and 14 production
smoke cases. Focused macro/panel tests passed 15 tests and dock tests passed 9.
Additional native development and production cases validate recording, typed
12mm replay, exact BRep volume/orientation and one-step Undo back to 8mm.
Initial acceptance failures were exact-label selectors containing option text;
accessible combobox selectors fixed the tests without changing runtime behavior.
Cadence: **4**; next item requires the full release gate before commit.

## Command automation item 1 fixup: authored parameter diagnostics

The first item-5 full gate found a real regression in world measurements: semantic
parameter updates rejected invalid expressions before storing them, leaving the
previous valid model and measurements current. Updates now preserve structurally
valid authored text and return serializable, source-linked diagnostics. Rebuilds
fail until repair; history and Undo preserve both invalid and repaired edits.
Creation and other modeling commands remain strict. Native plans still reject
invalid candidates before Apply. Dependency-depth errors naming a missing symbol
link to the edited parameter while retaining the missing name and error message.

Prism Anthropic `claude-sonnet-5-5` reviewed the fix and regressions:
1ed710758f3d8e6aa689983cdb906010 identified the rare missing-name lookup; it was
fixed with a 65-link regression. Final be9200cbfd7026faa743eb3ea8d45490 has no
high/medium findings; its low attribution note describes the documented fallback
to the edited stable ID, which the regression verifies. Plan/documentation review
4f639ca9d82e99578ec40d2db1c0db59 has no findings. No actionable findings remain.

Focused checks passed: 53 semantic/UI parameter tests, 19 command-plan tests,
lint, and the native measurement case. The original failed full run and a
subsequent run stopped during units for the lookup fix do not count as successful
gates. The final frozen-checkout `npm run release:check` passed: 1646 tests in
211 files, build/budget (58 bundles, largest 498.24 kB), all 328 development and
55 production browser cases. The full gate also satisfies the reduced gate.
This is an item-1 fixup, not an additional completed requested item. Item 5 and
the new full-gate baseline are recorded with its separate feature commit.

## Command automation item 5: live access to the open project

The retained Automation dock offers explicit trusted-click connection and capability
copying. `npm run cad:live` sends bounded JSON registry requests to the existing
browser tab, sharing its actual project, selection, native worker and Undo history.
The optional loopback-only Vite development/preview relay keeps separate browser
and agent capabilities in memory, bounds messages/readers/queues/deadlines, rejects
cross-site traffic and checks explicit project sessions. Disconnect/expiry revoke
capabilities and queued work. Already delivered commands can finish; receipts forbid
automatic retries. Late replies cannot update a replacement connection. Static
hosting, arbitrary JavaScript/filesystem access, HTTP mouse gestures and an MCP
server are outside this transport's supported scope.

Prism Anthropic `claude-sonnet-5-5` reviewed implementation and integration.
Initial/final relay review 157c69c4273a1471fbc77553fdb0f40f and
199d0885208458fddb03834ee555d8f1 prompted bounded-reader, expiry, keepalive and CLI
fixes. Native helper/wrapper reviews ecb99ed020f344a94eff0ac086705d40,
cd627ac650cc6f8f6b9ec37e24aafb8a and 2ebe66d9ad94a6e8654a4015813536c1 found no
issues. Browser deadline reviews 0a0bce4c27face0280fd9db297368f52 and
0db9b8e4de68859c4853c4208f5e8308 found no issues. Root integration review
2d707b0502c68d2445e3a7881bb4cbcd found stale copied feedback after disconnect;
fixed it, guarded delayed clipboard completion and added accessible failure alerts
with regressions. Final d6cf77c10d3b7c0761d24e69ebd16c89 has no high/medium
findings. Its low effect-timing note does not expose a capability: the client clears
the connection ID immediately and callbacks/buttons check the current connection.
No actionable findings remain.

Focused client/middleware/panel checks passed 17 tests. Focused development and
production acceptance each passed: trusted connection, actual CLI snapshot and
parameter edit, exact native volume/orientation, shared Undo, stale same-ID project
replacement and revoked capability rejection. The complete frozen-checkout
`npm run release:check` passed lint, all 1646 tests in 211 files, build/budget
(58 bundles, largest 498.24 kB), 328 development cases in 36.4 minutes and 55
production cases in 4.1 minutes. This full gate satisfies the per-item reduced
gate and establishes the baseline above. Optional live cloud-provider calls for
item 3 remain unperformed pending explicit fixture-sharing approval; provider
transports are covered with mocks and native browser geometry is real.

No circular or large-bundle warnings remain. Vite's existing linkedSketch
static/dynamic import advisory remains; it does not fail the budget. Cadence:
**0** completed items since this successful full gate; next full gate after five.


## Test-suite audit: redundant and ineffective cases

Audited the inventory and assertion structure of all 386 test/support files:
211 unit/component test files, development and production browser suites,
cross-browser checks and optional live-provider acceptance. Investigated duplicate
bodies, weak assertions, helper-only wrappers and overlapping workflow cases
against their implementations and stronger neighboring tests. Negative assertions,
old-schema fixtures, fallback/native separation, and development/production/CSP
checks cover distinct regressions and remain intact. No browser cases were removed.

Removed five standalone cases, consolidating useful assertions across six unit-test files:

| Removed case | Coverage retained |
| --- | --- |
| Release performance metrics with optional strict budgets | The case neither enforced budgets nor emitted metrics; real native benchmark/resource tests remain in development and production browser suites. The 40-parameter chain now runs in the dependency-order evaluator test, and the circular-hole profile test verifies four parameter-driven inner loops. Rebuild correctness retains dedicated geometry checks. |
| Extrude factory timeline metadata | It asserted only a literal type and a truthy timestamp. `timelineOrdering.test.ts` verifies actual monotonic timeline steps; feature rebuild tests verify geometry. |
| Project JSON round trip | Name preservation and successful imported rebuild now run in the repository save/load test alongside filename, byte and ID checks. |
| Imported mounting-plate edit/rebuild | The repository test now edits the loaded plate height to 70mm and checks actual rebuilt bounds. |
| Executed action with an unserializable result | The existing observer/result-unavailable case now checks explicit executed-action messaging and exactly one handler invocation as well as observer isolation and failure distinction. |

Five fewer cases do not materially reduce the native browser suite duration.
They remove misleading or repeated checks while preserving their useful assertions.
Prism Anthropic `claude-sonnet-5-5` reviewed the changes in
6c8ac187632d4f1ff52b7a0a55be79e7, f0977c93073fc477ff36e5d5b8a866b3 and
1a4ac800902b97f2183ec42acdd39a23. The initial missing-import concerns were
checked against existing imports and passing type/focused checks. Retained the
40-parameter and four-hole assertions in their dedicated suites and clarified the
consolidated command test name. Final review has no high/medium findings. Its one
low note requests restoration of the literal-type/truthy-timestamp factory smoke;
that removal is intentional: it does not verify timeline behavior. Actual timeline
ordering and native feature dispatch remain covered, and document insertion
supplies missing creation timestamps. No actionable findings remain. Final
audit/validation documentation review 1aa21b974adeb159599864d2f46d795d has no
findings.

Focused checks passed all 78 cases in the six changed test files. The final
frozen-code `npm run check:item` passed type checking, all **1641** unit/component
tests in **211** files, build/bundle budget (**58** bundles; largest **498.24 kB**),
**5** development native modeling/stale-result and **14** production smoke cases.
The production cases include modeling, AI transport and CSP enforcement. Existing
Vite linked-sketch static/dynamic import and test-environment canvas/localStorage
advisories remain; no large-bundle warnings or budget failures occurred.

The full release, cross-browser and optional live-provider suites were audited but
not rerun for this test-only cleanup. The full gate is not due: cadence **1**;
four more completed items remain before the next full gate.


## Native modeling item 1: shared face-to-pocket workflow

Draw on face, scoped inward pocket creation, and depth edits share semantic
CAD intent with CLI and AI plans. Current worker faces and materialized profiles
remain private analysis; JSON carries only stable references. Inward preview
proves one retained native solid and measurable volume reduction. Scoped Through
All and supported positive To Face are available in the semantic Extrude command.
Face references in recordings are scoped to existing project owners.

The user switched to independent internal agent review. The reviewer caught
unit conversion on depth edits and a stale linked-profile lookup, verified the
fixes, and signed off without remaining actionable findings. The mixed-unit
native regression checks a moved projected ring, a newly authored inch depth,
and untouched depth after changing the project default back to millimetres.
AGENTS, the active validation instructions, and README record the new policy.

`npm run check:item` passed type checks, 1643 unit/component tests, the build
(59 bundles; largest 491.22 kB), 5 development smoke cases and 14 production
smoke cases. Five focused development and three production cases passed. Mouse,
real CLI and mocked-provider AI workflows reach 11700 mm³, with exact native
bounds, successful Undo, and STL/save-open evidence. The existing linked-sketch
static/dynamic import advisory remains; no circular or large-bundle warnings.
Full suite not due. Cadence: **2** completed items since the last full gate.


## Native modeling item 2: portable STEP solid import

File → Import STEP solid previews one bounded closed native solid, retains its
world pose and physical size, and adds it as one Undo step. Schema 21 saves the
validated ASCII source, not mesh or kernel data. Native rebuilds reread the
source and support explicit boolean targets and export. Assemblies and sheets
are diagnosed. Embedded source is excluded from the provider command agent by
client/server validation; the local registry accepts bounded file text.

Independent internal review caught missing AI face-picker exclusion and reader
capability checks. Shared start/Apply availability now checks both and rejects
replaced sessions and results. Final integrated guard review found no blocker.
Native tests verify metre-to-millimetre conversion, exact volume and placement,
malformed-source cleanup, a downstream cut, and STEP re-export.

`npm run check:item` passed type checks, 1651 unit/component tests, 61 bundles
(largest 494.18 kB), 5 development smoke cases and 14 production smoke cases.
Both focused development cases and the built CSP case passed, including
UI/registry import, Undo/Redo, save/open, STL, and in-flight same-ID replacement.
Existing linked-sketch import advisory only; no large-bundle warnings. Cadence:
**3** completed items since the last full gate.


## Native modeling item 4: Shell (completed before item 3)

Shell removes a selected start/end cap from an unmodified native rectangular
positive distance extrusion and offsets the remaining walls inward. Schema 22
stores the source owner, opening role and thickness expression. Native rebuild
proves one valid solid and exact remaining volume. The original body ID, source
feature and name remain stable on cold and cached rebuilds. Preview/Apply is one
Undo; CLI/agent creation, geometry changes and reactivation require a native plan.

Independent internal review caught modified-owner eligibility for To Face,
cached naming drift and a direct registry bypass around native validation.
Fixes and the final lazy-loader boundary were re-reviewed and signed off.

`npm run check:item` passed type checks, 1655 unit/component tests, the bundle
budget and 5 development/14 production smoke cases. Three focused development
cases verified native Shell and STEP together, including saved-project reopen.
The final guard passed 22 focused Shell/plan tests; the final built CSP case
passed and the largest of 63 bundles was 496.29 kB. Moving the lazy loader to
the command module eliminated the intermediate circular chunk warning. The
existing linked-sketch import advisory remains. Cadence **4**; the next item
requires the full gate.


## Native modeling item 3: machined references

Draw on face, reference repair, and planar measurement can use a supported blind
pocket floor proven by the native kernel. The cut owns the reference; the floor
belongs to the original target body. An unchanged preexisting floor cannot be
claimed by a new cut, and a later cut cannot revive a floor lost during a rebuild.
Supported inward holes report radius and diameter from a complete native entrance
rim. Ambiguous rims are omitted. These roles do not extend To Face, assembly
mating, or edge treatments.

Independent internal review verified owner-stage proof, reusable project insertion,
duplicate-rim exclusion, lost-floor continuity, and refusal to relabel a floor when
opening its roof. The reviewer also verified restoration of Fillet and Chamfer
search terms for the feature edit command after the Shell integration. The two
focused keyboard cases passed; the search fix is part of this checkpoint.

The final `npm run release:check` passed type checks, **1663** unit/component tests,
the bundle budget (**63** bundles, largest **496.93 kB**), **335** development and
**61** production browser cases. The native reference cases verify floor picking,
measurement, nested pockets on the original body, stale-reference rejection,
repair, and save/reopen. The existing linked-sketch import advisory remains.
Preliminary runs do not count toward the gate. This successful run resets cadence
to **0**.


## Native modeling item 5: configuration fabrication package

One ZIP contains the selected saved variant's editable project, round-trip
verified STEP, per-body manifold STL, one SVG shop drawing, parts CSV, and a
manifest of exact native body properties. All artifacts use one native rebuild.
Cancel, configuration edits, or a replaced project invalidate pending work.

Independent internal review reproduced a same-volume distorted binary STL and
a shifted tessellation with otherwise matching native geometry. The final checks
validate the encoded STL coordinates and compare the ordered mesh bounds to the
independent expected variant bounds. The reviewer verified both regressions and
signed off the final patch.

The integrated `npm run check:item` passed type checks, **1668** unit/component
tests in **215** files, the bundle budget, **5** development and **14** production
smoke cases. Focused package acceptance passed in development and production,
including ZIP inspection, reopen, native volume and bounds, and stale rejection.
The final integrated build with the palette search repair passed (**68** bundles,
largest **497.07 kB**); the focused built CSP case passed again. The existing
linked-sketch import advisory remains. Cadence **1**; the full gate is due after
four more completed items.


## Hardware item 1: metric and Unified inch presets

Insert fastener creates a native socket-head blank as one editable component
with a smooth shaft and hex recess. Guided and sketch-based Hole share clearance
and tap-drill presets with explicit units and durable schema 23 intent. Drawing
callouts require a newly matching native bore on the final modifying Hole.
Custom diameter edits clear the preset.

Independent internal review verified the corrected dimensions and fit tables,
input retry and command availability, diameter edit paths, migration and
prior-bore evidence in world coordinates. The reduced gate passed type checks,
1668 unit/component tests, the bundle budget (70 bundles, largest 492.57 kB),
five development smoke cases and fourteen production smoke cases. Both focused
browser cases passed, covering native metric and inch blanks, Undo, the guided
tap drill and SVG callout. Seven focused unit cases include preset save/reopen,
tamper rejection and custom editing. The prior build exceeded the entry bundle
budget. Lazy loading the Hole creation task restored the budget. The existing
linked-sketch import advisory remains. The full gate is deferred until the
hardware batch is complete.


## Hardware item 2: native modeled threads

Thread cuts an editable nominal metric or Unified inch profile into a matching
shaft or tap-drill bore, with a native lead-in, right/left hand and 1–12 pitches.
The modifier keeps the target body ID. A current native plan gates creation,
edits and reactivation. Schema 24 preserves the expression fields and targets.

Internal review verified free-end selection, To Face modifier handling, measured
cut volume and phase, and exact retained material around the lead-in. A thin
bore that would lose its entry wall fails. The cold 12-turn Unified inch test
and both hands of M3 internal/external geometry passed. Worker heartbeats between
thread features retain the existing per-operation and total timeout.

The reduced gate passed 1674 unit/component tests, the build budget, five
development and fourteen production smoke tests. The final lead-in proof passed
six focused native cases and the final build (70 bundles, largest 494.33 kB).
Three final browser cases passed, including editing, save/open and STL for the
external thread and a native internal thread on an independently authored bore.
The existing linked-sketch import advisory remains. The full gate remains
deferred until the lead screw and nut item is complete.

## Hardware item 3: lead screws and matching nuts

Added native Acme and trapezoidal lead screws and linked nuts in schema 25.
The nut inherits profile, pitch, hand and starts. It is placed beside its
source, including when the source has a resolved component pose. Native
verification checks solid count, cut volume, the phase of each start, and
sampled flank occupancy against the nominal coaxial clearance envelope.
Three- and four-start parts have shorter length limits to stay within the
interactive rebuild budget.

Independent internal review verified geometry and scoped resource limits,
mixed-unit defaults, component placement, linked edit recovery and the
release follow-up patches. Native probes passed for one, two and four starts,
including a cold maximum-length four-start case and rigid placement of both
solids. Chromium verified editing handedness, cold save/open, and separate
STL exports with volumes matching native results.

Full validation began after all three hardware items were implemented. Type
checks, 1680 unit/component tests, and the bundle budget passed. The initial
development run passed 337 of 340 cases. Fixed the static setup of an AI test
fixture, ranked exact command palette matches first, and used registered Edit
and Export commands after a lead screw test timed out on a redundant palette
click. All three cases passed on rerun. The App component suite was rerun
after the palette fix. The final build passed with 70 bundles, largest
496.21 kB. All 62 production browser tests passed (4.7 minutes). The existing linked-sketch import advisory remains.

## Threaded hardware in the project gallery (2026-11-13)

Added the four demonstrated editable hardware projects and their native PNG
covers. The numbered examples use the existing gallery catalog, search, import,
and replacement flow. Small project files are emitted as same-origin assets so
both gallery open and live preview can fetch them under production CSP.

Independent internal review approved the final changes, including the asset
packaging fix. The reviewer verified that all four assets match the demonstrated
projects, fit the live rotation triangle budget, and accept representative
feature edits with valid native rebuilds.

The final `npm run check:item` passed type checks, 1680 unit/component tests in
216 files, the build budget (70 bundles, largest 496.21 kB), five development
smoke cases, and 14 production smoke cases. An earlier production inspector
assertion timed out and passed on the final gate rerun. The existing Vite
linked-sketch import advisory remains. Focused gallery checks passed one
development case and five production cases. These checked all four built covers,
editable projects, saved views, thread definitions, and two native solids at
the expected volumes per project. Cadence is one item since the full gate.

## Rendering item 1: HDR studio lighting (2026-11-13)

Render view now uses locally generated HDR environments, neutral tone mapping,
light rotation, and exposure. Model keeps its existing direct lighting. The
environment module loads on demand and PNG capture waits for it before drawing.

Independent internal review found a capture race during environment loading.
The fix awaits readiness and rejects stale or unavailable captures. Re-review
approved the final change. The isolated reduced gate passed 1680 unit/component
tests, the 71-bundle budget (largest 496.21 kB), five development smoke tests,
and 14 production smoke tests. Five focused native Render/Studio cases and the
production Studio CSP/PNG case also passed. The existing linked-sketch import
advisory remains.

## Rendering item 2: native close-up detail (2026-11-13)

Close zoom and PNG capture request a bounded, finer OpenCascade display mesh.
The disposable worker verifies body identities, bounds and exact volumes
against the accepted model. Surface derivatives provide normals where available.
Display buffers are cached for one accepted rebuild, with stale results
discarded and the modeling mesh kept for picking and fabrication.

Independent internal review verified worker cancellation and synchronous buffer
restoration. PNG now rechecks viewport availability and WebGL state after
awaiting detail. The isolated reduced gate passed 1682 unit/component tests,
71 JavaScript bundles (largest 496.21 kB), five development and 14 production
smoke tests. Three focused Chromium cases covered close-up ORBIT geometry,
revision replacement with a lead screw, Render and moving PNG, and unchanged
STL geometry. The existing linked-sketch import advisory remains.

## Rendering item 3: native CAD edges (2026-11-13)

Model view now draws native BRep edges and can show dim hidden edges. Curve
sampling skips periodic seams and tangent boundaries. Close-up display swaps
matching surface and edge buffers, with bounded work and fallback display.

Independent internal review approved the final edge budgets, AI preview
settings and fine-buffer swap. Three focused Chromium tests passed for the
ORBIT close-up, moving PNG capture, and the 40-body rebuild and project reopen.
The serial reduced gate passed 1683 unit/component tests, 71 JavaScript bundles
(largest 496.70 kB), five development and 14 production smoke tests. The serial
run resolved four existing unit assertions that failed during concurrent tests.
The existing linked-sketch import advisory remains.

## Rendering item 4: bounded studio effects (2026-11-13)

Render adds screen-space ambient occlusion and a soft ground shadow with
independent toggles. Effects are cached after camera movement, use bounded
render targets, and are included in PNGs. Capture reports effect failures.

Independent internal review approved the final effect and capture lifecycle.
Three focused Chromium cases passed, including image comparisons for each
pass and reuse of the shadow cache after zoom. Initial reduced gates exposed
existing test races under contention. The sketch test waits for the lazy
editor import and the part-library fixture waits for its accepted rebuild.
Independent review verified the test changes.

Type checks passed. The last complete unit run passed 1686 of 1688 cases;
the two unrelated failures passed in a focused rerun that also rechecked the
final fixture fixes (32 passed). The remaining reduced gate stages passed
separately: 72 bundles (largest 496.70 kB), five development and 14 production
smoke tests. The production smoke test restarted after a local port conflict.
The existing linked-sketch import advisory remains. The full gate is deferred
until the rendering batch is complete, as requested.

## Rendering item 5: component finishes and fixed-size PNGs (2026-11-13)

Render supports saved component finishes in schema 26 and viewport, 1080p, and
4K PNG output. Fixed-size capture preserves the camera pose and restores the
live viewport size. Native Chromium verified two finishes across save/open
with unchanged body identities and exact volumes. The built app exported a
3840 × 2160 PNG under CSP. Independent internal review approved the schema,
command enablement, capture staleness guards, and final test adjustments.

Full validation began after all five items were implemented. Type checks passed.
The unit run passed 1688 of 1689 tests. The AI fixture now waits for its pending
rebuild before installing the mocked result, and all 15 tests in that file
passed on rerun. The final production build passed the 500 kB budget with 72
bundles and a largest bundle of 496.93 kB. The existing Vite linked-sketch import
advisory remains. The development suite passed 342 of 343 cases. The studio
resource check now measures after the first PNG warms the fine mesh cache and
verifies subsequent exports reuse resources. All three studio tests passed on
rerun. All 66 production browser cases passed. The cadence resets to zero.

## Render loading indicator (2026-11-13)

Render displays a nonblocking status and spinner while studio lighting or
effects load and while a close-up mesh is being prepared. The live status
clears when work settles and respects reduced-motion preferences.

Independent internal review approved the change. Five focused Chromium tests
passed, including delayed studio loading, switching views, reduced motion,
and failed fine detail. Type checks passed. The reduced gate's full unit run
passed 1684 of 1689 cases. All five affected files passed on an isolated rerun
(44 tests). The remaining reduced gate stages passed separately, including the
build (72 bundles, largest 496.93 kB), five development smoke cases, and 14
production smoke cases. The existing linked-sketch import advisory remains.

## Dependabot development tooling updates (2026-11-13)

Updated Vite to 7.3.8 for GitHub alerts #15, #16 (high), #17, #19 and #20.
This version also covers GHSA-p4f5-76q4-ffq7. Vitest 4.1.12 updates its
matching `@vitest/mocker` dependency for alerts #18 and #21. Independent
internal review approved the manifest and lockfile and verified that unrelated
package metadata was preserved.

A clean Node 22 `npm ci` succeeded. `npm ls` confirmed one Vite 7.3.8 and
`@vitest/mocker` 4.1.12. `npm audit` reported zero vulnerabilities. Type
checks passed. Under sustained system load the initial unit run passed 1655 of
1689 cases. The 28 affected test files passed in an isolated rerun with retries
and a longer test timeout (245 tests). The remaining reduced gate stages passed
separately: the build budget (72 bundles, largest 496.93 kB), five development
smoke cases and 14 production smoke cases. The existing linked-sketch Vite
import advisory remains.

## Linux CI and cross-browser workflow repairs (2026-11-13)

GitHub runs 43484674885 and 43478928011 reported two native STEP failures,
stale Workbench workflow expectations, and missing Firefox WebGL2. The STEP
adapter now uses one short native filename for reads and writes and restores its
file hook before transfer. The curved export fixture resolves its authored
circle without a timing-dependent constraint solve. Browser tests follow the
current New part, body naming and AI controls, and seed the Focused layout on
the running server's origin. Linux Firefox uses Xvfb and Mesa. CI runs the
344 development tests across four disjoint Chromium shards, with production
checks and per-engine AI jobs running independently.

Independent internal review and actionlint passed. Reduced validation passed
Node 22 type checks, all 1689 unit/component tests, the 500 kB build budget
(72 bundles, largest 496.93 kB), five development and 14 production smoke
cases. Local validation used one unit worker, up to two retries and a longer
unit test timeout under machine contention, plus an alternate development
port. Linux x64 Node 22 passed all nine STEP cases with retries enabled.
All 15 Workbench browser cases passed across the initial run and targeted
reruns, and four focused AI/workspace cases passed on local Firefox and WebKit.
Linux Firefox created WebGL2 under Xvfb. The emulated Linux AI workflow timed
out during kernel startup. The existing linked-sketch import advisory remains.

GitHub run 43503195729 passed Workbench and Firefox AI. The WebKit trace
showed that the fixed hole coordinates in the drag test could touch the outline
when the drag began at a different position. The test now places the hole at
the midpoint of the solved rectangle and asserts one closed profile with one
inner loop before checking native extrusion volume. Type checks and the focused
drag case passed in Chromium, Firefox, and WebKit. Internal re-review approved.

GitHub run 43506470606 exposed the common cause: the kernel loading banner
disappeared after canvas coordinates were measured, shifting the drawing by
36 CSS pixels in WebKit. The focused drawing tests now wait for kernel
readiness and the rendered success indicator before pointer input. The drag
test again uses the intended fixed hole center and retains the profile and
native volume assertions. Type checks and all 27 Focused workspace cases
passed across local Chromium, Firefox and WebKit. Internal re-review approved.

Run 43509110127 passed all 1689 unit/component tests, the bundle budget,
66 production browser cases, the Firefox and WebKit AI suites, and the
Workbench suite. Three Chromium modeling shards passed; the fourth passed
74 cases but hit a 15-second PNG download deadline while the app was still
preparing the image. The ORBIT test allows 35 seconds for a cold fine-mesh
request (bounded to 20 seconds) plus encoding. Its full-size pixel and
interaction restoration assertions are unchanged. Type checks, two local
Chromium repetitions, and independent internal review passed.

## Default PlainSolid geometry kernel (2026-11-17)

Integrated the existing provider work from `codex/plainsolid-backend`
(`efae4d2`) and selected PlainSolid by default for browser modeling, previews,
history, drawings, exchange and fabrication workers. Existing project files
keep their schema and authored IDs. OpenCascade is an explicit comparison
build and remains available for previous-kernel fixtures.

A clean public HTTPS fetch and Go 1.27.4 build of PlainSolid revision
`71f6197633972d74b6c1301b13db8e1f1b2fbb90` reproduced the installed hashes.
The production CSP test verified the browser received only fingerprinted
PlainSolid WASM, matching the manifest. CI builds and shares the pinned material
across its jobs; actionlint passed. A blocked worker reports an actionable
diagnostic, and a transient WASM 503 recovers after the next project open.

The development gate passed all 346 cases with three Chromium workers. All 68
production cases, 15 cross-browser Workbench cases and 54 AI/Focused cases passed.
The inline-dimension fixture was hardened to verify replacement text after a
concurrent run submitted an invalid expression; all three engines passed with
the correction. All 1692 unit/component tests and four real PlainSolid WASM
contracts passed. The build passed its 500 kB limit (69 bundles, largest
497.27 kB); the previous linked-sketch import advisory remains.

The 48-body regression passed with 258 lifetime allocations, exact final
volumes and zero disposal failures. The rotary fixture still reuses its native
feature and edge proofs after rename. Live browser audits opened eight gallery
examples and the ORBIT housing with valid native geometry and checked the
recorded volumes where available. Six original gallery files need OpenCascade
for particular edge/Boolean combinations; their cards explain the limitations
before opening or previewing, and the explicit comparison build passed its
gallery check. PlainSolid STEP export enforces 32 bodies and a 1 MiB output
limit. Independent internal review approved the final diff and test fixups.

## PlainSolid documentation refresh (2026-11-17)

Item 1 after the PlainSolid default-kernel release gate. Independent internal
re-review approved the README and guide updates after the first-part and gallery
labels were checked against Workbench. Verified 149 local Markdown links.

`npm run check:item` passed type checks, 1692 unit/component tests, four real-WASM
contracts, the production build and 500 kB bundle budget, six development smoke
cases, and 16 production smoke cases. The two first-part development cases and
five production gallery cases also passed.

## Expanded project gallery (2026-11-17)

Item 2 after the PlainSolid default-kernel release gate. The gallery now has
33 editable projects, including 18 new samples and ORBIT. Native Chromium
rebuilt every new project at its original and suggested parameter values.
All 33 cover captures matched their catalog body counts, and the original
ten matched their recorded OpenCascade volumes. The six comparison-only
covers were captured with OpenCascade. Reviewed desktop and 390-pixel layouts.

Independent internal re-review approved the final changes. `npm run check:item`
passed type checks, 1692 unit/component tests, four real-WASM contracts, the
production build and bundle budget (69 bundles, largest 497.27 kB), six
development smoke cases and 16 production smoke cases. One development and
six production gallery cases also passed, including the rack's measured
native volume and Z spacing after editing its suggested parameter.

## All gallery projects on PlainSolid (2026-11-17)

Item 3 after the default-kernel release gate. PlainSolid `c10afb21` fetched
and built with Go 1.27.4. The WASM hash matched the published qualification.
Chromium rendered all 33 saved projects, and their 33 edited variants also
rebuilt as valid native solids. All six formerly restricted projects now open
directly from the gallery and have PlainSolid covers.

Independent internal review approved the final diff. `npm run check:item`
passed type checks, 1692 unit/component tests, four WASM contracts, the build
and JavaScript bundle budget (largest 497.27 kB), six development smoke cases,
and 16 production smoke cases. One development and 12 production gallery cases
passed, including the six repaired projects' stable body IDs, reference volumes,
and geometry changes after their suggested edits.

## Switch untouched gallery examples directly (2026-11-17)

Item 4 after the default-kernel release gate. A built-in example's loaded
snapshot can be replaced directly. Parameter changes still trigger the
replacement prompt, and Undo restores the clean snapshot. The development
browser regression verified Angle bracket → Precision spacer switching, a real
native parameter edit, cancellation, and a direct switch after Undo.

Independent internal review approved the diff. `npm run check:item` passed type
checks, 1692 unit/component tests, four WASM contracts, the build and JavaScript
bundle budget (largest 497.49 kB), six development smoke cases, and 16 production
smoke cases. Two development and 12 production gallery cases also passed.

## WebKit mounting-plate solver budget (2026-11-17)

Item 5 completes the current batch. In CI, cold sketch preparation exhausted
the 50 ms solve budget and left Apply disabled. The regression test reproduced
the budget diagnostic before the fix. It now verifies constrained geometry and
rank after slow equation preparation, plus an elapsed-time failure when the
numerical phase itself exhausts the budget.

Independent internal review approved the diff. The full release stages passed
with three Chromium development workers and one production worker. The original
WebKit mounting-plate AI test passed six times in fresh local browser workers.

## Local macOS Dock application (2026-11-29)

Item 1 after the solver full-release gate. Added a native Mac launcher with a
bundled standalone Node runtime, production web assets and the pinned PlainSolid
WASM. It starts on loopback port 5277, opens Chrome, and stops its server on Quit.
Installed in the user's Applications folder, added through Finder's Add to Dock,
and verified the persistent Dock entry. Native launch, Quit and reopen succeeded.

Independent internal re-review approved packaging after checking standalone
runtime libraries and source type checking. The relocated package check passed
with an isolated HOME and PATH, production CSP, Host/origin/traversal rejection,
a refused duplicate server, exact WASM hash, native parameter editing, PNG export
and shutdown. The local bundle is ad-hoc signed for this Mac.

The reduced gate passed type checks, all 1693 unit/component tests, four WASM
contracts, the production build and bundle budget (largest 497.49 kB), six
development and 16 production smoke cases. The development cases used port
5293 after the default 5279 was occupied by an independent PlainSolid test run.
All reduced-gate stages passed.

## PlainSolid kernel pin d084fa43 (2026-11-29)

Item 2 after the solver full-release gate. The kernel pin moves from
`c10afb21`, the tip of PlainSolid's `codex/plaincad-gallery` branch, to
`d084fa43` on its `main`. That branch had never been merged into PlainSolid's
`main`; it now is, so the pinned kernel has the gallery support together with
PlainSolid's general plane-and-cylinder Boolean. The capability matrix links
the upstream readiness record at the matching revision. No application code
changed.

`npm run kernel:plainsolid` fetched the pinned revision from GitHub and built
WASM `a868183f…41fa6`. The reduced gate passed type checks, all 1693
unit/component tests, four WASM contracts, the production build and bundle
budget (largest 497.49 kB), six development and 16 production smoke cases.

Upstream, the same WASM passed PlainSolid's nine-gate qualification against
this application at `66a61ba`, the commit before the macOS launcher: 347
development, 75 production, 15 cross-browser and 54 AI browser cases and 1693
unit tests, none skipped, failed or flaky. Before the upstream merge, five
gallery projects and two development cases failed on PlainSolid's `main`.
[Upstream record](https://github.com/dshills/PlainSolid/blob/463c79eaa8bcb344c44bce948f878dd521776451/docs/evidence/plaincad-main-d084fa43-2026-11-29.json)

Independent internal review approved the diff with no actionable findings.
The full gate is due after three more completed items.

## Rebuild Dock app with latest PlainSolid (2026-11-29)

Item 2 after the solver full-release gate. Updated the kernel pin from
`d084fa43` to published main `463c79ea`, which records the qualification of the
same runtime source. Fetched and built committed source with Go 1.27.4. The WASM
hash matched `a868183fe3c81d4d2edf1cff403b214a5432b4e83695e6fd68d48c2b0ab41fa6`.

The reduced gate passed type checks, 1693 unit/component tests, four WASM
contracts, production build/bundle budget (largest 497.49 kB), six development
and 16 production smoke cases. Twelve production gallery cases also passed.

The new standalone Mac bundle passed signature and relocated-runtime checks,
including native parameter editing, PNG export, exact WASM hash and shutdown.
Installed it at the existing Applications/Dock path with the previous bundle
backed up under ignored build output. Native launch and the running server's
kernel manifest confirmed the new pin. Independent internal review approved.


## Detailed gallery assemblies (2026-11-29)

Item 3 after the solver full-release gate. Added a 30-body precision linear
stage, a 38-body finned cooling manifold concept, and a 32-body spindle
inspection layout: 100 named bodies and 108 editable feature/sketch pairs.
All three have native 768×480 covers, collection/difficulty metadata and a
suggested named-parameter edit. The gallery now contains 36 projects. The guide
explains their inspection arrangements and the unmodeled threads, fluid routing,
mechanical joints and engineering qualification.

Independent internal review approved the final data, covers, catalog, docs and
analytical browser assertions with no actionable findings. Type checks, 1693
unit/component tests, four real WASM contracts, build/bundle budget (69 bundles,
largest 497.49 kB) and six development smoke tests passed. All 31 production
smoke/gallery cases and both development gallery cases passed. The three new
production cases check every solid, reference volumes, analytical parameter
volume/height changes, stable identities and serialized/reopened native geometry.

The initial reduced run had one trace-cleanup ENOENT when an overlapping
browser runner cleared its shared artifact directory. Its modeling assertions
completed; after stopping the overlap, all 16 production smoke tests passed
in the sequential 31-case production run. No application failure remained.

Cadence: 3 completed items since the last full gate; the next full gate is due
after two more items. The full release suite was not due for this request.


## Default Model appearance and consistent gallery rendering (2026-11-30)

Item 4 after the solver full-release gate. Model now uses saved component
finishes, softbox environment reflections, restrained direct lighting and neutral
tone mapping. Native CAD edges have a neutral, subdued stroke. Fine native
display meshes with analytical normals prepare at rest, including a fitted
assembly, and are cached for the current accepted revision. Motion keeps its
reduced rendering path. Native/per-body tessellation-budget failures retry once
at the accepted mesh tolerances with analytical normals; other failures retain
the accepted display mesh. Modeling, picking, geometry history and STL are unchanged.

All 36 gallery covers were regenerated at 768×480 using shared viewer materials,
HDR lighting, tone mapping, ambient occlusion and ground shadows, with fine
native surfaces and 2× supersampling. All 36 projects produced their expected
valid native bodies; the heat exchanger and three turned-part projects exercised
the bounded detail retry. No project JSON or geometry kernel pin changed.

Independent internal review approved the final runtime, tests, docs and covers.
Collision indication overrides component finishes in both views. PNG capture now
waits for Model lighting; its strengthened regression finishes independent mesh
preparation before holding the export on lighting alone.

Reduced-gate stages passed: type checks, 1697 unit/component tests, four real
WASM contracts, production build/bundle budget (69 bundles, largest 497.49 kB),
six development and all 16 production smoke cases. The initial production run
found an audit assumption that every forwarded WASM download produces a browser
response event. Optional detail workers terminated on document replacement can
cancel their consumer first. The corrected audit still requires every forwarded
payload to have status 200 and the exact manifest hash, every observed response
to be 200, successful native geometry, matching security headers and no CSP
violations. The complete sequential repeat passed all 19 smoke/studio/Render/
gallery production cases. Final type checks passed after the test changes.

All 13 additional native rendering cases passed: fitted assembly appearance,
PNG readiness, Render/STL/save/open, finish persistence, idle GPU behavior,
40-body edit/Undo/reopen buffer reuse and detail restoration within the existing
500 ms navigation limit. The strengthened cold Model PNG case separately passed.
The standalone Mac bundle passed signature, isolated runtime, CSP/WASM, native
edit, PNG and shutdown checks. Installed assets match all 171 production files;
the prior Dock bundle is backed up. The updated app launched in Chrome and
successfully recovered/rebuilt the spindle inspection project.

Cadence: 4 completed items since the last full gate. The next requested change
requires the full release gate before its handoff or commit.


## Older gallery finishes and full release checkpoint (2026-11-30)

Completed item 5 after the solver checkpoint. Added 133 component finish presets
to the original fourteen examples and ORBIT, and regenerated their fifteen
768×480 native covers. Structural parts, shafts, hardware, bushes/nuts, guards,
pads and seals use the same aluminum/steel/brass/polymer palette as newer models.
The finishes appear in the saved project, Model/Render view and gallery cover.

These older files were schema 13 or 25. They now save schema 26: otherwise the
existing migration correctly discards an appearance field unsupported by the
older schema. The importer-based gallery regression proves all actual feature
owners across all 36 examples retain a valid finish. Officially importing HEAD
and the updated files, then stripping the new appearances, produced identical
effective documents: geometry, bound expressions, ownership, placements and IDs
are preserved. Raw source changes are exactly fifteen version updates and 133
finish fields. Historical validation hashes remain identified in the guide.
All fifteen cover captures matched the expected valid PlainSolid body counts
and native volumes. No application, worker or geometry-kernel code changed.

Full checkpoint stages passed: type checks, 1698 unit/component tests in 221
files, four real WASM contracts, and the production build/bundle budget
(69 bundles, largest 497.49 kB). The full development run passed 346 of 349
cases. Its three failures were outdated test expectations: ORBIT's new saved
aluminum finish replaces its generic material, fine detail now prepares at fit
rather than only after zoom, and shadow reuse must be measured after that
initial geometry preparation. Reviewed test updates preserve native buffers,
body identity, complete accepted rebuild data, camera/visibility, pixel, shadow
cache and idle checks. All four cases in the affected test files then passed.
This verifies all 349 distinct development cases. The complete 78-case
production suite passed, including the original gallery parameter edits,
threaded examples, old-schema migrations, CSP, native save/open and exports.
Final type checks passed after the test updates. The initial failed command is
not reported as a clean first-pass run; the full stages were completed through
these corrected checks and the complete production run.

Independent internal review approved the data, import regression, covers, docs
and rendering-test adjustments, with no actionable findings. The standalone Mac
bundle passed signature and isolated runtime/CSP/WASM/native edit/PNG/shutdown
checks. Its 36 projects and 36 PNGs match current source bytes, and installed
web resources match all 171 production assets. The previous Dock bundle was
backed up, and the updated app was launched in Chrome with the gallery open and
the existing spindle project recovered underneath.

Cadence resets to 0 after this completed full checkpoint. The next full gate is
due after five more requested changes.


## CI fixup: settled theme resource baselines (2026-11-30)

GitHub run 46466610254 for `f1990ea` completed with eight successful jobs and
one failed Chromium shard: the Saturn theme resource assertion sampled 13 GPU
geometries before asynchronous fitted-model refinement, then 15 afterward.
The theme test now waits for successful fine detail, ready lighting and an idle
viewer before both measurements. Exact resource, mesh, camera, document and
rebuild comparisons remain in place; geometry or resource failures are not ignored.

- Independent internal review: approved; no actionable findings.
- Focused native browser validation: all three themes passed three consecutive
  executions each (9 passes, no retries).
- `npm run check:item`: passed type checks, 1698 unit/component tests, four real
  WASM contracts, build/bundle budget (69 bundles, largest 497.49 kB), six
  development native smoke tests and sixteen production browser smoke tests.
- This test-only correction belongs to the gallery checkpoint above and does
  not advance the completed-item count. Runtime sources and gallery files are unchanged.

## Item 1: more native face and edge picks (2026-11-30)

Revolved planar roles and original native STEP planar supports can anchor
sketches and measurements. A proved blind pocket floor supplies its straight
boundary measurements. Independent internal review caught an existing joint
scope mismatch. The updated selection and worker guards passed re-review.

- Reduced gate passed across isolated stages: 1698 unit/component tests, four
  native WASM contracts, type checks, build (69 bundles, largest 497.97 kB),
  six development smoke cases and sixteen production smoke cases.
- Three focused native workflows passed, covering revolve angle edits and
  lost references, STEP face save/open, and exact pocket-floor edge lengths.
- PlainSolid qualification occupied the standard port. Checks used dedicated
  local ports, with test-only storage origins matched to the preview server.

## Item 2: focused command agent context (2026-11-30)

Focused context shares only selected modeling inputs or the active component
and its dependencies. The command agent still stages its proposal on the full
native document before Apply. Independent review found a missing local warning
for shared parameter changes. The warning and a focused-payload allowlist
passed re-review.

- Reduced gate passed: 1700 unit/component tests, four native WASM contracts,
  type checks, build (69 bundles, largest 497.97 kB), six development and sixteen
  production smoke cases.
- Focused and existing native command-agent browser cases passed. The 38-body
  Cooling manifold example shared one fin, preserved adjacent geometry, and
  restored its original native volumes with AI Undo. Built command agent passed
  its production CSP workflow.

## Item 3: native profile solids (2026-11-30)

Sweep one circular section along a straight line or an arc, and loft two
parallel rectangles with PlainSolid. Both use the shared native plan preview
and preserve the source profile/path references. Review verified proof currency
and eligibility after the input/preview fixes and explicit Loft kernel guard.

- Reduced gate passed: 1700 unit/component tests, four native WASM contracts,
  type checks, build (71 bundles, largest 490.15 kB), six development and sixteen
  production smoke cases. The shared preview chunk is below budget without a
  circular chunk warning.
- Three focused PlainSolid browser cases proved exact volumes, parameter-driven
  loft edits, rejection of excessive sweep radius, save/open and signed STL.
  All three comparison cases passed under OpenCascade, including Loft's explicit
  unsupported-provider diagnostic.

## Item 4: saved shop drawing layouts (2026-11-30)

Native shop drawings now save per-body placed overall dimensions, bilateral
tolerances, bore centerlines, section settings, and a cropped detail view.
The vector SVG, A3 PDF, and layered DXF derive from one sheet. Independent
review approved durable validation, staleness guards, and export scope.

- Reduced gate passed: 1703 unit/component tests, four native WASM contracts,
  type checks, build (72 bundles, largest 491.74 kB), six development and sixteen
  production smoke cases.
- Four focused development native drawing cases and the production CSP drawing
  case passed. Verified save/open and Undo, unchanged native volume, and real
  SVG/PDF/DXF downloads. Poppler opened the exported single-page A3 PDF and
  rasterized the dimensions, centerlines, detail and section hatch.

## Item 5 and full checkpoint: concentric placement and screw motion (2026-11-30)

Complete circular rims can align components concentrically. The schema-29 screw
drive uses the real native shaft and matching nut, with signed lead travel and
one-step Apply/Undo. Check travel samples five poses. Independent review found
a possible false negative with tessellated broad-phase bounds. Native bounds
and conservative fallback passed re-review and the new overlap regression.
Seven focused native cases and 34 focused units passed, covering the screw
pair's signed travel, concentric placement, pose changes, reopen, and sampled
interference.

The frozen integration passed `npm run release:check`: type checks, 1708
unit/component tests, 4 real WASM contracts, build and bundle budget
(72 bundles, largest 492.50 kB), 358 development browser cases, and 78
production browser cases. The Playwright configuration and focused storage
origins used dedicated ports while another project held the default port.
The comparison Sweep fixture explicitly tolerates the OpenCascade display
tessellation's extrema; the native exact-volume assertion remains strict.

## Item 1: six guided examples in the Dock app gallery (2026-11-30)

Added six editable projects with 768 × 480 studio screenshots to the front of
the 42-project gallery. Independent internal review approved the changes and
the final update to the Cable guide keyboard preview tests.

- `npm run check:item` passed with type checks, 1708 unit/component tests,
  four native WASM contracts, the production build and bundle budget
  (72 bundles, largest 492.50 kB), six development smoke tests, and
  sixteen production smoke tests.
- Both focused development gallery cases and all 21 focused production gallery
  cases passed.
- The signed macOS bundle passed standalone verification. The installed Dock
  app loaded all six screenshots and rebuilt each example with the expected
  PlainSolid solid count and volume.

## Local project files (priority 1 of 5, 2026-11-30)

Open and Save As can connect a local editable file for the session. Save compares
the file contents before committing, preserves external changes, and reports
refused writes through the registry. Portable downloads remain available.
Opening the same connected file while saving retains the current editing session.

- Independent internal review and re-review passed after fixing same-file
  replacement and command error propagation.
- Reduced gate passed: type checks, 1708 unit/component tests, four native WASM
  contracts, 72 production bundles (largest 497.16 kB), six development smoke
  tests, and sixteen production smoke tests.
- One focused built-app browser case passed with simulated picker selection,
  native file reads/writes, Undo/Redo, conflict rejection, and Save As.

## Native pocket edge treatments (priority 2 of 5, 2026-11-30)

Fillet and Chamfer support a verified straight rim or floor edge on an eligible
rectangular blind pocket. Each treatment must match its signed analytic volume
change. Edge ownership uses a durable tuple and current upstream native proof.

- Independent internal review and re-review passed after the identity collision
  fix and loss/reselection regression.
- Reduced gate passed: type checks, 1711 unit/component tests, five native WASM
  contracts, 72 production bundles (largest 499.12 kB), six development smoke
  tests, and sixteen production smoke tests.
- Two focused Chromium cases passed after applying, resizing, saving and
  reopening, exporting STL, and repairing the native pocket reference.

## Associative feature dimensions (priority 3 of 5, 2026-11-30)

Shop drawing picks place hole-center locations and spacing, pocket widths, and
pocket depths from native-verified geometry. Schema 31 retains placement and
tolerances. Lost dimensions require repair or removal before saving or export.

- Independent internal review and re-review passed after reference identity and
  incomplete export guards were tightened.
- Reduced gate passed: type checks, 1716 unit/component tests, five native WASM
  contracts, 72 production bundles (largest 499.50 kB), six development smoke
  tests, and sixteen production smoke tests.
- Five native development and two built-app drawing cases passed with mouse and
  keyboard picks, rebuild, repair, save/open, and SVG/PDF/DXF export.

## Multi-solid STEP round trip (priority 4 of 5, 2026-11-30)

Supported independent PlainSolid export roots within the 512 KiB import limit
become individually positioned components in a single undoable operation.
The importer retains each original entity graph and checks all parts natively
before Apply. Malformed or unsupported geometry blocks the whole operation.

- Independent internal review passed within the documented import budget.
- Reduced gate passed: type checks, 1718 unit/component tests, five native WASM
  contracts, 72 production bundles (largest 499.49 kB), six development smoke
  tests, and sixteen production smoke tests.
- Three development and two built-app STEP cases passed. The new round trip
  checked invalid-root rejection, exact native volumes and world bounds,
  one-step Undo, save/open, and re-export.
- The full gate follows the final priority, per the requested batch cadence.

## Native connected-path Sweep (priority 5 of 5, 2026-11-30)

Sweep accepts a circular section and a tangent-connected planar line/arc route.
Schema 32 stores ordered authored references and migrates single-segment
sweeps. PlainSolid constructs one analytic BRep with shared seams and checks
volume, area, and clearance. The pinned kernel build verifies the compiled
bridge extension's source hash.

- Independent internal review and integrated re-review passed.
- Reduced gate passed: type checks, 1720 unit/component tests, six native WASM
  contracts, 72 production bundles (largest 499.51 kB), six development smoke
  tests, and sixteen production smoke tests.
- Four focused development cases and one built-app Sweep case passed. Coverage
  includes clockwise and counterclockwise bends, gap and interference rejection,
  parametric edits, save/open, and STL export.
- The full release gate passed after all five priorities were implemented.
  All 363 development and 88 production browser tests passed.

## Native refinement and thread CI timing (2026-12-01)

Release run 46628591496 exposed two deadline issues. The optional display
worker stopped while refining the lead screw and nut after 20 seconds. It now
allows up to 40 seconds, with cancellation and accepted-mesh fallback. The
modeled-thread browser case reached its last rebuild as its 90-second total
budget expired. That case now has the same 180-second budget as the lead-screw
case and requires a successful native rebuild with both expected solids.

- Independent internal review and re-review passed.
- Reduced gate passed: type checks, 1721 unit/component tests, six native WASM
  contracts, 72 production bundles (largest 499.51 kB), six development and
  sixteen production smoke tests.
- Five focused native display and studio cases and the modeled-thread preview,
  save/open, and STL case passed.

## Mouse-first slots and sketch fillets (priority 1 of 5, 2026-12-01)

Slots use two real tangents and two arcs driven by width. Fillets trim two
supported straight lines without replacing their IDs and retain a driving
radius. Generated supports clean up when their curves are removed. PlainSolid
builds diagonal slots in a local chart before native placement.

- Independent internal review and re-review passed after endpoint eligibility,
  support cleanup, and diagonal slot native geometry fixes.
- Reduced gate passed: type checks, 1723 unit/component tests, six native WASM
  contracts, 72 production bundles (largest 474.95 kB), six development and
  sixteen production browser smoke tests.
- Three focused Chromium workflows proved horizontal and diagonal slots and a
  sketch fillet, exact native volume after dimension edits, save/open and STL.

## Native solid Combine (priority 2 of 5, 2026-12-01)

Combine previews Cut or Join between two existing single native solids, with
viewport selection and optional retention of the tool. It preserves both body
identities when keeping the tool and rebuilds against direct placement changes.
Cross-component joint-driven placement is diagnosed before cache reuse.

- Independent internal review and re-review passed, including native cache scope
  and placement-preview dependency checks.
- Reduced gate passed: type checks, 1724 unit/component tests, six WASM
  contracts, 73 production bundles (largest 478.82 kB), six development and
  sixteen production browser smoke tests.
- Two development and two built Chromium cases passed, including exact native
  Cut/Join volumes, STEP tools, reactivation proof, Move component, undo/redo,
  save/open, and unchanged history for rejected geometry.

## Associative construction planes (priority 3 of 5, 2026-12-01)

Schema 34 stores angled, midplane, and path-normal sketch references. Sketches
retain geometry and stable IDs across repair. Existing reference proofs use
their sketch timeline position even when a later feature changes the source.

- Independent internal review and re-review passed after timeline-reference
  editing and stale inspector state were fixed.
- Reduced gate passed: type checks, 1728 unit/component tests, six WASM
  contracts, 74 production bundles (largest 466.18 kB), six development and
  sixteen production browser smoke tests.
- Nine focused Chromium cases passed, including angle parameter edits, midplane
  repair, path-normal Sweep, established face-offset repair, save/open, and STL.

## Native hollow Sweep (priority 4 of 5, 2026-12-01)

Schema 35 adds a driving wall-thickness expression to supported circular
Sweep. PlainSolid builds analytic inner and outer walls, shared seams, and
annular ends. Wall edits and reactivating a suppressed hollow Sweep require
native preview proof.

- Independent internal review and re-review passed after wall draft isolation
  and suppression reactivation were fixed.
- Rebuilt the pinned PlainSolid kernel. Reduced gate passed with 1729
  unit/component tests, seven WASM contracts, 74 bundles (largest 466.92 kB),
  six development and sixteen production smoke tests.
- Five focused Chromium tests passed. Hollow Sweep checks exact volume and
  watertight STL, parameter changes, wall preview and reactivation, Undo/Redo,
  and project reopen.
- The full release gate follows the final priority, as requested for this batch.

## Same-project linked part instances (priority 5 of 5, 2026-12-01)

Schema 36 links each occurrence to a supported native source component in the
same project. Instances carry independent placements and body IDs. Source
changes propagate, Make independent preserves the instance's pose and History
cursor, and the shop drawing BOM groups quantities by source.

- Independent internal review and re-review passed after History rollback and
  component-limit handling were fixed.
- Reduced gate passed with 1732 unit/component tests, seven WASM contracts,
  74 bundles (largest 470.21 kB), six development and sixteen production
  smoke tests.
- Two development and one built-app Chromium cases passed with edits,
  detach, STEP, save/open, positioned STL export, and grouped quantities.
- The full release gate passed after all five priorities were implemented.
  All 374 development and 91 production browser tests passed.

## PlainSolid kernel pin at c8a6a456 (2026-12-01)

Item 1 after the linked-instances full gate, run with the full gate on request.
Moved the kernel pin from `463c79ea` to PlainSolid's published `main` at
`c8a6a456`, which adds cones and tori to the general Boolean and meshes those
results with the chart mesher. The capability matrix links the readiness record
at that revision. The hollow Sweep bridge patch had one hunk whose context
changed upstream in `analytic.go`; its context lines now match, and its changes
are unchanged. No application code changes. `npm run kernel:plainsolid` fetched
and built the committed source with Go 1.27.4; the WASM hash is
`e4c1dbf3c30fd856bb1ae02356ac26414c9ef3e3b3aeee841a1d6d1480bc4919`.

- Full gate passed: type checks, 1732 unit/component tests, seven native WASM
  contracts, 74 production bundles (largest 470.21 kB), 374 development and 91
  production browser tests.
- On the earlier base `e0ae99c`, all 42 gallery projects rebuilt in Node
  through the pinned WASM; the slowest, the ORBIT drive housing, took about
  12 s. That pass was not repeated on this base.
- PlainSolid's nine-gate qualification passed the same kernel source at
  `0d18db04` (`c8a6a456` adds only records) against the application at
  `66a61ba`, not at this revision.

## PlainSolid kernel pin at fb3ead03 (2026-12-01)

Item 1 after the `c8a6a456` full gate. CI release run 46700507635 failed six
Chromium cases on that pin, twice: ORBIT and the 40-body fixture waited past
20 s on slower native rebuilds and display meshes. The pin moves to
PlainSolid `fb3ead03`, which speeds up the general Boolean and chart meshing
on cone and torus bodies, and meshes such bodies no finer than deflection 0.5
and facet angle 0.15 at the default detail, with finer requests eased by the
square root. ORBIT's display mesh falls from 17 MB to about 2 MB. No
application code changes; the hollow Sweep patch applied unchanged.
`npm run kernel:plainsolid` built the committed source with Go 1.27.4; the
WASM hash is `16eb6d294a2ab02bb77b2c8f0fa15e32cdb11ca7e39a38b146a2942e3740e911`.

- Reduced gate passed: type checks, 1732 unit/component tests, seven native
  WASM contracts, 74 production bundles (largest 470.21 kB), six development
  and sixteen production smoke tests.
- Locally the six failing cases took 2.5 min, against 4.4 on `c8a6a456` and
  1.9 on `463c79ea`; display-mesh, sketch-mouse, render-view and png-export
  passed with them.
- The nine-gate qualification and the full release gate were not run for this
  pin.

## Transactional face and edge reference repair (2026-12-01)

Repair lists current native-proved candidates at the selected history step.
Original and proposed locations appear in the preview when their supporting
evidence is available. Apply requires a successful current rebuild of all
active downstream features and changes only the selected references.

- Independent internal review and re-review passed after invalidating stale
  candidate proof, deferring later joints during discovery, and retaining
  verified saved choices at the candidate limit.
- Reduced gate passed with 1734 unit/component tests, seven WASM contracts,
  75 production bundles (largest 477.29 kB), six development and sixteen
  production smoke cases.
- Two focused Chromium workflows passed. They verify actual downstream
  movement, rejected invalid and stale previews, edge material removal,
  Undo/Redo and save/reopen.

## Native planar Split Body (2026-12-01)

Schema 37 records the target and a supported plane. PlainSolid produces two
closed BReps and verifies volume conservation. The preview shows both halves.
Apply retains the chosen side or sides, with stable IDs for downstream work.

- Independent internal review and re-review passed after enforcing component
  and timeline ownership, placement dependencies, and positive-side picks.
- Reduced gate passed with 1735 unit/component tests, eight WASM contracts,
  76 production bundles (largest 482.18 kB), six development and sixteen
  production smoke cases.
- Four focused Chromium workflows passed for Split and reference repair.
  Split coverage includes actual viewport picks, exact complementary volumes,
  Keep Side, a cut on the new half, Undo/Redo, reopen, and separate STL files.

## Multi-feature linked part histories (2026-12-01)

A linked source can contain a supported local distance extrude and cuts, holes,
fillets, or chamfers on its one final body. Instances follow the latest active
writer. Make independent preserves the body ID and pose while copying editable
history, local references and transitive parameters.

- Independent internal review passed for the bounded same-component feature
  histories, source ordering, and exact native detachment proof.
- Reduced gate passed with 1737 unit/component tests, eight WASM contracts,
  76 production bundles (largest 482.12 kB), six development and sixteen
  production smoke cases.
- Four development and two production Chromium workflows passed covering
  multi-feature edit propagation, pocket and edge remapping, independently
  editable copies, Undo/Redo, save/reopen, BOM grouping, and STL.

## Native circular Loft sections (2026-12-01)

Loft creates an exact native cylinder or conical transition through two to
eight coaxial circles on distinct parallel planes. Schema 38 keeps the
intermediate section references in station order. Plan preview proves the
closed body and integrated volume before Apply.

- Independent internal review and re-review passed after preserving valid
  straight-through stations during editing.
- Reduced gate passed with 1739 unit/component tests, eight WASM contracts,
  76 production bundles (largest 482.11 kB), six development and sixteen
  production smoke cases.
- Six focused Chromium workflows passed for Sweep and Loft. Circular Loft
  coverage includes wrong-order and eccentric input rejection, exact volume,
  intermediate radius edit through a straight taper, Undo/Redo, save/reopen,
  and STL.
- The full local release gate passed on the combined app changes using the
  pinned fb3ead03 kernel and the Split Body bridge extension.

## Render idle check waits for display detail (2026-12-01)

Item 1 after the Loft full gate. CI release run 46724825372 failed the Render
case twice on shard 3 with one frame more than expected while idle. Logged
locally, ORBIT's finer display detail was still pending when the case took
its settled frame count and became ready about half a second later, drawing
that frame. With PlainSolid `fb3ead03` the detail now arrives within the
400 ms idle window; before, it arrived earlier or long after. The case now
counts the view as settled only once the display detail is no longer
pending. Test-only change.

- Independent internal review found no blocking issues.
- The Render cases passed three times locally.
- Reduced gate passed: type checks, 1739 unit/component tests, eight native
  WASM contracts, 76 production bundles (largest 482.11 kB), six development
  and sixteen production smoke tests.
