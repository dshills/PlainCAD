# Split Body

Choose **Split Body**, then pick a visible solid and the splitting plane in the
viewport or lists. An origin plane has a signed offset in component coordinates
that can use a parameter. A sketch plane uses its existing reference, including
an angled, midplane, or path-normal sketch. The sketch belongs to the target
component and precedes Split Body in History.

**Preview both halves** shows the native result and each side's exact volume.
The selected plane normal defines the positive side. Set **Keep split sides**
to both, negative, or positive. A changed choice rebuilds the preview before
Apply. Apply is one Undo step. Both keeps the original ID on the negative half
and adds a stable positive-half ID. A single kept half uses the original body ID.
Parameter edits and save/open retain these identities.

Split Body supports a single native planar boundary. PlainSolid constructs and
checks two closed, connected solids and verifies that their native volumes sum
to the source volume. Tangent, missed, invalid, disconnected, and unsupported
curved splits fail without changing the project. The new geometry supports
separate STL exports. Choose one file per part when exporting both touching
halves. Split does not add pickable topology identities for its newly cut faces.

Schema 37 saves the target ID, the plane reference or offset expression, and
the retained side choice. Use `cad.feature.split` through `plan.preview`
for script and AI calls. The response identifies the retained body IDs.
