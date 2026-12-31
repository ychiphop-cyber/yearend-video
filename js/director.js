// 자동 구성기: 사진(촬영일·사진에서 읽은 내용·문구·별표), 적어 둔 일, 박자 격자를 받아 장면 목록을 만든다.
// 1) 무엇을 어떤 순서로 보여줄지 정하고  2) 음악 길이에 맞추고  3) 장면마다 타이포 연출을 입힌다.
import { synthBeats } from './beats.js';
import { autoBreaks, chaptersOf, chapterInfo, DAY, WD, seasonOf, day0 } from './chapters.js';
import { mapStory } from './story.js';
import { kindOf, lineFor, signal, RIFFS, RECAP } from './copy.js';
export { autoBreaks, chaptersOf, chapterInfo };

const PAL = [['#E3A008', '#FFC914'], ['#E8638C', '#FF8FB1'], ['#1F9D55', '#3DDC84'], ['#D62828', '#FF5A4F'], ['#1877F2', '#5AA9FF'],
  ['#C2571A', '#FF9F1C'], ['#E6007E', '#FF4FA8'], ['#2456C8', '#7BA4FF'], ['#7E57C2', '#B39DDB']];
const paper = (ac, on = '#FFD23F') => ({ bg: '#F4F1EA', fg: '#141414', ac, acOn: on });
const ink = (ac) => ({ bg: '#0F0F10', fg: '#F4F1EA', ac, acOn: ac });
const len = (s) => [...s.replace(/\*/g, '')].length;
const NUM = ['한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열', '열한'];
const SPARE = ['이 장면, / *저장*.', '오래 두고 / *볼 사진*.', '그날의 / *공기*까지.', '올해의 / *한 컷*.', '말이 / *필요 없다*.', '보고 또 / *본다*.',
  '참 / *좋은 날*.', '*벌써* / 추억이다.', '눈에 / *담았다*.', '이대로 / *멈췄으면*.', '기억은 / *이렇게* 남는다.', '하루가 / *짧았다*.'];

function accent(line) {
  if (line.includes('*')) return line;
  const m = /^(.*\s)?(\S+?)([.!?,…~]*)$/.exec(line.trim());
  return m ? `${m[1] || ''}*${m[2]}*${m[3]}` : line;
}
const dot = (s) => (/[.!?…~,]$/.test(s.replace(/\*/g, '')) ? s : s + '.');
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
// 사진에서 읽은 게 없는 사진에 붙이는 날짜 도장식 글자(촬영 기록이 확실할 때만 날짜·시각을 쓴다)
function stampLines(p, k, used) {
  const d = p.date, m = d.getMonth() + 1, h = d.getHours();
  const cands = [];
  if (p.exif) {
    const v = [
      [`${m}월 ${d.getDate()}일,`, `*${WD[d.getDay()]}*.`],
      [`${h < 12 ? '오전' : '오후'} ${h % 12 === 0 ? 12 : h % 12}시`, `*${String(d.getMinutes()).padStart(2, '0')}분*.`],
      [`${seasonOf(m)},`, `*${m}월*.`],
    ];
    for (let i = 0; i < 3; i++) cands.push(v[(k + i) % 3]);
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
const isLand = (p) => p.w > p.h * 1.1;
const fullOK = (p) => isLand(p) && (p.ow >= 1000 || p.clip); // 화면 가득 키워도 되는 가로 사진
const keyOfPhoto = (p) => { const k = kindOf(p); return k.scene || k.who; };
// 문구를 박자마다 붙을 낱말로 나눈다(별표로 묶인 말은 한 덩어리)
const tokens = (line) => line.match(/\*[^*]+\*\S*|\S+/g) || [];

export function direct(S, bdIn) {
  const photos = S.photos, title = (S.title || '').trim() || '올해';
  const byId = {}; photos.forEach((p) => (byId[p.id] = p));
  const warnings = [];
  const chs = chaptersOf(photos);
  const story = mapStory(photos, S.memo || '');
  const isYear = /^\d{4}$/.test(title);
  // 묶음에서 꺼내 한 장면으로 승격시킬 수 있는 사진들(한 해에 고르게 퍼지는 순서)
  // 사진에서 읽은 내용이 뚜렷한 사진부터
  const order = photos.filter((p) => !(p.caption || '').trim() && !p.star && !p.clip)
    .map((p, i) => [p, (i * 0.618034) % 1 - signal(p)]).sort((x, y) => x[1] - y[1]).map((x) => x[0]);
  // 반대로 사진이 넘칠 때 자동 문구를 떼어 묶음으로 돌려보낼 수 있는 사진들
  const autoCaps = photos.filter((p) => p.capAuto && !p.star && !p.clip)
    .map((p, i) => [p, (i * 0.618034) % 1]).sort((x, y) => x[1] - y[1]).map((x) => x[0]);
  // 한 해 사진에 많았던 것 → 마지막 회상 장면의 말
  const tally = {};
  photos.forEach((p) => { const k = kindOf(p); for (const x of [k.scene, k.who]) if (x) tally[x] = (tally[x] || 0) + 1; });
  const recap = Object.keys(RECAP).filter((k) => (tally[k] || 0) >= Math.max(3, photos.length * 0.08)).sort((x, y) => tally[y] - tally[x]).slice(0, 3);
  for (const k of ['smile', 'food', 'city']) if (recap.length < 3 && !recap.includes(k)) recap.push(k);
  const recapLines = [RECAP[recap[0]][0], RECAP[recap[1]][0], RECAP[recap[2]][1]];

  // ---------- 1) 무엇을 어떤 순서로 ----------
  // o: { allTitles, gaps, roll, promote, demote } 글자 장면을 얼마나 넣을지
  function build(o) {
    const promote = new Set(order.slice(0, o.promote).map((p) => p.id));
    const demote = new Set(autoCaps.slice(0, o.demote).map((p) => p.id));
    const used = new Set(photos.map((p) => splitCaption(p.caption || '').join('|').replace(/\*/g, '')));
    const usedLine = new Set(photos.map((p) => (p.caption || '').trim()));
    const usedRiff = new Set();
    const content = [];
    let no = 0, sk = 0, bi = 0;
    chs.forEach((ch, ci) => {
      const [pa, ia] = PAL[ci % PAL.length];
      const A = paper(pa, ia), I = ink(ia);
      const info = chapterInfo(ch), meta = ch.first.ch || {};
      const ct = (meta.title || '').trim(), explicit = !!ct && !meta.auto;
      const label = `${String(info.month).padStart(2, '0')} · ${ct || info.autoTitle}`;
      const cs = [];
      const theme = () => (no++ % 4 === 3 ? I : A);
      const push = (s, kind, extra = {}) => cs.push({ label, ...s, _k: kind, _ch: ci, ...extra });
      const n = ch.photos.length, a = ch.photos[0].date, b = ch.photos[n - 1].date, days = Math.round((day0(b) - day0(a)) / DAY) + 1;
      if (o.gaps && ci > 0) { const g = gapScene(chs[ci - 1], ch, ci, I); if (g) content.push({ label: '', ...g, _k: 'gap', _ch: ci }); }
      if (explicit || n >= 4 || o.allTitles || (story[ci] && story[ci].title)) {
        // 제목 글자 안에 채울 사진: 가로로 크게 쓸 수 있는 풍경 사진을 먼저
        const hero = ch.photos.filter((p) => !p.clip && fullOK(p)).sort((x, y) => (kindOf(y).who ? 0 : 1) - (kindOf(x).who ? 0 : 1))[0]
          || ch.photos.find((p) => !p.clip && Math.max(p.ow, p.oh) >= 1000);
        push({ beats: 4, big: ct || info.autoTitle, sub: (meta.sub || '').trim() || (explicit && story[ci] && story[ci].cap) || info.dateText, th: ci % 2 ? A : I, hero: hero && hero.id, in: ['flash', 'zoom', 'wipe'][ci % 3] }, 'title', { _n: n, _explicit: explicit || !!(story[ci] && story[ci].title) });
      }
      // 며칠짜리 여행은 날짜를 하나씩 센다
      if (days >= 3 && days <= 9 && n >= 8) {
        push({ type: 'seq', beats: days <= 5 ? 4 : 8, from: 1, to: days, per: 0.5, unit: '일', sub: [days * 0.5 + 0.5, '*금방* 갔다.'], th: I, endTh: { bg: pa, fg: '#fff', ac: '#FFE14D' } }, 'seq');
      }
      let pool = [], firstBurst = true;
      const solo = (p) => push({ beats: p.clip && p.img.len >= 3 ? 8 : 4, p: p.id, th: theme() }, 'solo');
      const captioned = (p, lines) => push({ beats: 4, p: p.id, lines, th: theme() }, 'photo', { _star: p.star, _len: lines.join('').length });
      const flush = () => {
        let i = 0;
        const m = pool.length;
        while (i < m) {
          const rem = m - i, take = rem === 5 || rem === 6 ? 3 : Math.min(4, rem);
          const g = pool.slice(i, i + take);
          i += take;
          if (g.length === 1) { solo(g[0]); continue; }
          // 같은 갈래 사진이 모였으면 박자마다 한 덩어리씩 얹을 말을 고른다
          const cnt = {}; g.forEach((p) => { const k = keyOfPhoto(p); if (k) cnt[k] = (cnt[k] || 0) + 1; });
          const dom = Object.entries(cnt).sort((x, y) => y[1] - x[1])[0];
          let riff = null;
          if (dom && dom[1] >= Math.max(2, Math.ceil(g.length * 0.6)) && RIFFS[dom[0]] && !usedRiff.has(`${ci}:${dom[0]}`)) {
            riff = RIFFS[dom[0]].find((r) => !usedRiff.has(r.join(' ')));
            if (riff) { usedRiff.add(riff.join(' ')); usedRiff.add(`${ci}:${dom[0]}`); }
          }
          const line = !riff && firstBurst ? (meta.burstLine || '').trim() : '';
          firstBurst = false;
          // 음악에 여유가 있으면 묶음을 천천히(한 장에 두 박) 보여 준다
          const slow = g.length >= 3 && (bi++ * 0.618034) % 1 < (o.slow || 0);
          push({ beats: slow ? 8 : 4, ps: g.map((p) => p.id), per: g.length === 2 ? 2 : slow ? 2 : 1, riff, line: line ? accent(line) : null, th: theme() }, 'burst');
        }
        pool = [];
      };
      for (const p of ch.photos) {
        const cap = demote.has(p.id) ? '' : (p.caption || '').trim();
        if (!cap && promote.has(p.id)) {
          flush();
          const l = lineFor(p, usedLine, sk);
          captioned(p, l ? splitCaption(l) : stampLines(p, sk, used)); sk++;
          continue;
        }
        if (!cap && !p.star && !p.clip) { pool.push(p); continue; }
        flush();
        if (!cap) solo(p); else captioned(p, splitCaption(cap));
        if ((p.after || '').trim()) { const w = wordsScene(p.after, I); if (w) push(w, 'words'); }
      }
      flush();
      // 적어 둔 일에서 고른 낱말: 나열은 사진 위에 박자마다, 숫자는 크게, 누구와 함께
      const st = story[ci];
      if (st) {
        const ins = [];
        for (const items of st.lists.slice(0, 2)) ins.push({ beats: items.length <= 4 ? 4 : 8, words: items, th: I, _k: 'list' });
        for (const nu of st.nums.slice(0, 1)) {
          if (nu.count && nu.n >= 3 && nu.n <= 12) ins.push({ type: 'seq', beats: nu.n <= 5 ? 4 : 8, from: 1, to: nu.n, per: 0.5, unit: nu.unit, th: I, endTh: { bg: pa, fg: '#fff', ac: '#FFE14D' }, _k: 'story' });
          else ins.push({ type: 'type', beats: 4, maxSize: 520, th: A, items: [[0, `*${nu.n}*${nu.unit}.`, { anim: 'slam' }]], _k: 'story' });
        }
        if (st.withWho) ins.push({ type: 'type', beats: 4, th: I, items: [[0, st.withWho[0]], [2, st.withWho[1]]], _k: 'story' });
        const head = cs.findIndex((s) => s._k !== 'title' && s._k !== 'seq'), h0 = head < 0 ? cs.length : head, body = cs.length - h0;
        ins.forEach((s, k) => cs.splice(Math.min(cs.length, h0 + Math.round(((k + 1) * body) / (ins.length + 1)) + k), 0, { label, ...s, _ch: ci }));
      }
      content.push(...cs);
    });

    // 마지막 회상: 별표 사진 우선, 모자라면 고르게 뽑아 한 박에 한 장
    const tail = [];
    if (photos.length >= 8) {
      const count = Math.min(16, Math.floor(photos.length / 4) * 4);
      const picked = new Set(photos.filter((p) => p.star).slice(0, count));
      for (let k = 0; picked.size < count && k < photos.length * 2; k++) picked.add(photos[Math.floor(((k * 0.618034) % 1) * photos.length)]);
      const ps = photos.filter((p) => picked.has(p)).map((p) => p.id);
      tail.push({ type: 'k', beats: count, th: ink('#FFC914'), label: '', _k: 'finale', steps: ps.map((id, i) => ({ at: i, p: id })),
        ov: [[0, recapLines[0]], [count / 4, recapLines[1]], [count / 2, recapLines[2]], [(count * 3) / 4, `고마웠어, *${title}*.`]] });
      if (isYear) tail.push({ type: 'k', beats: 4, th: ink('#FFC914'), label: '', _k: 'flip', steps: [{ at: 0, flip: { a: '올', b: '새', rest: '해', at: 2 } }] });
    }
    // 도입부: 제목 → (달이 하나씩 넘어감) → 한 해 사진이 반 박마다 스쳐 감 → 여는 말
    const openTh = paper('#D62828');
    const oc = Math.min(8, photos.length);
    const openPs = Array.from({ length: oc }, (_, i) => photos[Math.round((i * (photos.length - 1)) / Math.max(1, oc - 1))].id);
    const ow = (S.opening || '').split('/').map((x) => x.trim()).filter(Boolean).slice(0, 4);
    const words = ow.length ? ow : ['전부', '우리의', '*한 해*.'];
    if (!words.some((x) => x.includes('*'))) words[words.length - 1] = accent(words[words.length - 1]);
    const wpos = words.length === 1 ? [0] : words.length === 2 ? [0, 2] : [0, 1, 2, 3];
    const m0 = photos[0].date.getMonth() + 1, m1 = photos[photos.length - 1].date.getMonth() + 1, mp = m1 - m0 >= 8 ? 0.5 : 0.75;
    const open = [
      { type: 'type', beats: 4, items: [[0, title, { anim: 'slam' }], [2, '기억나?', { s: 0.62 }]], maxSize: 440, th: openTh, label: '', _k: 'open' },
      ...(o.roll && m1 - m0 >= 3 ? [{ type: 'seq', beats: 8, from: m0, to: m1, per: mp, unit: '월', sub: [(m1 - m0) * mp + 1, '*순식간*.'], th: ink('#FFC914'), endTh: { bg: '#D62828', fg: '#fff', ac: '#FFE14D' }, label: '', _k: 'open' }] : []),
      ...(oc >= 4 ? [{ type: 'k', beats: 4, th: ink('#FFC914'), label: '', _k: 'open', steps: openPs.map((id, i) => ({ at: (i * 4) / oc, p: id })), ov: [[0, '이런 날,'], [2, '*저런 날*.']] }] : []),
      { type: 'type', beats: 4, items: words.map((x, i) => [wpos[i], x]), th: openTh, label: '', _k: 'open' },
    ];
    return [...open, ...content, ...tail];
  }

  let o = { allTitles: false, gaps: false, roll: false, slow: 0, promote: 0, demote: 0 };
  let scenes = build(o);

  // ---------- 2) 음악 길이에 맞추기 ----------
  let bd = bdIn, endEarly = false, dropped = 0, textFill = false;
  if (!bd) bd = synthBeats(sum(scenes));
  else {
    const B = bd.endBeat - bd.barOffset;
    if (sum(scenes) < B) {
      // 사진이 음악보다 모자라면: 챕터 제목 → 챕터 사이 다리 → 달 넘김 → 묶음을 천천히 → 사진마다 문구
      textFill = true;
      for (const step of [{ allTitles: true }, { gaps: true }, ...(isYear ? [{ roll: true }] : [])]) {
        const t = build({ ...o, ...step });
        if (sum(t) <= B) { o = { ...o, ...step }; scenes = t; }
      }
      for (let k = 1; k <= 10; k++) {
        const t = build({ ...o, slow: k / 10 });
        if (sum(t) > B) break;
        o.slow = k / 10; scenes = t;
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
      if (i >= 0) { const a = scenes[i], b = scenes[i + 1]; a.ps = [...a.ps, ...b.ps]; a.per = a.ps.length <= 4 ? 1 : 0.5; a.riff = a.riff || b.riff; scenes.splice(i + 1, 1); continue; }
      const titles = scenes.filter((s) => s._k === 'title' && !s._explicit).sort((x, y) => x._n - y._n);
      if (titles.length) { scenes.splice(scenes.indexOf(titles[0]), 1); continue; }
      const lastOf = (k) => { for (let j = scenes.length - 1; j >= 0; j--) if (scenes[j]._k === k) return j; return -1; };
      i = lastOf('seq'); if (i >= 0) { scenes.splice(i, 1); continue; }
      i = lastOf('flip'); if (i >= 0) { scenes.splice(i, 1); continue; }
      i = lastOf('finale'); if (i >= 0) { scenes.splice(i, 1); continue; }
      i = lastOf('words'); if (i >= 0) { scenes.splice(i, 1); continue; }
      i = lastOf('list'); if (i >= 0) { scenes.splice(i, 1); continue; }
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
        ...scenes.filter((s) => s._k === 'burst' && s.ps.length >= 3 && s.beats === 4),
        ...scenes.filter((s) => s._k === 'solo' && s.beats === 4),
      ];
      if (sum(scenes) + cands.length * 4 < B * 0.9) endEarly = true; // 그래도 모자라면 늘이지 않고 일찍 끝낸다
      else {
        for (const s of cands) { if (need <= 0) break; s.beats += 4; if (s._k === 'burst') s.per *= 2; need -= 4; }
        if (need > 0) endEarly = true;
      }
    }
    if (dropped) warnings.push(`음악 길이에 맞추느라 사진 ${dropped}장이 빠졌어요. 사진을 줄이거나 더 긴 음악을 쓰면 모두 들어갑니다.`);
  }

  // ---------- 3) 장면마다 타이포 연출 입히기 ----------
  const K = (s, steps, extra = {}) => ({ type: 'k', beats: s.beats, th: s.th, label: s.label, in: s.in, steps, _k: s._k, ...extra });
  const card = (s, layout, lines) => ({ type: 'photo', beats: s.beats, p: s.p, layout, lines, th: s.th, label: s.label, _k: s._k });
  let vp = 0, vb = 0;
  function realize(s) {
    if (s._k === 'title') {
      const h = s.hero && byId[s.hero];
      if (!h || len(s.big) > 7) return { type: 'title', beats: s.beats, big: s.big, sub: s.sub, th: s.th, in: s.in, label: s.label, _k: 'title' };
      // 밝은 사진은 어두운 바탕에, 어두운 사진은 밝은 바탕에 올려야 글자 모양이 보인다
      const lum = h.seen ? h.seen.tone.lum : 0.4;
      const th = lum > 0.5 ? ink(s.th.ac) : paper(s.th.ac, s.th.acOn);
      return K({ ...s, th }, [{ at: 0, mask: s.big, p: s.hero, open: s.beats > 4 ? 4 : 2.5, cap: s.sub }]);
    }
    if (s._k === 'photo') {
      const p = byId[s.p], L = s.lines, n = L.length, v = vp++;
      const at = n === 1 ? [0] : n === 2 ? [0, 2] : [0, 1, 2];
      const T = L.map((l, i) => [at[i], l]);
      if (!isLand(p)) {
        if (n === 2 && v % 3 === 2 && len(L[0]) <= 8) return K(s, [{ at: 0, t: L[0] }, { at: 2, p: s.p, pos: v % 2 ? 'l' : 'r', t: L[1] }]);
        return K(s, [{ at: 0, p: s.p, pos: v % 2 ? 'r' : 'l', t: T }]);
      }
      if (!fullOK(p)) return card(s, 'top', T);
      if (n === 2 && v % 3 === 1 && len(L[0]) <= 8) return K(s, [{ at: 0, t: L[0] }, { at: 2, p: s.p, pos: 'b', t: L[1], max: 200 }]);
      if (v % 3 === 2) {
        const ws = L.map(tokens), total = ws.flat().length, step = total <= 4 ? 1 : 0.5;
        let k = 0;
        const build = ws.flatMap((line, li) => line.map((w, wi) => [total === 2 ? k++ * 2 : k++ * step, w, li > 0 && wi === 0 ? { nl: true } : {}]));
        return K(s, [{ at: 0, p: s.p, build, max: 260 }]);
      }
      return K(s, [{ at: 0, p: s.p, pos: 'b', t: T }]);
    }
    if (s._k === 'solo') {
      const p = byId[s.p];
      return isLand(p) && !fullOK(p) ? card(s, 'solo', null) : K(s, [{ at: 0, p: s.p }]);
    }
    if (s._k === 'list') {
      // 적어 둔 나열을 그 챕터 사진 위에 박자마다 한 낱말씩
      const ps = chs[s._ch].photos.filter((p) => !isLand(p) || fullOK(p)), n = s.words.length;
      const pos = n <= 4 ? s.words.map((_, i) => i * (n === 3 ? 1 : 4 / n)) : s.words.map((_, i) => Math.round((i * 8) / n));
      const ov = s.words.map((w, i) => [pos[i], dot(i === n - 1 ? accent(w) : w)]);
      if (ps.length < 2) return { type: 'type', beats: s.beats, flip: true, th: s.th, label: s.label, items: ov, _k: 'list' };
      return K(s, pos.map((b, i) => ({ at: b, p: ps[Math.floor((i * ps.length) / n)].id })), { ov });
    }
    if (s._k === 'burst') {
      const ps = s.ps, n = ps.length, per = s.per, P = ps.map((id) => byId[id]), v = vb++;
      const ports = P.filter((p) => !isLand(p)).length, low = P.some((p) => isLand(p) && !fullOK(p)), u = s.beats / 4;
      const cards = () => ({ type: 'burst', beats: s.beats, ps, per, lines: s.line ? [[0, s.line]] : s.riff ? [[0, s.riff.join(' ')]] : null, th: s.th, label: s.label, _k: 'burst' });
      const run = (ov) => K(s, ps.map((id, i) => ({ at: i * per, p: id })), ov ? { ov } : {});
      const R = s.riff;
      if (R) {
        if (n >= 3 && n <= 4 && ports >= n - 1) return K(s, [{ at: 0, ps, gap: 0.5 * u, build: R.map((w, i) => [(0.5 + i * (R.length <= 2 ? 1.5 : 1)) * u, w]) }]);
        if (!low) return run(R.map((w, j) => [Math.round((j * n) / R.length) * per, w]));
        return cards();
      }
      if (s.line || low) return cards();
      if (n >= 3 && n <= 4 && ports === n && v % 2 === 0) return K(s, [{ at: 0, ps, gap: per }]);
      if ((n === 4 || n === 6 || n === 8) && ports === 0) return K(s, [{ at: 0, ps, grid: [n / 2, 2], gap: per }]);
      if (n <= 4 && v % 3 === 2) return run(null);
      return cards();
    }
    return s;
  }
  scenes = scenes.map(realize);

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
      text: scenes.filter((s) => s.type === 'type' || s.type === 'title' || s.type === 'seq').length, story: scenes.filter((s) => s._k === 'story' || s._k === 'list').length,
      kinetic: scenes.filter((s) => s.type === 'k').length },
  };
}
