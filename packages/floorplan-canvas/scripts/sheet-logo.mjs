import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const here = dirname(fileURLToPath(import.meta.url));
const source = resolve(here, "../../../apps/guest/public/pmcm-logo.png");
const target = resolve(here, "../src/sheet/pmcm-logo.ts");
const WIDTH = 640;

const resized = sharp(source).resize({ width: WIDTH });
const { info: size } = await resized.clone().png().toBuffer({ resolveWithObject: true });
const { width, height } = size;
const colour = await resized.clone().png({ palette: true, quality: 90, compressionLevel: 9 }).toBuffer();
const { data, info } = await resized.clone().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
for (let i = 0; i < data.length; i += 4) {
  data[i] = 17;
  data[i + 1] = 17;
  data[i + 2] = 17;
}
const black = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png({ palette: true, compressionLevel: 9 }).toBuffer();

const uri = (png) => `data:image/png;base64,${png.toString("base64")}`;
writeFileSync(
  target,
  `export const PMCM_LOGO = {\n  width: ${width},\n  height: ${height},\n  colour: "${uri(colour)}",\n  black: "${uri(black)}",\n} as const;\n`,
);
console.log(`Wrote ${target}: ${width} × ${height}, ${colour.length} + ${black.length} bytes`);
