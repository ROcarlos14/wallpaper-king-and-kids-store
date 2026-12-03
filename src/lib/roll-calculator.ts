import { WallpaperSpecs } from "./types";

export type LengthUnit = "m" | "ft";

export interface RollCalcInput {
  wallWidth: number;
  wallHeight: number;
  wallCount: number;
  unit: LengthUnit;
  doorsCount: number;
  windowsCount: number;
  wastagePercent: 10 | 15;
  specs: WallpaperSpecs;
  pricePerRollUgx: number;
}

export interface RollCalcResult {
  widthMeters: number;
  heightMeters: number;
  grossWallAreaM2: number;
  openingsAreaM2: number;
  netWallAreaM2: number;
  effectiveDropHeightM: number;
  stripsNeeded: number;
  stripsPerRoll: number;
  rollsRecommended: number;
  rollCoverageM2: number;
  gluePacketsNeeded: number;
  totalWallpaperCostUgx: number;
  glueCostUgx: number;
  summaryText: string;
}

const FT_TO_M = 0.3048;
const STANDARD_DOOR_AREA_M2 = 0.9 * 2.1; // 1.89 m²
const STANDARD_WINDOW_AREA_M2 = 1.2 * 1.2; // 1.44 m²
const GLUE_PACKET_PRICE_UGX = 15000; // Covers up to 4 standard rolls

export function calculateWallpaperRolls(input: RollCalcInput): RollCalcResult {
  const safeWidth = Math.max(0.5, Number.isFinite(input.wallWidth) ? input.wallWidth : 3.2);
  const safeHeight = Math.max(0.5, Number.isFinite(input.wallHeight) ? input.wallHeight : 2.7);
  const safeWalls = Math.max(1, Math.min(10, Math.round(input.wallCount || 1)));

  const widthMeters = input.unit === "ft" ? safeWidth * FT_TO_M : safeWidth;
  const heightMeters = input.unit === "ft" ? safeHeight * FT_TO_M : safeHeight;

  const totalWidthMeters = widthMeters * safeWalls;
  const grossWallAreaM2 = totalWidthMeters * heightMeters;

  const openingsAreaM2 =
    Math.max(0, input.doorsCount) * STANDARD_DOOR_AREA_M2 +
    Math.max(0, input.windowsCount) * STANDARD_WINDOW_AREA_M2;

  // Never deduct more than 65% of gross wall area so narrow strips above doors/windows remain covered
  const cappedDeduction = Math.min(openingsAreaM2, grossWallAreaM2 * 0.65);
  const netWallAreaM2 = Math.max(1.2, grossWallAreaM2 - cappedDeduction);

  const repeatM = (input.specs.patternRepeatCm || 0) / 100;
  // Effective drop height accounts for pattern repeat alignment + 8cm top/bottom trimming allowance
  const trimAllowanceM = 0.08;
  let effectiveDropHeightM = heightMeters + trimAllowanceM;
  if (repeatM > 0) {
    effectiveDropHeightM = Math.ceil(effectiveDropHeightM / repeatM) * repeatM;
  }

  // Strip-based calculation (professional wallpaper installer method)
  const openingWidthEquivalent = cappedDeduction / Math.max(heightMeters, 1);
  const effectiveWallWidthM = Math.max(
    input.specs.rollWidthM,
    (totalWidthMeters - openingWidthEquivalent * 0.75) * (1 + input.wastagePercent / 100)
  );

  const stripsNeeded = Math.max(1, Math.ceil(effectiveWallWidthM / input.specs.rollWidthM));
  const rawStripsPerRoll = Math.floor(input.specs.rollLengthM / effectiveDropHeightM);

  let rollsRecommended: number;
  if (rawStripsPerRoll >= 1) {
    rollsRecommended = Math.max(1, Math.ceil(stripsNeeded / rawStripsPerRoll));
  } else {
    // Very tall ceiling exceeding 1 roll length: fallback to area + repeat + wastage
    const areaWithWaste =
      netWallAreaM2 * (1 + input.wastagePercent / 100) * (repeatM > 0 ? 1.12 : 1);
    const singleRollArea = input.specs.rollWidthM * input.specs.rollLengthM;
    rollsRecommended = Math.max(1, Math.ceil(areaWithWaste / singleRollArea));
  }

  const stripsPerRoll = Math.max(1, rawStripsPerRoll);
  const rollCoverageM2 = Number((input.specs.rollWidthM * input.specs.rollLengthM).toFixed(2));

  const gluePacketsNeeded =
    input.specs.application === "paste-the-wall" ? Math.ceil(rollsRecommended / 4) : 0;
  const glueCostUgx = gluePacketsNeeded * GLUE_PACKET_PRICE_UGX;
  const totalWallpaperCostUgx = rollsRecommended * input.pricePerRollUgx;

  const dimLabel =
    input.unit === "ft"
      ? `${safeWidth}ft × ${safeHeight}ft`
      : `${widthMeters.toFixed(1)}m × ${heightMeters.toFixed(1)}m`;

  const summaryText = `${rollsRecommended} roll${rollsRecommended > 1 ? "s" : ""} for ${
    safeWalls > 1 ? `${safeWalls} walls (${dimLabel} each)` : `wall ${dimLabel}`
  } (${netWallAreaM2.toFixed(1)} m², +${input.wastagePercent}% buffer)`;

  return {
    widthMeters: Number(widthMeters.toFixed(2)),
    heightMeters: Number(heightMeters.toFixed(2)),
    grossWallAreaM2: Number(grossWallAreaM2.toFixed(2)),
    openingsAreaM2: Number(cappedDeduction.toFixed(2)),
    netWallAreaM2: Number(netWallAreaM2.toFixed(2)),
    effectiveDropHeightM: Number(effectiveDropHeightM.toFixed(2)),
    stripsNeeded,
    stripsPerRoll,
    rollsRecommended,
    rollCoverageM2,
    gluePacketsNeeded,
    totalWallpaperCostUgx,
    glueCostUgx,
    summaryText,
  };
}
