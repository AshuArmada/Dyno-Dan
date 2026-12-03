import { REGION_PRESETS } from "../engine";
import type { RegionId, RegionPreset } from "../engine";

export { REGION_PRESETS };
export type { RegionId, RegionPreset };

export const REGION_LIST: readonly RegionPreset[] = Object.values(REGION_PRESETS);

export function getRegionPreset(regionId: RegionId): RegionPreset {
  return REGION_PRESETS[regionId];
}
