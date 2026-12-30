import type { StyleKit } from "../../engine/types";
import {
  NativeUgcBackdrop,
  NativeUgcCalloutOverlay,
  NativeUgcComparisonFrame,
  NativeUgcCtaCard,
  NativeUgcHeadlineCard,
  NativeUgcMetricBadge,
} from "./components";
import { NATIVE_UGC_TOKENS } from "./tokens";

export const starterNativeUgcKit: StyleKit = {
  id: "_starter-native-ugc",
  displayName: "Native TikTok UGC",
  summary:
    "Dark blurred ambient backdrop, stacked native TikTok pill captions, split-screen comparison frame, and bold sticker badges.",
  recommendedFor: [
    "Before/after comparison demos",
    "Problem-solution UGC hooks",
    "Impulse-buy everyday utility products",
  ],
  tokens: NATIVE_UGC_TOKENS,
  components: {
    Backdrop: NativeUgcBackdrop,
    HeadlineCard: NativeUgcHeadlineCard,
    CalloutOverlay: NativeUgcCalloutOverlay,
    MetricBadge: NativeUgcMetricBadge,
    CtaCard: NativeUgcCtaCard,
    ComparisonFrame: NativeUgcComparisonFrame,
  },
};
