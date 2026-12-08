import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = dirname(fileURLToPath(import.meta.url));
const source = resolve(here, '../../guest/public/pmcm-logo.png');
const target = resolve(here, '../src/kernel/shared/pmcm-logo.ts');
const WIDTH = 720;

const png = await sharp(source)
  .resize({ width: WIDTH })
  .flatten({ background: '#ffffff' })
  .removeAlpha()
  .png({ palette: false, compressionLevel: 9, adaptiveFiltering: true })
  .toBuffer({ resolveWithObject: true });

writeFileSync(
  target,
  `export const PMCM_LOGO_PNG = {\n  width: ${png.info.width},\n  height: ${png.info.height},\n  base64: '${png.data.toString('base64')}',\n} as const;\n`,
);
console.log(`Wrote ${target}: ${png.info.width} x ${png.info.height}, ${png.data.length} bytes`);
