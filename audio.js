/**
 * 《为你留的最后一圈》Studio Acoustic BGM & Magical SFX Engine
 * - Plays original acoustic Piano / Celesta / Music Box / Harp / Strings waltz (assets/audio/bgm.m4a)
 * - Explicitly sets iOS AudioSession to 'playback' + native <audio> playback so iPhone plays music
 *   from second 0 even when the physical side silent switch is ON!
 * - Smooth volume dynamics across story moods + quiet space for candle blowing (W04 / C13A)
 * - Crisp Web Audio magical SFX (star chimes, bulb cascade, pony taps, transform swell, blow & fireworks)
 */
class FairyAudioEngine {
  constructor() {
    this.bgmEl = null;
    this.ctx = null;
    this.sfxGain = null;
    this.reverbNode = null;
    this.isMuted = false;
    this.isUnlocked = false;
    this.mood = 'memory';
    this.duckLevel = 1.0;
    this.targetVol = 0.72;
    this.currentVol = 0.72;
    this.fadeTimer = null;
    this.pausedForQuiet = false;
    this.isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  midiToFreq(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  ensureBgmElement() {
    if (!this.bgmEl) {
      this.bgmEl = document.getElementById('bgmAudio');
    }
    return this.bgmEl;
  }

  unlock() {
    // 1. iOS 17+ native AudioSession: switch to 'playback' so silent switch does NOT mute the fairy tale
    try {
      if ('audioSession' in navigator && navigator.audioSession) {
        navigator.audioSession.type = 'playback';
      }
    } catch (_e) { /* older browser */ }

    // 2. Start native <audio> BGM directly inside user gesture (also switches older iOS to playback session!)
    const bgm = this.ensureBgmElement();
    if (bgm) {
      bgm.muted = this.isMuted;
      try { bgm.volume = this.isMuted ? 0 : this.targetVol; } catch (_e) {}
      if (bgm.paused && !this.pausedForQuiet) {
        bgm.play().catch(() => {});
      }
    }

    // 3. Unlock Web Audio Context for crisp interactive magical SFX
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.isMuted ? 0 : 0.68;

      this.reverbNode = this.createSoftReverb(1.8, 2.5);
      const reverbMix = this.ctx.createGain();
      reverbMix.gain.value = 0.34;

      this.sfxGain.connect(this.ctx.destination);
      this.sfxGain.connect(this.reverbNode);
      this.reverbNode.connect(reverbMix);
      reverbMix.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    this.isUnlocked = true;
    this.applyVolumeSmooth();
  }

  createSoftReverb(duration, decay) {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * duration);
    const buf = this.ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
    }
    const conv = this.ctx.createConvolver();
    conv.buffer = buf;
    return conv;
  }

  setMuted(muted) {
    this.isMuted = muted;
    const bgm = this.ensureBgmElement();
    if (bgm) bgm.muted = muted;
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(muted ? 0 : 0.68, this.ctx.currentTime, 0.08);
    }
  }

  setMood(mood) {
    this.mood = mood;
    const targets = {
      memory: 0.68,
      nightwalk: 0.56,
      awake: 0.74,
      waltz: 0.86,
      playful: 0.80,
      wish: 0.52,
      hush: 0.08,
      climax: 0.96,
      ending: 0.36,
    };
    this.targetVol = (targets[mood] ?? 0.72) * this.duckLevel;

    const bgm = this.ensureBgmElement();
    if (bgm && this.isUnlocked) {
      // On iOS Safari HTMLAudioElement.volume is read-only; pause gently during hush/blow so mic hears pure breath
      const shouldQuietPause = (this.isIOS && (mood === 'hush' || this.duckLevel < 0.35));
      if (shouldQuietPause && !bgm.paused) {
        this.pausedForQuiet = true;
        bgm.pause();
      } else if (!shouldQuietPause && this.pausedForQuiet) {
        this.pausedForQuiet = false;
        if (!this.isMuted) bgm.play().catch(() => {});
      }
    }

    this.applyVolumeSmooth();
  }

  setDuck(level) {
    this.duckLevel = level;
    this.setMood(this.mood);
  }

  prepareForMic() {
    // CRITICAL for iOS 17+ Safari: 'playback' session blocks getUserMedia!
    // Must switch to 'play-and-record' (or 'auto') synchronously before requesting microphone.
    try {
      if ('audioSession' in navigator && navigator.audioSession) {
        try {
          navigator.audioSession.type = 'play-and-record';
        } catch (_e1) {
          navigator.audioSession.type = 'auto';
        }
      }
    } catch (_e) {}
  }

  restorePlaybackSession() {
    try {
      if ('audioSession' in navigator && navigator.audioSession) {
        navigator.audioSession.type = 'playback';
      }
    } catch (_e) {}
  }

  applyVolumeSmooth() {
    const bgm = this.ensureBgmElement();
    if (!bgm) return;
    clearInterval(this.fadeTimer);
    this.fadeTimer = setInterval(() => {
      const dest = this.isMuted ? 0 : Math.max(0, Math.min(1, this.targetVol));
      const diff = dest - this.currentVol;
      if (Math.abs(diff) < 0.015) {
        this.currentVol = dest;
        try { bgm.volume = this.currentVol; } catch (_e) {}
        clearInterval(this.fadeTimer);
        return;
      }
      this.currentVol += diff * 0.16;
      try { bgm.volume = Math.max(0, Math.min(1, this.currentVol)); } catch (_e) {}
    }, 45);
  }

  /* ---- Targeted Magical SFX ---- */
  sfxStarChime(pitchMidi = 84, vol = 0.22) {
    if (!this.ctx || this.ctx.state !== 'running' || this.isMuted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const harm = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const hg = this.ctx.createGain();
    const f = this.midiToFreq(pitchMidi);

    osc.type = 'sine';
    osc.frequency.setValueAtTime(f, now);
    harm.type = 'triangle';
    harm.frequency.setValueAtTime(f * 2, now);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);

    hg.gain.setValueAtTime(0.0001, now);
    hg.gain.linearRampToValueAtTime(vol * 0.22, now + 0.008);
    hg.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);

    osc.connect(g);
    harm.connect(hg);
    g.connect(this.sfxGain);
    hg.connect(this.sfxGain);
    osc.start(now);
    harm.start(now);
    osc.stop(now + 1.4);
    harm.stop(now + 0.6);
  }

  sfxSparkleGliss(notes = [77, 81, 84, 86, 89], step = 0.07) {
    if (!this.ctx || this.ctx.state !== 'running' || this.isMuted) return;
    notes.forEach((m, i) => {
      setTimeout(() => this.sfxStarChime(m, 0.14), i * step * 1000);
    });
  }

  sfxBulbCascade() {
    this.sfxSparkleGliss([72, 74, 77, 79, 81, 84, 86, 89], 0.15);
  }

  sfxPonyWake(idx) {
    const notes = [77, 81, 84];
    this.sfxStarChime(notes[idx % 3], 0.2);
  }

  sfxPonyTap(color) {
    const chords = {
      red: [77, 81, 84],
      black: [74, 77, 81],
      white: [81, 84, 89],
    };
    this.sfxSparkleGliss(chords[color] || [77, 81, 84], 0.055);
  }

  sfxTransformSwell() {
    this.sfxSparkleGliss([65, 69, 72, 74, 77, 81, 84, 89, 93], 0.085);
  }

  sfxCandleExtinguish() {
    if (!this.ctx || this.ctx.state !== 'running' || this.isMuted) return;
    const now = this.ctx.currentTime;
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * 0.72);
    const buf = this.ctx.createBuffer(1, len, rate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
  }

  sfxFireworkBloom() {
    if (!this.ctx || this.ctx.state !== 'running' || this.isMuted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.35);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.13, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.42);
    this.sfxSparkleGliss([84, 88, 91, 96], 0.045);
  }
}

window.fairyAudio = new FairyAudioEngine();
