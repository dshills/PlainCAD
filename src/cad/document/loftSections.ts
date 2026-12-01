import type { LoftFeature } from "./schema";

/** Bound native tessellation and saved references, including both ends. */
export const MAX_LOFT_SECTIONS = 8;

export function loftSections(feature: LoftFeature) {
  return [
    { sketchId: feature.sketchId, profileId: feature.profileId },
    ...(feature.intermediateSections ?? []),
    { sketchId: feature.endSketchId, profileId: feature.endProfileId },
  ];
}

export function validLoftIntermediateSections(sections: unknown): sections is NonNullable<LoftFeature["intermediateSections"]> {
  const id = (value: unknown) => typeof value === "string" && value.trim().length > 0 && value.length <= 300;
  return Array.isArray(sections) && sections.length > 0 && sections.length <= MAX_LOFT_SECTIONS - 2 &&
    sections.every(section => section && id(section.sketchId) && id(section.profileId));
}
