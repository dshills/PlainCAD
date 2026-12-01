# Controlled native performance report

## Exact edge-proof reuse on larger projects

Rebuilds cache handle-free cap-edge eligibility values using exact native
construction inputs, including source entity IDs and all represented boolean
tools. The cache retains at most 64 signatures and approximately 4 MiB of strings
and values; changing the document ID or adapter clears it. Unsupported histories
(including Revolve and to-face tools), oversized signatures, and failed probes
are checked again. This edge-proof cache never retains a shape or WebAssembly
handle. Native plane validation continues; a separate bounded native feature
output cache now skips reusable modeling operations while independently
validating copied BReps. See [native feature reuse](INCREMENTAL_NATIVE.md).

`e2e/edge-proof-performance.spec.ts` exercises the 40-body rotary fixture, checks
unchanged native geometry after a rename, then edits platter thickness and checks
fresh changed volume, affected-proof invalidation and zero disposal failures.
Before native feature output reuse was introduced, one local Chromium run measured edge proofs at 237.5 ms cold, 19.6 ms on rename
(37 hits / 2 uncacheable misses), and 212.3 ms after thickness changed
(12 hits / 27 misses). Total rebuilds were 3899.9, 3487.3 and 3691.1 ms respectively.
These are three individual observations, not percentile estimates or a general
speed guarantee. Those historical totals include rebuilding every native feature.
The current 40-body test additionally asserts zero modeling operations on a warm
rename and fewer operations after a dependency edit. It records current cold,
warm and changed-input timings; copied-shape validation and plane/projection
proofs continue to contribute to total rebuild time.

Run `npm run test:browser -- e2e/performance.spec.ts` after installing Chromium.
The release gate includes this test. Playwright writes `performance.json` under
the test's `test-results/` directory and attaches it to the test; GitHub Actions
uploads that directory as `chromium-modeling-<shard>` even if a check fails.

The fixed scenario has one parameter, two XY sketches, a 12mm rectangle extrusion,
and a real native circular through-cut. After kernel readiness, five width-edit
warmups precede twenty measured edits. Each result must match the current width,
native volume, solid validity, solid count and global bounds. A distance overlay
and alternating global section clipping exercise viewer replacement/disposal.
One export warmup precedes ten full mesh-validation/STL encoding samples in real
export workers. Each binary STL must have the expected triangle byte length and
no validation warnings. This is a small reproducible scenario, not an exhaustive
benchmark of the solver or complex CAD documents.

The report records machine/browser/viewport metadata, raw samples, nearest-rank
sample p50/p95, cold page-load-to-first-model time, and these distinct timings:

- Parameter evaluation, sketch solving, profile detection and feature rebuild.
- Total worker rebuild and UI-edit-to-current-model time (includes automation,
  debounce, scheduling and result observation).
- Export worker round trip, full mesh validation and STL/ZIP encoding. Each export
  creates a fresh worker; round trip includes its startup and message transfers.

Shared CI records timing without hard latency thresholds. Resource assertions
permit at most eight additional rendered geometries, one texture, four shader
programs and 64 MiB of WASM capacity growth above the first post-warmup sample.
These conservative bounds detect substantial accumulation in this workload;
they do not prove every allocation is freed. Runtime body-map entries are bounded
by feature count, and scoped handles must reconcile registered, disposed,
transferred, already-deleted and failed disposals. All rebuild disposal failures
must be zero. Repeated scope disposal is idempotent; registering after disposal
fails explicitly. Current callers use synchronous scopes.

WASM telemetry reports the allocated `HEAPU8.buffer.byteLength`, **not live used
memory**. Unavailable capacity is omitted rather than reported as zero. Optional
Chromium JS heap telemetry is recorded without a threshold because collection and
process sharing vary. Three.js counts describe resources registered with the
renderer, not total GPU bytes. `cacheSize` is the legacy name for per-rebuild
runtime body-map entries; it does not measure a persistent tessellation cache.
Scoped-handle telemetry covers the disposable-scope utility; outer shape disposal
attempts/failures are reported separately. Unscoped transient allocations are not
counted individually. Small timings may round to zero at browser timer resolution.

An illustrative local run on 2026-10-02 used Apple M4 Pro/14 logical CPUs,
macOS arm64, Node 26.10.0, Chromium 153.0.8010.12 and a 1600×1000 viewport,
with the Vite development build:

| Measured phase | Sample p50 | Sample p95 |
| --- | ---: | ---: |
| Worker rebuild | 38.7 ms | 39.9 ms |
| UI edit to current model | 346.4 ms | 350.9 ms |
| Export worker round trip | 13.9 ms | 18.3 ms |
| Full mesh validation | 5.6 ms | 5.9 ms |
| STL encoding | 0.5 ms | 0.6 ms |

WASM capacity stayed at 64 MiB; the viewer stayed at eight geometries, one texture
and seven programs. Every measured rebuild reported 50 scoped registrations,
47 scoped deletions, three ownership transfers, three outer shape disposal
attempts and zero failures. These measurements support this bounded workflow;
long sessions, larger sketches, edge-treatment chains and
other browsers still need broader coverage.


## Production build measurement

After `npm run build`, run `npm run test:production -- production-e2e/performance.spec.ts`.
The release gate also runs this benchmark, and CI includes its `performance.json`
and STLs under `test-results/production/` in the `production-browser-results` artifact.
Both benchmarks import the same controlled fixture and use five warmup edits,
twenty measured edits, one export warmup and ten measured exports.

The production test uses public UI controls and the native BRep volume/solid
readout under the generated CSP, with no development module imports or new runtime
instrumentation. Every edit must show the current width, rounded native volume,
one solid and matching global bounds. Every STL must match the displayed triangle
count, finite coordinates, positive signed volume (within 0.1% of the native
expectation) and global bounds. Measurement and section previews use the same
controls as the development workload.

Body inspection after each parameter edit is part of the observation timing.
Its report records page-load-to-imported-model, UI-edit-to-current-model and
export-command-to-download timings, raw samples, sample p50/p95, environment,
observed native volume rounded to three decimals, exact expected volume and
optional Chromium JS heap readings. Download timing excludes test-side `saveAs`
and STL parsing. Internal kernel/export phase timings and viewer/WASM counters
remain unavailable in production and are explicitly marked unavailable; resource
growth assertions remain in the development benchmark. Neither report imposes
hard shared-CI latency thresholds. This proves the bounded workload on the built
app; longer sessions, complex parts and other browsers remain open.


## Viewer interaction and buffer reuse

`e2e/viewer-performance.spec.ts` loads the real ORBIT housing and 40-body rotary
fixture. At DPR 2 it verifies reduced resolution and fewer draw calls during an
actual pointer orbit, sharp detail scheduled after 50ms of idle input (independent of damping), full-resolution PNG
export during an active gesture, independent edge/optimization controls, and
same-ID reopen reset. It checks that an edited native body replaces its buffers
while unchanged bodies retain their geometry identities; Undo and reopen must
restore the original native meshes. The platter-thickness edit changes 27 bodies
and reuses 13. These tests write `viewer-performance.json` and `buffer-reuse.json`.

For a repeatable timing/upload comparison, start a **fresh** development server,
then run `node scripts/benchmark-viewer.mjs`. Override its origin with
`PLAINCAD_BENCHMARK_URL=http://127.0.0.1:5296` if needed. Restart Vite after source
changes to avoid duplicate store modules from hot reload. Run comparisons without
other browser acceptance tests concurrently. Output defaults to ignored
`test-results/viewer-interaction.json`; an optional first argument changes it.
The script uses a 1600×1000 focused workspace, DPR 2, 100 scripted orbit pointer
moves with 10ms waits, rAF interval samples, and intercepted WebGL draw/buffer
upload counts. It waits for current native geometry before recording results.

A local headless Chromium 153/M4 Pro comparison on 2026-10-07, against commit
`f71b53c`, recorded the following. Raw evidence is in
[viewer-interaction.json](performance-evidence/viewer-interaction.json).

| Measurement | Before | After |
| --- | ---: | ---: |
| ORBIT movement rAF interval p95 | 33.4 ms | 16.8 ms |
| 40-body fixture movement rAF interval p95 | 50.0 ms | 16.8 ms |
| Movement drawing buffer, both models | 2080×1636 | 1040×818 |
| Fixture edit GPU buffer uploads | 160 | 108 |
| Fixture edit uploaded bytes | 1,282,032 | 799,488 |

The movement buffer has 75% fewer pixels; the fixture edit has 32.5% fewer uploads.
Both models restore their 2080×1636 buffer after movement. Native triangle counts
remain 10,076 and 26,704 respectively. rAF samples include automation/browser
scheduling and are not direct GPU execution timings or guaranteed interactive
FPS. Draw totals span different numbers of observed frames and should not be
compared as equal-duration rates. This comparison is one local run, not a broad
hardware benchmark. That comparison predates the demand-rendering and sketch-point
batching described below.

## Idle rendering and sketch marker batches

The viewer coalesces scene changes into requested frames. Camera changes keep it
active through OrbitControls damping; sharp detail is scheduled after 50ms of idle
input, independent of damping. Actual restoration includes the full-resolution
frame time. Once settled it releases the RAF
loop. Model changes, theme, resize/layout, selection/highlights, visibility,
measurements, section clipping, picker hover/previews, camera commands, and
restored WebGL contexts request a fresh frame. Solid driving-dimension labels
subscribe to viewer frames and their own size changes instead of polling at idle.
Close zoom and PNG capture can request finer native tessellation and
surface-derivative normals from a disposable worker. The cache holds one
accepted revision and is cleared on edits and project replacement. The viewer
draws the ordinary mesh while the worker prepares detail, during camera movement,
and when a resource limit prevents refinement. Picking and STL use the accepted
model mesh. PNG capture waits for bounded detail preparation, then copies the
full-resolution pixels immediately after drawing.

Visible 3D sketch points use one instanced sphere batch for normal points and one
for failed sketches, only when those groups contain points. The spheres retain
the previous 1.4mm radius and shared geometry/materials; each instance retains
its entity ID and transformed world position in development diagnostics. Instance
buffers are disposed when overlays change or the viewer unmounts, while the
viewer owns the shared geometry and materials. Lines/arcs/circles retain their
existing rendering; this does not change the 2D drawing canvas or CAD solving.

`e2e/viewer-demand.spec.ts` loads the native ORBIT housing and verifies a settled
500ms window has zero new WebGL draw calls, RAF requests, or viewer frames even
with driving dimension labels visible. It verifies rendering resumes for pan,
resize, theme, selection, clipping and measurements. It also checks the source
point IDs/coordinates, constant marker-batch count, visibility and resource
stability. It writes `viewer-idle.json` and `marker-batches.json`; the ordinary
viewer, picking, native geometry, save/open and export suites remain in the
release gate. Unit coverage exercises frame coalescing, damping continuation,
disposal/cancelled callbacks and a 400-point batch with valid culling bounds.

These are bounded correctness checks, not a hardware FPS or power-consumption
guarantee. Camera damping intentionally keeps drawing while its pose changes;
longer sessions, much larger sketches, and other browsers still need broader
measurements.

A local headless Chromium 153/M4 Pro comparison on 2026-10-07, against `ec5dce6`,
used a 1600×1000 full workspace at DPR 1 and the same native ORBIT housing:

| Measurement | Before | After |
| --- | ---: | ---: |
| WebGL draws during a settled 500ms window, labels visible | 124 | 0 |
| RAF requests during the same window | 62 | 0 |
| Draw calls per frame with all 129 source points visible | 171 | 43 |
| Point marker draw calls | 129 | 1 |

The whole frame uses about 75% fewer draw calls with these source sketches shown;
the 128 removed calls are the point markers. Native volume (272,452.369184mm³)
and 10,076 native triangles remain unchanged. Raw before/after data and scope
limits are in [viewer-idle-markers.json](performance-evidence/viewer-idle-markers.json).
This demonstrates reduced idle and marker submission work in this workload;
it does not measure wattage, GPU execution time, or broad-device FPS.

## Studio and close-up checks

A local headless Chromium check ran with software WebGL while other validation
jobs were active. ORBIT and the four-start lead screw rebuilt as valid native
solids, showed HDR lighting and both studio effects, and issued no WebGL draws
during a settled 450 ms interval. These are observations under that load.

| Project | Modeling triangles | Close-up triangles | Time observed waiting for detail | 1920 × 1080 PNG with detail cached |
| --- | ---: | ---: | ---: | ---: |
| ORBIT housing | 10,076 | 32,800 | 7.9 s | 2.1 s |
| Four-start lead screw and nut | 6,720 | 26,200 | 20.1 s | 2.3 s |

The native browser fixture test separately exercised all 40 rotary fixture
bodies through parameter editing, Undo, and project replacement. The measured
close-up wait includes native rebuild and tessellation in the disposable
worker. The worker has a 40-second deadline and can be canceled on project
change. The viewer displays the modeling mesh while detail is pending.
