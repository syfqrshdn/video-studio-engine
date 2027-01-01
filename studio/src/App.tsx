import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Player, type PlayerRef } from "@remotion/player";
import {
  compileTimelineWav,
  createWavBlobUrl,
} from "@engine/audio/sfxSynthesizer";
import { GRID_ZONE_LIST } from "@engine/presets/gridZones";
import { ProductVideo } from "@engine/remotion/ProductVideo";
import {
  VARIANT_KEYS,
  computeTotalDurationInFrames,
  createStarterProject,
  expandRenderTargets,
  resolveRenderSpecs,
  resolveSlideCinemaFx,
  type ClosingStyle,
  type GridZone,
  type MotionPreset,
  type ProjectConfig,
  type RenderMode,
  type RenderTargetItem,
  type SfxPreset,
  type SlideConfig,
  type SlideLayout,
  type ThemeId,
  type VariantCopy,
  type VariantKey,
} from "@engine/schema/projectSchema";
import { BUILTIN_THEMES } from "@engine/themes/themes";
import { createOfflineDemoBundle } from "./demoFixture";
import {
  atomicPushProduct,
  fetchLatestWorkflowRun,
  fetchVaultReleases,
  listVaultProducts,
  loadVaultConnection,
  loadVaultProduct,
  saveVaultConnection,
  type AtomicPushProgress,
  type PendingKeyframeUpload,
  type ReleaseSummary,
  type VaultConnection,
  type WorkflowRunSummary,
} from "./githubClient";
import {
  collectRevokableObjectUrls,
  probeImageDimensionsFromObjectUrl,
} from "./imagePipeline";

type InspectorTab = "project" | "slides" | "push" | "releases";

const EMPTY_CUTOUT_MAP: Record<string, string> = {};
const MOBILE_MEDIA_QUERY = "(max-width: 959px)";
const MOBILE_PREVIEW_WIDTH = 540;
const MOBILE_PREVIEW_HEIGHT = 960;

const VARIANT_LABELS: Record<VariantKey, string> = {
  en_soft: "EN Soft",
  en_hard: "EN Hard",
  bm_soft: "BM Soft",
  bm_hard: "BM Hard",
};

const SFX_OPTIONS: readonly SfxPreset[] = [
  "none",
  "sub_hit",
  "metallic_snap",
  "ui_tick",
  "whoosh",
  "riser",
  "chime",
];

const LAYOUT_OPTIONS: readonly SlideLayout[] = [
  "hero_hook",
  "callout_pointers",
  "comparison_split",
  "spec_pills",
  "outro",
  "stage_3d",
  "biomechanics_2d",
  "macro_inspect",
];

const THEME_OPTIONS: readonly ThemeId[] = [
  "dark_blueprint",
  "clean_light",
  "stealth_matte",
  "high_energy",
];

const MOTION_OPTIONS: readonly MotionPreset[] = [
  "sleek_tech",
  "punchy_tiktok",
  "clean_camera",
];

const CLOSING_OPTIONS: readonly ClosingStyle[] = [
  "seamless_loop",
  "angle_aware",
  "yellow_basket_cue",
];

export const App: React.FC = () => {
  const initialDemo = useMemo(() => createOfflineDemoBundle(), []);
  const [conn, setConn] = useState<VaultConnection>(() => loadVaultConnection());
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [project, setProject] = useState<ProjectConfig>(initialDemo.project);
  const [assetMap, setAssetMap] = useState<Record<string, string>>(initialDemo.assetMap);
  const [pendingUploads, setPendingUploads] = useState<Record<string, PendingKeyframeUpload>>({});

  const [vaultProducts, setVaultProducts] = useState<string[]>([]);
  const [newSlug, setNewSlug] = useState("");
  const [newName, setNewName] = useState("");

  const [activeVariant, setActiveVariant] = useState<VariantKey>("en_soft");
  const [activeTab, setActiveTab] = useState<InspectorTab>("slides");
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [showSafeZones, setShowSafeZones] = useState(true);
  const [showGridZones, setShowGridZones] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(true);

  const [aspectWarning, setAspectWarning] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<{ kind: "ok" | "err" | "warn"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [isUploadingKeyframe, setIsUploadingKeyframe] = useState(false);
  const [isPushing, setIsPushing] = useState(false);
  const [pushProgress, setPushProgress] = useState<AtomicPushProgress | null>(null);
  const [loadProgressText, setLoadProgressText] = useState<string | null>(null);
  const [commitMessage, setCommitMessage] = useState("");

  const [latestRun, setLatestRun] = useState<WorkflowRunSummary | null>(null);
  const [releases, setReleases] = useState<ReleaseSummary[]>([]);

  const [isMobileLayout, setIsMobileLayout] = useState<boolean>(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return false;
    }
    return window.matchMedia(MOBILE_MEDIA_QUERY).matches;
  });
  const [isPlayerInView, setIsPlayerInView] = useState(true);

  const playerRef = useRef<PlayerRef>(null);
  const playerFrameRef = useRef<HTMLDivElement>(null);
  const lastPlayerFrameRef = useRef<number>(0);
  const liveObjectUrlsRef = useRef<Set<string>>(new Set());

  const specs = useMemo(() => resolveRenderSpecs(project), [project]);
  const totalFrames = useMemo(
    () => computeTotalDurationInFrames(project.slides, specs.fps),
    [project.slides, specs.fps],
  );
  const slideStartFrames = useMemo(() => {
    let cursor = 0;
    return project.slides.map((slide) => {
      const start = cursor;
      cursor += Math.max(1, Math.round(slide.duration_sec * specs.fps));
      return start;
    });
  }, [project.slides, specs.fps]);

  const pausePlayerAndRememberFrame = useCallback(() => {
    const player = playerRef.current;
    if (!player) return;
    try {
      const frame = player.getCurrentFrame();
      if (Number.isFinite(frame) && frame >= 0) {
        lastPlayerFrameRef.current = frame;
      }
      player.pause();
    } catch {
      // Ignore if Player is already tearing down
    }
  }, []);

  // Track mobile breakpoint so we can cap preview backing surfaces & suspend off-screen bitmaps
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia(MOBILE_MEDIA_QUERY);
    const onChange = (ev: MediaQueryListEvent) => setIsMobileLayout(ev.matches);
    setIsMobileLayout(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Observe whether the preview frame is on-screen so mobile never keeps off-screen bitmaps mounted
  useEffect(() => {
    const node = playerFrameRef.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setIsPlayerInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (!entry.isIntersecting) {
          pausePlayerAndRememberFrame();
        }
        setIsPlayerInView(entry.isIntersecting);
      },
      { rootMargin: "120px 0px", threshold: 0.01 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [pausePlayerAndRememberFrame]);

  // Revoke any replaced or removed `blob:` object URLs right after React commits the new assetMap
  useEffect(() => {
    const { toRevoke, nextTracked } = collectRevokableObjectUrls(
      liveObjectUrlsRef.current,
      assetMap,
    );
    for (const url of toRevoke) {
      URL.revokeObjectURL(url);
    }
    liveObjectUrlsRef.current = nextTracked;
  }, [assetMap]);

  // Revoke all remaining `blob:` object URLs on unmount
  useEffect(() => {
    return () => {
      for (const url of liveObjectUrlsRef.current) {
        URL.revokeObjectURL(url);
      }
      liveObjectUrlsRef.current.clear();
    };
  }, []);

  // Live synchronized procedural SFX WAV Blob URL for exact Studio == MP4 parity
  const [audioUrl, setAudioUrl] = useState<string | undefined>(undefined);
  useEffect(() => {
    if (!audioEnabled) {
      setAudioUrl(undefined);
      return;
    }
    const { wavBytes, isSilent } = compileTimelineWav(project.slides);
    if (isSilent) {
      setAudioUrl(undefined);
      return;
    }
    const url = createWavBlobUrl(wavBytes);
    setAudioUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [project.slides, audioEnabled]);

  const activeSlide: SlideConfig | undefined =
    project.slides[Math.min(activeSlideIdx, Math.max(0, project.slides.length - 1))];

  const updateSlide = (updater: (slide: SlideConfig) => SlideConfig) => {
    setProject((prev) => ({
      ...prev,
      slides: prev.slides.map((s, idx) => (idx === activeSlideIdx ? updater(s) : s)),
    }));
  };

  const updateSlideCopy = (updater: (copy: VariantCopy) => VariantCopy) => {
    updateSlide((slide) => ({
      ...slide,
      copy: {
        ...slide.copy,
        [activeVariant]: updater(slide.copy[activeVariant]),
      },
    }));
  };

  const handleSaveConnection = async () => {
    saveVaultConnection(conn);
    setStatusBanner({ kind: "ok", text: `Saved Vault settings (${conn.repo}@${conn.branch}) locally.` });
    if (conn.pat.trim()) {
      try {
        setBusy(true);
        const slugs = await listVaultProducts(conn);
        setVaultProducts(slugs);
      } catch (err) {
        setStatusBanner({
          kind: "err",
          text: err instanceof Error ? err.message : String(err),
        });
      } finally {
        setBusy(false);
      }
    }
  };

  const handleLoadProduct = async (slug: string) => {
    pausePlayerAndRememberFrame();
    try {
      setBusy(true);
      setLoadProgressText("Loading project.json...");
      setStatusBanner(null);
      const loaded = await loadVaultProduct(conn, slug, {
        onProgress: (p) => setLoadProgressText(p.label),
      });
      setProject(loaded.project);
      setAssetMap(loaded.assetMap);
      setPendingUploads({});
      setActiveSlideIdx(0);
      lastPlayerFrameRef.current = 0;
      setDrawerOpen(false);
      setStatusBanner({ kind: "ok", text: `Loaded products/${slug}/project.json from ${conn.repo}.` });
    } catch (err) {
      setStatusBanner({
        kind: "err",
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setLoadProgressText(null);
      setBusy(false);
    }
  };

  const handleCreateNewProduct = () => {
    pausePlayerAndRememberFrame();
    const cleanSlug = newSlug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, "-")
      .replace(/^-+|-+$/g, "");
    if (!cleanSlug) {
      setStatusBanner({ kind: "warn", text: "Enter a lowercase product slug (e.g. atlas-lever-belt)." });
      return;
    }
    const starter = createStarterProject(cleanSlug, newName.trim() || cleanSlug);
    setProject(starter);
    setAssetMap(initialDemo.assetMap);
    setPendingUploads({});
    setActiveSlideIdx(0);
    lastPlayerFrameRef.current = 0;
    setNewSlug("");
    setNewName("");
    setDrawerOpen(false);
    setStatusBanner({ kind: "ok", text: `Created local starter project '${cleanSlug}'. Upload keyframes & push when ready.` });
  };

  const handleUploadKeyframe = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file || !activeSlide) return;

    // Pause and temporarily suspend the Player while reading metadata so mobile Safari
    // never holds multiple high-res bitmaps in RAM simultaneously.
    pausePlayerAndRememberFrame();
    setIsUploadingKeyframe(true);
    setAspectWarning(null);

    const objectUrl = URL.createObjectURL(file);
    try {
      const { width, height } = await probeImageDimensionsFromObjectUrl(objectUrl);
      if (width > 0 && height > 0) {
        const ratio = width / height;
        const targetRatio = 9 / 16;
        if (Math.abs(ratio - targetRatio) > 0.06) {
          setAspectWarning(
            `Uploaded image is ${width}×${height} (${ratio.toFixed(2)}:1). Recommended lossless 9:16 keyframe (1080×1920 / 0.56:1) for zero cropping.`,
          );
        }
      }

      const lowerName = file.name.toLowerCase();
      const ext =
        lowerName.endsWith(".jpg") || lowerName.endsWith(".jpeg") || file.type === "image/jpeg"
          ? ".jpg"
          : lowerName.endsWith(".webp") || file.type === "image/webp"
            ? ".webp"
            : ".png";
      const relPath = `keyframes/${activeSlide.id}${ext}`;
      const prevImagePath = activeSlide.image;
      const isPrevPathUsedElsewhere =
        prevImagePath !== relPath &&
        project.slides.some((s, idx) => idx !== activeSlideIdx && s.image === prevImagePath);

      setAssetMap((prev) => {
        const next = { ...prev, [relPath]: objectUrl };
        if (prevImagePath !== relPath && !isPrevPathUsedElsewhere) {
          delete next[prevImagePath];
        }
        return next;
      });
      setPendingUploads((prev) => {
        const next: Record<string, PendingKeyframeUpload> = {
          ...prev,
          [relPath]: { relativePath: relPath, file },
        };
        if (prevImagePath !== relPath && !isPrevPathUsedElsewhere) {
          delete next[prevImagePath];
        }
        return next;
      });
      updateSlide((s) => ({ ...s, image: relPath }));
      lastPlayerFrameRef.current = slideStartFrames[activeSlideIdx] ?? 0;
    } catch (err) {
      URL.revokeObjectURL(objectUrl);
      setStatusBanner({
        kind: "err",
        text: err instanceof Error ? err.message : "Failed to load selected keyframe.",
      });
    } finally {
      ev.target.value = "";
      setIsUploadingKeyframe(false);
    }
  };

  const handleSelectSlide = (idx: number) => {
    setActiveSlideIdx(idx);
    const targetFrame = slideStartFrames[idx] ?? 0;
    lastPlayerFrameRef.current = targetFrame;
    try {
      playerRef.current?.seekTo(targetFrame);
    } catch {
      // Player may be suspended off-screen on mobile
    }
  };

  const handleAddSlide = () => {
    const nextNum = project.slides.length + 1;
    const starter = createStarterProject(project.product_slug, project.product_name);
    const templateSlide = starter.slides[0];
    const newSlide: SlideConfig = {
      ...templateSlide,
      id: `slide-${String(nextNum).padStart(2, "0")}`,
      image: `keyframes/slide-${String(nextNum).padStart(2, "0")}.png`,
    };
    setProject((prev) => ({ ...prev, slides: [...prev.slides, newSlide] }));
    setActiveSlideIdx(project.slides.length);
  };

  const handleMoveSlide = (dir: -1 | 1) => {
    const target = activeSlideIdx + dir;
    if (target < 0 || target >= project.slides.length) return;
    setProject((prev) => {
      const next = [...prev.slides];
      const [moved] = next.splice(activeSlideIdx, 1);
      next.splice(target, 0, moved);
      return { ...prev, slides: next };
    });
    setActiveSlideIdx(target);
  };

  const handleDeleteSlide = () => {
    if (project.slides.length <= 1) return;
    const removedImage = project.slides[activeSlideIdx]?.image;
    const remainingSlides = project.slides.filter((_, idx) => idx !== activeSlideIdx);
    const isImageStillUsed =
      removedImage !== undefined && remainingSlides.some((s) => s.image === removedImage);

    setProject((prev) => ({
      ...prev,
      slides: prev.slides.filter((_, idx) => idx !== activeSlideIdx),
    }));
    if (removedImage && !isImageStillUsed) {
      setAssetMap((prev) => {
        if (!(removedImage in prev)) return prev;
        const next = { ...prev };
        delete next[removedImage];
        return next;
      });
      setPendingUploads((prev) => {
        if (!(removedImage in prev)) return prev;
        const next = { ...prev };
        delete next[removedImage];
        return next;
      });
    }
    setActiveSlideIdx((idx) => Math.max(0, idx - 1));
  };

  const handleToggleTarget = (item: RenderTargetItem) => {
    setProject((prev) => {
      if (item === "all") {
        return { ...prev, render_targets: ["all"] };
      }
      const current = prev.render_targets.includes("all")
        ? [...VARIANT_KEYS]
        : prev.render_targets.filter((x): x is VariantKey => x !== "all");
      const exists = current.includes(item);
      const next = exists ? current.filter((x) => x !== item) : [...current, item];
      if (next.length === 0) return prev;
      return {
        ...prev,
        render_targets: next.length === VARIANT_KEYS.length ? ["all"] : next,
      };
    });
  };

  const handlePushAndRender = async () => {
    // Pause and suspend the Player before resizing/uploading keyframes sequentially
    pausePlayerAndRememberFrame();
    const activeImages = new Set(project.slides.map((s) => s.image));
    const uploads = Object.values(pendingUploads).filter((u) =>
      activeImages.has(u.relativePath),
    );

    try {
      setBusy(true);
      setIsPushing(true);
      setPushProgress({
        phase: "preparing",
        current: 0,
        total: uploads.length,
        label: "Preparing atomic push...",
      });
      setStatusBanner(null);

      const msg =
        commitMessage.trim() ||
        `feat(${project.product_slug}): update project.json (${project.render_mode})`;
      const { commitSha } = await atomicPushProduct(conn, project, uploads, msg, {
        onProgress: (progress) => setPushProgress(progress),
      });
      setPendingUploads({});
      setCommitMessage("");
      setStatusBanner({
        kind: "ok",
        text: `Atomic commit ${commitSha.slice(0, 7)} pushed to ${conn.repo}@${conn.branch}. Cloud render triggered!`,
      });
      await handleRefreshStatus();
    } catch (err) {
      setStatusBanner({
        kind: "err",
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setIsPushing(false);
      setPushProgress(null);
      setBusy(false);
    }
  };

  const handleRefreshStatus = async () => {
    if (!conn.pat.trim()) return;
    try {
      setBusy(true);
      const run = await fetchLatestWorkflowRun(conn);
      setLatestRun(run);
    } catch (err) {
      setStatusBanner({
        kind: "err",
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRefreshReleases = async () => {
    if (!conn.pat.trim()) return;
    try {
      setBusy(true);
      const list = await fetchVaultReleases(conn);
      setReleases(list);
    } catch (err) {
      setStatusBanner({
        kind: "err",
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const resolvedFx = activeSlide
    ? resolveSlideCinemaFx(activeSlide, project.motion_preset)
    : null;
  const activeCopy = activeSlide ? activeSlide.copy[activeVariant] : null;
  const expandedTargets = expandRenderTargets(project.render_targets);

  // Suspend mounting the high-res Player during upload/push and whenever off-screen or
  // covered by the Vault drawer on mobile to prevent iOS Safari WebContent OOM crashes.
  const suspendPlayer =
    isPushing ||
    isUploadingKeyframe ||
    (isMobileLayout && (!isPlayerInView || drawerOpen));

  const previewWidth = isMobileLayout
    ? Math.min(specs.width, MOBILE_PREVIEW_WIDTH)
    : specs.width;
  const previewHeight = isMobileLayout
    ? Math.min(specs.height, MOBILE_PREVIEW_HEIGHT)
    : specs.height;

  const playerInputProps = useMemo(
    () => ({
      project,
      variant: activeVariant,
      assetMap,
      cutoutMap: EMPTY_CUTOUT_MAP,
      audioSrc: audioUrl,
      showSafeZones,
      showGridZones,
    }),
    [project, activeVariant, assetMap, audioUrl, showSafeZones, showGridZones],
  );

  const clampedInitialFrame = Math.min(
    Math.max(0, lastPlayerFrameRef.current),
    Math.max(0, totalFrames - 1),
  );

  const pushProgressPct =
    pushProgress && pushProgress.total > 0
      ? Math.min(
          100,
          Math.round(
            (pushProgress.phase === "finalizing"
              ? pushProgress.total
              : pushProgress.current) /
              pushProgress.total *
              100,
          ),
        )
      : pushProgress?.phase === "finalizing"
        ? 95
        : 15;

  return (
    <div className="studio-shell">
      <header className="topbar">
        <div className="brand-wrap">
          <div className="brand-title">{project.product_name}</div>
          <div className="brand-sub">
            {project.product_slug} · {specs.width}×{specs.height}@{specs.fps}fps
          </div>
        </div>
        <div className="topbar-actions">
          <button
            type="button"
            onClick={() => {
              pausePlayerAndRememberFrame();
              setDrawerOpen(true);
            }}
          >
            {conn.pat ? "Vault ✓" : "Connect"}
          </button>
          <button
            type="button"
            className="primary"
            onClick={() => {
              if (isMobileLayout) pausePlayerAndRememberFrame();
              setActiveTab("push");
            }}
          >
            Push
          </button>
        </div>
      </header>

      <main className="workspace">
        {/* LEFT / TOP: Live Shared Remotion Player Canvas */}
        <section className="panel preview-pane">
          <div className="player-frame" ref={playerFrameRef}>
            {suspendPlayer ? (
              <div className="player-placeholder" role="status" aria-live="polite">
                <div className="player-placeholder-title">
                  {isPushing
                    ? pushProgress?.label ?? "Pushing to GitHub..."
                    : isUploadingKeyframe
                      ? "Loading keyframe..."
                      : "Preview paused"}
                </div>
                <div className="player-placeholder-sub">
                  {isPushing
                    ? "Player paused while normalizing (max 1080×1920) and uploading blobs sequentially."
                    : isUploadingKeyframe
                      ? "Preparing object URL preview."
                      : "Paused off-screen to keep mobile memory low."}
                </div>
                {isPushing && pushProgress ? (
                  <div className="progress-track" aria-hidden="true">
                    <div
                      className="progress-fill"
                      style={{ width: `${pushProgressPct}%` }}
                    />
                  </div>
                ) : null}
              </div>
            ) : (
              <Player
                ref={playerRef}
                component={ProductVideo}
                inputProps={playerInputProps}
                initialFrame={clampedInitialFrame}
                durationInFrames={totalFrames}
                compositionWidth={previewWidth}
                compositionHeight={previewHeight}
                fps={specs.fps}
                controls
                loop
                style={{ width: "100%", height: "100%" }}
              />
            )}
          </div>

          {/* Instant Variant Switcher */}
          <div className="pill-row">
            {VARIANT_KEYS.map((v) => (
              <button
                key={v}
                type="button"
                className={activeVariant === v ? "active" : ""}
                style={{ flex: "1 1 22%" }}
                onClick={() => setActiveVariant(v)}
              >
                {VARIANT_LABELS[v]}
              </button>
            ))}
          </div>

          {/* Safe-Zone, Grid & SFX Toggles */}
          <div className="pill-row">
            <button
              type="button"
              className={showSafeZones ? "active" : ""}
              style={{ flex: 1 }}
              onClick={() => setShowSafeZones((s) => !s)}
            >
              Safe Zones
            </button>
            <button
              type="button"
              className={showGridZones ? "active" : ""}
              style={{ flex: 1 }}
              onClick={() => setShowGridZones((s) => !s)}
            >
              Grid Zones
            </button>
            <button
              type="button"
              className={audioEnabled ? "active" : ""}
              style={{ flex: 1 }}
              onClick={() => setAudioEnabled((a) => !a)}
            >
              {audioEnabled ? "SFX On" : "SFX Muted"}
            </button>
          </div>
        </section>

        {/* RIGHT / BOTTOM: Touch Inspector */}
        <section className="panel">
          {statusBanner ? (
            <div className={`banner ${statusBanner.kind}`}>{statusBanner.text}</div>
          ) : null}

          <nav className="tab-bar" aria-label="Inspector Tabs">
            {(["slides", "project", "push", "releases"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                className={`tab-btn ${activeTab === tab ? "active" : ""}`}
                onClick={() => {
                  if (isMobileLayout && (tab === "push" || tab === "releases")) {
                    pausePlayerAndRememberFrame();
                  }
                  setActiveTab(tab);
                  if (tab === "push") void handleRefreshStatus();
                  if (tab === "releases") void handleRefreshReleases();
                }}
              >
                {tab === "slides"
                  ? "Slides"
                  : tab === "project"
                    ? "Project"
                    : tab === "push"
                      ? "Render"
                      : "MP4s"}
              </button>
            ))}
          </nav>

          {/* TAB 1: PROJECT SETTINGS */}
          {activeTab === "project" ? (
            <div>
              <div className="grid-2">
                <div className="field">
                  <label className="field-label">Render Mode</label>
                  <select
                    value={project.render_mode}
                    onChange={(e) =>
                      setProject((p) => ({
                        ...p,
                        render_mode: e.target.value as RenderMode,
                      }))
                    }
                  >
                    <option value="final">Final (1080×1920 @ 60fps)</option>
                    <option value="draft">Draft (720×1280 @ 30fps)</option>
                  </select>
                </div>

                <div className="field">
                  <label className="field-label">Motion Preset</label>
                  <select
                    value={project.motion_preset}
                    onChange={(e) =>
                      setProject((p) => ({
                        ...p,
                        motion_preset: e.target.value as MotionPreset,
                      }))
                    }
                  >
                    {MOTION_OPTIONS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="field">
                <label className="field-label">Render Targets ({expandedTargets.length} MP4s)</label>
                <div className="pill-row" style={{ marginTop: 0 }}>
                  <button
                    type="button"
                    className={project.render_targets.includes("all") ? "active" : ""}
                    onClick={() => handleToggleTarget("all")}
                  >
                    All 4
                  </button>
                  {VARIANT_KEYS.map((v) => (
                    <button
                      key={v}
                      type="button"
                      className={expandedTargets.includes(v) ? "active" : ""}
                      onClick={() => handleToggleTarget(v)}
                    >
                      {VARIANT_LABELS[v]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid-2">
                <div className="field">
                  <label className="field-label">Theme</label>
                  <select
                    value={project.theme}
                    onChange={(e) =>
                      setProject((p) => ({ ...p, theme: e.target.value as ThemeId }))
                    }
                  >
                    {THEME_OPTIONS.map((t) => (
                      <option key={t} value={t}>
                        {BUILTIN_THEMES[t].display_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label className="field-label">Closing Style</label>
                  <select
                    value={project.closing_style}
                    onChange={(e) =>
                      setProject((p) => ({
                        ...p,
                        closing_style: e.target.value as ClosingStyle,
                      }))
                    }
                  >
                    {CLOSING_OPTIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid-2">
                <div className="field">
                  <label className="field-label">Accent Override</label>
                  <input
                    type="color"
                    value={
                      project.theme_overrides?.accent_color ??
                      BUILTIN_THEMES[project.theme].accent_color
                    }
                    onChange={(e) =>
                      setProject((p) => ({
                        ...p,
                        theme_overrides: {
                          ...p.theme_overrides,
                          accent_color: e.target.value,
                        },
                      }))
                    }
                  />
                </div>
                <div className="field">
                  <label className="field-label">
                    <span>Card Opacity</span>
                    <span>
                      {(
                        project.theme_overrides?.card_opacity ??
                        BUILTIN_THEMES[project.theme].card_opacity
                      ).toFixed(2)}
                    </span>
                  </label>
                  <input
                    type="range"
                    min={0.2}
                    max={1}
                    step={0.05}
                    value={
                      project.theme_overrides?.card_opacity ??
                      BUILTIN_THEMES[project.theme].card_opacity
                    }
                    onChange={(e) =>
                      setProject((p) => ({
                        ...p,
                        theme_overrides: {
                          ...p.theme_overrides,
                          card_opacity: Number(e.target.value),
                        },
                      }))
                    }
                  />
                </div>
              </div>
            </div>
          ) : null}

          {/* TAB 2: SLIDES INSPECTOR */}
          {activeTab === "slides" && activeSlide && activeCopy && resolvedFx ? (
            <div>
              <div className="slide-strip">
                {project.slides.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`slide-chip ${idx === activeSlideIdx ? "active" : ""}`}
                    onClick={() => handleSelectSlide(idx)}
                  >
                    #{idx + 1} · {s.duration_sec}s
                  </button>
                ))}
                <button type="button" onClick={handleAddSlide}>
                  + Slide
                </button>
              </div>

              <div className="pill-row" style={{ marginTop: 0, marginBottom: 12 }}>
                <button type="button" onClick={() => handleMoveSlide(-1)} disabled={activeSlideIdx === 0}>
                  ← Move
                </button>
                <button
                  type="button"
                  onClick={() => handleMoveSlide(1)}
                  disabled={activeSlideIdx >= project.slides.length - 1}
                >
                  Move →
                </button>
                <button
                  type="button"
                  className="danger"
                  onClick={handleDeleteSlide}
                  disabled={project.slides.length <= 1}
                >
                  Delete
                </button>
              </div>

              {aspectWarning ? <div className="banner warn">{aspectWarning}</div> : null}

              <div className="field">
                <label className="field-label">Upload 9:16 Keyframe (Photos / Files)</label>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={isUploadingKeyframe || isPushing}
                  onChange={(e) => void handleUploadKeyframe(e)}
                />
              </div>

              <div className="grid-2">
                <div className="field">
                  <label className="field-label">Layout</label>
                  <select
                    value={activeSlide.layout}
                    onChange={(e) =>
                      updateSlide((s) => ({ ...s, layout: e.target.value as SlideLayout }))
                    }
                  >
                    {LAYOUT_OPTIONS.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label className="field-label">Duration (sec)</label>
                  <input
                    type="number"
                    min={0.5}
                    max={15}
                    step={0.1}
                    value={activeSlide.duration_sec}
                    onChange={(e) =>
                      updateSlide((s) => ({
                        ...s,
                        duration_sec: Math.max(0.5, Math.min(15, Number(e.target.value) || 2.5)),
                      }))
                    }
                  />
                </div>
              </div>

              {/* Depth & Auto Studio toggles */}
              <div className="pill-row" style={{ marginBottom: 12 }}>
                <button
                  type="button"
                  className={activeSlide.depth_layer ? "active" : ""}
                  style={{ flex: 1 }}
                  onClick={() => updateSlide((s) => ({ ...s, depth_layer: !s.depth_layer }))}
                >
                  Depth Layer: {activeSlide.depth_layer ? "ON" : "OFF"}
                </button>
                <button
                  type="button"
                  className={activeSlide.auto_studio ? "active" : ""}
                  style={{ flex: 1 }}
                  onClick={() => updateSlide((s) => ({ ...s, auto_studio: !s.auto_studio }))}
                >
                  Auto Studio: {activeSlide.auto_studio ? "ON" : "OFF"}
                </button>
              </div>

              {/* Depth Sliders */}
              <div className="grid-2">
                <div className="field">
                  <label className="field-label">
                    <span>Parallax</span>
                    <span>{activeSlide.depth_config.parallax_strength.toFixed(2)}</span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={activeSlide.depth_config.parallax_strength}
                    onChange={(e) =>
                      updateSlide((s) => ({
                        ...s,
                        depth_config: {
                          ...s.depth_config,
                          parallax_strength: Number(e.target.value),
                        },
                      }))
                    }
                  />
                </div>
                <div className="field">
                  <label className="field-label">
                    <span>Cutout Feather</span>
                    <span>{activeSlide.depth_config.cutout_feather.toFixed(1)}px</span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={8}
                    step={0.5}
                    value={activeSlide.depth_config.cutout_feather}
                    onChange={(e) =>
                      updateSlide((s) => ({
                        ...s,
                        depth_config: {
                          ...s.depth_config,
                          cutout_feather: Number(e.target.value),
                        },
                      }))
                    }
                  />
                </div>
              </div>

              <div className="grid-2">
                <div className="field">
                  <label className="field-label">
                    <span>Light Angle</span>
                    <span>{activeSlide.depth_config.light_sweep_angle}°</span>
                  </label>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    step={4}
                    value={activeSlide.depth_config.light_sweep_angle}
                    onChange={(e) =>
                      updateSlide((s) => ({
                        ...s,
                        depth_config: {
                          ...s.depth_config,
                          light_sweep_angle: Number(e.target.value),
                        },
                      }))
                    }
                  />
                </div>
                <div className="field">
                  <label className="field-label">
                    <span>Depth Text Opacity</span>
                    <span>{activeSlide.depth_config.depth_text_opacity.toFixed(2)}</span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.04}
                    value={activeSlide.depth_config.depth_text_opacity}
                    onChange={(e) =>
                      updateSlide((s) => ({
                        ...s,
                        depth_config: {
                          ...s.depth_config,
                          depth_text_opacity: Number(e.target.value),
                        },
                      }))
                    }
                  />
                </div>
              </div>

              {/* Cinema FX Toggles */}
              <div className="field">
                <label className="field-label">Cinema FX</label>
                <div className="pill-row" style={{ marginTop: 0 }}>
                  {(["tilt_3d", "light_sweep", "rack_focus", "micro_shake", "whip_cut"] as const).map(
                    (fxKey) => (
                      <button
                        key={fxKey}
                        type="button"
                        className={resolvedFx[fxKey] ? "active" : ""}
                        onClick={() =>
                          updateSlide((s) => ({
                            ...s,
                            cinema_fx: {
                              ...s.cinema_fx,
                              [fxKey]: !resolvedFx[fxKey],
                            },
                          }))
                        }
                      >
                        {fxKey}
                      </button>
                    ),
                  )}
                </div>
              </div>

              {/* Procedural SFX Pickers */}
              <div className="grid-3">
                {(["enter", "accent", "exit"] as const).map((slot) => (
                  <div className="field" key={slot}>
                    <label className="field-label">SFX {slot}</label>
                    <select
                      value={activeSlide.sfx[slot] ?? "none"}
                      onChange={(e) =>
                        updateSlide((s) => ({
                          ...s,
                          sfx: { ...s.sfx, [slot]: e.target.value as SfxPreset },
                        }))
                      }
                    >
                      {SFX_OPTIONS.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              {/* Variant Copy Editor */}
              <div className="field">
                <label className="field-label">
                  Headline ({VARIANT_LABELS[activeVariant]})
                </label>
                <input
                  type="text"
                  value={activeCopy.headline ?? ""}
                  onChange={(e) =>
                    updateSlideCopy((c) => ({ ...c, headline: e.target.value }))
                  }
                />
              </div>

              <div className="grid-2">
                <div className="field">
                  <label className="field-label">Subheadline</label>
                  <input
                    type="text"
                    value={activeCopy.subheadline ?? ""}
                    onChange={(e) =>
                      updateSlideCopy((c) => ({ ...c, subheadline: e.target.value }))
                    }
                  />
                </div>
                <div className="field">
                  <label className="field-label">Depth Text (Z-Behind)</label>
                  <input
                    type="text"
                    value={activeCopy.depth_text ?? ""}
                    onChange={(e) =>
                      updateSlideCopy((c) => ({ ...c, depth_text: e.target.value }))
                    }
                  />
                </div>
              </div>

              <div className="grid-2">
                <div className="field">
                  <label className="field-label">Badge</label>
                  <input
                    type="text"
                    value={activeCopy.badge ?? ""}
                    onChange={(e) =>
                      updateSlideCopy((c) => ({ ...c, badge: e.target.value }))
                    }
                  />
                </div>
                <div className="field">
                  <label className="field-label">CTA / Promo Pill</label>
                  <input
                    type="text"
                    value={activeCopy.cta_label ?? ""}
                    placeholder="CTA Label"
                    onChange={(e) =>
                      updateSlideCopy((c) => ({ ...c, cta_label: e.target.value }))
                    }
                  />
                </div>
              </div>

              {/* Grid Preset Zone Callout Editor (for callout_pointers) */}
              {activeSlide.layout === "callout_pointers" ? (
                <div className="field">
                  <label className="field-label">
                    <span>Callout Pointers (Tap Grid Zone)</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateSlideCopy((c) => ({
                          ...c,
                          callouts: [
                            ...(c.callouts ?? []),
                            { zone: "mid-left" as const, label: "NEW SPEC", sublabel: "Detail" },
                          ].slice(0, 4),
                        }))
                      }
                    >
                      + Callout
                    </button>
                  </label>
                  {(activeCopy.callouts ?? []).map((co, idx) => (
                    <div key={idx} className="job-row">
                      <div className="grid-3">
                        {GRID_ZONE_LIST.map((z) => (
                          <button
                            key={z}
                            type="button"
                            className={co.zone === z ? "active" : ""}
                            style={{ fontSize: 11, padding: "0 4px" }}
                            onClick={() =>
                              updateSlideCopy((c) => ({
                                ...c,
                                callouts: (c.callouts ?? []).map((item, j) =>
                                  j === idx ? { ...item, zone: z as GridZone } : item,
                                ),
                              }))
                            }
                          >
                            {z}
                          </button>
                        ))}
                      </div>
                      <div className="grid-2">
                        <input
                          type="text"
                          value={co.label}
                          placeholder="Label"
                          onChange={(e) =>
                            updateSlideCopy((c) => ({
                              ...c,
                              callouts: (c.callouts ?? []).map((item, j) =>
                                j === idx ? { ...item, label: e.target.value } : item,
                              ),
                            }))
                          }
                        />
                        <input
                          type="text"
                          value={co.sublabel ?? ""}
                          placeholder="Sublabel"
                          onChange={(e) =>
                            updateSlideCopy((c) => ({
                              ...c,
                              callouts: (c.callouts ?? []).map((item, j) =>
                                j === idx ? { ...item, sublabel: e.target.value } : item,
                              ),
                            }))
                          }
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {/* TAB 3: ATOMIC PUSH & LIVE WORKFLOW TRACKER */}
          {activeTab === "push" ? (
            <div>
              <div className="banner ok">
                Single atomic Git Data API commit pushes <code>products/{project.product_slug}/project.json</code> +{" "}
                <strong>{Object.keys(pendingUploads).length}</strong> uploaded keyframe(s) (normalized to max 1080×1920, uploaded 1-by-1) in 1 trigger.
              </div>
              {pushProgress ? (
                <div className="progress-card" role="status" aria-live="polite">
                  <div>{pushProgress.label}</div>
                  <div className="progress-track" aria-hidden="true">
                    <div
                      className="progress-fill"
                      style={{ width: `${pushProgressPct}%` }}
                    />
                  </div>
                </div>
              ) : null}
              <div className="field">
                <label className="field-label">Commit Message (Optional)</label>
                <input
                  type="text"
                  placeholder={`feat(${project.product_slug}): render ${project.render_mode}`}
                  value={commitMessage}
                  disabled={isPushing}
                  onChange={(e) => setCommitMessage(e.target.value)}
                />
              </div>
              <div className="pill-row" style={{ marginBottom: 16 }}>
                <button
                  type="button"
                  className="primary"
                  style={{ flex: 2 }}
                  disabled={busy}
                  onClick={() => void handlePushAndRender()}
                >
                  {pushProgress?.label ?? (busy ? "Working..." : "Atomic Push & Cloud Render")}
                </button>
                <button
                  type="button"
                  style={{ flex: 1 }}
                  disabled={busy}
                  onClick={() => void handleRefreshStatus()}
                >
                  Refresh
                </button>
              </div>

              {latestRun ? (
                <div className="job-row">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <strong>{latestRun.name}</strong>
                    <a
                      href={latestRun.html_url}
                      target="_blank"
                      rel="noreferrer"
                      style={{ color: "var(--accent)", fontSize: 13 }}
                    >
                      Run #{latestRun.id} ↗
                    </a>
                  </div>
                  <div style={{ fontSize: 12, color: "var(--muted)" }}>
                    Status: {latestRun.status} {latestRun.conclusion ? `(${latestRun.conclusion})` : ""}
                  </div>
                  {latestRun.jobs.map((job) => {
                    const dotColor =
                      job.conclusion === "success"
                        ? "var(--green)"
                        : job.conclusion === "failure"
                          ? "var(--red)"
                          : "var(--amber)";
                    return (
                      <div key={job.id} style={{ fontSize: 13 }}>
                        <span className="status-dot" style={{ background: dotColor }} />
                        {job.name} — <em>{job.conclusion ?? job.status}</em>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div style={{ fontSize: 13, color: "var(--muted)" }}>
                  Connect your GitHub PAT and push to track Detect → Cutouts → Parallel Matrix → Release live.
                </div>
              )}
            </div>
          ) : null}

          {/* TAB 4: DIRECT RAW MP4 RELEASES */}
          {activeTab === "releases" ? (
            <div>
              <div className="pill-row" style={{ marginTop: 0, marginBottom: 12 }}>
                <button
                  type="button"
                  className="primary"
                  style={{ flex: 1 }}
                  disabled={busy}
                  onClick={() => void handleRefreshReleases()}
                >
                  {busy ? "Loading..." : "Refresh Releases"}
                </button>
              </div>

              {releases.length === 0 ? (
                <div style={{ fontSize: 13, color: "var(--muted)" }}>
                  No MP4 Releases found yet on {conn.repo}.
                </div>
              ) : (
                releases.map((rel) => (
                  <div key={rel.id} className="release-card">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <strong>{rel.name}</strong>
                      <a
                        href={rel.html_url}
                        target="_blank"
                        rel="noreferrer"
                        style={{ color: "var(--accent)", fontSize: 12 }}
                      >
                        GitHub ↗
                      </a>
                    </div>
                    {rel.assets.map((asset) => (
                      <a
                        key={asset.id}
                        className="btn primary"
                        href={asset.browser_download_url}
                        download={asset.name}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Download {asset.name} ({(asset.size / (1024 * 1024)).toFixed(1)} MB)
                      </a>
                    ))}
                  </div>
                ))
              )}
            </div>
          ) : null}
        </section>
      </main>

      {/* SETTINGS & PRODUCT VAULT DRAWER */}
      {drawerOpen ? (
        <div className="drawer-backdrop" onClick={() => setDrawerOpen(false)}>
          <aside className="drawer-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <strong>Connect Product Vault</strong>
              <button type="button" onClick={() => setDrawerOpen(false)}>
                Close
              </button>
            </div>

            <div className="field">
              <label className="field-label">GitHub Fine-Grained PAT (localStorage only)</label>
              <input
                type="password"
                placeholder="github_pat_..."
                value={conn.pat}
                onChange={(e) => setConn((c) => ({ ...c, pat: e.target.value }))}
              />
            </div>

            <div className="grid-2">
              <div className="field">
                <label className="field-label">Vault Repo (owner/repo)</label>
                <input
                  type="text"
                  value={conn.repo}
                  onChange={(e) => setConn((c) => ({ ...c, repo: e.target.value }))}
                />
              </div>
              <div className="field">
                <label className="field-label">Branch</label>
                <input
                  type="text"
                  value={conn.branch}
                  onChange={(e) => setConn((c) => ({ ...c, branch: e.target.value }))}
                />
              </div>
            </div>

            <button
              type="button"
              className="primary"
              style={{ width: "100%", marginBottom: 16 }}
              disabled={busy}
              onClick={() => void handleSaveConnection()}
            >
              Save & List Products
            </button>

            <div className="field">
              <label className="field-label">Existing Vault Products ({vaultProducts.length})</label>
              {loadProgressText ? (
                <div className="banner ok" role="status" aria-live="polite">
                  {loadProgressText}
                </div>
              ) : null}
              {vaultProducts.length === 0 ? (
                <div style={{ fontSize: 13, color: "var(--muted)" }}>
                  No products loaded yet. Tap &ldquo;Save &amp; List Products&rdquo;.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {vaultProducts.map((slug) => (
                    <button
                      key={slug}
                      type="button"
                      disabled={busy}
                      onClick={() => void handleLoadProduct(slug)}
                    >
                      Load {slug}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div style={{ borderTop: "1px solid var(--border)", paddingTop: 14, marginTop: 14 }}>
              <div className="field">
                <label className="field-label">New Product Slug</label>
                <input
                  type="text"
                  placeholder="atlas-lever-belt"
                  value={newSlug}
                  onChange={(e) => setNewSlug(e.target.value)}
                />
              </div>
              <div className="field">
                <label className="field-label">Product Display Name</label>
                <input
                  type="text"
                  placeholder="Atlas Originals Lever Belt"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                />
              </div>
              <button type="button" style={{ width: "100%" }} onClick={handleCreateNewProduct}>
                Create New Product Starter
              </button>
            </div>
          </aside>
        </div>
      ) : null}
    </div>
  );
};
