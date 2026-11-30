import type { CadDocument } from "../document/schema";
import { transformPoint, type AvailableFace } from "../sketch/planes";
import type { SketchProfile } from "../sketch/profileDetection";
import type { AvailablePocketEdge } from "../worker/workerProtocol";

/** The native pocket-floor proof matches the entire ordered, straight boundary
 * of a single finite face. Only those already-proved boundaries are measurable. */
export function currentNativePocketEdges(
  document: CadDocument, faces: readonly AvailableFace[],
  profiles: ReadonlyMap<string, SketchProfile>,
): AvailablePocketEdge[] {
  const edges: AvailablePocketEdge[] = [];
  for (const face of faces) {
    if (face.role !== "pocketFloor" || !face.bodyId) continue;
    const owner = document.features.find(feature => feature.id === face.featureId);
    if (!owner) continue;
    for (const segment of profiles.get(face.id)?.outerLoop.segments ?? []) {
      if (segment.type !== "line") continue;
      if (edges.length >= 128) return edges;
      edges.push({
        id: `pocket:${owner.id}:floor:${segment.id}`,
        bodyId: face.bodyId,
        label: `${owner.name} — pocket floor edge ${segment.id}`,
        start: transformPoint(face.transform, segment.start.x, segment.start.y),
        end: transformPoint(face.transform, segment.end.x, segment.end.y),
      });
    }
  }
  return edges;
}
