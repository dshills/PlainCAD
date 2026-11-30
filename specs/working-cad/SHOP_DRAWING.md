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

Annotation targets are the six overall dimension slots in the three views.
Dimension values come from native bounds, and bore axes and diameters come
from verified native cylinders. Outlines, detail crops, and section loops come
from tessellated geometry. DXF represents section boundaries as closed lines
on the section layer. The existing resource bounds for drawing capture,
section regeneration, and native part validation still apply. Downloads and
layout saves require the latest successful preview for the current project,
part, and settings revision.
