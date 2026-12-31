import {
  createStarterProject,
  type ProjectConfig,
} from "@engine/schema/projectSchema";

function makeSvgPlateDataUrl(
  title: string,
  accent: string,
  secondary: string,
): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920">
    <defs>
      <radialGradient id="g" cx="50%" cy="46%" r="60%">
        <stop offset="0%" stop-color="#17253B"/>
        <stop offset="100%" stop-color="#07101E"/>
      </radialGradient>
    </defs>
    <rect width="1080" height="1920" fill="url(#g)"/>
    <ellipse cx="540" cy="960" rx="310" ry="155" fill="#151C28" stroke="${accent}" stroke-width="10"/>
    <ellipse cx="540" cy="960" rx="255" ry="120" fill="#0C1422" stroke="${secondary}" stroke-width="6"/>
    <rect x="430" y="980" width="220" height="86" rx="16" fill="#1E293B" stroke="${accent}" stroke-width="5"/>
    <text x="540" y="1390" text-anchor="middle" fill="${accent}" opacity="0.45" font-family="ui-monospace, monospace" font-size="24" font-weight="700">${title}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function createOfflineDemoBundle(): {
  readonly project: ProjectConfig;
  readonly assetMap: Record<string, string>;
} {
  const project = createStarterProject("sample-product", "Apex Carbon Lever Belt");
  const assetMap: Record<string, string> = {
    "keyframes/01-hero.png": makeSvgPlateDataUrl("DEMO PLATE 01 · HERO", "#38BDF8", "#EF4444"),
    "keyframes/02-detail.png": makeSvgPlateDataUrl("DEMO PLATE 02 · DETAIL", "#22D3EE", "#F97316"),
    "keyframes/03-outro.png": makeSvgPlateDataUrl("DEMO PLATE 03 · OUTRO", "#FACC15", "#38BDF8"),
  };
  return { project, assetMap };
}
