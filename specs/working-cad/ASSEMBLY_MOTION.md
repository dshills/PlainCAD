# Concentric placement and screw motion

Activate the component that should move and open **Move / Rotate**. Choose
**Circular axes (concentric)** to align complete, native-verified extrusion or
hole rims across two components. Pick the source and destination rims in the
preview or their lists. The native preview aligns the rim centers and axes.
**Axial offset** moves the source along the destination axis in millimeters.
**Flip direction** reverses the source axis. Applying saves a static pose.

To assemble a modeled lead screw and matching nut, open the trapezoidal or Acme
gallery project. Activate **Matching nut**, open **Move / Rotate**, and choose
**Screw drive** under **Keep connected**. Apply the native preview to save the
joint. The joint aligns the nut on the shaft at a whole-pitch offset nearest
the middle of its available travel without rounding up. The source shaft keeps
its authored position and sets the assembly axis.

Open **Assembly motion** and change the screw angle. Positive angles rotate the
shaft by the right-hand rule about its authored positive axis. The nut keeps its
orientation and advances by one lead per revolution, toward the shaft origin for
a positive angle on a right-hand screw and away from it on a left-hand screw.
Pitch, start count, and hand come from the original modeled screw. The allowed
range keeps the nut within the modeled shaft length. Each preview rebuilds the
native posed bodies, and Apply saves one undoable position. Detach preserves both
current poses when a successful rebuild is available.

**Check travel** checks five evenly spaced positions between the saved and
previewed motion. The results list confirmed native collision counts at each
position. Native unsupported pairs and probe limits are shown as incomplete.
Interference can occur between checked positions. This feature checks geometric
overlap at discrete poses. It does not simulate forces, backlash, or continuous
contact along the path.

The screw drive applies to one rooted shaft component and its matching modeled
nut. Its saved references survive ordinary parameter edits when both original
native lead solids survive and the saved angle stays within the new travel range.
If a source is lost or the saved angle becomes invalid, remove the broken joint
from the active nut's component settings and recreate it after repairing the
source. Current native shape and match checks remain authoritative. Native common
volume may be unavailable for helical geometry, which leaves collision analysis
incomplete even when the motion is valid.
