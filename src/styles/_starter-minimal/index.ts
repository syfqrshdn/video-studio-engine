import type { StyleKit } from "../../engine/types";
import {
  MinimalBackdrop,
  MinimalCalloutOverlay,
  MinimalCtaCard,
  MinimalHeadlineCard,
  MinimalMetricBadge,
} from "./components";
import { MINIMAL_TOKENS } from "./tokens";

export const starterMinimalKit: StyleKit = {
  id: "_starter-minimal",
  displayName: "Editorial Warm Minimal",
  summary:
    "Warm-white editorial layout, bold grotesk typography, tilted ink-bordered cards, and animated highlighter swipe.",
  recommendedFor: [
    "Home & kitchen essentials",
    "Skincare, wellness & lifestyle",
    "Clean modern DTC / aesthetic gifts",
  ],
  tokens: MINIMAL_TOKENS,
  components: {
    Backdrop: MinimalBackdrop,
    HeadlineCard: MinimalHeadlineCard,
    CalloutOverlay: MinimalCalloutOverlay,
    MetricBadge: MinimalMetricBadge,
    CtaCard: MinimalCtaCard,
  },
};
