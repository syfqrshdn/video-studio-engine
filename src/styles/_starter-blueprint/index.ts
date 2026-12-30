import type { StyleKit } from "../../engine/types";
import {
  BlueprintBackdrop,
  BlueprintCalloutOverlay,
  BlueprintCtaCard,
  BlueprintHeadlineCard,
  BlueprintMetricBadge,
} from "./components";
import { BLUEPRINT_TOKENS } from "./tokens";

export const starterBlueprintKit: StyleKit = {
  id: "_starter-blueprint",
  displayName: "CAD Blueprint Telemetry",
  summary:
    "Dark navy technical drafting grid, hairline @remotion/paths L-callouts, monospace tags, and telemetry rings.",
  recommendedFor: [
    "Tech gadgets & accessories",
    "Power tools & desk gear",
    "Spec-heavy / engineering-proof affiliate demos",
  ],
  tokens: BLUEPRINT_TOKENS,
  components: {
    Backdrop: BlueprintBackdrop,
    HeadlineCard: BlueprintHeadlineCard,
    CalloutOverlay: BlueprintCalloutOverlay,
    MetricBadge: BlueprintMetricBadge,
    CtaCard: BlueprintCtaCard,
  },
};
