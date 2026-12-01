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
- **Hollow tube** keeps both ends open. Draw the outer circle and enter a wall
  thickness or a length parameter. The wall must be positive and thinner than
  the radius. A single line, a single arc shorter than 180°, or a tangent-connected
  route uses the same PlainSolid clearance checks. The inner and outer cylinders
  and tori join at shared circular edges. Annular end faces connect the walls
  into one solid. To change the thickness, select the Sweep in History, edit
  **Wall thickness** in Properties, and preview and apply the change. Restoring
  a suppressed hollow Sweep also requires a successful native preview.
- **Loft between rectangles** joins two axis-aligned rectangles on distinct
  parallel planes with matching axes. They can differ in size and position.
- **Loft between circles** joins 2–8 circles on distinct parallel planes along
  a common axis. Select the first sketch, open **Sweep and loft** in Properties,
  and choose the ending sketch. Add intermediate sketches in order from start
  to end. The radius interpolates linearly between each pair of sections.
  PlainSolid creates one native solid with shared rims, and the worker verifies
  its volume against the sum of the frustum volumes. Change a station diameter
  or offset to rebuild the same body. Schema 38 stores intermediate references.
  Mixed section shapes, eccentric centers and nonparallel planes are outside
  this workflow.

Use origin or origin-offset sketches without linked projections and an authored
section without holes. A Sweep section can also use a [path-normal sketch
plane](CONSTRUCTION_PLANES.md) for an associative start point and direction.
Hollow Sweep creates its own concentric bore. Features produce one native body.
Modified or lost references give a diagnostic linked to the feature. Edit the
sketch or undo the change to restore the path. Schema 32 stores ordered path
entity IDs. Earlier single-segment routes migrate to the corresponding
one-element path and retain their direction. Schema 35 stores the optional
Hollow Sweep wall expression. Older projects retain their solid section.
Native shapes and render meshes stay in the worker.

Connected Sweep uses a PlainCAD extension applied to the pinned PlainSolid
bridge during the kernel build. The asset manifest verifies the extension
source hash. For nonadjacent path segments, the proof bounds each circular
arc's distance to chords by its sagitta. The sweep requires enough clearance
to prove the tubes are disjoint, so close routes can require a smaller section.
PlainSolid validates the shared boundary and checks the integrated native
volume and area against the section and path length. For a tube the expected
volume is π × (outer radius² − inner radius²) × path length. STL uses the same
closed boundary with an open bore.

Scripts and agents use `cad.feature.sweep` with `sketchId`, `pathSketchId` and
`pathEntityIds` in route order. The existing `pathEntityId` argument remains
available for a single segment. Pass `wallThickness` for a hollow Sweep.
To edit the thickness, preview `cad.feature.update` with the Sweep feature ID
and a new `wallThickness`. Use `cad.feature.loft` with `sketchId` and
`endSketchId`. Optional `profileId` and `endProfileId` resolve multiple closed regions. Use `plan.preview`
and `plan.apply` with the current session. Preview checks native validity, solid
count, and exact volume before committing.
