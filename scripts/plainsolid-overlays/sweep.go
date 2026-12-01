package plaincadbridge

import (
	"context"
	"fmt"
	"math"

	"plainsolid/brep/parametric"
	"plainsolid/brep/trimmed"
	"plainsolid/geom"
	"plainsolid/mesh"
)

const maxSweepSegments = 16
const sweepTolerance = 1e-6
const sweepAngularTolerance = 1e-8
const sweepQuadrants = 4

type sweepPieceRequest struct {
	Start  *vector `json:"start"`
	End    *vector `json:"end"`
	Center *vector `json:"center,omitempty"`
	Angle  number  `json:"angle,omitempty"`
}

type sweepPiece struct {
	start, end, startTangent, endTangent geom.Vec3
	arc                                  geom.Frame
	major, angle, length                 float64
}

func sweepFailure(message string) error {
	return &failureError{"INVALID", message}
}

func sweptPathPiece(piece sweepPieceRequest, normal geom.Vec3, radius float64) (sweepPiece, error) {
	if piece.Start == nil || piece.End == nil {
		return sweepPiece{}, sweepFailure("Sweep path needs both endpoints of each segment.")
	}
	a, z := piece.Start.vec(), piece.End.vec()
	delta := z.Sub(a)
	if !a.IsFinite() || !z.IsFinite() || delta.Length() <= sweepTolerance ||
		math.Abs(delta.Dot(normal)) > sweepTolerance {
		return sweepPiece{}, sweepFailure("Sweep path needs nonzero segments in its sketch plane.")
	}
	if piece.Center == nil {
		direction, err := delta.Unit()
		if err != nil || piece.Angle != 0 {
			return sweepPiece{}, sweepFailure("Invalid straight sweep segment.")
		}
		return sweepPiece{start: a, end: z, startTangent: direction, endTangent: direction, length: delta.Length()}, nil
	}

	center, angle := piece.Center.vec(), float64(piece.Angle)
	radial := a.Sub(center)
	major := radial.Length()
	if !center.IsFinite() || !finite(angle) || math.Abs(angle) >= math.Pi || math.Abs(angle)*major <= sweepTolerance ||
		math.Abs(radial.Dot(normal)) > sweepTolerance {
		return sweepPiece{}, sweepFailure("Use planar sweep arcs shorter than a half turn.")
	}
	if major-radius <= sweepTolerance {
		return sweepPiece{}, sweepFailure("Sweep circle radius must be smaller than each path bend radius.")
	}
	axis := normal.Scale(math.Copysign(1, angle))
	frame, err := geom.NewFrame(center, radial, axis)
	if err != nil {
		return sweepPiece{}, err
	}
	sine, cosine := math.Sincos(math.Abs(angle))
	expectedEnd := frame.ToWorld(geom.Vec3{X: major * cosine, Y: major * sine})
	if expectedEnd.Sub(z).Length() > sweepTolerance {
		return sweepPiece{}, sweepFailure("Sweep path arc endpoints do not match its solved radius and angle.")
	}
	endTangent := frame.YAxis().Scale(cosine).Sub(frame.XAxis().Scale(sine))
	return sweepPiece{start: a, end: z, startTangent: frame.YAxis(), endTangent: endTangent,
		arc: frame, major: major, angle: angle, length: major * math.Abs(angle)}, nil
}

// A circular arc has Hausdorff distance at most its sagitta to each chord.
// Therefore a chord separation above diameter + both sagittae is a sufficient
// proof that the closed radius-neighborhoods of two path pieces are disjoint.
func (p sweepPiece) clearanceChords() ([]geom.Vec3, float64) {
	if p.angle == 0 {
		return []geom.Vec3{p.start, p.end}, 0
	}
	const subdivisions = 32
	step := math.Abs(p.angle) / subdivisions
	points := make([]geom.Vec3, subdivisions+1)
	for i := range points {
		s, c := math.Sincos(float64(i) * step)
		points[i] = p.arc.ToWorld(geom.Vec3{X: c * p.major, Y: s * p.major})
	}
	s := math.Sin(step / 4)
	return points, 2 * p.major * s * s
}

func pointChordDistance(point, start, end geom.Vec3) float64 {
	delta := end.Sub(start)
	t := point.Sub(start).Dot(delta) / delta.Dot(delta)
	return point.Sub(start.Add(delta.Scale(max(0, min(1, t))))).Length()
}

func chordDistance(a, b, c, d, normal geom.Vec3) float64 {
	u, v := b.Sub(a), d.Sub(c)
	denominator := u.Cross(v).Dot(normal)
	if denominator != 0 {
		offset := c.Sub(a)
		t := offset.Cross(v).Dot(normal) / denominator
		s := offset.Cross(u).Dot(normal) / denominator
		if t >= 0 && t <= 1 && s >= 0 && s <= 1 {
			return 0
		}
	}
	return min(pointChordDistance(a, c, d), pointChordDistance(b, c, d),
		pointChordDistance(c, a, b), pointChordDistance(d, a, b))
}

func verifySweepClearance(pieces []sweepPiece, normal geom.Vec3, radius float64) error {
	for i, a := range pieces {
		ap, ae := a.clearanceChords()
		for j, b := range pieces[:i] {
			// Adjacent lines or arcs under pi lie on opposite sides of the
			// common tangent section plane. Bend radius > section radius
			// prevents the torus wall from folding across the plane.
			if i-j == 1 {
				continue
			}
			bp, be := b.clearanceChords()
			clearance := 2*radius + ae + be + 10*sweepTolerance
			for k := 1; k < len(ap); k++ {
				for l := 1; l < len(bp); l++ {
					if !(chordDistance(ap[k-1], ap[k], bp[l-1], bp[l], normal) > clearance) {
						return sweepFailure(fmt.Sprintf("Sweep may self-intersect between path segments %d and %d. Reduce its radius or separate the path.", j+1, i+1))
					}
				}
			}
		}
	}
	return nil
}

type sweepBoundary struct {
	vertices []geom.Vec3
	edges    []parametric.Edge
	faces    []trimmed.Face
}

func (b *sweepBoundary) addRim(frame geom.Frame, radius float64) error {
	circle, err := geom.NewEllipse(frame, radius, radius)
	if err != nil {
		return err
	}
	first := len(b.vertices)
	for k := 0; k < sweepQuadrants; k++ {
		lo, hi := angleAtRim(k), angleAtRim(k+1)
		point, err := circle.Eval(lo)
		if err != nil {
			return err
		}
		b.vertices = append(b.vertices, point)
		b.edges = append(b.edges, parametric.Edge{
			Start: first + k, End: first + (k+1)%sweepQuadrants,
			Curve: circle, Range: parametric.Interval{Min: lo, Max: hi},
		})
	}
	return nil
}

func angleAtRim(i int) float64 {
	return float64(i) * (math.Pi / 2)
}

func (b *sweepBoundary) addCap(frame geom.Frame, rim int, radius float64, reverse bool) error {
	surface, err := geom.NewPlaneSurface(frame)
	if err != nil {
		return err
	}
	face := trimmed.Face{Surface: surface, Reversed: reverse}
	for i := 0; i < sweepQuadrants; i++ {
		arc := trimmed.EllipseUV{
			Cos: geom.Vec2{X: radius}, Sin: geom.Vec2{Y: radius},
			From: angleAtRim(i), To: angleAtRim(i + 1),
		}
		a, err := arc.EvalUV(0)
		if err != nil {
			return err
		}
		z, err := arc.EvalUV(1)
		if err != nil {
			return err
		}
		face.Outer = append(face.Outer, trimmed.Use{Edge: rim*sweepQuadrants + i, Curve: arc, UVStart: a, UVEnd: z})
	}
	b.faces = append(b.faces, face)
	return nil
}

// Each end ring uses a polar chart so a thin annulus has no folds caused
// by chord approximations. Radial edges join the four exact planar sectors.
func (b *sweepBoundary) addTubeEnd(frame geom.Frame, outerRim, innerRim int, radius, inner float64, end bool) error {
	surface, err := parametric.RevolutionSide(frame, geom.Vec2{X: inner}, geom.Vec2{X: radius})
	if err != nil {
		return err
	}
	outer, bore := outerRim*sweepQuadrants, innerRim*sweepQuadrants
	radial := len(b.edges)
	for k := 0; k < sweepQuadrants; k++ {
		from, to := b.vertices[bore+k], b.vertices[outer+k]
		delta := to.Sub(from)
		line, err := geom.NewLine(from, delta)
		if err != nil {
			return err
		}
		b.edges = append(b.edges, parametric.Edge{Start: bore + k, End: outer + k, Curve: line, Range: parametric.Interval{Max: delta.Length()}})
	}
	for k := 0; k < sweepQuadrants; k++ {
		lo, hi := angleAtRim(k), angleAtRim(k+1)
		a, z, q, r := geom.Vec2{X: lo}, geom.Vec2{X: hi}, geom.Vec2{X: hi, Y: 1}, geom.Vec2{X: lo, Y: 1}
		b.faces = append(b.faces, trimmed.Face{Surface: surface, Reversed: end, Outer: []trimmed.Use{
			{Edge: bore + k, UVStart: a, UVEnd: z},
			{Edge: radial + (k+1)%sweepQuadrants, UVStart: z, UVEnd: q},
			{Edge: outer + k, Reversed: true, UVStart: q, UVEnd: r},
			{Edge: radial + k, Reversed: true, UVStart: r, UVEnd: a},
		}})
	}
	return nil
}

func (b *sweepBoundary) addWalls(p sweepPiece, start geom.Frame, rim int, radius float64, inside bool) error {
	var surface geom.Surface
	var err error
	span := p.length
	uv := func(theta, t float64) geom.Vec2 { return geom.Vec2{X: theta, Y: t} }
	// The torus U parameter advances along the bend and its V parameter
	// advances across the section, relative to the outward bend radius.
	// Using theta measured from the common sketch normal gives the same
	// four quarter-circles at straight and turned joints in either direction.
	meridian := math.Pi / 2
	if p.angle == 0 {
		surface, err = geom.NewCylinderSurface(start, radius)
	} else {
		span = math.Abs(p.angle)
		if p.angle < 0 {
			meridian = 3 * math.Pi / 2
		}
		uv = func(theta, t float64) geom.Vec2 { return geom.Vec2{X: t, Y: meridian - theta} }
		surface, err = geom.NewTorusSurface(p.arc, p.major, radius)
	}
	if err != nil {
		return err
	}
	firstRail := len(b.edges)
	oldRim := rim * sweepQuadrants
	newRim := oldRim + sweepQuadrants
	for k := 0; k < sweepQuadrants; k++ {
		var curve geom.Curve
		if p.angle == 0 {
			curve, err = geom.NewLine(b.vertices[oldRim+k], start.ZAxis())
		} else {
			s, c := math.Sincos(meridian - angleAtRim(k))
			offset := p.arc.Origin().Add(p.arc.ZAxis().Scale(radius * s))
			f, frameError := geom.NewFrame(offset, p.arc.XAxis(), p.arc.ZAxis())
			if frameError != nil {
				return frameError
			}
			curve, err = geom.NewEllipse(f, p.major+radius*c, p.major+radius*c)
		}
		if err != nil {
			return err
		}
		b.edges = append(b.edges, parametric.Edge{Start: oldRim + k, End: newRim + k, Curve: curve, Range: parametric.Interval{Max: span}})
	}
	for k := 0; k < sweepQuadrants; k++ {
		lo, hi := angleAtRim(k), angleAtRim(k+1)
		a, z, q, r := uv(lo, 0), uv(hi, 0), uv(hi, span), uv(lo, span)
		b.faces = append(b.faces, trimmed.Face{Surface: surface, Reversed: inside, Outer: []trimmed.Use{
			{Edge: oldRim + k, UVStart: a, UVEnd: z},
			{Edge: firstRail + (k+1)%sweepQuadrants, UVStart: z, UVEnd: q},
			{Edge: newRim + k, Reversed: true, UVStart: q, UVEnd: r},
			{Edge: firstRail + k, Reversed: true, UVStart: r, UVEnd: a},
		}})
	}
	return nil
}

func (b *Bridge) sweepChain(ctx context.Context, q request) (Shape, error) {
	radius := float64(q.Radius)
	hollow := q.Op == "hollowSweep"
	minimum := 2
	if hollow {
		minimum = 1
	}
	if q.Normal == nil || len(q.SweepPath) < minimum || len(q.SweepPath) > maxSweepSegments ||
		!finite(radius) || radius <= sweepTolerance {
		return Shape{}, sweepFailure(fmt.Sprintf("Sweep needs a positive circle radius and %d–16 path segments.", minimum))
	}
	wall, inner := 0.0, 0.0
	if hollow {
		wall = float64(q.SweepWallThickness.value)
		inner = radius - wall
		if !q.SweepWallThickness.set || !finite(wall) || wall <= sweepTolerance || inner <= sweepTolerance {
			return Shape{}, sweepFailure("Sweep wall thickness must be positive and smaller than the circle radius, leaving an open bore.")
		}
	}
	normal, err := q.Normal.vec().Unit()
	if err != nil {
		return Shape{}, sweepFailure("Sweep needs a usable path plane.")
	}
	pieces := make([]sweepPiece, len(q.SweepPath))
	length := 0.0
	for i, source := range q.SweepPath {
		p, err := sweptPathPiece(source, normal, radius)
		if err != nil {
			return Shape{}, err
		}
		if i > 0 {
			origin := pieces[0].start
			if math.Abs(p.start.Sub(origin).Dot(normal)) > sweepTolerance ||
				math.Abs(p.end.Sub(origin).Dot(normal)) > sweepTolerance ||
				p.angle != 0 && math.Abs(p.arc.Origin().Sub(origin).Dot(normal)) > sweepTolerance {
				return Shape{}, sweepFailure("Keep all sweep segments in one sketch plane.")
			}
			previous := pieces[i-1]
			if p.start.Sub(previous.end).Length() > sweepTolerance {
				return Shape{}, sweepFailure("Sweep path has a gap. Connect adjacent endpoints.")
			}
			if p.startTangent.Sub(previous.endTangent).Length() > sweepAngularTolerance {
				return Shape{}, sweepFailure("Sweep path is not tangent at a join. Align the line and arc directions.")
			}
		}
		pieces[i] = p
		length += p.length
	}
	if err := verifySweepClearance(pieces, normal, radius); err != nil {
		return Shape{}, err
	}

	boundary := sweepBoundary{}
	start, err := geom.NewFrame(pieces[0].start, normal, pieces[0].startTangent)
	if err != nil {
		return Shape{}, err
	}
	frames := []geom.Frame{start}
	for _, p := range pieces {
		frame, err := geom.NewFrame(p.end, normal, p.endTangent)
		if err != nil {
			return Shape{}, err
		}
		frames = append(frames, frame)
	}
	// Reserve contiguous rim edge IDs for both walls before adding the
	// longitudinal edges. At each end, one annular face joins the walls.
	for _, frame := range frames {
		if err = boundary.addRim(frame, radius); err != nil {
			return Shape{}, err
		}
	}
	innerStart := len(frames)
	if hollow {
		for _, frame := range frames {
			if err = boundary.addRim(frame, inner); err != nil {
				return Shape{}, err
			}
		}
	}
	for i, p := range pieces {
		if err = boundary.addWalls(p, frames[i], i, radius, false); err != nil {
			return Shape{}, err
		}
		if hollow {
			if err = boundary.addWalls(p, frames[i], innerStart+i, inner, true); err != nil {
				return Shape{}, err
			}
		}
	}
	end := len(pieces)
	if hollow {
		if err = boundary.addTubeEnd(start, 0, innerStart, radius, inner, false); err != nil {
			return Shape{}, err
		}
		if err = boundary.addTubeEnd(frames[end], end, innerStart+end, radius, inner, true); err != nil {
			return Shape{}, err
		}
	} else {
		if err = boundary.addCap(start, 0, radius, true); err != nil {
			return Shape{}, err
		}
		if err = boundary.addCap(frames[end], end, radius, false); err != nil {
			return Shape{}, err
		}
	}

	solid, err := trimmed.NewSolidContext(ctx, boundary.vertices, boundary.edges, boundary.faces, sweepTolerance)
	if err != nil {
		return Shape{}, fmt.Errorf("Sweep boundary: %w", err)
	}
	mass, err := solid.MassProperties(ctx, parametric.IntegrationOptions{RelativeTolerance: 1e-8})
	if err != nil {
		return Shape{}, fmt.Errorf("Sweep volume: %w", err)
	}
	endArea := math.Pi * radius * radius
	if hollow {
		endArea = math.Pi * wall * (radius + inner)
	}
	volume := endArea * length
	area := 2*math.Pi*(radius+inner)*length + 2*endArea
	within := func(actual, expected float64) bool {
		return math.Abs(actual-expected) <= max(1e-7, expected*1e-7)
	}
	if !within(mass.Volume, volume) || !within(mass.Area, area) {
		return Shape{}, sweepFailure("Sweep boundary did not retain the expected native volume and area.")
	}
	if hollow {
		tube := &sweepTube{pieces: pieces, frames: frames, radius: radius, inner: inner, placement: geom.Identity()}
		return b.putAnalyticBody(&analyticBody{solid: solid, volume: volume, area: area, sweepTube: tube})
	}
	return b.putAnalytic(solid, volume, area)
}

// A tube retains its exact sweep charts. Sampling them on a common angular
// grid pairs every cap, wall and seam vertex, even with a very thin wall.
type sweepTube struct {
	pieces        []sweepPiece
	frames        []geom.Frame
	radius, inner float64
	placement     geom.Affine
}

func sweepTubeSteps(angle, radius float64, o parametric.TessellationOptions) (int, error) {
	// Allow one quarter of the deflection for interpolating in each
	// circular direction. The remaining half bounds interpolation across
	// a diagonal. The mid-angle facet normals use both of the angular steps.
	step := min(o.Angle, math.Sqrt(2*o.Deflection/radius))
	n := math.Ceil(angle / step)
	if !finite(n) || n > float64(o.MaxSubdivisions) {
		return 0, parametric.ErrBudget
	}
	return max(1, int(n)), nil
}

func (tube *sweepTube) tessellate(o parametric.TessellationOptions) (mesh.Mesh, error) {
	quadrant, err := sweepTubeSteps(math.Pi/2, tube.radius, o)
	if err != nil {
		return mesh.Mesh{}, err
	}
	ring := sweepQuadrants * quadrant
	steps := make([]int, len(tube.pieces))
	sections := 1
	for i, p := range tube.pieces {
		steps[i] = 1
		if p.angle != 0 {
			steps[i], err = sweepTubeSteps(math.Abs(p.angle), p.major+tube.radius, o)
			if err != nil {
				return mesh.Mesh{}, err
			}
		}
		sections += steps[i]
	}
	if ring > o.MaxSubdivisions || sections > o.MaxTriangles/(4*ring) {
		return mesh.Mesh{}, parametric.ErrBudget
	}

	out := mesh.Mesh{Vertices: make([]geom.Vec3, 0, 2*ring*sections), Triangles: make([][3]int, 0, 4*ring*sections)}
	// Consecutive ring indices are outer, inner for each section.
	addSection := func(frame geom.Frame) {
		for _, r := range []float64{tube.radius, tube.inner} {
			for j := 0; j < ring; j++ {
				sine, cosine := math.Sincos(2 * math.Pi * float64(j) / float64(ring))
				out.Vertices = append(out.Vertices, frame.ToWorld(geom.Vec3{X: r * cosine, Y: r * sine}))
			}
		}
	}
	addSection(tube.frames[0])
	for i, p := range tube.pieces {
		for k := 1; k < steps[i]; k++ {
			sine, cosine := math.Sincos(math.Abs(p.angle) * float64(k) / float64(steps[i]))
			tangent := p.arc.YAxis().Scale(cosine).Sub(p.arc.XAxis().Scale(sine))
			center := p.arc.ToWorld(geom.Vec3{X: p.major * cosine, Y: p.major * sine})
			frame, err := geom.NewFrame(center, tube.frames[i].XAxis(), tangent)
			if err != nil {
				return mesh.Mesh{}, err
			}
			addSection(frame)
		}
		addSection(tube.frames[i+1])
	}
	quad := func(a, b, c, d int, reverse bool) {
		if reverse {
			b, d = d, b
		}
		out.Triangles = append(out.Triangles, [3]int{a, b, c}, [3]int{a, c, d})
	}
	for j := 0; j < ring; j++ {
		next := (j + 1) % ring
		for i := 1; i < sections; i++ {
			previous, current := 2*ring*(i-1), 2*ring*i
			quad(previous+j, previous+next, current+next, current+j, false)
			quad(previous+ring+j, previous+ring+next, current+ring+next, current+ring+j, true)
		}
		last := 2 * ring * (sections - 1)
		quad(j, ring+j, ring+next, next, false)
		quad(last+j, last+ring+j, last+ring+next, last+next, true)
	}
	if tube.placement != geom.Identity() {
		out, err = out.Transformed(tube.placement)
		if err != nil {
			return mesh.Mesh{}, err
		}
	}
	return out, out.ValidateSolid()
}
