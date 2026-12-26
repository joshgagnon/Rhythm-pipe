// Writes the generated art as PNGs, ready to import in Godot:
//   node tools/export-sprites.js [folder]
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { buildAtlas, buildPanorama } from '../src/sprites.js';
import { LOOKS } from '../src/looks.js';

function png({ data, width, height }) {
  const chunk = (type, body) => {
    const out = Buffer.alloc(body.length + 12);
    out.writeUInt32BE(body.length, 0);
    out.write(type, 4, 'latin1');
    body.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, body.length + 8)), body.length + 8);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 6, 0, 0, 0], 8);
  const rows = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) rows.set(data.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0)),
  ]);
}

const dir = process.argv[2] || 'export';
mkdirSync(dir, { recursive: true });
for (const look of Object.values(LOOKS)) {
  writeFileSync(`${dir}/${look.id}.png`, png(buildAtlas(look)));
  writeFileSync(`${dir}/${look.id}-horizon.png`, png(buildPanorama(look)));
}
console.log(`Wrote two pictures for each of ${Object.keys(LOOKS).join(', ')} to ${dir}`);
