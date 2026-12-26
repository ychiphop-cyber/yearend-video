// JPEG에서 촬영일(EXIF DateTimeOriginal)을 읽는다. 없으면 null.
export async function exifDate(file) {
  try {
    const v = new DataView(await file.slice(0, 256 * 1024).arrayBuffer());
    if (v.getUint16(0) !== 0xffd8) return null;
    let off = 2;
    while (off + 10 < v.byteLength) {
      const marker = v.getUint16(off), size = v.getUint16(off + 2);
      if ((marker & 0xff00) !== 0xff00) break;
      if (marker === 0xffe1 && v.getUint32(off + 4) === 0x45786966) return parseTiff(v, off + 10);
      off += 2 + size;
    }
  } catch (e) { /* 읽기 실패는 날짜 없음으로 처리 */ }
  return null;
}
function parseTiff(v, base) {
  const le = v.getUint16(base) === 0x4949;
  const u16 = (o) => v.getUint16(o, le), u32 = (o) => v.getUint32(o, le);
  const ifd = (o) => { const n = u16(o), t = {}; for (let i = 0; i < n; i++) { const e = o + 2 + i * 12; t[u16(e)] = { count: u32(e + 4), val: e + 8 }; } return t; };
  const str = (t) => { const o = t.count > 4 ? base + u32(t.val) : t.val; let s = ''; for (let i = 0; i < t.count - 1; i++) s += String.fromCharCode(v.getUint8(o + i)); return s; };
  const t0 = ifd(base + u32(base + 4));
  let s = null;
  if (t0[0x8769]) { const ex = ifd(base + u32(t0[0x8769].val)); s = ex[0x9003] ? str(ex[0x9003]) : ex[0x9004] ? str(ex[0x9004]) : null; }
  if (!s && t0[0x0132]) s = str(t0[0x0132]);
  const m = s && /(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/.exec(s);
  return m ? new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : null;
}
