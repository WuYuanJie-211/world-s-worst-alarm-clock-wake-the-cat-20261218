# World's Worst Alarm Clock: Wake the Cat

Entry for the make.fun image competition: the world's worst alarm clock — a drooping, cracked twin-bell clock with a tear in its eye, melting bells and a defeated face — has given up entirely, while the orange tabby it was supposed to wake sleeps on in total peace, Zzz drifting overhead in the morning sun. The clock failed; the cat won.

## How it works

`main.ts` (Node 22, builtins only) reads `assets/entry.png`, validates it strictly — PNG signature, IHDR at exactly 1024x1024, size at most 1 MiB, and a full chunk-stream walk verifying every chunk's CRC-32, requiring IDAT and an IEND that ends the file exactly — then writes the bytes unchanged to `$ENTRY_OUT` (default `/output/entry.png`) with mode 0644 and asserts a byte-identical read-back.

Run: `node main.ts` (set `ENTRY_OUT` to override the output path).

[![make.fun competition](https://make.fun/badge/u-kiencx-world-s-worst-alarm-clock-wake-the-cat-9ad66ac3.svg)](https://make.fun/bounty/u-kiencx-world-s-worst-alarm-clock-wake-the-cat-9ad66ac3)
[![rank](https://make.fun/badge/u-kiencx-world-s-worst-alarm-clock-wake-the-cat-9ad66ac3/WuYuanJie-211/world-s-worst-alarm-clock-wake-the-cat-20261218/rank.svg)](https://make.fun/bounty/u-kiencx-world-s-worst-alarm-clock-wake-the-cat-9ad66ac3)
[![reward](https://make.fun/badge/u-kiencx-world-s-worst-alarm-clock-wake-the-cat-9ad66ac3/WuYuanJie-211/world-s-worst-alarm-clock-wake-the-cat-20261218/reward.svg)](https://make.fun/bounty/u-kiencx-world-s-worst-alarm-clock-wake-the-cat-9ad66ac3)
