import { MusicMood } from "../types/studio";

/**
 * Free, zero-copyright Web Audio API procedural background music synthesizer.
 * Can play live in preview AND route directly into a MediaStreamAudioDestinationNode
 * for exporting real videos with embedded background audio!
 */
export class ProceduralMusicEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private timer: number | null = null;
  private step = 0;
  private currentMood: MusicMood = "none";
  private isPlaying = false;
  private streamDest: MediaStreamAudioDestinationNode | null = null;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.35;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public getAudioContext(): AudioContext {
    return this.ensureContext();
  }

  public attachExportDestination(): MediaStreamAudioDestinationNode {
    const ctx = this.ensureContext();
    if (!this.streamDest) {
      this.streamDest = ctx.createMediaStreamDestination();
      if (this.masterGain) {
        this.masterGain.connect(this.streamDest);
      }
    }
    return this.streamDest;
  }

  public setVolume(vol: number): void {
    if (this.masterGain && this.ctx) {
      const clamped = Math.max(0, Math.min(1, vol));
      this.masterGain.gain.setTargetAtTime(clamped * 0.55, this.ctx.currentTime, 0.04);
    }
  }

  public start(mood: MusicMood, volume: number): void {
    this.stop();
    this.currentMood = mood;
    if (mood === "none") return;

    const ctx = this.ensureContext();
    this.setVolume(volume);
    this.isPlaying = true;
    this.step = 0;

    const intervalMs =
      mood === "phonk"
        ? 227
        : mood === "upbeat"
          ? 254
          : mood === "cinematic"
            ? 326
            : mood === "lofi"
              ? 384
              : 650;

    this.scheduleStep(ctx.currentTime);
    this.timer = window.setInterval(() => {
      if (!this.isPlaying || !this.ctx) return;
      this.scheduleStep(this.ctx.currentTime + 0.02);
    }, intervalMs);
  }

  public stop(): void {
    this.isPlaying = false;
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  public dispose(): void {
    this.stop();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
      this.streamDest = null;
    }
  }

  private scheduleStep(time: number): void {
    if (!this.ctx || !this.masterGain) return;
    const s = this.step % 16;
    const mood = this.currentMood;

    if (mood === "lofi") {
      // Soft Rhodes chord every 4 steps
      const chords = [
        [261.63, 329.63, 392.0, 493.88],
        [220.0, 261.63, 329.63, 392.0],
        [174.61, 220.0, 261.63, 329.63],
        [196.0, 246.94, 293.66, 349.23],
      ];
      if (s % 4 === 0) {
        const chord = chords[Math.floor(this.step / 4) % chords.length];
        chord.forEach((freq) => this.playTone(freq, time, 1.3, "triangle", 0.08, 1200));
      }
      if (s % 4 === 0 || s === 10) this.playKick(time, 0.28, 95);
      if (s % 4 === 2) this.playHat(time, 0.05);
      if (s === 4 || s === 12) this.playSnare(time, 0.14);
    } else if (mood === "upbeat") {
      const notes = [261.63, 329.63, 392.0, 523.25, 440.0, 392.0, 329.63, 293.66];
      if (s % 2 === 0) this.playKick(time, 0.34, 130);
      if (s % 4 === 2) this.playSnare(time, 0.18);
      if (s % 2 === 1) this.playHat(time, 0.08);
      this.playTone(notes[s % notes.length], time, 0.22, "sawtooth", 0.05, 1600);
      if (s % 4 === 0) this.playTone(notes[Math.floor(s / 4) % 4] / 2, time, 0.4, "sine", 0.22, 420);
    } else if (mood === "cinematic") {
      const roots = [110.0, 87.31, 98.0, 82.41];
      const bar = Math.floor(this.step / 8) % roots.length;
      const root = roots[bar];
      if (s % 8 === 0) {
        this.playTone(root, time, 2.3, "sawtooth", 0.12, 480);
        this.playTone(root * 1.5, time, 2.2, "triangle", 0.08, 900);
        this.playTone(root * 2, time, 2.1, "sine", 0.09, 1200);
        this.playKick(time, 0.38, 72);
      }
      if (s === 6 || s === 14) {
        this.playKick(time, 0.22, 65);
      }
      if (s % 2 === 0) {
        this.playTone(root * (s % 4 === 0 ? 3 : 4), time, 0.25, "triangle", 0.04, 1400);
      }
    } else if (mood === "phonk") {
      const bass = [73.42, 73.42, 87.31, 73.42, 65.41, 65.41, 82.41, 73.42];
      if (s % 4 === 0 || s === 10) this.playKick(time, 0.44, 150);
      if (s === 4 || s === 12) this.playSnare(time, 0.24);
      this.playHat(time, s % 2 === 0 ? 0.09 : 0.045);
      if (s % 2 === 0) {
        this.playTone(bass[(s / 2) % bass.length], time, 0.28, "sawtooth", 0.18, 520);
      }
      if (s === 0 || s === 3 || s === 6 || s === 10 || s === 13) {
        this.playTone(587.33 * (s % 3 === 0 ? 1 : 0.89), time, 0.11, "square", 0.055, 2200);
      }
    } else if (mood === "ambient") {
      const pads = [
        [196.0, 293.66, 392.0],
        [174.61, 261.63, 349.23],
        [164.81, 246.94, 329.63],
        [146.83, 220.0, 293.66],
      ];
      if (s % 4 === 0) {
        const p = pads[Math.floor(this.step / 4) % pads.length];
        p.forEach((f) => this.playTone(f, time, 2.4, "sine", 0.09, 900));
      }
    }

    this.step += 1;
  }

  private playTone(
    freq: number,
    time: number,
    duration: number,
    type: OscillatorType,
    peakGain: number,
    cutoffHz: number
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(cutoffHz, time);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(peakGain, time + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(time);
    osc.stop(time + duration + 0.05);
  }

  private playKick(time: number, peakGain: number, startFreq: number): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.frequency.setValueAtTime(startFreq, time);
    osc.frequency.exponentialRampToValueAtTime(34, time + 0.14);

    gain.gain.setValueAtTime(peakGain, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.22);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + 0.24);
  }

  private playSnare(time: number, peakGain: number): void {
    if (!this.ctx || !this.masterGain) return;
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.12);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 1100;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(peakGain, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.12);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    source.start(time);
  }

  private playHat(time: number, peakGain: number): void {
    if (!this.ctx || !this.masterGain) return;
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.045);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 6500;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(peakGain, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.045);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    source.start(time);
  }
}

export const sharedMusicEngine = new ProceduralMusicEngine();

/**
 * Browser SpeechSynthesis helper (100% free instant local voiceover fallback).
 */
export function speakWithBrowserTTS(
  text: string,
  lang: "hinglish" | "hindi" | "english",
  volume: number,
  onEnd?: () => void
): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const clean = text.trim();
  if (!clean) return;

  const utter = new SpeechSynthesisUtterance(clean);
  utter.rate = 1.04;
  utter.pitch = 1.0;
  utter.volume = Math.max(0, Math.min(1, volume));
  const targetLang = lang === "hindi" ? "hi-IN" : lang === "hinglish" ? "en-IN" : "en-US";
  utter.lang = targetLang;

  const voices = window.speechSynthesis.getVoices();
  const match =
    voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase()) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(targetLang.slice(0, 2).toLowerCase()));
  if (match) {
    utter.voice = match;
  }

  utter.onend = () => onEnd?.();
  utter.onerror = () => onEnd?.();
  window.speechSynthesis.speak(utter);
}

export function stopBrowserTTS(): void {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}
