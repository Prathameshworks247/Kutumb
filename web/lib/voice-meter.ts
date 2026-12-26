/** Measures how loud each person sounds here, now. Translations count for the person being translated. */
export class VoiceMeter {
  private context?: AudioContext;
  private inputs = new Map<MediaStreamTrack, { person: string; source: MediaStreamAudioSourceNode; analyser: AnalyserNode }>();
  private samples = new Uint8Array(256);

  listen(person: string, track: MediaStreamTrack) {
    if (this.inputs.has(track)) return;
    this.context ??= new AudioContext();
    void this.context.resume();
    const source = this.context.createMediaStreamSource(new MediaStream([track]));
    const analyser = new AnalyserNode(this.context, { fftSize: 256 });
    source.connect(analyser); // and to nothing else, so it is never played twice
    this.inputs.set(track, { person, source, analyser });
  }

  forget(track: MediaStreamTrack) {
    this.inputs.get(track)?.source.disconnect();
    this.inputs.delete(track);
  }

  /** 0 for silence to 1 for loud speech. */
  level(person: string) {
    let loudest = 0;
    for (const input of this.inputs.values()) {
      if (input.person !== person) continue;
      input.analyser.getByteTimeDomainData(this.samples);
      const power = this.samples.reduce((sum, value) => sum + ((value - 128) / 128) ** 2, 0) / this.samples.length;
      loudest = Math.max(loudest, Math.sqrt(power));
    }
    return Math.min(1, loudest * 4);
  }

  close() {
    this.inputs.clear();
    void this.context?.close();
    this.context = undefined;
  }
}
