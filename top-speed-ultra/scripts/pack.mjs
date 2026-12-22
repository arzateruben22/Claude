// Packing for the single-file page: a script's text as gzip in base64, held in an inert <script type="text/plain"
// data-pack="name">, so code nobody has asked for yet costs the page two thirds or half of its size (single-file.mjs).
// unpackPage() is the way back, for anything that reads a built page's text (tests, the iPhone shell's checks): what a
// page must not contain has to be looked for in the unpacked page, or a packed script would hide it.
import { gzipSync, gunzipSync } from 'node:zlib';

export const pack = (text) => gzipSync(Buffer.from(text, 'utf8'), { level: 9, memLevel: 9 }).toString('base64');
export const unpack = (b64) => gunzipSync(Buffer.from(b64, 'base64')).toString('utf8');
const TAG = /<script type="text\/plain" data-pack="([^"]+)">([A-Za-z0-9+/=]*)<\/script>/g;
/** every packed script in a page: name -> its text */
export const packed = (html) => new Map([...html.matchAll(TAG)].map((m) => [m[1], unpack(m[2])]));
/** the page with every packed script's text in place */
export const unpackPage = (html) => html.replace(TAG, (_m, name, b64) => `<script type="text/plain" data-unpacked="${name}">${unpack(b64)}</script>`);
