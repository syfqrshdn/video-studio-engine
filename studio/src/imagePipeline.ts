/**
 * Low-memory iOS Safari-safe image preview & upload normalization pipeline.
 *
 * Design invariants:
 * - Previews use lightweight `URL.createObjectURL(file)` handles rather than
 *   multi-megabyte base64 Data URLs in React state or `localStorage`.
 * - During Git Data API push, keyframes are normalized 1-by-1 to max 1080x1920,
 *   canvas/image backing stores are collapsed immediately (`width = height = 0`),
 *   and base64 encoding runs in 3-byte-aligned chunks to avoid stack/heap spikes.
 */

export const MAX_KEYFRAME_WIDTH = 1080;
export const MAX_KEYFRAME_HEIGHT = 1920;
export const DEFAULT_JPEG_QUALITY = 0.92;

const BASE64_ENCODE_CHUNK_BYTES = 3 * 16384; // 49,152 bytes (exact multiple of 3 -> zero mid-stream padding)
const BASE64_DECODE_CHUNK_CHARS = 4 * 16384; // 65,536 chars (exact multiple of 4)
const FROM_CHAR_CODE_SLICE = 4096;

export type NormalizedDimensions = {
  readonly width: number;
  readonly height: number;
  readonly resized: boolean;
};

export type NormalizeKeyframeOptions = {
  readonly maxWidth?: number;
  readonly maxHeight?: number;
  readonly jpegQuality?: number;
};

export type NormalizedKeyframeResult = {
  readonly base64: string;
  readonly width: number;
  readonly height: number;
  readonly mime: string;
  readonly resized: boolean;
};

/**
 * Computes aspect-preserving target dimensions capped at maxWidth x maxHeight.
 * Never upscales images that are already within bounds.
 */
export function computeNormalizedDimensions(
  width: number,
  height: number,
  maxWidth: number = MAX_KEYFRAME_WIDTH,
  maxHeight: number = MAX_KEYFRAME_HEIGHT,
): NormalizedDimensions {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { width: 0, height: 0, resized: false };
  }
  const scale = Math.min(1, maxWidth / width, maxHeight / height);
  if (scale >= 1) {
    return {
      width: Math.round(width),
      height: Math.round(height),
      resized: false,
    };
  }
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    resized: true,
  };
}

/**
 * Resolves the target MIME type matching a keyframe's relative path extension.
 */
export function resolveKeyframeOutputFormat(
  relativePath: string,
  sourceMime?: string,
): "image/jpeg" | "image/png" | "image/webp" {
  const lower = relativePath.toLowerCase();
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) {
    return "image/jpeg";
  }
  if (lower.endsWith(".webp")) {
    return "image/webp";
  }
  if (lower.endsWith(".png")) {
    return "image/png";
  }
  if (sourceMime === "image/jpeg" || sourceMime === "image/webp" || sourceMime === "image/png") {
    return sourceMime;
  }
  return "image/png";
}

/**
 * Encodes binary bytes to standard base64 in small 3-byte-aligned chunks so
 * iOS Safari never hits call-stack limits or duplicates huge intermediate strings.
 */
export function uint8ArrayToBase64(bytes: Uint8Array): string {
  if (bytes.length === 0) return "";
  const chunks: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += BASE64_ENCODE_CHUNK_BYTES) {
    const chunkEnd = Math.min(offset + BASE64_ENCODE_CHUNK_BYTES, bytes.length);
    const binaryParts: string[] = [];
    for (let i = offset; i < chunkEnd; i += FROM_CHAR_CODE_SLICE) {
      const slice = bytes.subarray(i, Math.min(i + FROM_CHAR_CODE_SLICE, chunkEnd));
      binaryParts.push(String.fromCharCode(...slice));
    }
    chunks.push(btoa(binaryParts.join("")));
  }
  return chunks.join("");
}

/**
 * Decodes a base64 payload into a `Blob` in bounded chunks so loaded Vault assets
 * can be previewed via `URL.createObjectURL(blob)` instead of huge Data URLs.
 */
export function base64ToBlob(base64: string, mime: string): Blob {
  const clean = base64.replace(/\s+/g, "");
  if (!clean) {
    return new Blob([], { type: mime });
  }
  const parts: ArrayBuffer[] = [];
  for (let offset = 0; offset < clean.length; offset += BASE64_DECODE_CHUNK_CHARS) {
    const slice = clean.slice(offset, offset + BASE64_DECODE_CHUNK_CHARS);
    const bin = atob(slice);
    const buffer = new ArrayBuffer(bin.length);
    const bytes = new Uint8Array(buffer);
    for (let i = 0; i < bin.length; i += 1) {
      bytes[i] = bin.charCodeAt(i);
    }
    parts.push(buffer);
  }
  return new Blob(parts, { type: mime });
}

/**
 * Diffs tracked `blob:` object URLs against the next `assetMap` to determine
 * which URLs are no longer referenced and must be revoked immediately.
 */
export function collectRevokableObjectUrls(
  trackedUrls: ReadonlySet<string>,
  nextAssetMap: Readonly<Record<string, string>>,
): {
  readonly toRevoke: readonly string[];
  readonly nextTracked: Set<string>;
} {
  const nextTracked = new Set<string>();
  for (const url of Object.values(nextAssetMap)) {
    if (url.startsWith("blob:")) {
      nextTracked.add(url);
    }
  }
  const toRevoke: string[] = [];
  for (const oldUrl of trackedUrls) {
    if (!nextTracked.has(oldUrl)) {
      toRevoke.push(oldUrl);
    }
  }
  return { toRevoke, nextTracked };
}

/**
 * Explicitly collapses an HTMLCanvasElement backing store so WebKit/CoreGraphics
 * on iOS Safari releases GPU/bitmap RAM immediately instead of waiting for GC.
 */
export function releaseCanvas(canvas: HTMLCanvasElement | null): void {
  if (!canvas) return;
  try {
    const ctx = canvas.getContext("2d");
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
  } catch {
    // Ignore context errors during cleanup
  }
  canvas.width = 0;
  canvas.height = 0;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      img.onload = null;
      img.onerror = null;
      resolve(img);
    };
    img.onerror = () => {
      img.onload = null;
      img.onerror = null;
      img.src = "";
      reject(new Error("Failed to decode image."));
    };
    img.src = src;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: string,
  quality?: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error(`Failed to encode normalized image as ${mime}.`));
          return;
        }
        resolve(blob);
      },
      mime,
      quality,
    );
  });
}

/**
 * Reads natural dimensions from an already-created object URL without reading
 * the file as a base64 Data URL, then immediately drops the temporary Image ref.
 */
export async function probeImageDimensionsFromObjectUrl(
  objectUrl: string,
): Promise<{ readonly width: number; readonly height: number }> {
  let img: HTMLImageElement | null = null;
  try {
    img = await loadImageElement(objectUrl);
    return {
      width: img.naturalWidth,
      height: img.naturalHeight,
    };
  } catch {
    return { width: 0, height: 0 };
  } finally {
    if (img) {
      img.onload = null;
      img.onerror = null;
      img.src = "";
      img = null;
    }
  }
}

/**
 * Resizes/normalizes a single keyframe Blob to at most 1080x1920, immediately
 * releasing the decoded Image, temporary object URL, HTMLCanvasElement, and
 * ArrayBuffer as soon as each step completes.
 */
export async function normalizeKeyframeToBase64(
  file: Blob,
  relativePath: string,
  options: NormalizeKeyframeOptions = {},
): Promise<NormalizedKeyframeResult> {
  const maxWidth = options.maxWidth ?? MAX_KEYFRAME_WIDTH;
  const maxHeight = options.maxHeight ?? MAX_KEYFRAME_HEIGHT;
  const jpegQuality = options.jpegQuality ?? DEFAULT_JPEG_QUALITY;
  const targetMime = resolveKeyframeOutputFormat(relativePath, file.type);

  const tempUrl = URL.createObjectURL(file);
  let img: HTMLImageElement | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let tempUrlRevoked = false;

  const revokeTempUrl = () => {
    if (!tempUrlRevoked) {
      tempUrlRevoked = true;
      URL.revokeObjectURL(tempUrl);
    }
  };

  const releaseImg = () => {
    if (img) {
      img.onload = null;
      img.onerror = null;
      img.src = "";
      img = null;
    }
  };

  try {
    img = await loadImageElement(tempUrl);
    const srcW = img.naturalWidth;
    const srcH = img.naturalHeight;
    const { width, height, resized } = computeNormalizedDimensions(
      srcW,
      srcH,
      maxWidth,
      maxHeight,
    );

    const isStandardWebMime =
      file.type === "image/png" ||
      file.type === "image/jpeg" ||
      file.type === "image/webp";

    let outputBlob: Blob;
    let outMime: string = targetMime;

    if (!resized && isStandardWebMime && file.type === targetMime) {
      // Already <= 1080x1920 in the exact target web format: avoid canvas allocation
      // and keep 100% untouched lossless source bytes.
      releaseImg();
      revokeTempUrl();
      outputBlob = file;
    } else {
      canvas = document.createElement("canvas");
      canvas.width = Math.max(1, width || srcW || 1);
      canvas.height = Math.max(1, height || srcH || 1);
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        throw new Error("Unable to acquire 2D canvas context for keyframe normalization.");
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      // Release full-resolution source bitmap BEFORE encoding the resized canvas
      releaseImg();
      revokeTempUrl();

      const quality =
        targetMime === "image/jpeg" || targetMime === "image/webp"
          ? jpegQuality
          : undefined;
      outputBlob = await canvasToBlob(canvas, targetMime, quality);
      outMime = outputBlob.type || targetMime;

      // Collapse canvas backing store immediately BEFORE reading bytes/base64
      releaseCanvas(canvas);
      canvas = null;
    }

    let arrayBuf: ArrayBuffer | null = await outputBlob.arrayBuffer();
    let bytes: Uint8Array | null = new Uint8Array(arrayBuf);
    const base64 = uint8ArrayToBase64(bytes);
    bytes = null;
    arrayBuf = null;

    return {
      base64,
      width: width || srcW,
      height: height || srcH,
      mime: outMime,
      resized,
    };
  } finally {
    releaseImg();
    revokeTempUrl();
    releaseCanvas(canvas);
    canvas = null;
  }
}

/**
 * Yields one macrotask so the browser can paint progress updates (`Uploading 1/5...`)
 * and WebKit/JSC can reclaim released canvases and buffers between sequential blobs.
 */
export function yieldToBrowser(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}
