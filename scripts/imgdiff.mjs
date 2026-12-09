
import fs from 'node:fs/promises';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';

async function load(p) { return PNG.sync.read(await fs.readFile(p)); }

export async function diff(a, b, outPath) {
  const A = await load(a), B = await load(b);
  const w = Math.min(A.width, B.width), h = Math.min(A.height, B.height);
  const pad = (src) => {
    if (src.width === w && src.height === h) return src;
    const dst = new PNG({ width: w, height: h });
    dst.data.fill(0);
    for (let y = 0; y < h; y++) src.data.copy(dst.data, y * w * 4, y * src.width * 4, y * src.width * 4 + w * 4);
    return dst;
  };
  const PA = pad(A), PB = pad(B);
  const out = new PNG({ width: w, height: h });
  const n = pixelmatch(PA.data, PB.data, out.data, w, h, { threshold: 0.12 });
  if (outPath) await fs.writeFile(outPath, PNG.sync.write(out));
  return { width: w, height: h, sizeMatch: A.width === B.width && A.height === B.height, diffPixels: n, ratio: n / (w * h) };
}

const isCli = process.argv[1] && process.argv[1].endsWith('imgdiff.mjs');
if (isCli && process.argv[2]) {
  const [a, b, out] = process.argv.slice(2);
  console.log(JSON.stringify(await diff(a, b, out)));
}
