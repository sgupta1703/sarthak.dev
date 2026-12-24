/* Downloads the electronics models the board is built from into film/cache/parts:
   Antmicro's hardware-components library, Apache 2.0. node film/setup.mjs */
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';

const BASE = 'https://raw.githubusercontent.com/antmicro/hardware-components/HEAD/blender-models';
const PARTS = {
  'c-0402-1005metric': 'C_0402_1005Metric', 'c-0603-1608metric': 'C_0603_1608Metric', 'r-0402-1005metric': 'R_0402_1005Metric',
  'l-0402-1005metric': 'L_0402_1005Metric', 'l-0603-1608metric': 'L_0603_1608Metric', 'l-0806-2016metric': 'L_0806_2016Metric',
  'l-coilcraft-xel4020': 'L_Coilcraft-XEL4020', 'xtal-2520': 'XTAL-2520', 'coax-conn-u-fl': 'Coax_Conn_U.FL', 'led-0402-1005metric-w': 'LED_0402_1005Metric_W',
  'fbga-196-153-8x8-5mm-layout14x14-p0-5mm': 'FBGA-196-153_8x8.5mm_Layout14x14_P0.5mm', 'lfcsp-40-1ep-6x6mm-p0-5mm-ep2-8x2-8mm': 'LFCSP-40-1EP_6x6mm_P0.5mm_EP2.8x2.8mm',
  'qfn-16-1ep-3x3mm-p0-5mm': 'QFN-16-1EP_3x3mm_P0.5mm', 'dsbga-12-1-39x1-65mm-layout3x4-p0-4mm': 'DSBGA-12_1.39x1.65mm_Layout3x4_P0.4mm',
};
const out = 'film/cache/parts';
mkdirSync(out, { recursive: true });
await Promise.all(Object.entries(PARTS).map(async ([dir, file]) => {
  const to = `${out}/${dir}.blend`;
  if (existsSync(to)) return;
  const res = await fetch(`${BASE}/${dir}/${file}.blend`);
  if (!res.ok) throw new Error(`${dir}: ${res.status}`);
  writeFileSync(to, Buffer.from(await res.arrayBuffer()));
  console.log(dir);
}));
console.log(`${Object.keys(PARTS).length} parts in ${out}`);
