// SPARK Controlled Impact: canonical vector geometry. No fonts or raster dependencies in SVGs.
// Run from any directory: node scripts/brand/generate-spark-impact.mjs
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const output = fileURLToPath(new URL('../../public/brand/spark/', import.meta.url));
await mkdir(output, { recursive: true });
const colours = { carbon: '#110F0D', chalk: '#F2ECE4', ember: '#F59A5C' };

// Four deliberately straight-edged shapes, redrawn from the approved raster symbol.
const symbol = `<path d="M80 90 584 291 563 481 0 681 230 364 77 269Z"/>
<path d="m743 0 90 104-216 201-33-74Z"/>
<path d="m646 398 199-93-27 153-193 35Z"/>
<path d="m570 549 173 25-25 135-183-107Z"/>`;

// Custom outlined lettering, optically redrawn from the identity board. Counters use evenodd.
const wordmark = `<path d="M449 126H359C334 126 320 138 320 160C320 181 327 194 349 198L400 207C408 208 408 219 400 219H326L310 253H408C436 253 449 240 449 218V209C449 190 439 179 418 176L369 168C361 167 363 158 369 158H439Z"/>
<path fill-rule="evenodd" d="M457 126H536C567 126 580 141 580 171C580 202 566 218 536 218H500V253H457ZM500 158V184H529C536 184 539 181 539 175V168C539 161 536 158 529 158Z"/>
<path fill-rule="evenodd" d="M612 126H676L724 253H678L671 233H617L610 253H564ZM629 200H659L644 156Z"/>
<path fill-rule="evenodd" d="M728 126H809C841 126 855 141 855 169V179C855 199 845 210 825 216L854 253H803L772 216V253H728ZM772 158V184H802C809 184 812 181 812 175V167C812 161 809 158 802 158Z"/>
<path d="M863 126H906V178L952 126H1004L946 193L1000 253H948L906 207V253H863Z"/>`;

const svg = (box, body, label, fill) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" role="img" aria-labelledby="title"><title id="title">${label}</title>${fill ? `<g fill="${fill}">${body}</g>` : body}</svg>\n`;
const symbolBody = `<g transform="translate(40 40)">${symbol}</g>`;
const wordBody = `<g transform="translate(-286 -102)">${wordmark}</g>`;
// Centre the visible symbol (709 × .27 high) on the letter cap/baseline midpoint.
// Wordmark bounds: 54.28–216.84; symbol bounds: 40.56–231.99.
const lockupBody = `<g transform="translate(24 40.56) scale(.27)">${symbol}</g><g transform="translate(-110 -107) scale(1.28)">${wordmark}</g>`;
for (const [name, colour] of Object.entries(colours)) {
  await writeFile(`${output}spark-symbol-${name}.svg`, svg('0 0 925 789', symbolBody, 'Spark — impact symbol', colour));
  await writeFile(`${output}spark-wordmark-${name}.svg`, svg('0 0 742 175', wordBody, 'SPARK', colour));
  await writeFile(`${output}spark-logo-${name}.svg`, svg('0 0 1208 272', lockupBody, 'SPARK — Controlled Impact', colour));
}

for (const [name, bg, ink] of [['carbon', colours.carbon, colours.chalk], ['ember', colours.ember, colours.carbon]]) {
  // Entire artwork fits within the central 80% diameter safe circle for maskable icons.
  const body = `<path fill="${bg}" d="M0 0H1024V1024H0Z"/><g fill="${ink}" transform="translate(208 256) scale(.72)">${symbol}</g>`;
  const source = svg('0 0 1024 1024', body, `Spark — ${name} app icon`);
  await writeFile(`${output}spark-app-icon-${name}.svg`, source);
  for (const size of [180, 192, 512, 1024]) {
    await sharp(Buffer.from(source)).resize(size, size).png().toFile(`${output}spark-app-icon-${name}-${size}.png`);
  }
}

// Same four-part silhouette; enlarged in the favicon to keep the impact gaps open.
const favicon = svg('0 0 925 789', symbolBody, 'Spark', colours.ember);
await writeFile(`${output}spark-favicon.svg`, favicon);
for (const size of [16, 32, 48]) {
  await sharp(Buffer.from(favicon)).resize(size, size, { fit: 'contain', background: '#00000000' }).png().toFile(`${output}spark-favicon-${size}.png`);
}
console.log(`Generated 12 SVGs and 11 PNGs in ${output}`);
