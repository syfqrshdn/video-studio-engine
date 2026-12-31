import type React from "react";
import { AbsoluteFill } from "remotion";
import { GRID_ZONE_LIST, GRID_ZONES } from "../presets/gridZones";
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  TIKTOK_DEAD_ZONES,
  TIKTOK_SAFE_BOUNDS,
} from "../presets/safeZones";

export type SafeZoneOverlayProps = {
  readonly showSafeZones: boolean;
  readonly showGridZones: boolean;
};

/**
 * Interactive Studio / Audit visual overlay rendering exact TikTok Shop dead zones
 * and all 9 safe-zone-clamped Grid Preset Zones on the 1080x1920 logical canvas.
 */
export const SafeZoneOverlay: React.FC<SafeZoneOverlayProps> = ({
  showSafeZones,
  showGridZones,
}) => {
  if (!showSafeZones && !showGridZones) {
    return null;
  }

  return (
    <AbsoluteFill style={{ pointerEvents: "none", zIndex: 100 }}>
      {showSafeZones ? (
        <svg
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          viewBox={`0 0 ${CANVAS_WIDTH} ${CANVAS_HEIGHT}`}
          style={{ position: "absolute", inset: 0 }}
        >
          {/* Top Dead Zone: y 0..220 */}
          <rect
            x={TIKTOK_DEAD_ZONES.top.x}
            y={TIKTOK_DEAD_ZONES.top.y}
            width={TIKTOK_DEAD_ZONES.top.width}
            height={TIKTOK_DEAD_ZONES.top.height}
            fill="rgba(239, 68, 68, 0.28)"
            stroke="#EF4444"
            strokeWidth={2}
          />
          <text
            x={540}
            y={122}
            textAnchor="middle"
            fill="#FCA5A5"
            fontSize={24}
            fontWeight={700}
            fontFamily="ui-monospace, monospace"
          >
            TOP DEAD ZONE (0..220) — STATUS / TABS
          </text>

          {/* Right Dead Zone: x 910..1080, y 680..1580 */}
          <rect
            x={TIKTOK_DEAD_ZONES.right.x}
            y={TIKTOK_DEAD_ZONES.right.y}
            width={TIKTOK_DEAD_ZONES.right.width}
            height={TIKTOK_DEAD_ZONES.right.height}
            fill="rgba(239, 68, 68, 0.28)"
            stroke="#EF4444"
            strokeWidth={2}
          />
          <text
            x={995}
            y={1120}
            textAnchor="middle"
            fill="#FCA5A5"
            fontSize={20}
            fontWeight={700}
            fontFamily="ui-monospace, monospace"
            transform="rotate(-90 995 1120)"
          >
            RIGHT RAIL (910..1080)
          </text>

          {/* Bottom Dead Zone: y 1460..1920 */}
          <rect
            x={TIKTOK_DEAD_ZONES.bottom.x}
            y={TIKTOK_DEAD_ZONES.bottom.y}
            width={TIKTOK_DEAD_ZONES.bottom.width}
            height={TIKTOK_DEAD_ZONES.bottom.height}
            fill="rgba(239, 68, 68, 0.28)"
            stroke="#EF4444"
            strokeWidth={2}
          />
          <text
            x={540}
            y={1690}
            textAnchor="middle"
            fill="#FCA5A5"
            fontSize={24}
            fontWeight={700}
            fontFamily="ui-monospace, monospace"
          >
            BOTTOM DEAD ZONE (1460..1920) — BEG KUNING / CAPTIONS
          </text>

          {/* Validated Green Safe Frame */}
          <rect
            x={TIKTOK_SAFE_BOUNDS.left}
            y={TIKTOK_SAFE_BOUNDS.top}
            width={TIKTOK_SAFE_BOUNDS.width}
            height={TIKTOK_SAFE_BOUNDS.height}
            fill="none"
            stroke="#22C55E"
            strokeWidth={3}
            strokeDasharray="14 10"
          />
        </svg>
      ) : null}

      {showGridZones ? (
        <svg
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          viewBox={`0 0 ${CANVAS_WIDTH} ${CANVAS_HEIGHT}`}
          style={{ position: "absolute", inset: 0 }}
        >
          {GRID_ZONE_LIST.map((zoneId) => {
            const g = GRID_ZONES[zoneId];
            return (
              <g key={zoneId}>
                <circle
                  cx={g.anchor.x}
                  cy={g.anchor.y}
                  r={10}
                  fill="rgba(56, 189, 248, 0.3)"
                  stroke="#38BDF8"
                  strokeWidth={2.5}
                />
                <text
                  x={g.anchor.x}
                  y={g.anchor.y - 16}
                  textAnchor="middle"
                  fill="#7DD3FC"
                  fontSize={18}
                  fontWeight={700}
                  fontFamily="ui-monospace, monospace"
                >
                  {zoneId}
                </text>
              </g>
            );
          })}
        </svg>
      ) : null}
    </AbsoluteFill>
  );
};
