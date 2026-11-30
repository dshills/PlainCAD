# Sweep and loft

Select a source sketch in Project and open **Properties → Selection details → Sweep and loft**.
Choose the operation and its second sketch in the same component. Select a profile
or path segment when the sketch offers more than one. **Preview Sweep** and **Preview
Loft** show the candidate in the model. **Apply command plan** adds one feature and
one editable history step. Edit either source sketch or its parameters to rebuild
the resulting body.

- **Sweep** carries one solid circle along one straight line or circular arc. Center
  the circle on the start point and use a section plane perpendicular to the path at
  that point. An arc must have a bend radius larger than the circle. Straight paths
  create native cylinders and arc paths create native torus segments. The saved path
  direction follows the sketch entity's start and end.
- **Loft** uses the PlainSolid kernel to join two axis-aligned rectangles on distinct parallel planes with matching
  axes. Each rectangle may have its own size and position. PlainCAD constructs six
  exact planar faces from the two sets of authored corners. The native reader sews
  their closed boundary into one solid, which the worker checks against the analytic
  volume of the transition.

Use origin or origin-offset sketches without linked projections. Profiles with
openings and chains of path segments are outside this first scope. Features produce
one new native body. Modified or lost profile or path references give a diagnostic
and block export until repaired. The project stores stable input references and
normal sketch data. The temporary loft boundary, native shapes and render meshes
stay in the worker.

Scripts and agents use `cad.feature.sweep` with `sketchId`, `pathSketchId` and
`pathEntityId`, or `cad.feature.loft` with `sketchId` and `endSketchId`. Optional
`profileId` and `endProfileId` resolve multiple closed regions. Use `plan.preview`
and `plan.apply` with the current session. Preview checks native validity, solid
count, and exact volume before committing.
