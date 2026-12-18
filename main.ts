import { readFileSync, writeFileSync, chmodSync, mkdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const srcPath = join(here, "assets", "entry.png");
const outPath = process.env.ENTRY_OUT ?? "/output/entry.png";

const MAX_BYTES = 1048576;
const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function fail(msg: string): never {
  console.error(`entry: ${msg}`);
  process.exit(1);
}

const data = readFileSync(srcPath);
if (data.length === 0) fail("empty input");
if (data.length > MAX_BYTES) fail(`size ${data.length} exceeds ${MAX_BYTES}`);
for (let i = 0; i < 8; i++) {
  if (data[i] !== PNG_SIG[i]) fail("bad PNG signature");
}
if (data.length < 33) fail("truncated before IHDR");
const ihdrLen = data.readUInt32BE(8);
const ihdrType = data.toString("ascii", 12, 16);
if (ihdrType !== "IHDR" || ihdrLen !== 13) fail("first chunk is not IHDR");
const width = data.readUInt32BE(16);
const height = data.readUInt32BE(20);
if (width !== 1024 || height !== 1024) fail(`dimensions ${width}x${height}, expected 1024x1024`);
// IHDR payload beyond dimensions: bit depth, colour type, compression,
// filter and interlace must all be legal PNG values, so a header that
// merely claims 1024x1024 cannot slip a malformed image past the gate.
const bitDepth = data[24];
const colorType = data[25];
const compression = data[26];
const filterMethod = data[27];
const interlace = data[28];
if (![1, 2, 4, 8, 16].includes(bitDepth)) fail(`illegal IHDR bit depth ${bitDepth}`);
if (![0, 2, 3, 4, 6].includes(colorType)) fail(`illegal IHDR colour type ${colorType}`);
if (colorType === 3 && bitDepth === 16) fail("palette images cannot use 16-bit depth");
if ((colorType === 2 || colorType === 4 || colorType === 6) && ![8, 16].includes(bitDepth)) {
  fail(`colour type ${colorType} requires 8/16-bit depth, got ${bitDepth}`);
}
if (compression !== 0) fail(`unknown IHDR compression method ${compression}`);
if (filterMethod !== 0) fail(`unknown IHDR filter method ${filterMethod}`);
if (interlace !== 0 && interlace !== 1) fail(`unknown IHDR interlace method ${interlace}`);

// Walk the full chunk stream: verify every chunk's CRC-32, require at
// least one IDAT, and require IEND to terminate the file exactly.
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
function crc32(buf: Buffer, start: number, end: number): number {
  let c = 0xffffffff;
  for (let i = start; i < end; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
let off = 8;
let sawIdat = false;
let sawIend = false;
let sawPlte = false;
let chunkIndex = 0;
while (off + 12 <= data.length) {
  const len = data.readUInt32BE(off);
  const type = data.toString("ascii", off + 4, off + 8);
  if (!/^[A-Za-z]{4}$/.test(type)) fail(`bad chunk type at offset ${off}`);
  if (off + 12 + len > data.length) fail(`chunk ${type} overruns file`);
  const storedCrc = data.readUInt32BE(off + 8 + len);
  if (crc32(data, off + 4, off + 8 + len) !== storedCrc) fail(`CRC mismatch in chunk ${type}`);
  if (chunkIndex === 0 && type !== "IHDR") fail("IHDR is not the first chunk");
  if (type === "IHDR" && chunkIndex !== 0) fail("duplicate IHDR chunk");
  if (type === "PLTE") {
    if (sawIdat) fail("PLTE chunk appears after IDAT");
    if (len === 0 || len % 3 !== 0 || len / 3 > 256) fail(`bad PLTE length ${len}`);
    sawPlte = true;
  }
  if (type === "IDAT") {
    if (colorType === 3 && !sawPlte) fail("palette image has no PLTE before IDAT");
    sawIdat = true;
  }
  chunkIndex++;
  off += 12 + len;
  if (type === "IEND") {
    sawIend = true;
    break;
  }
}
if (!sawIdat) fail("no IDAT chunk");
if (!sawIend) fail("no IEND chunk");
if (off !== data.length) fail("trailing bytes after IEND");

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, data);
chmodSync(outPath, 0o644);

const back = readFileSync(outPath);
if (back.length !== data.length) fail("read-back length mismatch");
if (!back.equals(data)) fail("read-back bytes differ from source");
// The scorer reads the output as an unprivileged user, so confirm the
// file really landed world-readable at 0644 instead of trusting chmod.
const st = statSync(outPath);
if (!st.isFile()) fail("output path is not a regular file");
if (st.size !== data.length) fail(`output size ${st.size} != source ${data.length}`);
if ((st.mode & 0o777) !== 0o644) fail(`output mode ${(st.mode & 0o777).toString(8)}, expected 644`);
console.log(`entry.png ${width}x${height} ${data.length} bytes -> ${outPath}`);
