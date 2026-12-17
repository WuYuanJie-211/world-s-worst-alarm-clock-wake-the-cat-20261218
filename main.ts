import { readFileSync, writeFileSync, chmodSync, mkdirSync } from "node:fs";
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
while (off + 12 <= data.length) {
  const len = data.readUInt32BE(off);
  const type = data.toString("ascii", off + 4, off + 8);
  if (!/^[A-Za-z]{4}$/.test(type)) fail(`bad chunk type at offset ${off}`);
  if (off + 12 + len > data.length) fail(`chunk ${type} overruns file`);
  const storedCrc = data.readUInt32BE(off + 8 + len);
  if (crc32(data, off + 4, off + 8 + len) !== storedCrc) fail(`CRC mismatch in chunk ${type}`);
  if (type === "IDAT") sawIdat = true;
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
console.log(`entry.png ${width}x${height} ${data.length} bytes -> ${outPath}`);
