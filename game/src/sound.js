export class PodSound {
  constructor() {
    this.muted = false;
    this.context = null;
    this.master = null;
    this.noiseBuffer = null;
    this._resuming = false;
  }

  // Call from a pointer or keyboard gesture. Construction stays silent.
  ensure() {
    if (this.muted) return null;

    if (!this.context || this.context.state === 'closed') {
      const AudioContextClass =
        globalThis.AudioContext || globalThis.webkitAudioContext;

      if (!AudioContextClass) return null;

      // Avoid creating a blocked context during initial rendering.
      if (globalThis.navigator?.userActivation?.isActive === false) {
        return null;
      }

      try {
        this.context = new AudioContextClass();
        this.master = this.context.createGain();
        this.master.gain.value = 0.32;
        this.master.connect(this.context.destination);
        this.noiseBuffer = null;
      } catch {
        this.context = null;
        this.master = null;
        return null;
      }
    }

    if (this.context.state === 'suspended' && !this._resuming) {
      this._resuming = true;
      try {
        Promise.resolve(this.context.resume())
          .catch(() => {})
          .finally(() => {
            this._resuming = false;
          });
      } catch {
        this._resuming = false;
      }
    }

    return this.context;
  }

  toggleMute() {
    this.muted = !this.muted;

    if (this.master && this.context?.state !== 'closed') {
      const now = this.context.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.32, now, 0.008);
    }

    if (!this.muted) this.ensure();
    return this.muted;
  }

  _tone({
    freq = 440,
    endFreq = freq,
    type = 'sine',
    duration = 0.1,
    delay = 0,
    volume = 0.25,
    attack = 0.005,
  } = {}) {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;

    const start = ctx.currentTime + Math.max(0, delay);
    const length = Math.max(0.02, duration);
    const rise = Math.min(Math.max(0.002, attack), length / 3);
    const maxFreq = Math.min(16000, ctx.sampleRate * 0.45);
    const clampFreq = (value) => Math.max(20, Math.min(maxFreq, value));
    const oscillator = ctx.createOscillator();
    const envelope = ctx.createGain();

    oscillator.type = type;
    oscillator.frequency.setValueAtTime(clampFreq(freq), start);
    if (endFreq !== freq) {
      oscillator.frequency.exponentialRampToValueAtTime(
        clampFreq(endFreq),
        start + length,
      );
    }

    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(
      Math.max(0.0001, Math.min(1, volume)),
      start + rise,
    );
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + length);
    envelope.gain.setValueAtTime(0, start + length + 0.005);

    oscillator.connect(envelope);
    envelope.connect(this.master);
    oscillator.onended = () => {
      oscillator.disconnect();
      envelope.disconnect();
    };
    oscillator.start(start);
    oscillator.stop(start + length + 0.01);
  }

  _noise({
    duration = 0.1,
    delay = 0,
    volume = 0.2,
    frequency = 1000,
    type = 'lowpass',
  } = {}) {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;

    if (!this.noiseBuffer) {
      this.noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const samples = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < samples.length; i += 1) {
        samples[i] = Math.random() * 2 - 1;
      }
    }

    const start = ctx.currentTime + Math.max(0, delay);
    const length = Math.max(0.02, Math.min(0.9, duration));
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const envelope = ctx.createGain();

    source.buffer = this.noiseBuffer;
    filter.type = type;
    filter.frequency.value = Math.max(
      30,
      Math.min(ctx.sampleRate * 0.45, frequency),
    );
    filter.Q.value = 0.7;

    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(volume, start + 0.003);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + length);
    envelope.gain.setValueAtTime(0, start + length + 0.005);

    source.connect(filter);
    filter.connect(envelope);
    envelope.connect(this.master);
    source.onended = () => {
      source.disconnect();
      filter.disconnect();
      envelope.disconnect();
    };
    source.start(start);
    source.stop(start + length + 0.01);
  }

  blip(freq = 660) {
    this._tone({
      freq: Number.isFinite(freq) ? freq : 660,
      duration: 0.085,
      volume: 0.22,
    });
  }

  keyPress() {
    this._tone({
      freq: 880,
      endFreq: 740,
      type: 'triangle',
      duration: 0.055,
      volume: 0.2,
    });
  }

  denied() {
    this._tone({
      freq: 112,
      endFreq: 65,
      type: 'sawtooth',
      duration: 0.25,
      volume: 0.15,
    });
    this._tone({
      freq: 119,
      endFreq: 72,
      type: 'square',
      duration: 0.2,
      delay: 0.035,
      volume: 0.065,
    });
  }

  unlocked() {
    [392, 523.25, 659.25, 783.99].forEach((freq, index) => {
      this._tone({
        freq,
        type: 'triangle',
        delay: index * 0.075,
        duration: 0.22,
        volume: 0.22,
      });
    });
  }

  clunk() {
    this._noise({ duration: 0.15, frequency: 650, volume: 0.35 });
    this._tone({
      freq: 135,
      endFreq: 42,
      duration: 0.2,
      volume: 0.45,
    });
  }

  dialClick() {
    this._noise({
      duration: 0.028,
      frequency: 2200,
      type: 'bandpass',
      volume: 0.18,
    });
    this._tone({
      freq: 340,
      endFreq: 210,
      type: 'triangle',
      duration: 0.035,
      volume: 0.12,
    });
  }

  wireZap(color) {
    const freq = { red: 330, green: 440, blue: 587.33 }[color] ?? 440;
    this._tone({
      freq: freq * 0.75,
      endFreq: freq,
      type: 'triangle',
      duration: 0.14,
      volume: 0.24,
    });
    this._noise({
      duration: 0.045,
      frequency: 3000,
      type: 'highpass',
      volume: 0.07,
    });
  }

  doorOpen() {
    this._noise({
      duration: 0.7,
      frequency: 900,
      volume: 0.22,
    });
    this._tone({
      freq: 65,
      endFreq: 330,
      type: 'triangle',
      duration: 0.8,
      volume: 0.28,
      attack: 0.04,
    });
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, index) => {
      this._tone({
        freq,
        delay: 0.45 + index * 0.09,
        duration: 0.65,
        volume: 0.17,
        attack: 0.015,
      });
    });
  }

  pickup() {
    this._tone({ freq: 740, duration: 0.13, volume: 0.2 });
    this._tone({
      freq: 1108.73,
      delay: 0.075,
      duration: 0.22,
      volume: 0.18,
    });
  }
}

export default PodSound;
