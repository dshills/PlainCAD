# Preview a face or edge reference repair

Select the failed sketch or edge treatment in History. Use **Repair sketch
reference** or **Repair edge reference** in the Inspector. The repair dialog
rebuilds only the history before the selected item to find native-proved
choices. A later operation can create or consume a face or edge, so the final
viewport is a different source of choices.

Magenta marks an available original location. If the old reference was lost,
the repair checks up to two matching recent Undo snapshots for a valid location.
A saved project with a missing reference may have no earlier location to show.
Planar supports are shown as small oriented plane markers. Edge markers trace
the verified cap perimeter, individual cap edge, or supported pocket edge.

Choose a verified replacement and use **Preview repair and downstream
geometry**. Cyan marks the chosen replacement when its marker can be drawn.
The result shows the native model with its downstream features rebuilt. The
preview alerts on invalid geometry and keeps Apply disabled. Pending joints
without upstream mating geometry are deferred while listing options, then
checked with the rest of the assembly in the full repair preview. A successful
repair changes only the selected references in one Undo edit. IDs, sketch
entities, offsets, angles, treatment size and History order stay intact.

Scope includes face and face-offset sketches, both supports of a midplane,
and the straight cap axis of an angled sketch. One saved Fillet or Chamfer
reference can be replaced with a supported native cap or pocket edge. Repairs
stay within the selected component. Arbitrary BRep topology and multi-edge
treatment replacement are outside this dialog.

Scripts can use the same command sequence through **selection.set** then
**referenceRepair.open**, **referenceRepair.preview** with the ordered
replacement IDs, and **referenceRepair.apply**. Changing the current choice
with **referenceRepair.select** clears the old proof. **referenceRepair.status**
returns bounded choices and native proof. **referenceRepair.cancel** cancels
the isolated worker and closes the preview.
