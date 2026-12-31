# `project.json` v1 Schema Specification

Every product inside a Product Vault lives at `products/<product_slug>/project.json` alongside its lossless 9:16 keyframes (`products/<product_slug>/keyframes/*.png`).

Validate any project file via CLI:

```bash
npm run validate:project -- products/<slug>/project.json
```

---

## Top-Level Fields

| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `schema_version` | `"1.0"` | *(required)* | Fixed schema version for Smart Track `@v1`. |
| `product_slug` | `string` | *(required)* | Lowercase alphanumeric slug (`a-z`, `0-9`, `-`, `_`). |
| `product_name` | `string` | *(required)* | Display product title used in Studio UI. |
| `render_mode` | `"draft" \| "final"` | `"final"` | `draft` = 720×1280 @ 30fps CRF 24; `final` = 1080×1920 @ 60fps H.264 High CRF 17. |
| `render_targets` | `Array<"all" \| VariantKey>` | `["all"]` | `"all"` expands to `["en_soft", "en_hard", "bm_soft", "bm_hard"]`. |
| `theme` | `"dark_blueprint" \| "clean_light" \| "stealth_matte" \| "high_energy"` | `"dark_blueprint"` | Built-in visual design system. |
| `theme_overrides` | `ThemeOverrides` | `undefined` | Optional partial overrides (`bg_color`, `surface_color`, `accent_color`, `text_primary`, `text_secondary`, `font_display`, `font_body`, `card_opacity`, `card_radius`, `line_width`). |
| `motion_preset` | `"sleek_tech" \| "punchy_tiktok" \| "clean_camera"` | `"sleek_tech"` | Global motion physics; `clean_camera` disables all `cinema_fx` by default. |
| `closing_style` | `"seamless_loop" \| "angle_aware" \| "yellow_basket_cue"` | `"seamless_loop"` | Controls `outro` slide closing behavior. |
| `slides` | `SlideConfig[]` | *(required, 1..20)* | Ordered list of slides rendered sequentially. |

---

## Slide Fields

| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `id` | `string` | *(required)* | Unique slide identifier (e.g. `slide-01-hook`). |
| `image` | `string` | *(required)* | Relative path to lossless 9:16 keyframe (e.g. `keyframes/01-hero.png`). |
| `duration_sec` | `number` (`0.5..15`) | `3.0` | Slide duration in seconds. |
| `layout` | `"hero_hook" \| "callout_pointers" \| "comparison_split" \| "spec_pills" \| "outro"` | *(required)* | Modular Remotion layout component. |
| `depth_layer` | `boolean` | `true` | Enables MIT `birefnet-general` cutout compositing so `depth_text` & light sweeps sit strictly behind the product. |
| `auto_studio` | `boolean` | `false` | Optional clean studio gradient stage behind extracted cutout. |
| `depth_config` | `DepthConfig` | `{ parallax_strength: 0.45, light_sweep_angle: 28, depth_text_opacity: 0.24, cutout_feather: 1.5 }` | Parallax strength (`0..1`), sweep angle (`-180..180`), text opacity (`0..1`), edge feather (`0..8`). |
| `cinema_fx` | `CinemaFxConfig` | *(preset defaults)* | Per-slide overrides for `tilt_3d`, `light_sweep`, `rack_focus`, `micro_shake`, `whip_cut`. |
| `sfx` | `{ enter?, accent?, exit? }` | `{}` | Deterministic procedural SFX presets: `sub_hit`, `metallic_snap`, `ui_tick`, `whoosh`, `riser`, `chime`, `none`. |
| `copy` | `{ en_soft, en_hard, bm_soft, bm_hard }` | *(required)* | Bilingual + angle-specific copy (`headline`, `subheadline`, `depth_text`, `badge`, `cta_label`, `promo_pill`, `callouts`, `comparison`, `spec_pills`). |

---

## TikTok Shop 1080×1920 Safe Zones & 9 Grid Preset Zones

All layouts automatically stay inside:
- Top clearance: `y >= 220`
- Right rail clearance: `x <= 910` (for `y` in `680..1580`)
- Bottom clearance: `y <= 1460` (preserving space for *beg kuning* yellow basket & captions)

Valid `callouts[].zone` values:
`top-left`, `top-center`, `top-right`, `mid-left`, `center`, `mid-right`, `bottom-left`, `bottom-center`, `bottom-right`.
