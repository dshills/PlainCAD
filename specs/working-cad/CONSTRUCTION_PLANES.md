# Associative construction sketch planes

Activate the component that owns the references, then choose **Create Sketch →
Use construction plane**. Choose a plane type and its references. The sketch
opens aligned to the resulting plane.

| Type | References and orientation |
| --- | --- |
| Plane at angle | A retained, complete, straight outer cap edge from a native distance extrusion. The positive axis follows the authored line from start to end. Zero degrees uses the extrusion sketch's normal at the selected cap. Signed angles accept parameters and angle units. |
| Midplane | Two distinct supported planar faces in parallel planes. The resulting plane lies halfway between them and uses the first face's orientation. The two faces can come from the same solid or different solids in the component. |
| Perpendicular to path | One authored line or circular arc from an upstream sketch without linked projections. The plane passes through the authored start point and its normal follows the start tangent. A Sweep circle centered at the section sketch's origin follows the path start. |

All references are upstream in the same component. The project saves feature,
face, sketch and curve identities in schema 34. Owner size and placement edits
follow the same references, and angle parameter renames preserve binding. Native
rebuild rechecks referenced edges and faces at the sketch's timeline position.

If a reference disappears, the rebuild reports the affected sketch. Select it
and open **Sketch Properties → Edit or repair construction plane** to choose a
replacement or edit the angle. The sketch keeps its entities, constraints and
dimensions. Use **Replace with origin, offset or face plane** to move the sketch
to one of those planes. Changes use the normal Undo history.

The reference lists use current native proof for edge and face choices. Edits
can retain an original reference proved at the sketch step if a later feature
changes it. Angled
planes support straight original extrusion cap edges. General solid edges,
curved axes and split or ambiguous edges are outside this scope. Planes are saved
on sketches, with each sketch owning its own reference choices.
