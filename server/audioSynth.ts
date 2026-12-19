import type { SfxKind } from '../src/types/studio';

const SAMPLE_RATE = 24000;

function writeWavHeader(pcmDataLength: number, sampleRate = SAMPLE_RATE, channels = 1): Buffer {
  const header = Buffer.alloc(44);
  const byteRate = sampleRate * channels * 2;
  const blockAlign = channels * 2;
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmDataLength, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM
  header.writeUInt16LE(1, 20); // Linear PCM
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(16, 34); // bits per sample
  header.write('data', 36);
  header.writeUInt32LE(pcmDataLength, 40);
  return header;
}

/** Synthesize original royalty-free procedural WAV sound effects & ambient beds */
export function synthesizeSfxWav(kind: SfxKind, durationSec = 5): Buffer {
  const clampedDur = Math.max(1.5, Math.min(durationSec, 30));
  const numSamples = Math.floor(SAMPLE_RATE * clampedDur);
  const pcm = Buffer.alloc(numSamples * 2);

  for (let i = 0; i < numSamples; i++) {
    const t = i / SAMPLE_RATE;
    const progress = t / clampedDur;
    let sample = 0;

    switch (kind) {
      case 'horror_ambience': {
        const sub = Math.sin(2 * Math.PI * (52 + Math.sin(t * 0.4) * 3) * t);
        const fifth = Math.sin(2 * Math.PI * 77.78 * t + Math.sin(t * 0.25) * 0.8);
        const eeriness = Math.sin(2 * Math.PI * (311 + Math.sin(t * 1.1) * 18) * t) * 0.14;
        const rumble = (Math.sin(t * 37.3) * Math.sin(t * 11.7)) * 0.08;
        const lfo = 0.6 + 0.4 * Math.sin(2 * Math.PI * 0.22 * t);
        sample = (sub * 0.42 + fifth * 0.28 + eeriness + rumble) * lfo;
        break;
      }
      case 'suspense_pulse': {
        const beat = t % 1.0;
        const heart1 = Math.exp(-beat * 18) * Math.sin(2 * Math.PI * 64 * beat);
        const beat2 = Math.max(0, beat - 0.22);
        const heart2 = beat > 0.22 ? Math.exp(-beat2 * 22) * Math.sin(2 * Math.PI * 56 * beat2) : 0;
        const riser = Math.sin(2 * Math.PI * (120 + progress * 220) * t) * progress * 0.18;
        sample = (heart1 * 0.65 + heart2 * 0.5 + riser);
        break;
      }
      case 'footsteps': {
        const stepPeriod = 0.62;
        const local = t % stepPeriod;
        const env = Math.exp(-local * 28);
        const thump = Math.sin(2 * Math.PI * (110 - local * 180) * local);
        const grit = (Math.random() * 2 - 1) * Math.exp(-local * 45) * 0.35;
        sample = (thump * 0.55 + grit) * env;
        break;
      }
      case 'door_creak': {
        const sweep = 210 + Math.sin(t * 14) * 55 + progress * 140;
        const harmonic = Math.sin(2 * Math.PI * sweep * t) * 0.5 + Math.sin(2 * Math.PI * sweep * 2.02 * t) * 0.25;
        const env = Math.sin(Math.PI * Math.min(1, progress)) * (0.45 + 0.55 * Math.abs(Math.sin(t * 9)));
        sample = harmonic * env * 0.65;
        break;
      }
      case 'funny_boing': {
        const local = t % 1.2;
        const env = Math.exp(-local * 3.8);
        const freq = 220 + Math.sin(local * 36) * 95 * Math.exp(-local * 2.5) + local * 180;
        sample = Math.sin(2 * Math.PI * freq * local) * env * 0.72;
        break;
      }
      case 'cinematic_boom': {
        const local = t % 2.8;
        const env = Math.exp(-local * 1.9);
        const subDrop = Math.sin(2 * Math.PI * (95 * Math.exp(-local * 1.4) + 28) * local);
        const punch = (Math.random() * 2 - 1) * Math.exp(-local * 30) * 0.45;
        sample = (subDrop * 0.75 + punch) * env;
        break;
      }
      case 'adventure_synth': {
        const notes = [261.63, 329.63, 392.0, 523.25, 392.0, 329.63, 293.66, 349.23];
        const step = Math.floor(t * 4) % notes.length;
        const local = (t * 4) % 1;
        const env = Math.exp(-local * 4.5);
        const lead = Math.sin(2 * Math.PI * notes[step] * t) * 0.35 + (Math.sin(2 * Math.PI * notes[step] * 2 * t) > 0 ? 0.08 : -0.08);
        const bass = Math.sin(2 * Math.PI * (notes[step] / 2) * t) * 0.25;
        sample = lead * env + bass * 0.55;
        break;
      }
      case 'comedy_bounce': {
        const bpm = 128;
        const beatDur = 60 / bpm;
        const stepIdx = Math.floor(t / (beatDur / 2)) % 8;
        const local = (t % (beatDur / 2)) / (beatDur / 2);
        const melody = [330, 392, 440, 392, 523.25, 440, 349.23, 392];
        const freq = melody[stepIdx] * (1 + 0.08 * Math.exp(-local * 14));
        const pluck = Math.sin(2 * Math.PI * freq * t) * Math.exp(-local * 5.2) * 0.48;
        const bassLocal = t % beatDur;
        const bass = Math.sin(2 * Math.PI * 130.8 * bassLocal) * Math.exp(-bassLocal * 6.5) * 0.38;
        const boing = stepIdx === 4 ? Math.sin(2 * Math.PI * (240 + Math.sin(local * 26) * 80) * local) * Math.exp(-local * 4) * 0.28 : 0;
        sample = pluck + bass + boing;
        break;
      }
      case 'desi_beat': {
        const bpm = 112;
        const beatDur = 60 / bpm;
        const barStep = Math.floor(t / (beatDur / 2)) % 8;
        const local = t % (beatDur / 2);
        const isKick = barStep === 0 || barStep === 3 || barStep === 4;
        const isSnap = barStep === 2 || barStep === 6;
        const kick = isKick ? Math.sin(2 * Math.PI * (120 * Math.exp(-local * 18) + 46) * local) * Math.exp(-local * 14) * 0.65 : 0;
        const snap = isSnap ? (Math.random() * 2 - 1) * Math.exp(-local * 38) * 0.32 : 0;
        const scale = [220, 261.63, 293.66, 329.63, 293.66, 261.63, 246.94, 220];
        const tone = Math.sin(2 * Math.PI * scale[barStep] * t) * Math.exp(-local * 7) * 0.26;
        sample = kick + snap + tone;
        break;
      }
    }

    // Soft fade in/out to avoid clicks
    const fadeIn = Math.min(1, t / 0.08);
    const fadeOut = Math.min(1, (clampedDur - t) / 0.15);
    const finalSample = Math.max(-0.95, Math.min(0.95, sample * fadeIn * fadeOut * 0.75));
    pcm.writeInt16LE(Math.round(finalSample * 32767), i * 2);
  }

  return Buffer.concat([writeWavHeader(pcm.length), pcm]);
}
