import type { GridZone } from "../schema/projectSchema";
import { clampRectToSafeZone, type SafeRect } from "./safeZones";

export type GridZoneGeometry = {
  readonly zone: GridZone;
  readonly label: string;
  /** Pulsing pointer anchor coordinate on the 1080x1920 product canvas */
  readonly anchor: { readonly x: number; readonly y: number };
  /** Intermediate leader-line elbow point */
  readonly elbow: { readonly x: number; readonly y: number };
  /** Safe-zone-verified callout card bounding box */
  readonly cardBox: SafeRect;
  /** Preferred text alignment inside the callout card */
  readonly align: "left" | "center" | "right";
};

const CARD_W = 350;
const CARD_H = 104;

function defineZone(
  zone: GridZone,
  label: string,
  anchor: { readonly x: number; readonly y: number },
  elbow: { readonly x: number; readonly y: number },
  rawCard: SafeRect,
  align: "left" | "center" | "right",
): GridZoneGeometry {
  return {
    zone,
    label,
    anchor,
    elbow,
    cardBox: clampRectToSafeZone(rawCard, 12),
    align,
  };
}

/**
 * 9 Grid Preset Zones mapped across the 1080x1920 safe viewport.
 * Every auto-routed callout card box is pre-clamped so zero zones clip into
 * top (0..220), right-rail (x>910, y:680..1580), or bottom (y>1460) dead zones.
 */
export const GRID_ZONES: Record<GridZone, GridZoneGeometry> = {
  "top-left": defineZone(
    "top-left",
    "Top Left",
    { x: 330, y: 690 },
    { x: 245, y: 580 },
    { x: 56, y: 468, width: CARD_W, height: CARD_H },
    "left",
  ),
  "top-center": defineZone(
    "top-center",
    "Top Center",
    { x: 510, y: 660 },
    { x: 510, y: 575 },
    { x: 335, y: 460, width: CARD_W, height: CARD_H },
    "center",
  ),
  "top-right": defineZone(
    "top-right",
    "Top Right",
    { x: 690, y: 690 },
    { x: 745, y: 580 },
    { x: 640, y: 468, width: CARD_W, height: CARD_H },
    "right",
  ),
  "mid-left": defineZone(
    "mid-left",
    "Mid Left",
    { x: 335, y: 920 },
    { x: 240, y: 865 },
    { x: 56, y: 785, width: 320, height: CARD_H },
    "left",
  ),
  center: defineZone(
    "center",
    "Center",
    { x: 495, y: 930 },
    { x: 495, y: 1030 },
    { x: 315, y: 1055, width: CARD_W, height: CARD_H },
    "center",
  ),
  "mid-right": defineZone(
    "mid-right",
    "Mid Right",
    { x: 635, y: 920 },
    { x: 705, y: 865 },
    { x: 568, y: 785, width: 320, height: CARD_H },
    "right",
  ),
  "bottom-left": defineZone(
    "bottom-left",
    "Bottom Left",
    { x: 335, y: 1120 },
    { x: 255, y: 1245 },
    { x: 56, y: 1295, width: CARD_W, height: CARD_H },
    "left",
  ),
  "bottom-center": defineZone(
    "bottom-center",
    "Bottom Center",
    { x: 485, y: 1135 },
    { x: 485, y: 1240 },
    { x: 310, y: 1295, width: CARD_W, height: CARD_H },
    "center",
  ),
  "bottom-right": defineZone(
    "bottom-right",
    "Bottom Right",
    { x: 650, y: 1120 },
    { x: 715, y: 1245 },
    { x: 540, y: 1295, width: CARD_W, height: CARD_H },
    "right",
  ),
};

export const GRID_ZONE_LIST: readonly GridZone[] = [
  "top-left",
  "top-center",
  "top-right",
  "mid-left",
  "center",
  "mid-right",
  "bottom-left",
  "bottom-center",
  "bottom-right",
];

export function getGridZoneGeometry(zone: GridZone): GridZoneGeometry {
  return GRID_ZONES[zone];
}
