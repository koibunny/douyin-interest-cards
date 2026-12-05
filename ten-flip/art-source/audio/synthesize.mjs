import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Original quiet glass tones, 44.1 kHz mono PCM. No external audio samples.
const root = path.dirname(fileURLToPath(import.meta.url));
const rate = 44100;
function write(name, duration, notes) {
  const count = Math.ceil(duration * rate);
  const wav = Buffer.alloc(44 + count * 2);
  wav.write('RIFF'); wav.writeUInt32LE(36 + count * 2, 4); wav.write('WAVE', 8);
  wav.write('fmt ', 12); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22); wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36);
  wav.writeUInt32LE(count * 2, 40);
  let peak = 0;
  const samples = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const t = i / rate;
    for (const [start, frequency, length, amplitude] of notes) {
      const age = t - start;
      if (age < 0 || age > length) continue;
      const attack = Math.min(1, age / .006);
      const release = Math.min(1, (length - age) / .035);
      const envelope = attack * release * Math.exp(-age * 5 / length);
      const bell = Math.sin(2 * Math.PI * frequency * age)
        + .23 * Math.sin(2 * Math.PI * frequency * 2.01 * age)
        + .08 * Math.sin(2 * Math.PI * frequency * 3.98 * age);
      samples[i] += bell * envelope * amplitude;
    }
    peak = Math.max(peak, Math.abs(samples[i]));
  }
  const gain = peak > .58 ? .58 / peak : 1;
  for (let i = 0; i < count; i++) wav.writeInt16LE(Math.round(samples[i] * gain * 32767), 44 + i * 2);
  fs.writeFileSync(path.join(root, `${name}.wav`), wav);
}
write('flip', .13, [[0, 1174.66, .115, .35], [.008, 1760, .09, .13]]);
write('match', .52, [[0, 587.33, .35, .27], [.085, 739.99, .35, .25], [.17, 880, .33, .25]]);
write('mismatch', .30, [[0, 392, .15, .21], [.11, 329.63, .17, .20]]);
write('win', 1.15, [[0, 587.33, .45, .26], [.12, 739.99, .45, .25], [.24, 880, .48, .25], [.40, 1174.66, .67, .27], [.40, 739.99, .6, .12]]);
write('timeout', .64, [[0, 440, .30, .2], [.18, 369.99, .42, .2], [.18, 293.66, .42, .12]]);
console.log('Created 5 original glass-tone effects.');
