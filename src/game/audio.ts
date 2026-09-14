import type { AudioMood } from "./types";

let ctx: AudioContext | null = null;
// master is now ONLY the mute gate (1 or 0) — it carries no volume scaling of its own, so
// muting is the one thing shared between music and SFX. sfxBus and musicBus are two fully
// independent gain stages beneath it: moving "Volumen de efectos" never touches music, and
// "Volumen de musica" never touches SFX. (They used to be nested — turning the old
// "Volumen maestro" down also quietly dragged music with it, which read as "these two
// sliders fight each other" and defeated the point of having a separate music control.)
let master: GainNode | null = null;
let sfxBus: GainNode | null = null;
let musicBus: GainNode | null = null;
let current: { stop: () => void } | null = null;
let mood: AudioMood | "" = "";
let volume = 0.7;
let musicVolume = 1;
let muted = false;
/** 0..1 "how bad is it going" — set by setTension(), sours the current mood's chord live instead of swapping patches. */
let tension = 0;
let tensionVoices: { osc: OscillatorNode; sign: number }[] = [];
let tensionNoise: GainNode | null = null;
let tensionBaseNoise = 0;

function ensure(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(ctx.destination);
    sfxBus = ctx.createGain();
    sfxBus.gain.value = volume * 0.35;
    sfxBus.connect(master);
    musicBus = ctx.createGain();
    musicBus.gain.value = musicVolume * 0.35;
    musicBus.connect(master);
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function envGain(audio: AudioContext, dest: AudioNode, attack: number, peak: number) {
  const g = audio.createGain();
  g.gain.setValueAtTime(0.0001, audio.currentTime);
  g.gain.exponentialRampToValueAtTime(peak, audio.currentTime + attack);
  g.connect(dest);
  return g;
}

function osc(audio: AudioContext, dest: AudioNode, type: OscillatorType, freq: number, detune = 0) {
  const o = audio.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  o.detune.value = detune;
  o.connect(dest);
  o.start();
  return o;
}

function noise(audio: AudioContext, dest: AudioNode) {
  const buffer = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = audio.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  const filter = audio.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 800;
  src.connect(filter);
  filter.connect(dest);
  src.start();
  return { src, filter };
}

const PATCH: Record<AudioMood, { freqs: number[]; lfo: number; noise: number; pulse?: number }> = {
  menu: { freqs: [55, 82, 110, 164], lfo: 0.06, noise: 0.02 },
  imperio: { freqs: [49, 73, 98, 147], lfo: 0.05, noise: 0.015 },
  exploracion: { freqs: [41, 82, 123, 246], lfo: 0.04, noise: 0.03 },
  diplomacia: { freqs: [65, 98, 130, 196], lfo: 0.07, noise: 0.01 },
  combate: { freqs: [48, 72, 96, 144], lfo: 0.12, noise: 0.04, pulse: 2.4 },
  destruccion: { freqs: [36, 45, 72, 90], lfo: 0.08, noise: 0.08 },
  victoria: { freqs: [65, 82, 130, 196], lfo: 0.05, noise: 0.01 },
  viaje: { freqs: [40, 80, 160, 240], lfo: 0.2, noise: 0.05 },
  derrota: { freqs: [32, 40, 64, 80], lfo: 0.03, noise: 0.05 },
};

/**
 * Named-track playback: drop a file at public/audio/<name>.mp3 (or .m4a) and it plays instead of
 * (or alongside) the synthesized version. Never required — every call site here has a
 * synth fallback already running, so a missing file just means "stay procedural," with
 * no error, no retry storm (each missing name is cached after the first failed load).
 */
const missingTracks = new Set<string>();

/** Tried in order for every named track — .m4a exists because this Mac's afconvert can
 * decode mp3 but not encode it (no licensed MP3 encoder in CoreAudio), so a locally
 * trimmed clip comes out as AAC. Browsers play .m4a natively; no reason to prefer .mp3
 * beyond it being what most generators hand you first. */
const NAMED_TRACK_EXTS = ["mp3", "m4a"];

function loadNamedTrack(
  name: string,
  audio: AudioContext,
  loop: boolean,
  onReady: (el: HTMLAudioElement, gain: GainNode) => void,
  onMissing: () => void,
  extIndex = 0,
) {
  if (missingTracks.has(name) || !musicBus) {
    onMissing();
    return;
  }
  if (extIndex >= NAMED_TRACK_EXTS.length) {
    missingTracks.add(name);
    onMissing();
    return;
  }
  const el = new Audio(`/audio/${name}.${NAMED_TRACK_EXTS[extIndex]}`);
  el.loop = loop;
  // No crossOrigin attribute: every named track is served from this same origin
  // (public/audio/<name>.<ext>), so there's no CORS scenario here at all — setting
  // crossOrigin="anonymous" anyway used to make some browsers (Safari in particular)
  // treat createMediaElementSource's output as tainted for a resource with no CORS
  // headers, which routes silence through the Web Audio graph while the <audio>
  // element itself keeps "playing" — no error event, no crash, just missing sound.
  let settled = false;
  const fail = () => {
    if (settled) return;
    settled = true;
    loadNamedTrack(name, audio, loop, onReady, onMissing, extIndex + 1);
  };
  el.addEventListener("error", fail, { once: true });
  el.addEventListener(
    "canplaythrough",
    () => {
      if (settled) return;
      settled = true;
      const node = audio.createMediaElementSource(el);
      const gain = audio.createGain();
      gain.gain.value = 0;
      node.connect(gain);
      gain.connect(musicBus!);
      el.play().catch(fail);
      onReady(el, gain);
    },
    { once: true },
  );
  el.load();
}

let ambientEl: HTMLAudioElement | null = null;

function stopAmbientTrack() {
  try {
    ambientEl?.pause();
  } catch {
    /* */
  }
  ambientEl = null;
}

/** Replaces just the "exploracion" mood's filtered-noise layer with a real ambient bed, once one exists — see public/audio/README.md for naming. Leaves the tonal pad (and its tension detune) untouched. */
function attachSpaceAmbience(audio: AudioContext) {
  stopAmbientTrack();
  const noiseGainAtCall = tensionNoise;
  loadNamedTrack(
    "espacio-ambiente",
    audio,
    true,
    (el, gain) => {
      if (mood !== "exploracion") {
        try {
          el.pause();
        } catch {
          /* */
        }
        return;
      }
      ambientEl = el;
      const t = audio.currentTime;
      gain.gain.setTargetAtTime(0.55, t, 1.4);
      noiseGainAtCall?.gain.setTargetAtTime(0.0001, t, 1.4);
    },
    () => {
      /* file not present yet — the synthesized noise layer already playing is the whole experience */
    },
  );
}

/** Replaces the whole "menu" pad with a real intro theme, once one exists — unlike exploracion's noise-only swap, the menu has no tension system to preserve, so the entire synth voice fades out. */
function attachMenuTheme(audio: AudioContext, voice: GainNode) {
  stopAmbientTrack();
  loadNamedTrack(
    "menu",
    audio,
    true,
    (el, gain) => {
      if (mood !== "menu") {
        try {
          el.pause();
        } catch {
          /* */
        }
        return;
      }
      ambientEl = el;
      const t = audio.currentTime;
      gain.gain.setTargetAtTime(0.55, t, 1.4);
      voice.gain.setTargetAtTime(0.0001, t, 1.4);
    },
    () => {
      /* file not present yet — the synthesized menu pad already playing is the whole experience */
    },
  );
}

/** One-shot victory/defeat cue. Falls back to the matching (already-defined) synth mood patch if the file isn't there. */
export function playCue(name: "victoria" | "derrota") {
  const audio = ensure();
  if (!audio || !master) return;
  loadNamedTrack(
    name,
    audio,
    false,
    (_el, gain) => {
      gain.gain.setTargetAtTime(0.9, audio.currentTime, 0.3);
    },
    () => playMood(name),
  );
}

let siegeEl: HTMLAudioElement | null = null;
let siegeGain: GainNode | null = null;

/** Loops while the capital is under real threat. No synth fallback needed — setTension() already sours the ambient pad for this. */
export function playSiegeAmbient() {
  const audio = ensure();
  if (!audio || !master || siegeEl) return;
  loadNamedTrack(
    "asedio-capital",
    audio,
    true,
    (el, gain) => {
      siegeEl = el;
      siegeGain = gain;
      gain.gain.setTargetAtTime(0.55, audio.currentTime, 0.8);
    },
    () => {
      /* nothing to fall back to — tension-driven detune already covers this */
    },
  );
}

export function stopSiegeAmbient() {
  if (!siegeEl) return;
  const el = siegeEl;
  if (siegeGain && ctx) siegeGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.6);
  window.setTimeout(() => {
    try {
      el.pause();
    } catch {
      /* */
    }
  }, 900);
  siegeEl = null;
  siegeGain = null;
}

/** SFX only (clicks, alerts, stings) — fully independent from music, see the module comment above. */
export function setSfxVolume(v: number) {
  volume = v;
  if (sfxBus && ctx) sfxBus.gain.setTargetAtTime(v * 0.35, ctx.currentTime, 0.05);
}

/** Music/ambient only (mood drones + named tracks) — fully independent from SFX. */
export function setMusicVolume(v: number) {
  musicVolume = v;
  if (musicBus && ctx) musicBus.gain.setTargetAtTime(v * 0.35, ctx.currentTime, 0.05);
}

/** Silences everything (music + SFX) without losing either slider's position. */
export function setMuted(v: boolean) {
  muted = v;
  if (master && ctx) master.gain.setTargetAtTime(v ? 0 : 1, ctx.currentTime, 0.05);
}

export function unlockAudio() {
  ensure();
}

/**
 * Sours the currently playing mood drone in real time — no patch swap, no new
 * voice. 0 = clean chord, 1 = maximally dissonant + noisier. Driven by empire
 * state (average loyalty, capital threat) so the ambience itself tells you
 * things are going wrong before any UI number does.
 */
export function setTension(t: number) {
  const next = Math.max(0, Math.min(1, t));
  if (Math.abs(next - tension) < 0.01) return;
  tension = next;
  if (!ctx) return;
  const time = ctx.currentTime;
  for (const { osc, sign } of tensionVoices) {
    try {
      osc.detune.setTargetAtTime(tension * 22 * sign, time, 0.6);
    } catch {
      /* node already stopped */
    }
  }
  if (tensionNoise) {
    try {
      tensionNoise.gain.setTargetAtTime(tensionBaseNoise + tension * 0.05, time, 0.6);
    } catch {
      /* node already stopped */
    }
  }
}

export function playMood(next: AudioMood) {
  const audio = ensure();
  if (!audio || !musicBus) return;
  if (mood === next && current) return;
  mood = next;
  current?.stop();
  const patch = PATCH[next];
  const voice = envGain(audio, musicBus, 0.8, 0.22);
  const nodes: { stop: () => void }[] = [];
  const lfo = osc(audio, audio.destination, "sine", patch.lfo);
  lfo.disconnect();
  const lfoGain = audio.createGain();
  // A tester flagged the ambient drone's slow pitch sway as uncomfortable over long
  // sessions — ±8Hz on a ~40-50Hz bass tone was nearly a 20% swing, audible as seasick
  // wobble rather than a "breathing" pad. Keep the same slow up/down motion, just far
  // subtler: ~1.2Hz is under a semitone even on the lowest voice.
  lfoGain.gain.value = 1.2;
  lfo.connect(lfoGain);
  const newTensionVoices: { osc: OscillatorNode; sign: number }[] = [];
  patch.freqs.forEach((f, i) => {
    const g = audio.createGain();
    g.gain.value = 0.18;
    const o = osc(audio, g, f < 70 ? "sine" : "triangle", f);
    lfoGain.connect(o.frequency);
    g.connect(voice);
    const sign = i % 2 === 0 ? 1 : -1;
    o.detune.setValueAtTime(tension * 22 * sign, audio.currentTime);
    newTensionVoices.push({ osc: o, sign });
    nodes.push({
      stop: () => {
        try {
          o.stop();
        } catch {
          /* already stopped */
        }
      },
    });
  });
  tensionVoices = newTensionVoices;
  tensionBaseNoise = patch.noise;
  tensionNoise = null;
  if (patch.noise > 0) {
    const ng = audio.createGain();
    ng.gain.value = patch.noise + tension * 0.05;
    const n = noise(audio, ng);
    ng.connect(voice);
    tensionNoise = ng;
    nodes.push({
      stop: () => {
        try {
          n.src.stop();
        } catch {
          /* */
        }
      },
    });
  }
  if (patch.pulse) {
    const pulse = audio.createOscillator();
    pulse.frequency.value = patch.pulse;
    const pg = audio.createGain();
    pg.gain.value = 0.08;
    pulse.connect(pg);
    pg.connect(voice.gain);
    pulse.start();
    nodes.push({
      stop: () => {
        try {
          pulse.stop();
        } catch {
          /* */
        }
      },
    });
  }
  if (next === "exploracion") {
    attachSpaceAmbience(audio);
  } else if (next === "menu") {
    attachMenuTheme(audio, voice);
  } else {
    stopAmbientTrack();
  }
  current = {
    stop: () => {
      const t = audio.currentTime;
      voice.gain.cancelScheduledValues(t);
      voice.gain.setTargetAtTime(0.0001, t, 0.25);
      window.setTimeout(() => {
        for (const n of nodes) n.stop();
        try {
          lfo.stop();
        } catch {
          /* */
        }
      }, 600);
    },
  };
}

export function playSfx(kind: "click" | "ok" | "warn" | "boom" | "warp" | "discover" | "tech" | "achievement" | "rebellion" | "siege") {
  const audio = ensure();
  if (!audio || !sfxBus) return;
  const t = audio.currentTime;
  const jitter = 0.92 + Math.random() * 0.16;
  if (kind === "click") {
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.frequency.value = 880 * jitter;
    o.type = "square";
    g.gain.setValueAtTime(0.05, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    o.connect(g);
    g.connect(sfxBus);
    o.start(t);
    o.stop(t + 0.09);
    return;
  }
  if (kind === "ok") {
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.frequency.setValueAtTime(440, t);
    o.frequency.exponentialRampToValueAtTime(660, t + 0.12);
    o.type = "sine";
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(g);
    g.connect(sfxBus);
    o.start(t);
    o.stop(t + 0.22);
    return;
  }
  if (kind === "warn") {
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.frequency.setValueAtTime(220, t);
    o.frequency.exponentialRampToValueAtTime(110, t + 0.25);
    o.type = "sawtooth";
    g.gain.setValueAtTime(0.06, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g);
    g.connect(sfxBus);
    o.start(t);
    o.stop(t + 0.32);
    return;
  }
  if (kind === "warp") {
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.frequency.setValueAtTime(80, t);
    o.frequency.exponentialRampToValueAtTime(880, t + 0.6);
    o.type = "sine";
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    o.connect(g);
    g.connect(sfxBus);
    o.start(t);
    o.stop(t + 0.72);
    return;
  }
  if (kind === "discover") {
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.frequency.setValueAtTime(523.25 * jitter, t);
    o.frequency.exponentialRampToValueAtTime(784, t + 0.18);
    o.type = "sine";
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    o.connect(g);
    g.connect(sfxBus);
    o.start(t);
    o.stop(t + 0.56);
    const o2 = audio.createOscillator();
    const g2 = audio.createGain();
    o2.frequency.setValueAtTime(784, t + 0.08);
    o2.type = "triangle";
    g2.gain.setValueAtTime(0.04, t + 0.08);
    g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    o2.connect(g2);
    g2.connect(sfxBus);
    o2.start(t + 0.08);
    o2.stop(t + 0.52);
    return;
  }
  if (kind === "tech") {
    const notes = [523.25, 659.25];
    for (let i = 0; i < notes.length; i++) {
      const start = t + i * 0.09;
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.type = "triangle";
      o.frequency.value = notes[i]! * jitter;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(0.08, start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.25);
      o.connect(g);
      g.connect(sfxBus);
      o.start(start);
      o.stop(start + 0.27);
    }
    return;
  }
  if (kind === "achievement") {
    const notes = [392.0, 523.25, 659.25, 784.0];
    for (let i = 0; i < notes.length; i++) {
      const start = t + i * 0.07;
      const last = i === notes.length - 1;
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.type = last ? "sine" : "triangle";
      o.frequency.value = notes[i]!;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(last ? 0.12 : 0.09, start + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, start + (last ? 0.5 : 0.22));
      o.connect(g);
      g.connect(sfxBus);
      o.start(start);
      o.stop(start + (last ? 0.52 : 0.24));
    }
    return;
  }
  if (kind === "rebellion") {
    const o1 = audio.createOscillator();
    const g1 = audio.createGain();
    o1.type = "sawtooth";
    o1.frequency.setValueAtTime(196, t);
    o1.frequency.exponentialRampToValueAtTime(98, t + 0.5);
    g1.gain.setValueAtTime(0.09, t);
    g1.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    o1.connect(g1);
    g1.connect(sfxBus);
    o1.start(t);
    o1.stop(t + 0.62);

    const o2 = audio.createOscillator();
    const g2 = audio.createGain();
    o2.type = "sine";
    o2.frequency.setValueAtTime(138, t + 0.05);
    o2.frequency.exponentialRampToValueAtTime(65, t + 0.55);
    g2.gain.setValueAtTime(0.07, t + 0.05);
    g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    o2.connect(g2);
    g2.connect(sfxBus);
    o2.start(t + 0.05);
    o2.stop(t + 0.62);

    const buf = audio.createBuffer(1, audio.sampleRate * 0.3, audio.sampleRate);
    const bd = buf.getChannelData(0);
    for (let i = 0; i < bd.length; i++) bd[i] = (Math.random() * 2 - 1) * (1 - i / bd.length);
    const src = audio.createBufferSource();
    src.buffer = buf;
    const filter = audio.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 500;
    const ng = audio.createGain();
    ng.gain.setValueAtTime(0.05, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    src.connect(filter);
    filter.connect(ng);
    ng.connect(sfxBus);
    src.start(t);
    src.stop(t + 0.3);
    return;
  }
  if (kind === "siege") {
    for (let i = 0; i < 2; i++) {
      const start = t + i * 0.22;
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.type = "sine";
      o.frequency.value = 82;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(0.14, start + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.18);
      o.connect(g);
      g.connect(sfxBus);
      o.start(start);
      o.stop(start + 0.2);
    }
    const o2 = audio.createOscillator();
    const g2 = audio.createGain();
    o2.type = "sawtooth";
    o2.frequency.value = 246;
    g2.gain.setValueAtTime(0.0001, t + 0.22);
    g2.gain.exponentialRampToValueAtTime(0.05, t + 0.25);
    g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    o2.connect(g2);
    g2.connect(sfxBus);
    o2.start(t + 0.22);
    o2.stop(t + 0.44);
    return;
  }
  const buffer = audio.createBuffer(1, audio.sampleRate * 0.6, audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  }
  const src = audio.createBufferSource();
  src.buffer = buffer;
  const filter = audio.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(1200, t);
  filter.frequency.exponentialRampToValueAtTime(180, t + 0.5);
  const g = audio.createGain();
  g.gain.setValueAtTime(0.28, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
  src.connect(filter);
  filter.connect(g);
  g.connect(sfxBus);
  src.start(t);
  src.stop(t + 0.6);
}

export function currentMood(): AudioMood | "" {
  return mood;
}

export function trackName(m: AudioMood): string {
  switch (m) {
    case "menu":
    case "imperio":
      return "Throne of Nebulae";
    case "viaje":
      return "Imperial Crest";
    case "exploracion":
      return "Black Sky Omen";
    case "diplomacia":
      return "Void Armada";
    case "combate":
      return "First Contact Overture";
    case "destruccion":
      return "Veil of Kethra";
    case "victoria":
      return "Starwake Drift";
    default:
      return "";
  }
}

if (typeof window !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") ensure();
  });
}
