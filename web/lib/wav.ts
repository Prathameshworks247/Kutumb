export const WAV_RATE = 24000; // Sarvam works with 16,000 to 24,000 Hz

/** Mono 16-bit WAV from samples between -1 and 1. */
export function toWav(samples: Float32Array): Blob {
  const bytes = samples.length * 2;
  const view = new DataView(new ArrayBuffer(44 + bytes));
  const text = (at: number, value: string) => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + bytes, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, WAV_RATE, true);
  view.setUint32(28, WAV_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, bytes, true);
  samples.forEach((sample, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sample)) * 32767, true));
  return new Blob([view.buffer], { type: "audio/wav" });
}

/** Browsers record WebM or MP4, which Sarvam doesn't take. Decoding also resamples. */
export async function recordingToWav(recording: Blob): Promise<Blob> {
  const audio = await new OfflineAudioContext(1, 1, WAV_RATE).decodeAudioData(await recording.arrayBuffer());
  return toWav(audio.getChannelData(0));
}
