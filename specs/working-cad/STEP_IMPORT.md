# Local native STEP import

Choose **File → Import STEP** or search for it in the command palette.
Select a local `.step` or `.stp` file to preview the native solids alongside the
current project. Apply adds each solid as its own component at its original
position in one Undo step. For files with multiple solids, component names
come from the filename and each solid's order in the file. Cancel discards the
entire draft. Replacing the project or changing its current rebuild cancels
pending work and invalidates Apply.

The tool becomes available after a successful current rebuild confirms native
STEP reader support, including on an empty project. Finish an
active face-picking or modeling task before starting or applying an import.

The import scope accepts supported planar or analytic ISO-10303-21 files
containing one closed native solid. PlainCAD can also reopen its own ordinary
PlainSolid exports with up to 32 independent solids. The import separates the
writer's complete, independent shape graphs while retaining every geometric
entity and coordinate. Shared geometry, dangling links, detached records, and
unsupported solids reject the entire preview. General STEP assembly mappings,
compounds, open surfaces, external references, and original parametric history
are outside this workflow.

The native reader interprets STEP units in millimetres and retains coordinates
and orientation. BRep validity, positive exact volume and area, finite bounds,
one solid per component and tessellation limits must pass. Bounds are limited
to ±100,000,000 mm. Imported solids can be moved as components, used as explicit native boolean
targets and exported to validated STEP/STL. On the original PlainSolid import,
Draw on Face and Measure expose native-verified unique planar supports.
A sketch keeps its saved plane through component placement and save/open.
Moving a modifying operation before the sketch invalidates that reference.
Imported edge treatments and curved face sketches remain unavailable.

Each plain ASCII source is limited to 512 KiB and 12,000 entity declarations.
The combined embedded source limit is 2 MiB per project. The existing portable
project and native resource limits still apply. Preview runs in the disposable
30-second native worker. PlainSolid reads the bounded source in memory
without accessing external files. Native failures identify the imported feature and
never publish fallback geometry.

Schema 21 stores one bounded STEP source string on each import feature.
Single solids retain their source. Multi-solid imports embed a standalone
source for each component. The ordinary native rebuild reads those sources
again after save/open. The project stores no external path, kernel handle, mesh
or preview proof. Older project files migrate
without added import features. The built-in provider command agent does not
accept projects with STEP sources. Local commands can inspect and modify the
project without uploading imported data.

The shared JSON command `file.importStep` takes
`{ "file": { "name": "part.step", "text": "<STEP source>" } }` to stage a
preview. Omit the file to open the interactive picker. Use
`file.applyStepImport` to commit the latest valid preview or
`file.cancelStepImport` to discard it. All calls use the current session;
scripts cannot supply or reconstruct a preview proof.

The schema-21 regression fixture contains a generated rotated and translated
bored solid. Native tests check exact volume, unit conversion, failed source
cleanup and a subsequent native cut/re-export. The browser workflow also checks
preview/cancel, one-step Undo/Redo, save/open, signed STL volume and stale
preview rejection. A built-app case exercises the same portable import under CSP.

Browser acceptance also exports a rotated curved rim and a drilled plate, then
imports the actual two-root STEP file into a new project. It verifies a single
Undo step, stable per-component geometry through save/open, and matching exact
native volumes and world bounds on re-export. If one solid fails native
validation, the import leaves the project untouched.
