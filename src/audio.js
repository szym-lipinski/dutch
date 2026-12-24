class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    try {
      const saved = localStorage.getItem('dutch_sound');
      if (saved === 'off') this.enabled = false;
    } catch {
      // Ignore storage errors in restricted environments
    }
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    try {
      localStorage.setItem('dutch_sound', this.enabled ? 'on' : 'off');
    } catch {
      // Ignore
    }
  }

  toggle() {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  ensureContext() {
    if (!this.enabled) return null;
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

  playTone(freq, duration, type = 'sine', volume = 0.08, delay = 0, freqEnd = null) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(freqEnd, now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  deal() {
    for (let i = 0; i < 4; i++) {
      this.playTone(300 + i * 38, 0.055, 'triangle', 0.055, i * 0.045, 420 + i * 30);
    }
  }

  draw() {
    this.playTone(350, 0.08, 'triangle', 0.075, 0, 530);
  }

  peek() {
    this.playTone(540, 0.08, 'sine', 0.065, 0, 740);
    this.playTone(760, 0.1, 'triangle', 0.055, 0.05, 880);
  }

  hideCards() {
    this.playTone(440, 0.075, 'triangle', 0.06, 0, 270);
  }

  swapPlayer() {
    this.playTone(360, 0.075, 'triangle', 0.08, 0, 510);
    this.playTone(540, 0.075, 'sine', 0.055, 0.045, 660);
  }

  discard() {
    this.playTone(410, 0.065, 'triangle', 0.06, 0, 280);
  }

  botMove() {
    this.playTone(235, 0.065, 'sine', 0.042, 0, 195);
  }

  burnSuccess() {
    this.playTone(523.25, 0.11, 'triangle', 0.085, 0);
    this.playTone(659.25, 0.11, 'triangle', 0.085, 0.055);
    this.playTone(880, 0.19, 'triangle', 0.09, 0.11);
  }

  penalty() {
    this.playTone(250, 0.13, 'sawtooth', 0.055, 0, 165);
    this.playTone(175, 0.18, 'sawtooth', 0.055, 0.1, 125);
  }

  powerTrigger() {
    this.playTone(587.33, 0.1, 'sine', 0.075, 0);
    this.playTone(783.99, 0.15, 'triangle', 0.08, 0.06);
  }

  blindSwap() {
    this.playTone(330, 0.09, 'triangle', 0.075, 0, 495);
    this.playTone(495, 0.11, 'triangle', 0.075, 0.07, 370);
  }

  dutchSlam() {
    // Physical table knock / slap when calling "DUTCH!"
    this.playTone(145, 0.25, 'sine', 0.22, 0, 36);
    this.playTone(98, 0.2, 'triangle', 0.17, 0.01, 32);
    this.playTone(310, 0.075, 'triangle', 0.11, 0, 76);
    this.playTone(523.25, 0.16, 'triangle', 0.08, 0.08, 659.25);
  }

  win() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.playTone(n, i === notes.length - 1 ? 0.45 : 0.15, 'triangle', 0.1, i * 0.09);
    });
  }

  lose() {
    const notes = [392, 349.23, 311.13, 261.63];
    notes.forEach((n, i) => {
      this.playTone(n, i === notes.length - 1 ? 0.42 : 0.16, 'sine', 0.075, i * 0.11);
    });
  }
}

export const sound = new SoundEngine();
