/**
 * One-off generator for SX7RA PWA icons.
 * Run from the repo root:  node /path/to/gen-icons.js
 * Uses the `sharp` already present in node_modules (librsvg + fontconfig).
 */
const sharp = require('sharp');
const path = require('path');
const fs = require('fs');

const OUT = path.join(process.cwd(), 'public', 'icons');
fs.mkdirSync(OUT, { recursive: true });

const BLACK = '#060709';
const RED = '#D52027';
const WHITE = '#FFFFFF';
const FONT = 'Arial Black, Arial, Helvetica, sans-serif';

/** Ink bounding box of a PNG buffer, ignoring anything darker than `thresh`. */
async function inkBox(buf, thresh = 40) {
  const { data, info } = await sharp(buf)
    .flatten({ background: BLACK })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let minX = 1e9, maxX = -1, minY = 1e9, maxY = -1;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      if (data[y * info.width + x] > thresh) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return maxX < 0 ? null : { minX, maxX, minY, maxY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

/**
 * The mark: "SX7" over "RA", 7 in brand red.
 * `size`  canvas edge, `inset` fraction of the edge kept clear of the mark.
 */
function markSvg(size, inset, opts = {}) {
  const mono = opts.mono === true;
  const bg = opts.transparent ? 'none' : BLACK;
  const safe = size * (1 - inset * 2);
  const left = size * inset;

  // Line 1 "SX7" and line 2 "RA" are sized so the pair fills the safe box.
  // The ratios below come from measuring Arial Black ink extents:
  //   "SX7" width ≈ 2.22 × font-size, cap height ≈ 0.73 × font-size
  //   "RA"  width ≈ 1.55 × font-size
  const f1 = Math.min(safe / 2.22, safe / 1.05);
  const f2 = f1 * 0.46;
  const cap1 = f1 * 0.73;
  const cap2 = f2 * 0.73;
  const gap = f1 * 0.1;
  const blockH = cap1 + gap + cap2;
  const top = left + (safe - blockH) / 2;
  const baseline1 = top + cap1;
  const baseline2 = baseline1 + gap + cap2;
  const cx = size / 2;

  const seven = mono ? WHITE : RED;
  const ra = mono ? WHITE : RED;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" fill="${bg}"/>
  <text x="${cx}" y="${baseline1}" text-anchor="middle" font-family="${FONT}"
        font-size="${f1.toFixed(2)}" font-weight="900" fill="${WHITE}">SX<tspan fill="${seven}">7</tspan></text>
  <text x="${cx}" y="${baseline2}" text-anchor="middle" font-family="${FONT}"
        font-size="${f2.toFixed(2)}" font-weight="900" fill="${ra}"
        letter-spacing="${(f2 * 0.08).toFixed(2)}">RA</text>
</svg>`;
}

/** A clean "report a fault" clipboard glyph for the manifest shortcut. */
function shortcutSvg(size, glyph) {
  const s = size;
  const paths = {
    report: `<rect x="${s * 0.3}" y="${s * 0.22}" width="${s * 0.4}" height="${s * 0.56}" rx="${s * 0.06}" fill="none" stroke="${WHITE}" stroke-width="${s * 0.065}"/>
      <rect x="${s * 0.39}" y="${s * 0.15}" width="${s * 0.22}" height="${s * 0.12}" rx="${s * 0.04}" fill="${RED}"/>
      <path d="M${s * 0.39} ${s * 0.43}H${s * 0.61}M${s * 0.39} ${s * 0.55}H${s * 0.61}M${s * 0.39} ${s * 0.67}H${s * 0.52}"
        stroke="${WHITE}" stroke-width="${s * 0.055}" stroke-linecap="round"/>`,
    board: `<rect x="${s * 0.18}" y="${s * 0.26}" width="${s * 0.64}" height="${s * 0.44}" rx="${s * 0.06}" fill="none" stroke="${WHITE}" stroke-width="${s * 0.065}"/>
      <path d="M${s * 0.3} ${s * 0.4}H${s * 0.7}M${s * 0.3} ${s * 0.52}H${s * 0.58}"
        stroke="${WHITE}" stroke-width="${s * 0.055}" stroke-linecap="round"/>
      <circle cx="${s * 0.5}" cy="${s * 0.78}" r="${s * 0.055}" fill="${RED}"/>`,
    bell: `<path d="M${s * 0.5} ${s * 0.16}c${s * 0.13} 0 ${s * 0.22} ${s * 0.1} ${s * 0.22} ${s * 0.23}v${s * 0.14}l${s * 0.08} ${s * 0.12}H${s * 0.2}l${s * 0.08} -${s * 0.12}v-${s * 0.14}c0-${s * 0.13} ${s * 0.09}-${s * 0.23} ${s * 0.22}-${s * 0.23}z"
        fill="${WHITE}"/><circle cx="${s * 0.5}" cy="${s * 0.76}" r="${s * 0.08}" fill="${WHITE}"/>`,
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">
    <rect width="${s}" height="${s}" fill="${glyph === 'bell' ? 'none' : BLACK}"/>${paths[glyph]}</svg>`;
}

async function write(name, svg, size) {
  const file = path.join(OUT, name);
  await sharp(Buffer.from(svg), { density: 384 }).resize(size, size).png({ compressionLevel: 9 }).toFile(file);
  const buf = fs.readFileSync(file);
  const box = await inkBox(buf);
  const pct = box ? ((box.w / size) * 100).toFixed(0) : '-';
  const cxOff = box ? (box.minX + box.maxX + 1) / 2 - size / 2 : 0;
  const cyOff = box ? (box.minY + box.maxY + 1) / 2 - size / 2 : 0;
  console.log(
    `${name.padEnd(28)} ${size}px  ink ${pct}% of edge  offset x${cxOff.toFixed(1)} y${cyOff.toFixed(1)}  ${buf.length} bytes`,
  );
}

(async () => {
  // Full-bleed "any" icons — a little padding so the mark is not jammed to the edge.
  await write('icon-192.png', markSvg(192, 0.12), 192);
  await write('icon-512.png', markSvg(512, 0.12), 512);

  // Maskable: the OS may crop to a circle of 80% diameter, so the mark lives
  // inside the inner 60% and the background runs to the edge.
  await write('icon-maskable-192.png', markSvg(192, 0.22), 192);
  await write('icon-maskable-512.png', markSvg(512, 0.22), 512);

  // iOS home screen. 180px, opaque — iOS applies its own rounded mask.
  await write('apple-touch-icon.png', markSvg(180, 0.14), 180);

  // Android notification badge: white silhouette on transparent, tinted by the OS.
  await write('badge-72.png', markSvg(72, 0.1, { mono: true, transparent: true }), 72);

  await write('shortcut-report.png', shortcutSvg(96, 'report'), 96);
  await write('shortcut-noticeboard.png', shortcutSvg(96, 'board'), 96);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
