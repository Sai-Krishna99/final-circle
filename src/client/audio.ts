import type { Cue } from './cues';

/** The game's sounds, made from oscillators so that nothing is downloaded. Heard, not unit tested. */

type Note = [frequency: number, start: number, length: number];

const PEAK = 0.12;
const SCORE: Record<Cue, { wave: OscillatorType; notes: Note[] }> = {
  tap: { wave: 'triangle', notes: [[660, 0, 0.05]] },
  move: { wave: 'sine', notes: [[392, 0, 0.09]] },
  gain: { wave: 'triangle', notes: [[523, 0, 0.08], [784, 0.08, 0.14]] },
  hurt: { wave: 'sine', notes: [[196, 0, 0.12], [147, 0.1, 0.2]] },
  out: { wave: 'sine', notes: [[294, 0, 0.14], [220, 0.13, 0.14], [147, 0.26, 0.32]] },
  finish: { wave: 'triangle', notes: [[440, 0, 0.1], [523, 0.1, 0.22]] },
  win: { wave: 'triangle', notes: [[523, 0, 0.1], [659, 0.1, 0.1], [784, 0.2, 0.1], [1047, 0.3, 0.34]] },
};

/** A sound that could not start within this long is dropped: a late sound is worse than none. */
const PATIENCE_MS = 300;

let context: AudioContext | null = null;

function audio(): AudioContext | null {
  const Maker = window.AudioContext ?? (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Maker) return null;
  context ??= new Maker();
  return context;
}

function schedule(output: AudioContext, cue: Cue): void {
  const { wave, notes } = SCORE[cue];
  const begin = output.currentTime + 0.01;
  for (const [frequency, start, length] of notes) {
    const tone = output.createOscillator();
    const level = output.createGain();
    tone.type = wave;
    tone.frequency.value = frequency;
    level.gain.setValueAtTime(0.0001, begin + start);
    level.gain.exponentialRampToValueAtTime(PEAK, begin + start + 0.012);
    level.gain.exponentialRampToValueAtTime(0.0001, begin + start + length);
    tone.connect(level).connect(output.destination);
    tone.start(begin + start);
    tone.stop(begin + start + length + 0.02);
  }
}

/** Browsers only let sound start from a tap. Call this from one. */
export function unlock(): void {
  try {
    const output = audio();
    if (output && output.state !== 'running') output.resume().catch(() => undefined);
  } catch {
    // Sound is optional.
  }
}

export function play(cue: Cue): void {
  try {
    const output = audio();
    if (!output) return;
    if (output.state === 'running') {
      schedule(output, cue);
      return;
    }
    // Asleep (not yet unlocked, or interrupted by the device): play only if it wakes at once.
    const asked = Date.now();
    output
      .resume()
      .then(() => {
        if (Date.now() - asked < PATIENCE_MS) schedule(output, cue);
      })
      .catch(() => undefined);
  } catch {
    // Sound is optional: a webview that refuses it must not break a move.
  }
}
