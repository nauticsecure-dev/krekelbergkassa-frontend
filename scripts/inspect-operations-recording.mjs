import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
const source = process.argv[2];
const output = process.argv[3];
const result = spawnSync('ffmpeg', ['-v', 'error', '-i', source, '-vf', 'fps=1,scale=144:100', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { windowsHide: true, maxBuffer: 100 * 1024 * 1024 });
if (result.status !== 0) throw new Error(result.stderr.toString());
const frames = [];
for (let t = 0; (t + 1) * 43200 <= result.stdout.length; t++) {
  const pixels = result.stdout.subarray(t * 43200, (t + 1) * 43200);
  // The viewport is narrow only during the employee mobile section.
  const mobile = t >= 143 && t < 211;
  let bright = 0, dark = 0, total = 0;
  for (let y = 15; y < 65; y++) for (let x = mobile ? 3 : 40; x < (mobile ? 30 : 130); x++) {
    const i = (y * 144 + x) * 3;
    if (pixels[i] > 180 && pixels[i + 1] > 180 && pixels[i + 2] > 180) bright++;
    if (pixels[i] < 80 && pixels[i + 1] < 100 && pixels[i + 2] < 130) dark++;
    total++;
  }
  frames.push({ second: t, mobile, bright: +(bright / total).toFixed(2), dark: +(dark / total).toFixed(2) });
}
const ranges = [];
for (const frame of frames) {
  const type = frame.bright > 0.75 ? 'loading' : frame.dark > 0.3 ? 'application' : 'other';
  const last = ranges.at(-1);
  if (last?.type === type) last.end = frame.second + 1;
  else ranges.push({ start: frame.second, end: frame.second + 1, type });
}
fs.writeFileSync(output, JSON.stringify({ source, frames, ranges }, null, 2));
console.log(JSON.stringify(ranges));
