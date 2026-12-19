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

const phraseIndices = ['001', '002', '003', '004', '005', '006', '007', '008', '009', '010'];

const requiredFiles = phraseIndices.flatMap((idx) => [`pk${idx}_fast.mp3`, `pk${idx}_slow.mp3`]);

if (!fs.existsSync(audioDir)) {
  fs.mkdirSync(audioDir, { recursive: true });
}

for (const file of requiredFiles) {
  const dest = path.join(audioDir, file);
  if (fs.existsSync(dest)) {
    continue;
  }
  fs.writeFileSync(dest, SILENT_MP3);
}

console.log(
  `Ensured ${requiredFiles.length} MP3 slots in assets/audio/ (existing studio files left unchanged).`
);