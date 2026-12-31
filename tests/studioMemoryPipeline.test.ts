import { afterEach, describe, expect, it, vi } from "vitest";
import { createStarterProject } from "../src/schema/projectSchema";
import {
  atomicPushProduct,
  loadVaultProduct,
  type AtomicPushProgress,
  type PendingKeyframeUpload,
  type VaultConnection,
} from "../studio/src/githubClient";
import {
  MAX_KEYFRAME_HEIGHT,
  MAX_KEYFRAME_WIDTH,
  base64ToBlob,
  collectRevokableObjectUrls,
  computeNormalizedDimensions,
  releaseCanvas,
  resolveKeyframeOutputFormat,
  uint8ArrayToBase64,
} from "../studio/src/imagePipeline";

const TEST_CONN: VaultConnection = {
  pat: "github_pat_test_token",
  repo: "syfqrshdn/tiktok-video-hq",
  branch: "main",
};

describe("iOS Safari OOM prevention: imagePipeline & sequential GitHub client", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("computes aspect-preserving dimensions capped at 1080x1920 without upscaling", () => {
    expect(MAX_KEYFRAME_WIDTH).toBe(1080);
    expect(MAX_KEYFRAME_HEIGHT).toBe(1920);

    // 4K 9:16 portrait -> exact 1080x1920
    expect(computeNormalizedDimensions(2160, 3840)).toEqual({
      width: 1080,
      height: 1920,
      resized: true,
    });

    // 12MP iPhone portrait (3024x4032) -> 1080x1440
    expect(computeNormalizedDimensions(3024, 4032)).toEqual({
      width: 1080,
      height: 1440,
      resized: true,
    });

    // 12MP landscape (4032x3024) -> 1080x810
    expect(computeNormalizedDimensions(4032, 3024)).toEqual({
      width: 1080,
      height: 810,
      resized: true,
    });

    // Ultra-tall image bound by height -> 480x1920
    expect(computeNormalizedDimensions(1000, 4000)).toEqual({
      width: 480,
      height: 1920,
      resized: true,
    });

    // Already 1080x1920 -> untouched, no resize
    expect(computeNormalizedDimensions(1080, 1920)).toEqual({
      width: 1080,
      height: 1920,
      resized: false,
    });

    // Smaller 720x1280 -> never upscaled
    expect(computeNormalizedDimensions(720, 1280)).toEqual({
      width: 720,
      height: 1280,
      resized: false,
    });

    // Invalid dimensions
    expect(computeNormalizedDimensions(0, 100)).toEqual({
      width: 0,
      height: 0,
      resized: false,
    });
  });

  it("resolves output MIME format from relative path and fallback source MIME", () => {
    expect(resolveKeyframeOutputFormat("keyframes/slide-01.jpg")).toBe("image/jpeg");
    expect(resolveKeyframeOutputFormat("keyframes/slide-01.JPEG")).toBe("image/jpeg");
    expect(resolveKeyframeOutputFormat("keyframes/slide-02.webp")).toBe("image/webp");
    expect(resolveKeyframeOutputFormat("keyframes/slide-03.png")).toBe("image/png");
    expect(resolveKeyframeOutputFormat("keyframes/slide-04", "image/jpeg")).toBe("image/jpeg");
    expect(resolveKeyframeOutputFormat("keyframes/slide-05")).toBe("image/png");
  });

  it("encodes and decodes large multi-chunk binary payloads to/from base64 losslessly", async () => {
    const sizes = [0, 1, 2, 3, 255, 49151, 49152, 49153, 131077];
    for (const size of sizes) {
      const input = new Uint8Array(size);
      for (let i = 0; i < size; i += 1) {
        input[i] = (i * 31 + 17) & 0xff;
      }
      const b64 = uint8ArrayToBase64(input);
      expect(b64).toBe(Buffer.from(input).toString("base64"));

      const blob = base64ToBlob(b64, "image/png");
      expect(blob.type).toBe("image/png");
      const roundTripped = new Uint8Array(await blob.arrayBuffer());
      expect(roundTripped).toEqual(input);
    }
  });

  it("tracks and diffs blob: object URLs for deterministic revocation on replace/remove", () => {
    const initialTracked = new Set<string>(["blob:slide-1-v1", "blob:slide-2-v1"]);
    const nextMap: Record<string, string> = {
      "keyframes/01.png": "blob:slide-1-v2",
      "keyframes/02.png": "blob:slide-2-v1",
      "keyframes/03.png": "data:image/svg+xml;charset=utf-8,%3Csvg%3E%3C/svg%3E",
    };

    const { toRevoke, nextTracked } = collectRevokableObjectUrls(initialTracked, nextMap);
    expect(toRevoke).toEqual(["blob:slide-1-v1"]);
    expect([...nextTracked].sort()).toEqual(["blob:slide-1-v2", "blob:slide-2-v1"]);

    // Clearing all blob URLs revokes everything remaining
    const cleared = collectRevokableObjectUrls(nextTracked, {});
    expect([...cleared.toRevoke].sort()).toEqual(["blob:slide-1-v2", "blob:slide-2-v1"]);
    expect(cleared.nextTracked.size).toBe(0);
  });

  it("explicitly zeroes canvas dimensions and clears context in releaseCanvas", () => {
    const clearRect = vi.fn();
    const fakeCanvas = {
      width: 1080,
      height: 1920,
      getContext: vi.fn(() => ({ clearRect })),
    } as unknown as HTMLCanvasElement;

    releaseCanvas(fakeCanvas);
    expect(clearRect).toHaveBeenCalledWith(0, 0, 1080, 1920);
    expect(fakeCanvas.width).toBe(0);
    expect(fakeCanvas.height).toBe(0);
  });

  it("uploads 5 keyframe blobs strictly sequentially (max concurrency = 1) with progress labels", async () => {
    const project = createStarterProject("atlas-belt", "Atlas Belt");
    const uploads: PendingKeyframeUpload[] = Array.from({ length: 5 }, (_, i) => ({
      relativePath: `keyframes/slide-0${i + 1}.jpg`,
      file: new Blob([new Uint8Array([i + 1, i + 2, i + 3])], { type: "image/jpeg" }),
    }));

    let inFlightBlobPosts = 0;
    let maxConcurrentBlobPosts = 0;
    let blobCounter = 0;
    const uploadedPaths: string[] = [];
    const progressEvents: AtomicPushProgress[] = [];
    let encodeOrder: string[] = [];
    let yieldCalls = 0;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? "GET";

        if (url.endsWith("/git/ref/heads/main")) {
          return new Response(JSON.stringify({ object: { sha: "head-sha-1" } }), { status: 200 });
        }
        if (url.endsWith("/git/commits/head-sha-1")) {
          return new Response(JSON.stringify({ tree: { sha: "base-tree-1" } }), { status: 200 });
        }
        if (url.endsWith("/git/blobs") && method === "POST") {
          inFlightBlobPosts += 1;
          maxConcurrentBlobPosts = Math.max(maxConcurrentBlobPosts, inFlightBlobPosts);
          // Simulate network latency to catch accidental concurrency
          await new Promise((r) => setTimeout(r, 5));
          inFlightBlobPosts -= 1;
          blobCounter += 1;
          return new Response(JSON.stringify({ sha: `blob-sha-${blobCounter}` }), { status: 201 });
        }
        if (url.endsWith("/git/trees") && method === "POST") {
          const parsed = JSON.parse(String(init?.body)) as {
            tree: Array<{ path: string; sha: string }>;
          };
          uploadedPaths.push(...parsed.tree.map((t) => t.path));
          return new Response(JSON.stringify({ sha: "new-tree-sha" }), { status: 201 });
        }
        if (url.endsWith("/git/commits") && method === "POST") {
          return new Response(JSON.stringify({ sha: "atomic-commit-sha" }), { status: 201 });
        }
        if (url.endsWith("/git/refs/heads/main") && method === "PATCH") {
          return new Response(JSON.stringify({ object: { sha: "atomic-commit-sha" } }), {
            status: 200,
          });
        }
        return new Response("Not Found", { status: 404 });
      }),
    );

    const result = await atomicPushProduct(TEST_CONN, project, uploads, "test atomic push", {
      onProgress: (p) => progressEvents.push(p),
      encodeFile: async (file, relPath) => {
        encodeOrder.push(relPath);
        const bytes = new Uint8Array(await file.arrayBuffer());
        return { base64: uint8ArrayToBase64(bytes) };
      },
      yieldBetweenUploads: async () => {
        yieldCalls += 1;
      },
    });

    expect(result.commitSha).toBe("atomic-commit-sha");
    // Strictly sequential: never more than 1 blob POST in flight at once
    expect(maxConcurrentBlobPosts).toBe(1);
    // 1 project.json blob + 5 keyframe blobs = 6 total blobs
    expect(blobCounter).toBe(6);
    expect(encodeOrder).toEqual([
      "keyframes/slide-01.jpg",
      "keyframes/slide-02.jpg",
      "keyframes/slide-03.jpg",
      "keyframes/slide-04.jpg",
      "keyframes/slide-05.jpg",
    ]);
    expect(uploadedPaths).toEqual([
      "products/atlas-belt/project.json",
      "products/atlas-belt/keyframes/slide-01.jpg",
      "products/atlas-belt/keyframes/slide-02.jpg",
      "products/atlas-belt/keyframes/slide-03.jpg",
      "products/atlas-belt/keyframes/slide-04.jpg",
      "products/atlas-belt/keyframes/slide-05.jpg",
    ]);

    const uploadLabels = progressEvents
      .filter((e) => e.phase === "uploading")
      .map((e) => e.label);
    expect(uploadLabels).toEqual([
      "Uploading 1/5...",
      "Uploading 2/5...",
      "Uploading 3/5...",
      "Uploading 4/5...",
      "Uploading 5/5...",
    ]);
    // Yielded before + after each of the 5 uploads
    expect(yieldCalls).toBe(10);
  });

  it("loads Vault product keyframes sequentially as blob: object URLs (never base64 Data URLs)", async () => {
    const project = createStarterProject("vault-demo", "Vault Demo");
    let inFlightImages = 0;
    let maxConcurrentImages = 0;
    let createdObjectUrlCount = 0;

    vi.spyOn(URL, "createObjectURL").mockImplementation(() => {
      createdObjectUrlCount += 1;
      return `blob:mock-vault-${createdObjectUrlCount}`;
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) => {
        const url = String(input);
        if (url.includes("/project.json")) {
          const content = Buffer.from(JSON.stringify(project), "utf-8").toString("base64");
          return new Response(JSON.stringify({ content }), { status: 200 });
        }
        inFlightImages += 1;
        maxConcurrentImages = Math.max(maxConcurrentImages, inFlightImages);
        await new Promise((r) => setTimeout(r, 5));
        inFlightImages -= 1;
        return new Response(
          JSON.stringify({
            sha: "img-sha",
            content: Buffer.from([0x89, 0x50, 0x4e, 0x47]).toString("base64"),
          }),
          { status: 200 },
        );
      }),
    );

    const loaded = await loadVaultProduct(TEST_CONN, "vault-demo");
    expect(maxConcurrentImages).toBe(1);
    expect(Object.keys(loaded.assetMap)).toHaveLength(3);
    for (const url of Object.values(loaded.assetMap)) {
      expect(url.startsWith("blob:")).toBe(true);
      expect(url.startsWith("data:")).toBe(false);
    }
  });
});
