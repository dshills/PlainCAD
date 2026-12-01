# Sweep and loft

Select a source sketch in Project and open **Properties → Selection details → Sweep and loft**.
Choose the operation and its second sketch in the same component. Select a profile
or the first path segment when the sketch offers more than one. **Preview Sweep** and **Preview
Loft** show the candidate in the model. **Apply command plan** adds one feature and
one editable history step. Edit either source sketch or its parameters to rebuild
the resulting body.

- **Sweep** carries one solid circle along one straight line or circular arc. Center
  the circle on the start point and use a section plane perpendicular to the path at
  that point. An arc must have a bend radius larger than the circle. Straight paths
  create native cylinders and arc paths create native torus segments. The saved path
  direction follows the sketch entity's start and end.
- **Follow connected path** in the PlainSolid workbench uses the same section
  along an open, unbranched route of up to 16 tangent-connected lines and arcs.
  Select the first path segment where it meets the section center. The route can
  follow either direction of a sketch segment. Arc bends must be shorter than
  180° and larger than the section radius. The preview reports gaps, corners,
  missing segments, and potential self-intersection. Straight and curved walls
  share native circular edges at tangent joins, with planar caps at the two ends.
- **Loft** uses the PlainSolid kernel to join two axis-aligned rectangles on distinct parallel planes with matching
  axes. Each rectangle may have its own size and position. PlainCAD constructs six
  exact planar faces from the two sets of authored corners. The native reader sews
  their closed boundary into one solid, which the worker checks against the analytic
  volume of the transition.

Use origin or origin-offset sketches without linked projections and a solid
section without holes. A Sweep section can also use a [path-normal sketch
plane](CONSTRUCTION_PLANES.md) for an associative start point and direction. Features produce one native body. Modified or lost
references give a diagnostic linked to the feature. Edit the sketch or undo the
change to restore the path. Schema 32 stores ordered path entity IDs. Earlier
single-segment routes migrate to the corresponding one-element path without
changing their direction. Native shapes and render meshes stay in the worker.

Connected Sweep uses a PlainCAD extension applied to the pinned PlainSolid
bridge during the kernel build. The asset manifest verifies the extension
source hash. For nonadjacent path segments, the proof bounds each circular
arc's distance to chords by its sagitta. The sweep requires enough clearance
to prove the tubes are disjoint, so close routes can require a smaller section.
PlainSolid validates the shared boundary and checks the integrated native
volume and area against the section and path length.

Scripts and agents use `cad.feature.sweep` with `sketchId`, `pathSketchId` and
`pathEntityIds` in route order. The existing `pathEntityId` argument remains
available for a single segment. Use `cad.feature.loft` with `sketchId` and
`endSketchId`. Optional `profileId` and `endProfileId` resolve multiple closed regions. Use `plan.preview`
and `plan.apply` with the current session. Preview checks native validity, solid
count, and exact volume before committing.
