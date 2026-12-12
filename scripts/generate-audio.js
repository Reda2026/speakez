const fs = require('fs');
const path = require('path');

const audioDir = path.join(__dirname, '..', 'assets', 'audio');

const FRAME_LENGTH = 417;
const silentFrame = Buffer.alloc(FRAME_LENGTH, 0);
silentFrame[0] = 0xff;
silentFrame[1] = 0xfb;
silentFrame[2] = 0x90;
silentFrame[3] = 0x64;

const SILENT_MP3 = Buffer.concat(Array(55).fill(silentFrame));

const requiredFiles = [
  'pk001_fast.mp3',
  'pk001_slow.mp3',
  'pk002_fast.mp3',
  'pk002_slow.mp3',
  'pk003_fast.mp3',
  'pk003_slow.mp3',
  'pk004_fast.mp3',
  'pk004_slow.mp3',
  'pk005_fast.mp3',
  'pk005_slow.mp3',
  'pk006_fast.mp3',
  'pk006_slow.mp3',
];

if (!fs.existsSync(audioDir)) {
  fs.mkdirSync(audioDir, { recursive: true });
}

for (const file of requiredFiles) {
  fs.writeFileSync(path.join(audioDir, file), SILENT_MP3);
}

console.log(`Generated ${requiredFiles.length} valid silent MP3 placeholders in assets/audio/`);
