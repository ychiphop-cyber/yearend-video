// 사진·영상 파일을 이 기기 안에서 읽어 영상 재료로 바꾼다. 어디에도 보내지 않는다.
import { exifDate } from './exif.js';

const MOBILE = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820;
export const isMobile = MOBILE;
const PHOTO_MAX = MOBILE ? 1280 : 1920, CLIP_MAX = MOBILE ? 720 : 1280, CLIP_FPS = 15, CLIP_SEC = 4;

const toBlob = (c, q) => new Promise((r) => c.toBlob(r, 'image/jpeg', q));
function imgFrom(blob) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im); im.onerror = () => rej(new Error('image'));
    im.src = URL.createObjectURL(blob);
  });
}
function thumbOf(src, w, h) {
  const s = 300 / Math.max(w, h), t = document.createElement('canvas');
  t.width = Math.max(1, Math.round(w * s)); t.height = Math.max(1, Math.round(h * s));
  t.getContext('2d').drawImage(src, 0, 0, t.width, t.height);
  return t.toDataURL('image/jpeg', 0.72);
}
export const isVideo = (f) => f.type.startsWith('video/') || /\.(mp4|mov|m4v|webm)$/i.test(f.name);
export const isImage = (f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name);

export async function loadPhoto(file) {
  let src, ow, oh;
  try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); ow = src.width; oh = src.height; }
  catch (e) {
    try { src = await imgFrom(file); ow = src.naturalWidth; oh = src.naturalHeight; } catch (e2) { return null; }
  }
  if (!ow || !oh) return null;
  const sc = Math.min(1, PHOTO_MAX / Math.max(ow, oh));
  const c = document.createElement('canvas'); c.width = Math.round(ow * sc); c.height = Math.round(oh * sc);
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height);
  if (src.close) src.close(); else URL.revokeObjectURL(src.src);
  const thumb = thumbOf(c, c.width, c.height);
  const img = await imgFrom(await toBlob(c, 0.88));
  const w = c.width, h = c.height; c.width = c.height = 0; // 캔버스 메모리를 바로 돌려준다
  const ex = await exifDate(file);
  return { img, w, h, ow, oh, thumb, date: ex || new Date(file.lastModified || Date.now()), exif: !!ex, clip: false };
}

// mp4/mov 안의 촬영 시각(mvhd)을 읽는다. 못 읽으면 null.
async function videoDate(file) {
  try {
    let off = 0;
    for (let i = 0; i < 64 && off + 16 <= file.size; i++) {
      const v = new DataView(await file.slice(off, off + 16).arrayBuffer());
      let size = v.getUint32(0);
      const type = String.fromCharCode(v.getUint8(4), v.getUint8(5), v.getUint8(6), v.getUint8(7));
      if (size === 1) size = v.getUint32(8) * 2 ** 32 + v.getUint32(12);
      if (size < 8) break;
      if (type === 'moov') {
        const m = new DataView(await file.slice(off + 8, off + 8 + 64).arrayBuffer());
        if (m.getUint32(4) !== 0x6d766864) return null; // 'mvhd'
        const secs = m.getUint8(8) === 1 ? m.getUint32(12) * 2 ** 32 + m.getUint32(16) : m.getUint32(12);
        const d = new Date(Date.UTC(1904, 0, 1) + secs * 1000);
        return d.getFullYear() >= 2000 && d.getTime() < Date.now() + 86400000 ? d : null;
      }
      off += size;
    }
  } catch (e) { /* 날짜 없음으로 처리 */ }
  return null;
}
const once = (el, ev, ms) => new Promise((res, rej) => {
  const t = setTimeout(() => rej(new Error('timeout ' + ev)), ms);
  el.addEventListener(ev, () => { clearTimeout(t); res(); }, { once: true });
  el.addEventListener('error', () => { clearTimeout(t); rej(new Error('video error')); }, { once: true });
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// 움직이는 장면으로 쓸 수 있는 프레임 수의 한도(넘으면 영상은 한 장면만 쓴다). 휴대폰 메모리를 지킨다.
let clipBudget = MOBILE ? 420 : 1200;

// 영상에서 몇 초 분량의 프레임을 뽑아 움직이는 장면으로 쓴다.
// 반환: 성공하면 재료, 못 열면 { fail: 이유 }
export async function loadClip(file) {
  const url = URL.createObjectURL(file), v = document.createElement('video');
  v.muted = true; v.defaultMuted = true; v.playsInline = true; v.preload = 'auto';
  v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', '');
  // 아이폰은 화면에 붙어 있지 않은 영상의 그림을 내주지 않는 경우가 있어, 보이지 않게 붙여 둔다
  v.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0.01;pointer-events:none;z-index:-1';
  document.body.appendChild(v);
  v.src = url;
  const done = () => { try { v.pause(); } catch (e) {} v.removeAttribute('src'); try { v.load(); } catch (e) {} v.remove(); URL.revokeObjectURL(url); };
  try {
    // 아이폰은 재생을 시작해야 첫 그림을 읽으므로, 길이·크기 정보만 기다린다
    if (v.readyState < 1) await once(v, 'loadedmetadata', 15000);
    const ow = v.videoWidth, oh = v.videoHeight, dur = isFinite(v.duration) ? v.duration : 0;
    if (!ow || !oh) { done(); return { fail: 'codec' }; } // 소리만 열리는 경우: 이 브라우저가 못 푸는 영상 형식
    const sc = Math.min(1, CLIP_MAX / Math.max(ow, oh));
    const c = document.createElement('canvas'); c.width = Math.round(ow * sc); c.height = Math.round(oh * sc);
    const x = c.getContext('2d');
    const want = clipBudget > 0 ? CLIP_SEC : 0;
    const start = dur > 8 ? Math.min(dur * 0.15, 2) : 0, span = Math.max(0.2, Math.min(want || 0.2, dur - start - 0.05));
    const blobs = [], times = [];
    let lastT = -1, thumb = null;
    const shot = (q = 0.8) => { x.drawImage(v, 0, 0, c.width, c.height); if (!thumb) thumb = thumbOf(c, c.width, c.height); blobs.push(toBlob(c, q)); };
    // 기기가 느려 몇 장을 놓쳐도 제 속도로 보이도록, 장마다 영상 속 시각을 함께 적어 둔다
    const grab = (mt) => { if (mt < start - 0.05 || mt - lastT < 1 / CLIP_FPS - 0.004) return; lastT = mt; times.push(mt); shot(); };
    let played = false;
    try { await Promise.race([v.play(), sleep(4000).then(() => { throw new Error('play timeout'); })]); played = true; } catch (e) { /* 자동 재생이 막힌 기기: 아래에서 한 칸씩 넘겨 가며 뽑는다 */ }
    if (played && start > 0) { v.currentTime = start; await once(v, 'seeked', 5000).catch(() => {}); }
    if (played && want) {
      await new Promise((res) => {
        const end = () => res(), limit = setTimeout(end, span * 1000 + 4000);
        const over = () => v.ended || v.currentTime >= start + span;
        v.addEventListener('ended', end, { once: true });
        if (v.requestVideoFrameCallback) {
          const cb = (now, meta) => { grab(meta.mediaTime); if (over()) { clearTimeout(limit); end(); } else v.requestVideoFrameCallback(cb); };
          v.requestVideoFrameCallback(cb);
        } else {
          const iv = setInterval(() => { if (v.readyState >= 2) grab(v.currentTime); if (over()) { clearInterval(iv); clearTimeout(limit); end(); } }, 1000 / CLIP_FPS / 2);
          setTimeout(() => clearInterval(iv), span * 1000 + 4100);
        }
      });
      v.pause();
    }
    try { v.pause(); } catch (e) {}
    if (blobs.length < Math.max(2, want * CLIP_FPS * 0.3)) {
      // 재생으로 못 뽑았거나 너무 적게 뽑혔으면 시각을 조금씩 옮겨 가며 한 장씩 뽑는다(느리지만 대부분의 기기에서 된다)
      blobs.length = 0; times.length = 0; thumb = null;
      const n = want ? Math.max(1, Math.min(24, Math.floor(span * 8))) : 1;
      for (let i = 0; i < n; i++) {
        v.currentTime = Math.min(Math.max(0, dur - 0.05), start + i / 8 + 0.01);
        await once(v, 'seeked', 2500).catch(() => {});
        if (v.readyState < 2 && i === 0) await sleep(400);
        if (v.readyState >= 2) { times.push(v.currentTime); shot(0.82); }
        if (i === 0 && !blobs.length) break;
      }
    }
    const frames = [], ft = [];
    for (const [i, b] of (await Promise.all(blobs)).entries()) if (b) { frames.push(await imgFrom(b)); ft.push(Math.max(0, times[i] - times[0])); }
    const w = c.width, h = c.height; c.width = c.height = 0; done();
    if (!frames.length) return { fail: 'frame' };
    clipBudget -= frames.length;
    const vd = await videoDate(file);
    const len = frames.length > 1 ? ft[ft.length - 1] + 1 / CLIP_FPS : 0;
    return { img: { frames, times: ft, len, fps: CLIP_FPS, width: w, height: h }, w, h, ow, oh, thumb, date: vd || new Date(file.lastModified || Date.now()), exif: !!vd, clip: frames.length > 1, video: true, sec: dur };
  } catch (e) { done(); return { fail: 'open' }; }
}
