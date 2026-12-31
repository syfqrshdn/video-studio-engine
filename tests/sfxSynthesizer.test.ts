import { describe, expect, it } from "vitest";
import {
  AUDIO_CHANNELS,
  AUDIO_SAMPLE_RATE,
  compileTimelineWav,
  encodeWavPcm16,
  getPeakAmplitude,
  isBufferSilent,
  synthesizeSfxPreset,
} from "../src/audio/sfxSynthesizer";
import {
  createStarterProject,
  type SfxPreset,
} from "../src/schema/projectSchema";

const ACTIVE_PRESETS: readonly SfxPreset[] = [
  "sub_hit",
  "metallic_snap",
  "ui_tick",
  "whoosh",
  "riser",
  "chime",
];

function readAscii(bytes: Uint8Array, start: number, len: number): string {
  return String.fromCharCode(...bytes.slice(start, start + len));
}

describe("procedural SFX synthesizer & WAV encoder", () => {
  it("synthesizes deterministic non-zero stereo PCM for every active preset", () => {
    for (const preset of ACTIVE_PRESETS) {
      const a = synthesizeSfxPreset(preset);
      const b = synthesizeSfxPreset(preset);
      expect(a.sampleRate).toBe(AUDIO_SAMPLE_RATE);
      expect(a.left.length).toBeGreaterThan(1000);
      expect(a.right.length).toBe(a.left.length);
      expect(isBufferSilent(a)).toBe(false);
      expect(getPeakAmplitude(a)).toBeGreaterThan(0.05);
      expect(getPeakAmplitude(a)).toBeLessThanOrEqual(1.0);
      // Bit-identical determinism across runs
      expect(a.left[100]).toBe(b.left[100]);
      expect(a.right[100]).toBe(b.right[100]);
    }
  });

  it("produces valid RIFF/WAVE 48kHz 16-bit stereo PCM headers", () => {
    const pcm = synthesizeSfxPreset("metallic_snap");
    const wav = encodeWavPcm16(pcm);
    const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);

    expect(readAscii(wav, 0, 4)).toBe("RIFF");
    expect(readAscii(wav, 8, 4)).toBe("WAVE");
    expect(readAscii(wav, 12, 4)).toBe("fmt ");
    expect(readAscii(wav, 36, 4)).toBe("data");
    expect(view.getUint16(20, true)).toBe(1); // PCM
    expect(view.getUint16(22, true)).toBe(AUDIO_CHANNELS);
    expect(view.getUint32(24, true)).toBe(AUDIO_SAMPLE_RATE);
    expect(view.getUint16(34, true)).toBe(16);
    expect(view.getUint32(40, true)).toBe(pcm.left.length * 4);
  });

  it("returns silent buffer and sets isSilent=true when all slide SFX are 'none'", () => {
    const nonePcm = synthesizeSfxPreset("none");
    expect(nonePcm.left.length).toBe(0);
    expect(isBufferSilent(nonePcm)).toBe(true);

    const project = createStarterProject("silent-test", "Silent Test");
    const silentSlides = project.slides.map((s) => ({
      ...s,
      sfx: { enter: "none" as const, accent: "none" as const, exit: "none" as const },
    }));
    const compiled = compileTimelineWav(silentSlides);
    expect(compiled.isSilent).toBe(true);
    expect(compiled.events).toHaveLength(0);
    expect(readAscii(compiled.wavBytes, 0, 4)).toBe("RIFF");
  });

  it("compiles active timeline SFX into a synchronized non-silent WAV", () => {
    const project = createStarterProject("sfx-test", "SFX Test");
    const compiled = compileTimelineWav(project.slides);
    expect(compiled.isSilent).toBe(false);
    expect(compiled.events.length).toBeGreaterThan(0);
    expect(readAscii(compiled.wavBytes, 0, 4)).toBe("RIFF");
    expect(compiled.wavBytes.byteLength).toBeGreaterThan(44);
  });
});
