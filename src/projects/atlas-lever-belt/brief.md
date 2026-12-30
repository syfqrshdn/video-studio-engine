# Product Brief: `atlas-lever-belt` (Atlas Originals Lever Belt)

## 1. Product Summary
- **Product Name:** Atlas Originals Lever Belt
- **Category:** Powerlifting / Strength Training Gear (Squat & Deadlift)
- **Key Specs:**
  - **Width:** 10cm uniform width around torso
  - **Thickness Options:**
    - `10mm` — Black suede exterior / crimson red interior (more flex, easier break-in & deadlift positioning)
    - `13mm` — All-black suede exterior / slate-grey interior (maximum stiffness for top-end squats & pulls)
  - **Buckle:** Matte black 1-second quick-release lever lock (consistent tightness every set, zero prong struggle)
  - **Compliance & Certifications:** MAP Approved · GPA Compliant
  - **Included Bonus:** Free Gear Bag
- **Primary CTA:** `"Measure at belly button · Check yellow basket"`

## 2. Target Buyer & Pain Point
- Lifters squatting and deadlifting heavy who struggle with inconsistent prong-belt tightness, pinching on deadlifts, or soft torso bracing under near-maximal loads.
- Evidence-first educational breakdown builds trust without hype or medical claims.

## 3. Verified Proof Points & Citations
| Beat | Claim / Visual Proof | Evidence / Reference |
| :--- | :--- | :--- |
| Beat 2 (45° Torso) | `+15–40% IAP` (intra-abdominal pressure via 360° rigid wall) | Harman et al. · Lander et al. |
| Beat 3 (Telemetry) | `+6–9%` Concentric Bar Speed | Zink et al. |
| Beat 3 (Telemetry) | `~5–15%` Top-End Load Output; core activation stays high | Strength biomechanics literature |
| Beat 5 (Fit Tip) | Wear slightly higher on deadlifts to avoid hip pinch; `10mm = more flex` vs `13mm = max stiffness` | Practical powerlifting setup guidance |
| Beat 6–7 (Product) | 10cm uniform width, suede leather, matte black 1-second lever lock, MAP Approved · GPA Compliant, Free Gear Bag | Manufacturer specs |

## 4. Format & Pacing
- **Canvas:** `1080 × 1920` (9:16 vertical, TikTok safe zone `x: 60..907, y: 270..1498`)
- **Frame Rate:** `60 fps`
- **Duration:** `24.00s` (`1440 frames` exact via `calculateTimelineDuration()`)
- **Voiceover:** Zero-VO default (100% readable muted on a 6.1" iPhone screen; crisp SFX accents via `AudioRig`)

## 5. Asset Inventory (`public/projects/atlas-lever-belt/`)

### Product Cutouts (`public/projects/atlas-lever-belt/product/`) — ✅ Sorted from `public/inbox/`
- `belt-10mm-red.png` ✅ — Beat 6 (first 2.0s: 10mm black suede / crimson red interior)
- `belt-13mm-black.png` ✅ — Beat 6 (next 2.0s: 13mm all-black / slate-grey interior)
- `belt-duo-hero.png` ✅ — Beat 7 (End Card hero duo showing both 10mm crimson & 13mm lever)
- `gear-bag.png` ✅ — Beat 7 (Free Gear Bag paired cleanly below belt duo)
- `lever-buckle-closeup.png` ✅ — Available for future close-up trial beats
- `belt-embossed-detail.png` ✅ — Available for future suede/embossing detail beats

### Reference Screenshots (`public/projects/atlas-lever-belt/raw/`, gitignored) — ✅ Sorted from `public/inbox/`
- `listing-01-hero-duo.png`, `listing-02-belt-13mm.png`, `listing-04-lever-closeup.png`, `listing-05-belt-10mm.png`, `listing-07-embossed-suede.png`, `listing-08-gear-bag.png`

### Keyframes (`public/projects/atlas-lever-belt/keyframes/`) — ⏳ Pending upload
- `squat-beltless.jpg` — Beat 1 (left/before side of diagonal squat compare)
- `squat-belted.jpg` — Beat 1 (after diagonal wipe) & Beat 3 (dimmed telemetry backdrop)
- `torso-beltless.jpg` — Beat 2 (initial 45° torso frame before belted reveal)
- `torso-belted.jpg` — Beat 2 (45° torso with belt + 360° wall mechanism)
- `deadlift-beltless.jpg` — Beat 4 (before side of worm's-eye diagonal deadlift compare)
- `deadlift-belted.jpg` — Beat 4 (after diagonal wipe)

### SFX (`public/projects/atlas-lever-belt/sfx/`)
- Empty (`.gitkeep`) — `AudioRig` automatically uses `@remotion/sfx` fallbacks until custom `.wav` cues are added.

## 6. Compliance & AI-Disclosure Checklist
- `aiDisclosureRequired`: `true` *(update to `false` if all keyframes are real studio/gym photography rather than AI-generated imagery)*
- Zero distortion on real product cutouts (`objectFit: "contain"` enforced on `belt-10mm-red.png`, `belt-13mm-black.png`, `gear-bag.png`).
- Zero unverified medical claims (biomechanical IAP & bar-speed citations shown cleanly).
- Every primary headline fits the 5–9 word mobile scannability rule.
