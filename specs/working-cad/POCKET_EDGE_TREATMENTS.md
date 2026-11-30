# Pocket edge fillets and chamfers

Choose Fillet or Chamfer from **Use on geometry**, then click an eligible rim or
floor edge or choose its named card. Selecting the pocket feature in History
also enables Fillet and Chamfer. The **Pocket edge** list in the task shows the
current eligible edges. Choose a size, inspect the native preview, and Apply.
Apply creates one editable timeline feature and one Undo step. To repair an
existing feature, use **Edit feature with preview** and choose a current
upstream edge.

A supported pocket is a single-target inward distance Cut from a sketch on the
target body. It must have a complete rectangular outline of four authored
straight edges, no openings, and a proved blind floor. The cutter must have
created the complete sharp edge rather than merely meeting one that existed.
The current scope treats one edge at a time. Through cuts, curved rims,
fragmented boundaries and unsupported native stock do not create eligible
targets. Lost or changed boundary references require explicit reselection.

The PlainSolid kernel extrudes an exact analytic treatment profile along the
selected edge. A rim treatment removes material. An inside floor treatment
adds material between the floor and the wall. Preview checks one valid solid,
the signed expected volume change, and removal of the original sharp edge.
A treatment exceeding pocket depth or width, failing to fit nearby geometry,
or returning an unverifiable native result cannot Apply.

Schema 30 records the cut feature, the authored sketch line, the rim/floor
role, and the target body. Live edge proofs and treatment tools are transient.
An ordinary depth or outline edit recomputes the edge at the cut and then
proves it through each upstream modifier. The treatment keeps the original
body identity. An edge destroyed by one modifier cannot regain its old
identity when a later feature happens to produce the same coordinates.

CLI and agents use `cad.feature.fillet` or `cad.feature.chamfer` with one edge
whose `featureId` is the pocket cut, `role` is `pocketRimEdge` or
`pocketFloorEdge`, and `sourceEntityId` is the pocket sketch's authored line.
Use a native preview and Apply through the existing plan commands.
