import {TileType} from './TileType';

export type HazardSeverity = 'none' | 'mild' | 'severe';

export function hazardSeverity(type: TileType | undefined): HazardSeverity {
  switch (type) {
  case TileType.DUST_STORM_MILD:
  case TileType.EROSION_MILD:
    return 'mild';

  case TileType.DUST_STORM_SEVERE:
  case TileType.EROSION_SEVERE:
    return 'severe';

  default:
    return 'none';
  }
}

/**
 * The severity a hazard has when a tile lands on it or beside it: `madeSevere` names the mild types the play's own
 * raise turns severe first (the server's `AresHazards.madeSevereBy`, #267). The ONE reading of it — the cell's price,
 * its rating and its preview's breakdown all go through here.
 */
export function hazardSeverityWhenPlaced(type: TileType | undefined, madeSevere: ReadonlyArray<TileType> | undefined): HazardSeverity {
  return type !== undefined && madeSevere?.includes(type) === true ? 'severe' : hazardSeverity(type);
}

export const HAZARD_STEPS: Record<HazardSeverity, number> = {
  'none': 0,
  'mild': 1,
  'severe': 2,
} as const;
