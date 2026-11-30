# Shop drawing layouts

Open **Shop drawing** from the command palette and choose a part. The sheet
contains Top, Front, Right, and a horizontal section in world coordinates,
with current native overall dimensions, complete cylindrical bore callouts,
and the project parts list.

Expand **Drawing layout** to choose the dimension view. Toggle horizontal or
vertical overall dimensions, move the dimension lines between the view margin
and part, and enter an upper and lower tolerance in millimeters. A symmetric
tolerance displays as ±, and an asymmetric tolerance displays both limits.
These are design requirements attached to the current native overall dimension.
Bore centerlines and center marks show projected axes of verified internal
cylinders.

Use **Show detail view** to add an enlarged crop of a Top, Front, or Right view.
Set its horizontal and vertical center and choose 2×, 3×, or 4× magnification
relative to its source view. The source view marks the crop as B. Choose a
different crop if its current region has no visible outline.

Choose **Save drawing layout** after the preview is ready to record the part's
settings as one Undo step. The project can save up to 16 body-specific layouts.
Opening the drawing for the same part restores its section height, dimension
placement and tolerances, centerline setting, and detail crop. Changing the
geometry regenerates the sheet from the native result. Settings depend on the
body's stable identity and are retained if a feature is temporarily suppressed.
The portable project stores settings. It recreates geometry and sheet graphics
locally when asked.

Export SVG for an editable vector sheet, PDF for an A3 landscape page, DXF for
layered 2D lines and text in A3 millimeter sheet coordinates, or CSV for the
project parts list. Each orthographic view fits independently. Follow the
stated dimensions when fabricating a part. The PDF's standard font covers
Latin-1 text and common punctuation. Use SVG to retain other scripts in names.

Choose **Add feature dimension**, then select the dimension type and view.
Click a highlighted hole center, floor edge, or depth span in the preview.
Focus a target and press Enter or Space to select it with the keyboard.
For spacing, select two centers. Under **Feature dimensions**, set the placement
and tolerance, reselect the geometry, or remove the callout. Save up to 24
feature dimensions on each part's layout.

- **Hole location** measures from the chosen view axis's native minimum body
  extent to a verified hole center. **Hole spacing** measures the projected
  center-to-center distance in an end-on view. Matching requires a unique
  complete native bore at an authored Hole center. The final series of Hole
  operations may be associated, including multiple centers in one Hole.
- **Pocket width** measures an exact side of a retained rectangular pocket
  floor in an end-on view. **Pocket depth** measures from the retained entry
  plane to that floor in a perpendicular view. The selectable depth span is a
  projected measurement marker and can lie inside the orthographic outline.
  A later body operation other than a Hole prevents depth association.

Overall dimensions use native bounds. Bore axes and diameters come from
verified native cylinders. The saved feature dimensions reference the owning
Hole and center, retained pocket edge, or pocket cut. Changes to the model
regenerate measurement values, while placement and tolerances are preserved.
Lost or ambiguous geometry leaves the rest of the preview available for repair
and blocks saving and downloads until the affected dimension is reselected or
removed. The same callouts appear in SVG, PDF and DXF. Outlines, detail crops, and section loops come
from tessellated geometry. DXF represents section boundaries as closed lines
on the section layer. The existing resource bounds for drawing capture,
section regeneration, and native part validation still apply. Downloads and
layout saves require the latest successful preview for the current project,
part, and settings revision.
