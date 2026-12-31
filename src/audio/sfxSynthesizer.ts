import type { SfxPreset, SlideConfig } from "../schema/projectSchema";

export const AUDIO_SAMPLE_RATE = 48_000 as const;
export const AUDIO_CHANNELS = 2 as const;
export const AUDIO_BITS_PER_SAMPLE = 16 as const;

export type StereoPcmBuffer = {
  readonly sampleRate: number;
  readonly left: Float32Array;
  readonly right: Float32Array;
};

/**
 * Deterministic Mulberry32 PRNG so synthesized noise bursts (whoosh, riser,
 * metallic transient) are 100% bit-identical across runs and platforms.
 */
function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Synthesizes a single procedural SFX preset into a stereo Float32 buffer at 48kHz.
 * Zero external audio assets; 100% deterministic.
 */
export function synthesizeSfxPreset(
  preset: SfxPreset,
  sampleRate: number = AUDIO_SAMPLE_RATE,
): StereoPcmBuffer {
  if (preset === "none") {
    return {
      sampleRate,
      left: new Float32Array(0),
      right: new Float32Array(0),
    };
  }

  const rng = createSeededRng(
    preset.split("").reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) | 0, 1337),
  );

  let durationSec = 0.35;
  if (preset === "sub_hit") durationSec = 0.48;
  else if (preset === "metallic_snap") durationSec = 0.24;
  else if (preset === "ui_tick") durationSec = 0.085;
  else if (preset === "whoosh") durationSec = 0.38;
  else if (preset === "riser") durationSec = 0.85;
  else if (preset === "chime") durationSec = 0.68;

  const length = Math.max(1, Math.round(durationSec * sampleRate));
  const left = new Float32Array(length);
  const right = new Float32Array(length);

  if (preset === "sub_hit") {
    let phase = 0;
    for (let i = 0; i < length; i += 1) {
      const t = i / sampleRate;
      const freq = 42 + 125 * Math.exp(-t * 22);
      phase += (2 * Math.PI * freq) / sampleRate;
      const env = Math.min(1, t / 0.004) * Math.exp(-t * 7.2);
      const punch =
        Math.sin(2 * Math.PI * 220 * t) * Math.exp(-t * 65) * 0.32 +
        (rng() * 2 - 1) * Math.exp(-t * 95) * 0.14;
      const sample = Math.tanh((Math.sin(phase) * 0.88 + punch) * 1.15) * env * 0.82;
      left[i] = sample;
      right[i] = sample;
    }
  } else if (preset === "metallic_snap") {
    // Filtered mechanical transient + metallic partials (ideal for lever/buckle clicks)
    const freqs = [1180, 2340, 3890, 5620, 7410];
    const amps = [0.34, 0.28, 0.22, 0.16, 0.1];
    let lp = 0;
    for (let i = 0; i < length; i += 1) {
      const t = i / sampleRate;
      const clickEnv = Math.exp(-t * 115);
      const rawNoise = rng() * 2 - 1;
      lp = lp * 0.45 + rawNoise * 0.55;
      const transient = (rawNoise - lp * 0.5) * clickEnv * 0.55;

      let ringL = 0;
      let ringR = 0;
      for (let k = 0; k < freqs.length; k += 1) {
        const decay = Math.exp(-t * (22 + k * 9));
        ringL += Math.sin(2 * Math.PI * freqs[k] * t) * amps[k] * decay;
        ringR += Math.sin(2 * Math.PI * (freqs[k] * 1.004) * t) * amps[k] * decay;
      }

      const body = Math.sin(2 * Math.PI * 195 * t) * Math.exp(-t * 48) * 0.38;
      left[i] = Math.tanh((transient + ringL * 0.65 + body) * 1.2) * 0.78;
      right[i] = Math.tanh((transient + ringR * 0.65 + body) * 1.2) * 0.78;
    }
  } else if (preset === "ui_tick") {
    for (let i = 0; i < length; i += 1) {
      const t = i / sampleRate;
      const env = Math.min(1, t / 0.0012) * Math.exp(-t * 72);
      const tone =
        Math.sin(2 * Math.PI * 1760 * t) * 0.55 +
        Math.sin(2 * Math.PI * 3520 * t) * 0.28 +
        (rng() * 2 - 1) * Math.exp(-t * 160) * 0.2;
      const s = tone * env * 0.65;
      left[i] = s;
      right[i] = s * 0.96;
    }
  } else if (preset === "whoosh") {
    // Stereo swept bandpass-style filtered noise
    let bpL = 0;
    let bpR = 0;
    let lpL = 0;
    let lpR = 0;
    for (let i = 0; i < length; i += 1) {
      const u = i / length;
      const env = Math.sin(Math.PI * u) ** 1.35;
      const cutoff = 0.03 + 0.34 * Math.sin(Math.PI * u);
      const nL = rng() * 2 - 1;
      const nR = rng() * 2 - 1;
      lpL += cutoff * (nL - lpL);
      bpL += cutoff * 0.5 * (lpL - bpL);
      lpR += cutoff * (nR - lpR);
      bpR += cutoff * 0.5 * (lpR - bpR);
      const panL = Math.cos((u * Math.PI) / 2);
      const panR = Math.sin((u * Math.PI) / 2);
      left[i] = (lpL - bpL) * env * (0.55 + 0.45 * panL) * 0.85;
      right[i] = (lpR - bpR) * env * (0.55 + 0.45 * panR) * 0.85;
    }
  } else if (preset === "riser") {
    let phase = 0;
    let lp = 0;
    for (let i = 0; i < length; i += 1) {
      const u = i / length;
      const env = Math.pow(u, 1.8) * (1 - Math.max(0, (u - 0.94) / 0.06));
      const freq = 140 * Math.pow(2, u * 2.75);
      phase += (2 * Math.PI * freq) / sampleRate;
      const noise = rng() * 2 - 1;
      const alpha = 0.02 + u * 0.35;
      lp += alpha * (noise - lp);
      const harmonic =
        Math.sin(phase) * 0.38 +
        Math.sin(phase * 1.5) * 0.18 +
        lp * 0.42;
      left[i] = harmonic * env * 0.65;
      right[i] = (harmonic * 0.95 + lp * 0.08) * env * 0.65;
    }
  } else if (preset === "chime") {
    // Warm major-ninth harmonic bell
    const notes = [587.33, 880.0, 1174.66, 1479.98];
    const weights = [0.42, 0.3, 0.18, 0.1];
    for (let i = 0; i < length; i += 1) {
      const t = i / sampleRate;
      const attack = Math.min(1, t / 0.008);
      let sL = 0;
      let sR = 0;
      for (let k = 0; k < notes.length; k += 1) {
        const decay = Math.exp(-t * (3.8 + k * 1.4));
        sL += Math.sin(2 * Math.PI * notes[k] * t) * weights[k] * decay;
        sR += Math.sin(2 * Math.PI * (notes[k] * 1.0025) * t) * weights[k] * decay;
      }
      left[i] = sL * attack * 0.62;
      right[i] = sR * attack * 0.62;
    }
  }

  return { sampleRate, left, right };
}

export type TimelineSfxEvent = {
  readonly slideId: string;
  readonly slot: "enter" | "accent" | "exit";
  readonly preset: SfxPreset;
  readonly timeSec: number;
};

/**
 * Extracts deterministic frame-synced SFX events for every slide in a project.
 */
export function buildTimelineSfxEvents(
  slides: readonly SlideConfig[],
): TimelineSfxEvent[] {
  const events: TimelineSfxEvent[] = [];
  let cursorSec = 0;

  for (const slide of slides) {
    const enter = slide.sfx?.enter ?? "none";
    const accent = slide.sfx?.accent ?? "none";
    const exit = slide.sfx?.exit ?? "none";

    if (enter !== "none") {
      events.push({
        slideId: slide.id,
        slot: "enter",
        preset: enter,
        timeSec: cursorSec,
      });
    }
    if (accent !== "none") {
      events.push({
        slideId: slide.id,
        slot: "accent",
        preset: accent,
        timeSec: cursorSec + slide.duration_sec * 0.38,
      });
    }
    if (exit !== "none") {
      events.push({
        slideId: slide.id,
        slot: "exit",
        preset: exit,
        timeSec: Math.max(cursorSec, cursorSec + slide.duration_sec - 0.28),
      });
    }

    cursorSec += slide.duration_sec;
  }

  return events;
}

/**
 * Measures peak linear amplitude across a stereo buffer to detect completely silent tracks.
 */
export function getPeakAmplitude(buffer: StereoPcmBuffer): number {
  let peak = 0;
  for (let i = 0; i < buffer.left.length; i += 1) {
    const aL = Math.abs(buffer.left[i]);
    const aR = Math.abs(buffer.right[i]);
    if (aL > peak) peak = aL;
    if (aR > peak) peak = aR;
  }
  return peak;
}

export function isBufferSilent(buffer: StereoPcmBuffer): boolean {
  return getPeakAmplitude(buffer) < 1e-5;
}

/**
 * Mixes all slide SFX cues into a single synchronized 48kHz stereo timeline buffer.
 */
export function compileTimelineAudio(
  slides: readonly SlideConfig[],
  sampleRate: number = AUDIO_SAMPLE_RATE,
): {
  readonly buffer: StereoPcmBuffer;
  readonly isSilent: boolean;
  readonly events: readonly TimelineSfxEvent[];
} {
  const totalSec = slides.reduce((sum, s) => sum + s.duration_sec, 0);
  const totalSamples = Math.max(1, Math.round(totalSec * sampleRate));
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);
  const events = buildTimelineSfxEvents(slides);
  const cache = new Map<SfxPreset, StereoPcmBuffer>();

  for (const ev of events) {
    let clip = cache.get(ev.preset);
    if (!clip) {
      clip = synthesizeSfxPreset(ev.preset, sampleRate);
      cache.set(ev.preset, clip);
    }
    const startIdx = Math.max(0, Math.round(ev.timeSec * sampleRate));
    for (let i = 0; i < clip.left.length; i += 1) {
      const dst = startIdx + i;
      if (dst >= totalSamples) break;
      left[dst] += clip.left[i];
      right[dst] += clip.right[i];
    }
  }

  // Soft-clip limiter at -0.5dBFS to prevent any digital clipping before FFmpeg mastering
  const ceiling = 0.94;
  for (let i = 0; i < totalSamples; i += 1) {
    if (Math.abs(left[i]) > ceiling) {
      left[i] = Math.tanh(left[i]) * ceiling;
    }
    if (Math.abs(right[i]) > ceiling) {
      right[i] = Math.tanh(right[i]) * ceiling;
    }
  }

  const buffer: StereoPcmBuffer = { sampleRate, left, right };
  return {
    buffer,
    isSilent: isBufferSilent(buffer),
    events,
  };
}

/**
 * Encodes a stereo Float32 buffer into a standard 48kHz 16-bit PCM RIFF/WAVE Uint8Array.
 * Works identically in both Node.js and browsers.
 */
export function encodeWavPcm16(buffer: StereoPcmBuffer): Uint8Array {
  const numFrames = buffer.left.length;
  const bytesPerSample = AUDIO_BITS_PER_SAMPLE / 8;
  const blockAlign = AUDIO_CHANNELS * bytesPerSample;
  const dataByteLength = numFrames * blockAlign;
  const totalByteLength = 44 + dataByteLength;

  const out = new Uint8Array(totalByteLength);
  const view = new DataView(out.buffer);

  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) {
      out[offset + i] = text.charCodeAt(i);
    }
  };

  writeAscii(0, "RIFF");
  view.setUint32(4, totalByteLength - 8, true);
  writeAscii(8, "WAVE");
  writeAscii(12, "fmt ");
  view.setUint32(16, 16, true); // PCM subchunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, AUDIO_CHANNELS, true);
  view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, AUDIO_BITS_PER_SAMPLE, true);
  writeAscii(36, "data");
  view.setUint32(40, dataByteLength, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i += 1) {
    const l = Math.max(-1, Math.min(1, buffer.left[i]));
    const r = Math.max(-1, Math.min(1, buffer.right[i]));
    view.setInt16(offset, l < 0 ? Math.round(l * 32768) : Math.round(l * 32767), true);
    view.setInt16(offset + 2, r < 0 ? Math.round(r * 32768) : Math.round(r * 32767), true);
    offset += 4;
  }

  return out;
}

/**
 * Convenience helper for compiling a slide timeline directly into WAV bytes.
 */
export function compileTimelineWav(
  slides: readonly SlideConfig[],
  sampleRate: number = AUDIO_SAMPLE_RATE,
): {
  readonly wavBytes: Uint8Array;
  readonly isSilent: boolean;
  readonly events: readonly TimelineSfxEvent[];
} {
  const { buffer, isSilent, events } = compileTimelineAudio(slides, sampleRate);
  return {
    wavBytes: encodeWavPcm16(buffer),
    isSilent,
    events,
  };
}

/**
 * Creates a browser Blob URL for live procedural SFX playback inside the Web Studio PWA.
 */
export function createWavBlobUrl(wavBytes: Uint8Array): string {
  const copy = new Uint8Array(wavBytes.byteLength);
  copy.set(wavBytes);
  const blob = new Blob([copy.buffer], { type: "audio/wav" });
  return URL.createObjectURL(blob);
}
