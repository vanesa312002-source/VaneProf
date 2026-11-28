export class StudioAudioMixer {
  private ctx: AudioContext | null = null;
  private dest: MediaStreamAudioDestinationNode | null = null;

  private micSource: MediaStreamAudioSourceNode | null = null;
  private micGain: GainNode | null = null;
  private micAnalyser: AnalyserNode | null = null;
  private micData: Uint8Array<ArrayBuffer> | null = null;

  private sysSource: MediaStreamAudioSourceNode | null = null;
  private sysGain: GainNode | null = null;
  private sysAnalyser: AnalyserNode | null = null;
  private sysData: Uint8Array<ArrayBuffer> | null = null;

  private keepaliveOsc: OscillatorNode | null = null;
  private keepaliveGain: GainNode | null = null;

  private micVolume = 1;
  private micMuted = false;
  private sysVolume = 1;
  private sysMuted = false;

  public ensureInitialized(): MediaStream {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.dest = this.ctx.createMediaStreamDestination();

      this.micGain = this.ctx.createGain();
      this.micAnalyser = this.ctx.createAnalyser();
      this.micAnalyser.fftSize = 256;
      this.micData = new Uint8Array(this.micAnalyser.frequencyBinCount);
      this.micGain.connect(this.micAnalyser);
      this.micAnalyser.connect(this.dest);

      this.sysGain = this.ctx.createGain();
      this.sysAnalyser = this.ctx.createAnalyser();
      this.sysAnalyser.fftSize = 256;
      this.sysData = new Uint8Array(this.sysAnalyser.frequencyBinCount);
      this.sysGain.connect(this.sysAnalyser);
      this.sysAnalyser.connect(this.dest);

      // Silent keepalive so MediaRecorder always receives continuous audio frames
      this.keepaliveOsc = this.ctx.createOscillator();
      this.keepaliveGain = this.ctx.createGain();
      this.keepaliveGain.gain.value = 0;
      this.keepaliveOsc.connect(this.keepaliveGain);
      this.keepaliveGain.connect(this.dest);
      this.keepaliveOsc.start();

      this.applyGains();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    return this.dest!.stream;
  }

  public async resumeAsync(): Promise<void> {
    this.ensureInitialized();
    if (this.ctx && this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        // ignore resume error
      }
    }
  }

  public setMicStream(stream: MediaStream | null): void {
    this.ensureInitialized();
    if (this.micSource) {
      this.micSource.disconnect();
      this.micSource = null;
    }
    if (stream && stream.getAudioTracks().length > 0 && this.ctx && this.micGain) {
      const audioOnly = new MediaStream(stream.getAudioTracks());
      this.micSource = this.ctx.createMediaStreamSource(audioOnly);
      this.micSource.connect(this.micGain);
    }
  }

  public setSystemStream(stream: MediaStream | null): void {
    this.ensureInitialized();
    if (this.sysSource) {
      this.sysSource.disconnect();
      this.sysSource = null;
    }
    if (stream && stream.getAudioTracks().length > 0 && this.ctx && this.sysGain) {
      const audioOnly = new MediaStream(stream.getAudioTracks());
      this.sysSource = this.ctx.createMediaStreamSource(audioOnly);
      this.sysSource.connect(this.sysGain);
    }
  }

  public updateMicConfig(enabled: boolean, volume: number): void {
    this.micMuted = !enabled;
    this.micVolume = volume;
    this.applyGains();
  }

  public updateSystemConfig(enabled: boolean, volume: number): void {
    this.sysMuted = !enabled;
    this.sysVolume = volume;
    this.applyGains();
  }

  private applyGains(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.micGain) {
      const target = this.micMuted ? 0 : Math.max(0, Math.min(1.5, this.micVolume));
      this.micGain.gain.setTargetAtTime(target, now, 0.015);
    }
    if (this.sysGain) {
      const target = this.sysMuted ? 0 : Math.max(0, Math.min(1.5, this.sysVolume));
      this.sysGain.gain.setTargetAtTime(target, now, 0.015);
    }
  }

  public getOutputStream(): MediaStream {
    return this.ensureInitialized();
  }

  public getLevels(): { mic: number; system: number } {
    const computeLevel = (
      analyser: AnalyserNode | null,
      data: Uint8Array<ArrayBuffer> | null
    ): number => {
      if (!analyser || !data) return 0;
      analyser.getByteTimeDomainData(data);
      let sumSq = 0;
      for (let i = 0; i < data.length; i++) {
        const norm = (data[i] - 128) / 128;
        sumSq += norm * norm;
      }
      const rms = Math.sqrt(sumSq / data.length);
      return Math.min(1, rms * 2.6);
    };

    return {
      mic: this.micSource && !this.micMuted ? computeLevel(this.micAnalyser, this.micData) : 0,
      system: this.sysSource && !this.sysMuted ? computeLevel(this.sysAnalyser, this.sysData) : 0,
    };
  }

  public dispose(): void {
    if (this.micSource) this.micSource.disconnect();
    if (this.sysSource) this.sysSource.disconnect();
    if (this.keepaliveOsc) {
      try {
        this.keepaliveOsc.stop();
      } catch {
        // ignore already stopped
      }
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.dest = null;
  }
}
