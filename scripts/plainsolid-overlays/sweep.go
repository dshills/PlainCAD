package plaincadbridge

import (
	"context"
	"fmt"
	"math"

	"plainsolid/brep/parametric"
	"plainsolid/brep/trimmed"
	"plainsolid/geom"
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

func (b *sweepBoundary) addWalls(p sweepPiece, start geom.Frame, rim int, radius float64) error {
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
		b.faces = append(b.faces, trimmed.Face{Surface: surface, Outer: []trimmed.Use{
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
	if q.Normal == nil || len(q.SweepPath) < 2 || len(q.SweepPath) > maxSweepSegments ||
		!finite(radius) || radius <= sweepTolerance {
		return Shape{}, sweepFailure("Sweep needs a positive circle radius and 2–16 path segments.")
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
	if err = boundary.addRim(start, radius); err != nil {
		return Shape{}, err
	}
	// Create all shared circular edges before adding any longitudinal edges.
	frames := []geom.Frame{start}
	for _, p := range pieces {
		frame, err := geom.NewFrame(p.end, normal, p.endTangent)
		if err != nil {
			return Shape{}, err
		}
		frames = append(frames, frame)
		if err = boundary.addRim(frame, radius); err != nil {
			return Shape{}, err
		}
	}
	for i, p := range pieces {
		if err = boundary.addWalls(p, frames[i], i, radius); err != nil {
			return Shape{}, err
		}
	}
	if err = boundary.addCap(start, 0, radius, true); err != nil {
		return Shape{}, err
	}
	if err = boundary.addCap(frames[len(pieces)], len(pieces), radius, false); err != nil {
		return Shape{}, err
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
	volume := endArea * length
	area := 2*math.Pi*radius*length + 2*endArea
	within := func(actual, expected float64) bool {
		return math.Abs(actual-expected) <= max(1e-7, expected*1e-7)
	}
	if !within(mass.Volume, volume) || !within(mass.Area, area) {
		return Shape{}, sweepFailure("Sweep boundary did not retain the expected native volume and area.")
	}
	return b.putAnalytic(solid, volume, area)
}
