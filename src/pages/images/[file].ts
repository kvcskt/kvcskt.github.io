import { readdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import type { APIRoute, GetStaticPaths } from 'astro';
import sharp from 'sharp';

const directory = 'src/assets/images';
const types: Record<string, string> = {
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

export const getStaticPaths = (() => [
  ...readdirSync(directory).filter((file) => types[extname(file)]).flatMap((master) => [
    { params: { file: master }, props: { master } },
    ...(master.endsWith('.gif')
      ? [{ params: { file: master.replace(/\.gif$/, '-still.webp') }, props: { master, still: true } }]
      : []),
  ]),
  // The export stored a separately rotated copy of this same film scan.
  { params: { file: '000036640013_1.jpg' }, props: { master: '000036640013.jpg' } },
]) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props: { master, still } }) => {
  const original = await readFile(join(directory, master));
  const bytes = still
    ? await sharp(original).resize({ width: 1200, withoutEnlargement: true }).webp({ quality: 85 }).toBuffer()
    : original;
  return new Response(new Uint8Array(bytes), {
    headers: { 'Content-Type': still ? 'image/webp' : types[extname(master)] },
  });
};
