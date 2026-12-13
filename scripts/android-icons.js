// Draws the launcher icons and the start-up screens of the Android app from public/logo.svg,
// so the app and the web always show the same logo. Run it again whenever the logo changes:
//   npm run android:icons
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RES = path.join(ROOT, 'android/app/src/main/res');
const LOGO = path.join(ROOT, 'public/logo.svg');

const BACKGROUND = '#f4f7fb'; // the logo's own plate; also res/values/ic_launcher_background.xml
const LOGO_BOX = 130; // side of the logo's viewBox
const LOGO_CENTRE = { x: 65, y: 59 }; // centre of the drawing itself, without the plate
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const LEGACY_DP = 48;
const ADAPTIVE_DP = 108;
const ADAPTIVE_DRAWING = 0.72; // share of the 108 dp canvas the drawing takes; Android crops the rest
const SPLASH_LOGO = 0.3; // share of the shorter side of the start-up screen

/** The paths of the logo, without its rounded plate. */
async function logoPaths() {
  const svg = await readFile(LOGO, 'utf8');
  const paths = svg.match(/<path[^>]*\/>/g);
  if (!paths) throw new Error(`No encuentro los trazos del logo en ${LOGO}`);
  return paths.join('');
}

/** The drawing centred on a square canvas, taking `share` of its side. */
function centredDrawing(paths, share, plate = '') {
  const scale = share;
  const shift = LOGO_BOX / 2;
  const transform = `translate(${shift} ${shift}) scale(${scale}) translate(${-LOGO_CENTRE.x} ${-LOGO_CENTRE.y})`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${LOGO_BOX} ${LOGO_BOX}">${plate}<g transform="${transform}">${paths}</g></svg>`;
}

const png = (svg, size, file) => sharp(Buffer.from(svg)).resize(size, size).png().toFile(file);

async function writeLauncherIcons(paths) {
  const square = await readFile(LOGO, 'utf8');
  const circle = `<circle cx="${LOGO_BOX / 2}" cy="${LOGO_BOX / 2}" r="${LOGO_BOX / 2}" fill="${BACKGROUND}"/>`;
  const round = centredDrawing(paths, 0.86, circle);
  const foreground = centredDrawing(paths, ADAPTIVE_DRAWING);
  await Promise.all(
    Object.entries(DENSITIES).flatMap(([name, factor]) => {
      const folder = path.join(RES, `mipmap-${name}`);
      return [
        png(square, LEGACY_DP * factor, path.join(folder, 'ic_launcher.png')),
        png(round, LEGACY_DP * factor, path.join(folder, 'ic_launcher_round.png')),
        png(foreground, ADAPTIVE_DP * factor, path.join(folder, 'ic_launcher_foreground.png')),
      ];
    }),
  );
}

/** Each start-up screen keeps the size Capacitor created it with. */
async function writeSplash(paths, file) {
  const { width, height } = await sharp(file).metadata();
  const side = Math.round(Math.min(width, height) * SPLASH_LOGO);
  const logo = await sharp(Buffer.from(centredDrawing(paths, 1))).resize(side, side).png().toBuffer();
  const screen = await sharp({ create: { width, height, channels: 4, background: BACKGROUND } })
    .composite([{ input: logo, gravity: 'centre' }])
    .png()
    .toBuffer();
  await sharp(screen).toFile(file);
}

async function writeSplashes(paths) {
  const folders = (await readdir(RES)).filter((name) => name.startsWith('drawable'));
  const files = [];
  for (const folder of folders) {
    const names = await readdir(path.join(RES, folder));
    if (names.includes('splash.png')) files.push(path.join(RES, folder, 'splash.png'));
  }
  await Promise.all(files.map((file) => writeSplash(paths, file)));
  return files.length;
}

const paths = await logoPaths();
await writeLauncherIcons(paths);
const splashes = await writeSplashes(paths);
process.stdout.write(`Iconos de ${Object.keys(DENSITIES).length} densidades y ${splashes} pantallas de arranque escritos en ${RES}\n`);
