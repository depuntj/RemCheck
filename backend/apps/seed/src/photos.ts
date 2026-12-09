import { crc32, deflateSync } from 'node:zlib';

const SIZE = 192;

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function hsl(h: number, s: number, l: number): [number, number, number] {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [f(0), f(8), f(4)];
}

/**
 * A placeholder "selfie": a head-and-shoulders silhouette on a tinted background,
 * so seeded records show a photo without shipping real faces.
 */
export function placeholderPhoto(seed: number): Buffer {
  const hue = (seed * 47) % 360;
  const background = hsl(hue, 0.35, 0.82);
  const figure = hsl(hue, 0.3, 0.55);
  const rows: Buffer[] = [];
  for (let y = 0; y < SIZE; y += 1) {
    const row = Buffer.alloc(1 + SIZE * 3);
    for (let x = 0; x < SIZE; x += 1) {
      const head = (x - SIZE / 2) ** 2 + (y - SIZE * 0.4) ** 2 < (SIZE * 0.17) ** 2;
      const shoulders =
        y > SIZE * 0.66 &&
        ((x - SIZE / 2) / (SIZE * 0.36)) ** 2 + ((y - SIZE) / (SIZE * 0.34)) ** 2 < 1;
      const [r, g, b] = head || shoulders ? figure : background;
      row.set([r, g, b], 1 + x * 3);
    }
    rows.push(row);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(SIZE, 0);
  header.writeUInt32BE(SIZE, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.concat(rows))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
