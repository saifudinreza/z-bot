// Konversi audio di memori: PCM 48 kHz stereo (hasil decode Opus Discord) -> WAV 16 kHz mono.
const INPUT_BYTES_PER_SECOND = 48000 * 2 * 2;
const OUTPUT_RATE = 16000;
// 3 frame stereo masuk (6 sample 16-bit) jadi 1 sample mono keluar.
const BYTES_PER_OUTPUT_SAMPLE = 12;

const pcmSeconds = (bytes) => bytes / INPUT_BYTES_PER_SECOND;

function downsample(pcm) {
  const samples = Math.floor(pcm.length / BYTES_PER_OUTPUT_SAMPLE);
  const out = Buffer.alloc(samples * 2);
  for (let i = 0; i < samples; i += 1) {
    let sum = 0;
    for (let j = 0; j < BYTES_PER_OUTPUT_SAMPLE; j += 2) sum += pcm.readInt16LE(i * BYTES_PER_OUTPUT_SAMPLE + j);
    out.writeInt16LE(Math.round(sum / 6), i * 2);
  }
  return out;
}

function toWav(pcm48kStereo) {
  const data = downsample(pcm48kStereo);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(OUTPUT_RATE, 24);
  header.writeUInt32LE(OUTPUT_RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

module.exports = { toWav, pcmSeconds };
