// Lightweight Web Audio API Synthesizer for Yutnori SFX

class SoundManager {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem('yutnori_muted') === 'true';
  }

  _ensureCtx() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    localStorage.setItem('yutnori_muted', String(this.muted));
    return this.muted;
  }

  _tone(freq, duration, type = 'sine', gainVal = 0.14, delay = 0) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playThrow() {
    // Wooden clack rattle
    this._tone(320, 0.06, 'triangle', 0.16, 0.00);
    this._tone(460, 0.05, 'triangle', 0.12, 0.06);
    this._tone(280, 0.07, 'triangle', 0.15, 0.12);
    this._tone(520, 0.06, 'triangle', 0.10, 0.18);
  }

  playStep() {
    this._tone(520, 0.07, 'sine', 0.11, 0);
  }

  playCapture() {
    this._tone(240, 0.12, 'sawtooth', 0.12, 0);
    this._tone(360, 0.14, 'triangle', 0.14, 0.08);
    this._tone(580, 0.18, 'triangle', 0.14, 0.16);
  }

  playStack() {
    this._tone(440, 0.09, 'sine', 0.12, 0);
    this._tone(660, 0.14, 'sine', 0.12, 0.08);
  }

  playSkill() {
    this._tone(330, 0.10, 'triangle', 0.13, 0);
    this._tone(495, 0.12, 'triangle', 0.14, 0.08);
    this._tone(740, 0.22, 'sine', 0.15, 0.16);
  }

  playFinish() {
    this._tone(523.25, 0.12, 'triangle', 0.14, 0);
    this._tone(659.25, 0.12, 'triangle', 0.14, 0.10);
    this._tone(783.99, 0.16, 'triangle', 0.15, 0.20);
    this._tone(1046.5, 0.28, 'sine', 0.16, 0.32);
  }

  playWin() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, i) => this._tone(n, 0.25, 'triangle', 0.15, i * 0.11));
  }
}

export const sound = new SoundManager();
