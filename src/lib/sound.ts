/**
 * Browser audio helpers: a gentle Web Audio chime and speech-synthesis announcements.
 * Browsers only allow audio after a user gesture, so call `unlockAudio()` from a click.
 */

let ctx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const Ctor =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  return ctx;
}

export async function unlockAudio(): Promise<boolean> {
  const audio = getContext();
  if (!audio) return false;
  try {
    if (audio.state === "suspended") await audio.resume();
    // Prime speech synthesis inside the gesture too (required by iOS / Chrome).
    if ("speechSynthesis" in window) {
      const u = new SpeechSynthesisUtterance(" ");
      u.volume = 0;
      window.speechSynthesis.speak(u);
    }
    return audio.state === "running";
  } catch {
    return false;
  }
}

export function isAudioUnlocked(): boolean {
  return ctx?.state === "running";
}

/** Two- or three-note bell-like chime. `urgent` plays a brighter, longer pattern. */
export function playChime(urgent = false) {
  const audio = getContext();
  if (!audio || audio.state !== "running") return;
  const notes = urgent ? [880, 1174.66, 1567.98] : [659.25, 987.77];
  const start = audio.currentTime + 0.02;
  notes.forEach((freq, i) => {
    const t = start + i * 0.22;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(urgent ? 0.35 : 0.22, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    osc.connect(gain).connect(audio.destination);
    osc.start(t);
    osc.stop(t + 1);
  });
}

export type MilestoneChime = "ahead-10" | "ahead-5" | "ahead-3" | "ahead-2" | "ahead-1" | "called";

/** Louder, progressive chimes for queue proximity milestones (10, 5, 3, 2, 1 away) + repeating fanfare for CALLED. */
export function playMilestoneChime(milestone: MilestoneChime) {
  const audio = getContext();
  if (!audio || audio.state !== "running") return;

  const scheduleBurst = (
    notes: number[],
    offsetSec: number,
    gap: number,
    peak: number,
    dur: number,
    wave: OscillatorType = "triangle",
  ) => {
    const base = audio.currentTime + 0.02 + offsetSec;
    notes.forEach((freq, i) => {
      const t = base + i * gap;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(peak, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain).connect(audio.destination);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    });
  };

  if (milestone === "called") {
    // Full loud repeating-style 2-burst alert fanfare
    scheduleBurst([880, 1174.66, 1567.98], 0, 0.16, 0.95, 0.75, "triangle");
    scheduleBurst([1046.5, 1318.51, 1760], 0.72, 0.16, 0.95, 0.85, "triangle");
    return;
  }

  const config: Record<
    Exclude<MilestoneChime, "called">,
    { notes: number[]; gap: number; peak: number; dur: number }
  > = {
    "ahead-10": { notes: [587.33, 783.99], gap: 0.2, peak: 0.55, dur: 0.55 },
    "ahead-5": { notes: [659.25, 880], gap: 0.2, peak: 0.65, dur: 0.68 },
    "ahead-3": { notes: [783.99, 1046.5], gap: 0.16, peak: 0.72, dur: 0.65 },
    "ahead-2": { notes: [783.99, 987.77, 1318.51], gap: 0.16, peak: 0.8, dur: 0.7 },
    "ahead-1": { notes: [880, 1174.66, 1567.98], gap: 0.14, peak: 0.9, dur: 0.78 },
  };
  const { notes, gap, peak, dur } = config[milestone];
  scheduleBurst(notes, 0, gap, peak, dur, "triangle");
}

export function speak(text: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 0.9;
  utterance.pitch = 1;
  utterance.lang = "en-US";
  const voices = window.speechSynthesis.getVoices();
  const preferred =
    voices.find((v) => /en-IN/i.test(v.lang)) ?? voices.find((v) => /^en/i.test(v.lang) && v.localService) ?? voices.find((v) => /^en/i.test(v.lang));
  if (preferred) utterance.voice = preferred;
  window.speechSynthesis.speak(utterance);
}

export function vibrate(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* unsupported */
  }
}
