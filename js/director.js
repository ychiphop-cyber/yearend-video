// 자동 구성기: 사진(촬영일·문구·별표), 올해 이야기, 박자 격자를 받아 장면 목록을 만든다.
import { synthBeats } from './beats.js';
import { autoBreaks, chaptersOf, chapterInfo, DAY, WD, seasonOf, day0 } from './chapters.js';
import { mapStory, storyScenes } from './story.js';
export { autoBreaks, chaptersOf, chapterInfo };

const PAL = [['#E3A008', '#FFC914'], ['#E8638C', '#FF8FB1'], ['#1F9D55', '#3DDC84'], ['#D62828', '#FF5A4F'], ['#1877F2', '#5AA9FF'],
  ['#C2571A', '#FF9F1C'], ['#E6007E', '#FF4FA8'], ['#2456C8', '#7BA4FF'], ['#7E57C2', '#B39DDB']];
const paper = (ac) => ({ bg: '#F4F1EA', fg: '#141414', ac });
const ink = (ac) => ({ bg: '#0F0F10', fg: '#F4F1EA', ac });
const len = (s) => [...s.replace(/\*/g, '')].length;
const NUM = ['한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열', '열한'];
const SPARE = ['이 장면, / *저장*.', '오래 두고 / *볼 사진*.', '그날의 / *공기*까지.', '올해의 / *한 컷*.', '말이 / *필요 없다*.', '보고 또 / *본다*.',
  '참 / *좋은 날*.', '*벌써* / 추억이다.', '눈에 / *담았다*.', '이대로 / *멈췄으면*.', '기억은 / *이렇게* 남는다.', '하루가 / *짧았다*.'];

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
// 문구가 없는 사진에 붙이는 날짜 도장식 글자(촬영 기록이 확실할 때만 날짜·시각을 쓴다)
function stampLines(p, k, used) {
  const d = p.date, m = d.getMonth() + 1, h = d.getHours();
  const cands = [];
  if (p.exif) {
    const doy = Math.round((day0(d) - new Date(d.getFullYear(), 0, 1).getTime()) / DAY) + 1;
    const v = [
      [`${m}월 ${d.getDate()}일,`, `*${WD[d.getDay()]}*.`],
      [`${h < 12 ? '오전' : '오후'} ${h % 12 === 0 ? 12 : h % 12}시`, `*${String(d.getMinutes()).padStart(2, '0')}분*.`],
      ['올해의', `*${doy}번째* 날.`],
      [`${seasonOf(m)},`, `*${m}월*.`],
    ];
    for (let i = 0; i < 4; i++) cands.push(v[(k + i) % 4]);
  }
  for (let i = 0; i < SPARE.length; i++) cands.push(SPARE[(k + i) % SPARE.length].split(' / '));
  const pick = cands.find((c) => !used.has(c.join('|'))) || cands[0];
  used.add(pick.join('|'));
  return pick;
}
// 챕터 사이를 잇는 글자 장면: 계절이 바뀌었거나 시간이 흘렀을 때
function gapScene(prev, ch, ci, th) {
  const a = prev.photos[prev.photos.length - 1].date, b = ch.photos[0].date, g = Math.round((day0(b) - day0(a)) / DAY);
  const s1 = seasonOf(a.getMonth() + 1), s2 = seasonOf(b.getMonth() + 1);
  let items;
  if (s1 !== s2) items = [[0, `${s1}이 가고,`], [2, `*${s2}*.`]];
  else if (g >= 45) items = [[0, ['그리고', '시간은 흘러', '그 뒤로'][ci % 3]], [2, `*${NUM[Math.min(10, Math.round(g / 30) - 1)]} 달* 뒤.`]];
  else if (g >= 12) items = [[0, ['그리고', '그 뒤로', '또'][ci % 3]], [2, `*${Math.round(g / 7)}주* 뒤.`]];
  else return null;
  return { type: 'type', beats: 4, items, flip: ci % 2 === 0, th };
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
  const story = mapStory(photos, S.memo || '');
  const isYear = /^\d{4}$/.test(title);
  // 묶음에서 꺼내 한 장면으로 승격시킬 수 있는 사진들(한 해에 고르게 퍼지는 순서)
  const order = photos.filter((p) => !(p.caption || '').trim() && !p.star && !p.clip)
    .map((p, i) => [p, (i * 0.618034) % 1]).sort((x, y) => x[1] - y[1]).map((x) => x[0]);

  // 반대로 사진이 넘칠 때 자동 문구를 떼어 묶음으로 돌려보낼 수 있는 사진들
  const autoCaps = photos.filter((p) => p.capAuto && !p.star && !p.clip)
    .map((p, i) => [p, (i * 0.618034) % 1]).sort((x, y) => x[1] - y[1]).map((x) => x[0]);

  // o: { allTitles, gaps, roll, promote, demote } 글자 장면을 얼마나 넣을지
  function build(o) {
    const promote = new Set(order.slice(0, o.promote).map((p) => p.id));
    const demote = new Set(autoCaps.slice(0, o.demote).map((p) => p.id));
    const used = new Set(photos.map((p) => splitCaption(p.caption || '').join('|').replace(/\*/g, '')));
    const content = [];
    let no = 0, alt = 0, sk = 0;
    chs.forEach((ch, ci) => {
      const [pa, ia] = PAL[ci % PAL.length];
      const A = paper(pa), I = ink(ia);
      const info = chapterInfo(ch), meta = ch.first.ch || {};
      const ct = (meta.title || '').trim(), explicit = !!ct && !meta.auto;
      const label = `${String(info.month).padStart(2, '0')} · ${ct || info.autoTitle}`;
      const cs = [];
      const theme = () => (no++ % 4 === 3 ? I : A);
      const push = (s, kind, extra = {}) => cs.push({ label, ...s, _k: kind, _ch: ci, ...extra });
      if (o.gaps && ci > 0) { const g = gapScene(chs[ci - 1], ch, ci, I); if (g) content.push({ label: '', ...g, _k: 'gap', _ch: ci }); }
      if (explicit || ch.photos.length >= 4 || o.allTitles || (story[ci] && story[ci].title)) {
        push({ type: 'title', beats: 4, big: ct || info.autoTitle, sub: (meta.sub || '').trim() || info.dateText, th: ci % 2 ? A : I, in: ['flash', 'zoom', 'wipe'][ci % 3] }, 'title', { _n: ch.photos.length, _explicit: explicit || !!(story[ci] && story[ci].title) });
      }
      let pool = [], firstBurst = true;
      const solo = (p) => push({ type: 'photo', beats: 4, p: p.id, layout: p.w > p.h && (p.ow >= 1000 || p.clip) ? 'full' : 'solo', lines: null, th: theme() }, 'solo');
      const captioned = (p, lines) => {
        const n = lines.length, portrait = p.h > p.w, short = lines.every((l) => len(l) <= 7);
        const layout = portrait ? (n === 2 && short ? 'mid' : alt++ % 2 ? 'R' : 'L') : p.ow >= 1000 ? 'full' : 'top';
        const pos = n === 1 ? [0] : n === 2 ? [0, 2] : [0, 1, 2];
        push({ type: 'photo', beats: 4, p: p.id, layout, lines: lines.map((l, i) => [pos[i], l]), th: theme() }, 'photo', { _star: p.star, _len: lines.join('').length });
      };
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
        const cap = demote.has(p.id) ? '' : (p.caption || '').trim();
        if (!cap && promote.has(p.id)) { flush(); captioned(p, stampLines(p, sk++, used)); continue; }
        if (!cap && !p.star && !p.clip) { pool.push(p); continue; }
        flush();
        if (!cap) solo(p); else captioned(p, splitCaption(cap));
        if ((p.after || '').trim()) { const w = wordsScene(p.after, I); if (w) push(w, 'words'); }
      }
      flush();
      // 올해 이야기에서 이 챕터에 해당하는 문장들을 글자 장면으로 끼워 넣는다
      const st = story[ci];
      if (st && st.sentences.length) {
        const ss = storyScenes(st.sentences, A, I, ci), head = cs[0] && cs[0]._k === 'title' ? 1 : 0, body = cs.length - head;
        ss.forEach((s, k) => cs.splice(Math.min(cs.length, head + Math.round((k * body) / ss.length) + k), 0, { label, ...s, _k: 'story', _ch: ci }));
      }
      content.push(...cs);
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
    // 도입부: 제목 → (달력이 넘어감) → 한 해 사진이 반 박마다 스쳐 감 → 여는 말
    const openTh = paper('#D62828');
    const oc = Math.min(8, photos.length);
    const openPs = Array.from({ length: oc }, (_, i) => photos[Math.round((i * (photos.length - 1)) / Math.max(1, oc - 1))].id);
    const ow = (S.opening || '').split('/').map((x) => x.trim()).filter(Boolean).slice(0, 4);
    const words = ow.length ? ow : ['전부', '우리의', '*한 해*.'];
    if (!words.some((x) => x.includes('*'))) words[words.length - 1] = accent(words[words.length - 1]);
    const wpos = words.length === 1 ? [0] : words.length === 2 ? [0, 2] : [0, 1, 2, 3];
    const open = [
      { type: 'type', beats: 4, items: [[0, title, { anim: 'slam' }], [2, '기억나?', { s: 0.62 }]], maxSize: 440, th: openTh, label: '', _k: 'open' },
      ...(o.roll ? [{ type: 'type', beats: 8, maxSize: 380, th: ink('#FFC914'), label: '', _k: 'open',
        items: [...Array.from({ length: 12 }, (_, i) => [i * 0.5, `${i + 1}월`, { anim: 'cut' }]), [6, '*순식간*.', { anim: 'slam' }]] }] : []),
      ...(oc >= 4 ? [{ type: 'burst', beats: 4, per: 4 / oc, ps: openPs, lines: null, th: ink('#FFC914'), label: '', _k: 'open',
        finale: [[0, '이런 날,'], [2, '*저런 날*.']] }] : []),
      { type: 'type', beats: 4, items: words.map((x, i) => [wpos[i], x]), th: openTh, label: '', _k: 'open' },
    ];
    return [...open, ...content, ...(finale ? [finale] : [])];
  }

  let o = { allTitles: false, gaps: false, roll: false, promote: 0, demote: 0 };
  let scenes = build(o);

  // ---- 음악 길이에 맞추기 ----
  let bd = bdIn, endEarly = false, dropped = 0, textFill = false;
  if (!bd) bd = synthBeats(sum(scenes));
  else {
    const B = bd.endBeat - bd.barOffset;
    if (sum(scenes) < B) {
      // 사진이 음악보다 모자라면 글자 장면을 늘린다: 챕터 제목 → 챕터 사이 다리 → 달력 넘김 → 사진마다 날짜 도장
      textFill = true;
      for (const step of [{ allTitles: true }, { gaps: true }, ...(isYear ? [{ roll: true }] : [])]) {
        const t = build({ ...o, ...step });
        if (sum(t) <= B) { o = { ...o, ...step }; scenes = t; }
      }
      while (o.promote < order.length) {
        const t = build({ ...o, promote: o.promote + 1 });
        if (sum(t) > B) break;
        o.promote++; scenes = t;
      }
    }
    // 사진이 넘치면 사진을 빼기 전에 자동 문구부터 줄여 묶음으로 보낸다
    while (sum(scenes) > B && o.demote < autoCaps.length) { o.demote++; scenes = build(o); }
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
      i = lastOf('story'); if (i >= 0) { scenes.splice(i, 1); continue; }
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
      if (sum(scenes) + cands.length * 4 < B * 0.9) endEarly = true; // 그래도 모자라면 늘이지 않고 일찍 끝낸다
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
  const fam = (S.family || '').trim();
  scenes.push({
    type: 'end', big: isYear ? String(+title + 1) : title, th: ink('#FFC914'), label: '', ghost: 'Happy New Year', ghostAlpha: 0.2,
    lines: [[0.9, (S.closing || '').trim() || '새해 복 많이 받으세요.', { size: 88 }], ...(fam ? [[1.5, `${fam} 드림`, { size: 50, w: 500, dim: true }]] : [])],
  });
  return {
    script: { title, scenes, dur, fade },
    bd: { ...bd, dur: bd.dur || dur },
    warnings,
    stats: { beats: total, scenes: scenes.length, dur, photos: photos.length - dropped, chapters: chs.length, endEarly, textFill,
      text: scenes.filter((s) => s.type === 'type' || s.type === 'title').length, story: scenes.filter((s) => s._k === 'story').length },
  };
}
