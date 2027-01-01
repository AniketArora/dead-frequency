import { THEME } from "./assets";
import type { ChestCue } from "./caches";
import { listen, type Cue } from "./cues";
import { finalStat } from "./math";
import { levels, preferences } from "./preferences";
import type { GameState } from "./sim/types";
import { readStored, writeStored } from "./storage";

let context: AudioContext | undefined;
let noise: AudioBuffer;
/** Everything goes through a compressor, so a crowded fight does not clip. */
let desk: AudioNode | undefined;
/** The player's own volume, after the compressor, and the same for the music. */
let master: GainNode | undefined, bed: GainNode | undefined;
/** A low-pass on the music alone. The title theme opens through it like a station being tuned in. */
let tuner: BiquadFilterNode | undefined;
/** What the music should be doing once the browser lets it play. */
let wanted: "title" | "run" | undefined;
let muted = readStored("df-muted") === "1";

export function enableSound() {
  if (muted || !window.AudioContext) return;
  if (!context) {
    context = new AudioContext();
    noise = context.createBuffer(1, context.sampleRate * 4, context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    desk = context.createDynamicsCompressor();
    master = context.createGain();
    bed = context.createGain();
    tuner = context.createBiquadFilter();
    tuner.type = "lowpass";
    tuner.frequency.value = OPEN;
    desk.connect(master).connect(context.destination);
    // iOS ignores the volume of an audio element, so the music goes through the same graph.
    context.createMediaElementSource(music).connect(tuner).connect(bed).connect(context.destination);
    music.volume = 1;
    setVolumes();
  }
  // iOS calls it "interrupted" after a phone call. It may refuse until the call is over, so the next tap asks again.
  if (context.state !== "running") context.resume().then(tuneTitle, () => {});
  else tuneTitle();
}

export function toggleSound() {
  muted = !muted;
  writeStored("df-muted", muted ? "1" : "0");
  if (!muted) enableSound();
  else still();
  if (muted && wanted === "title") music.pause();
  setVolumes();
}

export function soundOff() { return muted; }

/** Follows the two volume sliders. */
export function setVolumes() {
  if (!context || !master || !bed) return;
  master.gain.value = muted ? 0 : levels.sound / 100;
  bed.gain.cancelScheduledValues(context.currentTime);
  bed.gain.value = muted ? 0 : MUSIC_LEVEL * levels.music / 100;
}

/** Pulls the music back for a moment, so the blow on top of it lands. */
function duck(depth: number, seconds: number) {
  if (!context || !bed || muted) return;
  const full = MUSIC_LEVEL * levels.music / 100, t = context.currentTime;
  bed.gain.cancelScheduledValues(t);
  bed.gain.setValueAtTime(full * depth, t);
  bed.gain.linearRampToValueAtTime(full, t + seconds);
}

type Voice = {
  wave?: OscillatorType | "noise";
  from: number;
  to?: number;
  seconds: number;
  volume: number;
  /** Seconds from now. */
  at?: number;
  pan?: number;
};

function voice({ wave = "sine", from, to = from, seconds, volume, at = 0, pan = 0 }: Voice) {
  if (!context || !desk || muted || context.state !== "running") return;
  const t = context.currentTime + at, end = t + seconds;
  const gain = context.createGain();
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(volume, t + .004);
  gain.gain.exponentialRampToValueAtTime(.0001, end);
  if (pan && context.createStereoPanner) {
    const stereo = context.createStereoPanner();
    stereo.pan.value = pan;
    gain.connect(stereo).connect(desk);
  } else gain.connect(desk);
  if (wave === "noise") {
    const source = context.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, end);
    source.connect(filter).connect(gain);
    source.start(t, Math.random() * noise.duration);
    source.stop(end);
    return;
  }
  const oscillator = context.createOscillator();
  oscillator.type = wave;
  oscillator.frequency.setValueAtTime(from, t);
  oscillator.frequency.exponentialRampToValueAtTime(to, end);
  if (wave === "sawtooth") {
    // Raw saws are harsh on a phone speaker.
    const filter = context.createBiquadFilter();
    filter.frequency.value = Math.max(from, to) * 5;
    oscillator.connect(filter).connect(gain);
  } else oscillator.connect(gain);
  oscillator.start(t);
  oscillator.stop(end);
}

/** Notes one after another. */
function run(notes: number[], gap: number, seconds: number, volume: number, wave: OscillatorType = "triangle") {
  notes.forEach((from, i) => voice({ wave, from, seconds, volume, at: i * gap }));
}

export function clickSound() { voice({ wave: "noise", from: 1800, to: 360, seconds: .07, volume: .16 }); }

/** The menu cursor stepping to another line: a dry tick off a tuning dial. */
export function menuMoveSound() {
  voice({ wave: "square", from: 1320, to: 980, seconds: .035, volume: .022 });
  voice({ wave: "noise", from: 3600, to: 2200, seconds: .03, volume: .05 });
}

/** A menu line taken: a squelch as a channel opens. */
export function menuSelectSound() {
  voice({ wave: "noise", from: 2600, to: 520, seconds: .12, volume: .14 });
  voice({ wave: "triangle", from: 660, to: 990, seconds: .11, volume: .07, at: .015 });
}

/** Deploy: a thump, a burst of static and the carrier locking on. */
export function deploySound() {
  voice({ wave: "sine", from: 140, to: 42, seconds: .42, volume: .32 });
  voice({ wave: "noise", from: 5200, to: 380, seconds: .3, volume: .2 });
  voice({ wave: "sawtooth", from: 220, to: 880, seconds: .26, volume: .05, at: .04 });
  voice({ wave: "triangle", from: 1320, seconds: .22, volume: .05, at: .2 });
}

export function pulseSound() {
  duck(.3, .9);
  voice({ from: 240, to: 32, seconds: .48, volume: .25 });
  voice({ wave: "noise", from: 3200, to: 150, seconds: .58, volume: .24 });
}

const RARITY_NOTES: Record<string, number[]> = {
  common: [392], rare: [392, 523], epic: [392, 523, 659], legendary: [392, 523, 659, 784, 1047],
};

/** The chest: a tick for each name on the reel, then a chord that grows with the rarity. */
export function chestSound(step: ChestCue, rarity: string) {
  if (step === "latch") {
    voice({ wave: "noise", from: 3400, to: 480, seconds: .08, volume: .12 });
    voice({ from: 190, to: 64, seconds: .14, volume: .15 });
  } else if (step === "tick") voice({ wave: "triangle", from: 1500, to: 900, seconds: .035, volume: .05 });
  else if (step === "rarity") run(RARITY_NOTES[rarity] ?? RARITY_NOTES.common, .05, .3, .07);
  else {
    voice({ wave: "noise", from: 2800, to: 310, seconds: .16, volume: .15 });
    voice({ from: 155, to: 43, seconds: .22, volume: .17 });
    for (const from of RARITY_NOTES[rarity] ?? RARITY_NOTES.common) voice({ wave: "triangle", from: from * 1.5, seconds: .7, volume: .055 });
  }
}

export function questSound() { run([784, 1175], .1, .42, .07); }

/** A chain of pickups climbs this scale. */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
let chain = 0, lastPickup = 0;
/** Cues that repeat every frame wait until this time to sound again. */
const quiet: Record<string, number> = {};

function every(cue: string, seconds: number): boolean {
  const now = context!.currentTime;
  if (now < (quiet[cue] ?? 0)) return false;
  quiet[cue] = now + seconds;
  return true;
}

/** How a weapon sounds when it goes off. Many fire every second, so each is short and keeps to a range of its own. */
const REPORTS = {
  shot(v: number) {
    voice({ wave: "noise", from: 2500, to: 480, seconds: .075, volume: .19 * v });
    voice({ from: 190, to: 66, seconds: .07, volume: .13 * v });
  },
  heavy(v: number) {
    voice({ wave: "noise", from: 1500, to: 90, seconds: .26, volume: .3 * v });
    voice({ from: 125, to: 33, seconds: .2, volume: .26 * v });
  },
  burn(v: number) {
    voice({ wave: "noise", from: 640, to: 170, seconds: .27, volume: .2 * v });
    voice({ from: 135, to: 58, seconds: .16, volume: .09 * v });
  },
  blade(v: number) {
    voice({ wave: "noise", from: 850, to: 3600, seconds: .13, volume: .15 * v });
    voice({ wave: "triangle", from: 2100, to: 1450, seconds: .1, volume: .022 * v, at: .04 });
  },
  hum(v: number) {
    voice({ wave: "sawtooth", from: 420, to: 860, seconds: .13, volume: .05 * v });
    voice({ wave: "triangle", from: 880, to: 440, seconds: .15, volume: .05 * v });
  },
  zap(v: number) {
    voice({ wave: "noise", from: 5400, to: 1300, seconds: .13, volume: .18 * v });
    voice({ wave: "sawtooth", from: 1300, to: 150, seconds: .1, volume: .07 * v });
  },
  ice(v: number) {
    voice({ wave: "noise", from: 6800, to: 3300, seconds: .24, volume: .1 * v });
    voice({ wave: "triangle", from: 2500, to: 3900, seconds: .18, volume: .032 * v });
  },
  thrown(v: number) { voice({ wave: "noise", from: 650, to: 1800, seconds: .11, volume: .13 * v }); },
  wind(v: number) { voice({ wave: "noise", from: 280, to: 950, seconds: .55, volume: .13 * v }); },
  warp(v: number) {
    voice({ from: 330, to: 48, seconds: .5, volume: .12 * v });
    voice({ wave: "noise", from: 1500, to: 120, seconds: .4, volume: .08 * v });
  },
  thunk(v: number) {
    voice({ wave: "noise", from: 360, to: 150, seconds: .07, volume: .18 * v });
    voice({ from: 215, to: 88, seconds: .06, volume: .1 * v });
  },
};
/** The Thermite Field, the Fire Trail and the Riot Plate never stop working, so they stay silent. */
export const REPORT: Record<string, keyof typeof REPORTS> = {
  revolver: "shot", carbine: "shot", bone: "shot", shotgun: "heavy", sniper: "heavy", rocket: "burn", fireball: "burn", cone: "burn",
  sword: "blade", katana: "blade", scythe: "blade", execute: "blade", hero: "blade", corrupt: "blade", blood: "blade",
  beam: "hum", orbit: "hum", dagger: "hum", lightning: "zap", frost: "ice", axe: "thrown", rang: "thrown", bow: "thrown", dice: "thrown", flask: "thrown",
  singularity:"warp", thunderhead:"zap", reaper:"thrown", patientZero:"thunk", broadcaster:"hum", horizon:"ice",
  tornado: "wind", hole: "warp", mine: "thunk",
};
/** The run's clock at the end of the frame before this one. */
let heardAt = 0;

const VOICES: Record<Cue, (g: GameState) => void> = {
  jump() {
    voice({ from: 260, to: 520, seconds: .13, volume: .08 });
    voice({ wave: "noise", from: 700, to: 1900, seconds: .13, volume: .06 });
  },
  land() {
    voice({ from: 120, to: 58, seconds: .1, volume: .1 });
    voice({ wave: "noise", from: 520, to: 190, seconds: .1, volume: .07 });
  },
  slam() { voice({ from: 165, to: 29, seconds: .28, volume: .26 }); },
  slide() { voice({ wave: "noise", from: 1500, to: 260, seconds: .55, volume: .16 }); },
  fire(g) {
    for (const [i, w] of g.weapons.entries()) {
      const report = REPORT[w.id];
      if (!report || !w.firedAt || w.firedAt <= heardAt || !every(report, .085)) continue;
      // The first weapon is the one in his hands. The rest sit behind it.
      REPORTS[report](i ? .55 : 1);
    }
  },
  hit(g) {
    if (!every("hit", .075)) return;
    // The camera decides which side a hit is heard on.
    const { x, z } = g.impacts[0], pan = Math.max(-1, Math.min(1, ((g.px - x) * Math.cos(g.camYaw) - (g.pz - z) * Math.sin(g.camYaw)) / 8));
    voice({ wave: "noise", from: 2600, to: 130, seconds: .13, volume: .22, pan });
    voice({ from: 105, to: 54, seconds: .09, volume: .11, pan });
  },
  hurt() {
    if (!every("hurt", .12)) return;
    voice({ from: 140, to: 37, seconds: .22, volume: .2 });
    voice({ wave: "noise", from: 520, to: 120, seconds: .13, volume: .12 });
  },
  shield() {
    if (!every("shield", .12)) return;
    voice({ wave: "noise", from: 3200, to: 1800, seconds: .1, volume: .1 });
    voice({ wave: "triangle", from: 720, to: 480, seconds: .12, volume: .07 });
  },
  shieldBreak() {
    voice({ wave: "noise", from: 5200, to: 700, seconds: .36, volume: .2 });
    voice({ wave: "triangle", from: 1250, to: 210, seconds: .3, volume: .1 });
  },
  xp() {
    if (!every("xp", .05)) return;
    const now = context!.currentTime;
    chain = now - lastPickup < .7 ? Math.min(chain + 1, SCALE.length - 1) : 0;
    lastPickup = now;
    const from = 587 * 2 ** (SCALE[chain] / 12);
    voice({ wave: "triangle", from, to: from * 1.5, seconds: .08, volume: .045 });
  },
  gold() {
    if (!every("gold", .07)) return;
    voice({ wave: "triangle", from: 1320, seconds: .05, volume: .04 });
    voice({ wave: "triangle", from: 1760, seconds: .1, volume: .04, at: .045 });
  },
  power() { run([523, 659, 784, 1047], .06, .22, .08); },
  key() { run([880, 1175, 1568], .09, .4, .08); },
  charging(g) {
    if (!every("charging", .2)) return;
    const from = 180 + 420 * listen(g).charge;
    voice({ from, to: from * 1.06, seconds: .19, volume: .05 });
  },
  level() {
    voice({ from: 320, to: 1380, seconds: .26, volume: .075 });
    run([659, 988], .09, .34, .05);
  },
  boss() {
    duck(.25, 2.4);
    for (const at of [0, .75]) {
      voice({ wave: "sawtooth", from: 58, to: 43, seconds: 1.1, volume: .26, at });
      voice({ wave: "sawtooth", from: 87.5, to: 65, seconds: 1.1, volume: .16, at });
    }
    voice({ wave: "noise", from: 240, to: 60, seconds: 1.7, volume: .22 });
  },
  miniboss() {
    voice({ wave: "sawtooth", from: 98, to: 58, seconds: .7, volume: .18 });
    voice({ wave: "noise", from: 340, to: 90, seconds: .5, volume: .12 });
  },
  // He gets back up: the horn of his arrival, bent the other way.
  bossPhase() {
    duck(.25, 1.8);
    voice({ wave: "sawtooth", from: 43, to: 69, seconds: 1.1, volume: .26 });
    voice({ wave: "sawtooth", from: 65, to: 104, seconds: 1.1, volume: .16 });
    voice({ wave: "noise", from: 70, to: 520, seconds: .95, volume: .24 });
  },
  bossDown() {
    duck(.12, 2.6);
    voice({ wave: "noise", from: 900, to: 50, seconds: 1.4, volume: .3 });
    voice({ from: 110, to: 28, seconds: 1.2, volume: .3 });
    for (const from of [392, 523, 659]) voice({ wave: "triangle", from, seconds: 1.1, volume: .05, at: .3 });
  },
  breach() {
    voice({from:120,to:30,seconds:.5,volume:.22});
    for (const at of [.15,.65]) voice({wave:"triangle",from:345,to:590,seconds:.43,volume:.12,at});
  },
  swarm() {
    for (const at of [0, 1.1]) {
      voice({ wave: "sawtooth", from: 330, to: 620, seconds: .6, volume: .1, at });
      voice({ wave: "sawtooth", from: 620, to: 330, seconds: .6, volume: .1, at: at + .55 });
    }
  },
  travel() {
    voice({ wave: "noise", from: 200, to: 2600, seconds: .7, volume: .2 });
    voice({ from: 90, to: 360, seconds: .7, volume: .1 });
  },
  won() { run([392, 523, 659, 784, 1047], .13, .95, .09); },
  lost() {
    voice({ wave: "sawtooth", from: 220, to: 55, seconds: 1.6, volume: .16 });
    voice({ wave: "noise", from: 400, to: 60, seconds: 1.4, volume: .14 });
  },
};

/** Voices everything that happened since `since` on the run's clock, and a heartbeat while the operator is close to death. */
export function combatSound(g: GameState, heard: Cue[], since: number) {
  if (!context || muted) return;
  heardAt = since;
  for (const cue of heard) VOICES[cue](g);
  if (g.hp > 0 && g.hp < finalStat("maxHp", g.stats.maxHp) * .3 && g.overlay.kind === "none" && every("heart", 1.05)) {
    voice({ from: 70, to: 44, seconds: .12, volume: .24 });
    voice({ from: 62, to: 40, seconds: .11, volume: .18, at: .17 });
  }
}

const MUSIC_LEVEL = .38;
const music = new Audio(THEME);
music.preload = "none";
music.loop = true;
music.volume = MUSIC_LEVEL;
let musicEnabled = readStored("df-music") !== "0";

export function musicOn() { return musicEnabled; }

const OPEN = 20000;

/** The theme on the title screen. Browsers hold audio back until the first tap or key, so it may start later, from `enableSound`. */
export function titleTrack() {
  wanted = "title";
  still();
  music.playbackRate = 1;
  tuneTitle();
}

function tuneTitle() {
  if (wanted !== "title" || muted || !musicEnabled || !context || !tuner || context.state !== "running" || !music.paused) return;
  const t = context.currentTime;
  tuner.frequency.cancelScheduledValues(t);
  tuner.frequency.setValueAtTime(380, t);
  tuner.frequency.exponentialRampToValueAtTime(OPEN, t + 2.6);
  voice({ wave: "noise", from: 3400, to: 700, seconds: 1.4, volume: .045 });
  void music.play().catch(() => {});
}

export function playTrack(id: string) {
  wanted = "run";
  if (context && tuner) {
    tuner.frequency.cancelScheduledValues(context.currentTime);
    tuner.frequency.setValueAtTime(OPEN, context.currentTime);
  }
  if (muted || !musicEnabled) return;
  music.playbackRate = id === "dust" ? 1.06 : id === "fog" ? .88 : id === "swarm" ? 1.16 : 1;
  void music.play().catch(() => {});
}

export function stopTrack() {
  wanted = undefined;
  music.pause();
  still();
}

export function toggleMusic() {
  musicEnabled = !musicEnabled;
  writeStored("df-music", musicEnabled ? "1" : "0");
  if (!musicEnabled) music.pause();
  else tuneTitle();
}

export type Place = "yard" | "dune" | "fog" | "inside";
/** The air of each place: the pitch and strength of the wind, a hum under it, and what is heard far off now and then. */
const AIR: Record<Place, { wind: number; strength: number; hum: number[]; far: (pan: number) => void }> = {
  yard: { wind: 260, strength: .05, hum: [50, 100.6], far(pan) {
    voice({ wave: "triangle", from: 470, to: 395, seconds: 1.1, volume: .018, pan });
    voice({ wave: "noise", from: 1900, to: 700, seconds: .22, volume: .026, pan });
  } },
  dune: { wind: 420, strength: .085, hum: [61], far(pan) { voice({ from: 880, to: 872, seconds: 2.2, volume: .014, pan }); } },
  fog: { wind: 180, strength: .06, hum: [55, 58.3], far(pan) {
    for (const [from, volume] of [[392, .026], [587, .012], [1046, .005]]) voice({ from, seconds: 3.4, volume, pan });
  } },
  inside: { wind: 110, strength: .05, hum: [46, 69.4], far(pan) {
    for (const at of [0, .31, .55]) voice({ from: 1450, to: 900, seconds: .07, volume: .024 * (1 - at), at, pan });
  } },
};
let air: { place: Place; out: GainNode; rush: GainNode; parts: AudioScheduledSourceNode[] } | undefined;

function still() {
  if (!air || !context) return;
  const end = context.currentTime + .6;
  const level = air.out.gain.value;
  air.out.gain.cancelScheduledValues(context.currentTime);
  air.out.gain.setValueAtTime(level, context.currentTime);
  air.out.gain.setTargetAtTime(0, context.currentTime, .15);
  for (const part of air.parts) part.stop(end);
  air = undefined;
}

/** Keeps the air of a place moving. Call it every frame. `storm` runs from 0 to 1 and brings the rain or the sand. */
export function breathe(place: Place, storm: number) {
  if (!context || !desk || muted || context.state !== "running") return;
  if (!preferences.ambience) return still();
  if (air?.place !== place) {
    still();
    const { wind, strength, hum } = AIR[place], t = context.currentTime, out = context.createGain(), parts: AudioScheduledSourceNode[] = [];
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(1, t + 2);
    out.connect(desk);
    const tone = (pitch: number, volume: number, into: AudioNode) => {
      const source = context!.createOscillator(), gain = context!.createGain();
      source.frequency.value = pitch;
      gain.gain.value = volume;
      source.connect(gain).connect(into);
      parts.push(source);
    };
    for (const pitch of hum) tone(pitch, .011, out);
    const rush = context.createGain();
    rush.gain.value = 0;
    rush.connect(out);
    // Two close low tones beat slowly as the storm builds.
    tone(wind / 4, strength * .18, rush);
    tone(wind / 4 + .37, strength * .14, rush);
    for (const part of parts) part.start();
    air = { place, out, rush, parts };
    quiet.far = t + 6;
  }
  air.rush.gain.setTargetAtTime(storm, context.currentTime, .4);
  if (every("far", 9 + Math.random() * 14)) AIR[place].far(Math.random() * 1.6 - .8);
}
