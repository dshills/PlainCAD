package plaincadbridge

import (
	"context"
	"errors"
	"fmt"
	"math"

	"plainsolid/csg/poly"
	"plainsolid/geom"
)

type splitBodyResult struct {
	Negative Shape `json:"negative"`
	Positive Shape `json:"positive"`
}

// Split only native planar B-reps. Both pieces are embedded, measured and
// counted before either handle is published.
func (b *Bridge) splitBody(ctx context.Context, q request) (splitBodyResult, error) {
	var result splitBodyResult
	if q.Origin == nil || q.Normal == nil {
		return result, errors.New("Split Body requires a plane origin and normal.")
	}
	source, err := b.get(q.Handle)
	if err != nil {
		return result, err
	}
	if !source.planar() || source.result.GeometryAssertions.SolidCount != 1 {
		return result, errors.New("Split Body requires one native planar solid. Curved boundaries are unsupported.")
	}
	if len(b.shapes)+2 > MaxHandles {
		return result, &failureError{"LIMIT", "dispose shapes before allocating both split halves"}
	}
	plane, err := geom.NewPlane(q.Origin.vec(), q.Normal.vec())
	if err != nil {
		return result, err
	}
	negative, positive, err := poly.SplitPlane(ctx, source.solid, plane, poly.Options{})
	if err != nil {
		return result, fmt.Errorf("Planar split: %w", err)
	}
	lo, err := provePlanar(negative)
	if err != nil {
		return result, err
	}
	hi, err := provePlanar(positive)
	if err != nil {
		return result, err
	}
	a, c, input := lo.GeometryAssertions, hi.GeometryAssertions, source.result.GeometryAssertions
	if !a.Valid || !c.Valid || a.SolidCount != 1 || c.SolidCount != 1 || a.Volume <= 0 || c.Volume <= 0 {
		return result, errors.New("Move the plane through the body so each side contains one connected solid with positive volume.")
	}
	if total := a.Volume + c.Volume; !finite(total) || math.Abs(total-input.Volume) > math.Max(1e-9, input.Volume*1e-10) {
		return result, errors.New("The two native split volumes do not conserve the source volume.")
	}
	result.Negative, err = b.publish(stored{solid: negative, result: lo})
	if err != nil {
		return splitBodyResult{}, err
	}
	result.Positive, err = b.publish(stored{solid: positive, result: hi})
	if err != nil {
		delete(b.shapes, result.Negative.Handle)
		return splitBodyResult{}, err
	}
	return result, nil
}
