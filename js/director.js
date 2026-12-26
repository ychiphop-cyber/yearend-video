// 자동 구성기: 사진(촬영일·문구·별표)과 박자 격자를 받아 장면 목록을 만든다.
import { synthBeats } from './beats.js';

const PAL = [['#E3A008', '#FFC914'], ['#E8638C', '#FF8FB1'], ['#1F9D55', '#3DDC84'], ['#D62828', '#FF5A4F'], ['#1877F2', '#5AA9FF'],
  ['#C2571A', '#FF9F1C'], ['#E6007E', '#FF4FA8'], ['#2456C8', '#7BA4FF'], ['#7E57C2', '#B39DDB']];
const paper = (ac) => ({ bg: '#F4F1EA', fg: '#141414', ac });
const ink = (ac) => ({ bg: '#0F0F10', fg: '#F4F1EA', ac });
const DAY = 86400000;
const len = (s) => [...s.replace(/\*/g, '')].length;

// 날짜 간격으로 챕터를 자동으로 나눈다 (사용자가 직접 정한 곳은 건드리지 않음)
export function autoBreaks(photos) {
  photos.forEach((p, i) => { if (!p.brkSet) p.breakBefore = i === 0 || p.date - photos[i - 1].date > 2.5 * DAY; });
  if (photos[0]) photos[0].breakBefore = true;
  // 3장 미만인 자투리 챕터는 같은 달의 앞 챕터에 붙인다 (큰 행사 뒤에는 붙이지 않음)
  const chs = chaptersOf(photos);
  const ym = (d) => d.getFullYear() * 12 + d.getMonth();
  let prevSize = chs[0] ? chs[0].photos.length : 0, prevSpan = 0;
  for (let k = 1; k < chs.length; k++) {
    const c = chs[k], last = photos[photos.indexOf(c.first) - 1];
    const small = c.photos.length < 3, prevIsEvent = prevSize >= 6 && prevSpan <= 12 * DAY;
    if (small && !c.first.brkSet && !prevIsEvent && ym(c.first.date) === ym(last.date)) {
      c.first.breakBefore = false; prevSize += c.photos.length;
    } else { prevSize = c.photos.length; }
    prevSpan = c.photos[c.photos.length - 1].date - (c.first.breakBefore ? c.first.date : last.date);
  }
}
export function chaptersOf(photos) {
  const out = [];
  photos.forEach((p, i) => { if (i === 0 || p.breakBefore) out.push({ first: p, photos: [] }); out[out.length - 1].photos.push(p); });
  return out;
}
export function chapterInfo(ch) {
  const a = ch.photos[0].date, b = ch.photos[ch.photos.length - 1].date;
  const m = (d) => d.getMonth() + 1;
  let dateText;
  if (a.toDateString() === b.toDateString()) dateText = `${m(a)}월 ${a.getDate()}일`;
  else if (m(a) === m(b) && a.getFullYear() === b.getFullYear()) dateText = `${m(a)}월 ${a.getDate()}–${b.getDate()}일`;
  else dateText = `${m(a)}월–${m(b)}월`;
  return { autoTitle: `${m(a)}월`, dateText, month: m(a) };
}

function accent(line) {
  if (line.includes('*')) return line;
  const m = /^(.*\s)?(\S+?)([.!?,…~]*)$/.exec(line.trim());
  return m ? `${m[1] || ''}*${m[2]}*${m[3]}` : line;
}
function splitCaption(c) {
  c = c.trim();
  let parts;
  if (c.includes('/')) parts = c.split('/').map((x) => x.trim()).filter(Boolean).slice(0, 3);
  else if (len(c) <= 9 || !c.includes(' ')) parts = [c];
  else {
    const idx = [];
    let star = false;
    for (let i = 0; i < c.length; i++) { if (c[i] === '*') star = !star; if (c[i] === ' ' && !star) idx.push(i); }
    if (!idx.length) parts = [c];
    else { const mid = c.length / 2; idx.sort((x, y) => Math.abs(x - mid) - Math.abs(y - mid)); parts = [c.slice(0, idx[0]), c.slice(idx[0] + 1)]; }
  }
  if (!c.includes('*')) parts[parts.length - 1] = accent(parts[parts.length - 1]);
  return parts;
}
function wordsScene(text, th) {
  const w = text.split('/').map((x) => x.trim()).filter(Boolean).slice(0, 6);
  if (!w.length) return null;
  const n = w.length, beats = n <= 4 ? 4 : 8;
  const pos = n === 1 ? [0] : n === 2 ? [0, 2] : n <= 4 ? [0, 1, 2, 3] : w.map((_, i) => Math.round((i * 8) / n));
  const hasAcc = w.some((x) => x.includes('*'));
  return { type: 'type', beats, items: w.map((x, i) => [pos[i], !hasAcc && i === n - 1 ? accent(x) : x]), flip: true, th };
}
const beatTime = (bd, i) => {
  const b = bd.beats, n = b.length;
  if (i <= 0) return b[0] + i * (b[1] - b[0]);
  if (i >= n - 1) return b[n - 1] + (i - (n - 1)) * (b[n - 1] - b[n - 2]);
  const k = Math.floor(i);
  return b[k] + (i - k) * (b[k + 1] - b[k]);
};
const sum = (a) => a.reduce((x, s) => x + s.beats, 0);

export function direct(S, bdIn) {
  const photos = S.photos, title = (S.title || '').trim() || '올해';
  const warnings = [];
  const chs = chaptersOf(photos);
  const content = [];
  let no = 0, alt = 0;

  chs.forEach((ch, ci) => {
    const [pa, ia] = PAL[ci % PAL.length];
    const A = paper(pa), I = ink(ia);
    const info = chapterInfo(ch), meta = ch.first.ch || {};
    const ct = (meta.title || '').trim();
    const label = `${String(info.month).padStart(2, '0')} · ${ct || info.autoTitle}`;
    const theme = () => (no++ % 4 === 3 ? I : A);
    const push = (s, kind, extra = {}) => content.push({ label, ...s, _k: kind, _ch: ci, ...extra });
    if ((ct && !meta.auto) || ch.photos.length >= 4) {
      push({ type: 'title', beats: 4, big: ct || info.autoTitle, sub: (meta.sub || '').trim() || info.dateText, th: ci % 2 ? A : I, in: ['flash', 'zoom', 'wipe'][ci % 3] }, 'title', { _n: ch.photos.length, _explicit: !!ct && !meta.auto });
    }
    let pool = [], firstBurst = true;
    const solo = (p) => push({ type: 'photo', beats: 4, p: p.id, layout: p.w > p.h && (p.ow >= 1000 || p.clip) ? 'full' : 'solo', lines: null, th: theme() }, 'solo');
    const flush = () => {
      let i = 0;
      const n = pool.length;
      while (i < n) {
        const rem = n - i, take = rem === 5 || rem === 6 ? 3 : Math.min(4, rem);
        const g = pool.slice(i, i + take);
        i += take;
        if (g.length === 1) { solo(g[0]); continue; }
        const line = firstBurst ? (meta.burstLine || '').trim() : '';
        firstBurst = false;
        push({ type: 'burst', beats: 4, ps: g.map((p) => p.id), per: g.length === 2 ? 2 : 1, lines: line ? [[0, accent(line)]] : null, th: theme() }, 'burst');
      }
      pool = [];
    };
    for (const p of ch.photos) {
      const cap = (p.caption || '').trim();
      if (!cap && !p.star && !p.clip) { pool.push(p); continue; }
      flush();
      if (!cap) solo(p);
      else {
        const lines = splitCaption(cap), n = lines.length, portrait = p.h > p.w;
        const short = lines.every((l) => len(l) <= 7);
        const layout = portrait ? (n === 2 && short ? 'mid' : alt++ % 2 ? 'R' : 'L') : p.ow >= 1000 ? 'full' : 'top';
        const pos = n === 1 ? [0] : n === 2 ? [0, 2] : [0, 1, 2];
        push({ type: 'photo', beats: 4, p: p.id, layout, lines: lines.map((l, i) => [pos[i], l]), th: theme() }, 'photo', { _star: p.star, _len: len(cap) });
      }
      if ((p.after || '').trim()) { const w = wordsScene(p.after, I); if (w) push(w, 'words'); }
    }
    flush();
  });

  // 피날레: 별표 사진 우선, 모자라면 고르게 뽑아 한 박에 한 장
  let finale = null;
  if (photos.length >= 8) {
    const count = Math.min(16, Math.floor(photos.length / 4) * 4);
    const picked = new Set(photos.filter((p) => p.star).slice(0, count));
    for (let k = 0; picked.size < count && k < photos.length * 2; k++) picked.add(photos[Math.floor(((k * 0.618034) % 1) * photos.length)]);
    const ps = photos.filter((p) => picked.has(p)).map((p) => p.id);
    finale = { type: 'burst', beats: count, per: 1, ps, lines: null, th: ink('#FFC914'), label: '', _k: 'finale',
      finale: [[0, '많이 *웃었고*'], [count / 4, '많이 *먹었고*'], [count / 2, '많이 *걸었다*.'], [(count * 3) / 4, `고마웠어, *${title}*.`]] };
  }
  // 도입부: 제목 → 한 해 사진이 반 박마다 스쳐 감 → 여는 말
  const openTh = paper('#D62828');
  const oc = Math.min(8, photos.length);
  const openPs = Array.from({ length: oc }, (_, i) => photos[Math.round((i * (photos.length - 1)) / Math.max(1, oc - 1))].id);
  const ow = (S.opening || '').split('/').map((x) => x.trim()).filter(Boolean).slice(0, 4);
  const words = ow.length ? ow : ['전부', '우리의', '*한 해*.'];
  if (!words.some((x) => x.includes('*'))) words[words.length - 1] = accent(words[words.length - 1]);
  const wpos = words.length === 1 ? [0] : words.length === 2 ? [0, 2] : [0, 1, 2, 3];
  const open = [
    { type: 'type', beats: 4, items: [[0, title, { anim: 'slam' }], [2, '기억나?', { s: 0.62 }]], maxSize: 440, th: openTh, label: '', _k: 'open' },
    ...(oc >= 4 ? [{ type: 'burst', beats: 4, per: 4 / oc, ps: openPs, lines: null, th: ink('#FFC914'), label: '', _k: 'open',
      finale: [[0, '이런 날,'], [2, '*저런 날*.']] }] : []),
    { type: 'type', beats: 4, items: words.map((x, i) => [wpos[i], x]), th: openTh, label: '', _k: 'open' },
  ];
  let scenes = [...open, ...content, ...(finale ? [finale] : [])];

  // ---- 음악 길이에 맞추기 ----
  let bd = bdIn, endEarly = false, dropped = 0;
  if (!bd) bd = synthBeats(sum(scenes));
  else {
    const B = bd.endBeat - bd.barOffset;
    let guard = 0;
    while (sum(scenes) > B && guard++ < 2000) {
      let i = scenes.findIndex((s, k) => s._k === 'burst' && scenes[k + 1] && scenes[k + 1]._k === 'burst' && scenes[k + 1]._ch === s._ch && s.ps.length + scenes[k + 1].ps.length <= 8);
      if (i >= 0) { const a = scenes[i], b = scenes[i + 1]; a.ps = [...a.ps, ...b.ps]; a.per = a.ps.length <= 4 ? 1 : 0.5; scenes.splice(i + 1, 1); continue; }
      const titles = scenes.filter((s) => s._k === 'title' && !s._explicit).sort((x, y) => x._n - y._n);
      if (titles.length) { scenes.splice(scenes.indexOf(titles[0]), 1); continue; }
      i = scenes.findIndex((s) => s._k === 'finale');
      if (i >= 0) { scenes.splice(i, 1); continue; }
      const lastOf = (k) => { for (let j = scenes.length - 1; j >= 0; j--) if (scenes[j]._k === k) return j; return -1; };
      i = lastOf('words'); if (i >= 0) { scenes.splice(i, 1); continue; }
      i = lastOf('burst'); if (i >= 0) { dropped += scenes[i].ps.length; scenes.splice(i, 1); continue; }
      i = lastOf('solo'); if (i >= 0) { dropped++; scenes.splice(i, 1); continue; }
      i = lastOf('photo'); if (i >= 0) { dropped++; scenes.splice(i, 1); continue; }
      break;
    }
    let need = B - sum(scenes);
    if (need > 0) {
      const cands = [
        ...scenes.filter((s) => s._k === 'photo').sort((x, y) => (y._star ? 1 : 0) - (x._star ? 1 : 0) || y._len - x._len),
        ...scenes.filter((s) => s._k === 'title'),
        ...scenes.filter((s) => s._k === 'burst' && s.ps.length >= 3),
        ...scenes.filter((s) => s._k === 'solo'),
      ];
      if (sum(scenes) + cands.length * 4 < B * 0.9) endEarly = true; // 사진이 적으면 늘이지 않고 일찍 끝낸다
      else {
        for (const s of cands) { if (need <= 0) break; s.beats += 4; if (s._k === 'burst') s.per *= 2; need -= 4; }
        if (need > 0) endEarly = true;
      }
    }
    if (dropped) warnings.push(`음악 길이에 맞추느라 사진 ${dropped}장이 빠졌어요. 사진을 줄이거나 더 긴 음악을 쓰면 모두 들어갑니다.`);
  }
  const total = sum(scenes);
  const endAt = beatTime(bd, bd.barOffset + total);
  let dur, fade = 0;
  if (bdIn && !endEarly) dur = bd.dur;
  else { dur = endAt + 4.5; if (bdIn) { dur = Math.min(dur, bd.dur); fade = 2.5; } }
  const isYear = /^\d{4}$/.test(title);
  const fam = (S.family || '').trim();
  scenes.push({
    type: 'end', big: isYear ? String(+title + 1) : title, th: ink('#FFC914'), label: '', ghost: 'Happy New Year', ghostAlpha: 0.2,
    lines: [[0.9, (S.closing || '').trim() || '새해 복 많이 받으세요.', { size: 88 }], ...(fam ? [[1.5, `${fam} 드림`, { size: 50, w: 500, dim: true }]] : [])],
  });
  return {
    script: { title, scenes, dur, fade },
    bd: { ...bd, dur: bd.dur || dur },
    warnings,
    stats: { beats: total, scenes: scenes.length, dur, photos: photos.length - dropped, chapters: chs.length, endEarly },
  };
}
