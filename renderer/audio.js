// Pure Web Audio API procedural mechanical split-flap clack, key click & brass chime
(function () {
  class SolariAudio {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.lastFlapTime = 0;
    }

    _ensureCtx() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    setEnabled(flag) {
      this.enabled = Boolean(flag);
    }

    playFlap(intensity = 1.0) {
      if (!this.enabled) return;
      const nowMs = performance.now();
      // Gentle rate limit during cascading transitions so flaps sound crisp, not distorted
      if (nowMs - this.lastFlapTime < 28) return;
      this.lastFlapTime = nowMs;

      try {
        const ctx = this._ensureCtx();
        const now = ctx.currentTime;

        // 1. Crisp card-snap noise transient
        const len = Math.floor(ctx.sampleRate * 0.032);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          const env = Math.pow(1 - i / len, 2.4);
          data[i] = (Math.random() * 2 - 1) * env;
        }

        const noise = ctx.createBufferSource();
        noise.buffer = buf;

        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1450 + Math.random() * 260;
        bp.Q.value = 1.8;

        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.085 * intensity, now);
        nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);

        noise.connect(bp);
        bp.connect(nGain);
        nGain.connect(ctx.destination);
        noise.start(now);

        // 2. Subtle chassis mechanical thud
        const osc = ctx.createOscillator();
        const oGain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(165 + Math.random() * 18, now);
        osc.frequency.exponentialRampToValueAtTime(62, now + 0.042);

        oGain.gain.setValueAtTime(0.075 * intensity, now);
        oGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

        osc.connect(oGain);
        oGain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.05);
      } catch {}
    }

    playKeyClick() {
      if (!this.enabled) return;
      try {
        const ctx = this._ensureCtx();
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.028);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.035);
      } catch {}
    }

    playTimerChime() {
      try {
        const ctx = this._ensureCtx();
        const now = ctx.currentTime;
        // Warm acoustic brass desk chime (three gentle staggered strikes)
        const strikes = [
          { f: 440.0, t: 0.0, d: 1.5, g: 0.14 },
          { f: 554.37, t: 0.22, d: 1.6, g: 0.12 },
          { f: 659.25, t: 0.44, d: 2.0, g: 0.13 },
          { f: 880.0, t: 0.44, d: 1.2, g: 0.05 }
        ];
        strikes.forEach(({ f, t, d, g }) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(f, now + t);
          gain.gain.setValueAtTime(0.0001, now + t);
          gain.gain.exponentialRampToValueAtTime(g, now + t + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + t + d);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + t);
          osc.stop(now + t + d + 0.04);
        });
      } catch {}
    }
  }

  window.SolariAudio = SolariAudio;
})();
