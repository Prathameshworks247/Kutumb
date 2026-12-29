let context: AudioContext | undefined;

/** Call this from a click, because browsers keep a page silent until someone touches it. */
export function allowSound() {
  context ??= new AudioContext();
  // On iPhones, plays even with the silent switch on.
  const session = (navigator as { audioSession?: { type: string } }).audioSession;
  if (session) session.type = "playback";
  void context.resume();
}

/** Plays the demo family's recorded lines, one at a time. */
export function openVoice() {
  const sound = (context ??= new AudioContext());
  const meter = sound.createAnalyser();
  // Another bubble's language comes through as a murmur, like talk behind a wall.
  const wall = new BiquadFilterNode(sound, { type: "lowpass", frequency: 260 });
  const quiet = new GainNode(sound, { gain: 0.35 });
  wall.connect(quiet).connect(sound.destination);
  const samples = new Float32Array(1024);
  const clips = new Map<string, Promise<AudioBuffer | null>>();
  let playing: AudioBufferSourceNode | undefined;

  const load = (clip: string) => {
    if (!clips.has(clip)) {
      clips.set(clip, fetch(`/demo-voices/${clip}.mp3`)
        .then(async (answer) => (answer.ok ? sound.decodeAudioData(await answer.arrayBuffer()) : null))
        .catch(() => null));
    }
    return clips.get(clip)!;
  };
  const stop = () => {
    playing?.stop();
    playing = undefined;
  };
  return {
    load,
    /** Returns how many milliseconds it lasts. Without sound the captions still keep time. */
    play(clip: AudioBuffer | null, muffled: boolean) {
      stop();
      if (!clip) return 3000;
      if (sound.state === "running") {
        playing = sound.createBufferSource();
        playing.buffer = clip;
        playing.connect(meter);
        playing.connect(muffled ? wall : sound.destination);
        playing.start();
      }
      return clip.duration * 1000;
    },
    /** 0 to 1 */
    loudness() {
      meter.getFloatTimeDomainData(samples);
      return Math.min(1, Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length) * 5);
    },
    close() {
      stop();
      quiet.disconnect();
    },
  };
}
