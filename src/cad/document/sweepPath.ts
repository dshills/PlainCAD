export const MAX_SWEEP_SEGMENTS = 16;

export function validSweepPathIds(ids: unknown): ids is string[] {
  return Array.isArray(ids) && ids.length >= 1 && ids.length <= MAX_SWEEP_SEGMENTS &&
    ids.every(id => typeof id === "string" && id.trim().length > 0 && id.length <= 300) &&
    new Set(ids).size === ids.length;
}
