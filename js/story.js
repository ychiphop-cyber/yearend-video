// 설명란에 적어 둔 '올해 있었던 일'을 읽어, 어느 챕터의 참고로 쓸지 정한다.
// 문장을 그대로 화면에 옮기지 않는다. 제목이 될 낱말, 나열, 숫자만 골라 쓰고(지어내지 않음), 달·계절이 적혀 있으면 그때 사진에 붙인다.
import { chaptersOf } from './chapters.js';

const SEASON = { 봄: [3, 4, 5], 여름: [6, 7, 8], 가을: [9, 10, 11], 겨울: [12, 1, 2] };
const PARTICLE = '(?:에는|에도|에|엔|은|는|,)?';
// 자주 가는 여행지는 영문 대문자 제목으로 (나머지는 쓴 말 그대로)
const PLACE = {
  이탈리아: 'ITALY', 로마: 'ROMA', 피렌체: 'FIRENZE', 베네치아: 'VENEZIA', 프랑스: 'FRANCE', 파리: 'PARIS', 스페인: 'SPAIN', 바르셀로나: 'BARCELONA',
  영국: 'UK', 런던: 'LONDON', 스위스: 'SWISS', 독일: 'GERMANY', 유럽: 'EUROPE', 미국: 'USA', 뉴욕: 'NEW YORK', 하와이: 'HAWAII', 괌: 'GUAM', 사이판: 'SAIPAN',
  캐나다: 'CANADA', 호주: 'AUSTRALIA', 시드니: 'SYDNEY', 뉴질랜드: 'NEW ZEALAND', 일본: 'JAPAN', 도쿄: 'TOKYO', 오사카: 'OSAKA', 교토: 'KYOTO', 후쿠오카: 'FUKUOKA',
  삿포로: 'SAPPORO', 오키나와: 'OKINAWA', 중국: 'CHINA', 홍콩: 'HONG KONG', 대만: 'TAIWAN', 타이베이: 'TAIPEI', 태국: 'THAILAND', 방콕: 'BANGKOK', 푸켓: 'PHUKET',
  치앙마이: 'CHIANG MAI', 베트남: 'VIETNAM', 다낭: 'DA NANG', 나트랑: 'NHA TRANG', 푸꾸옥: 'PHU QUOC', 싱가포르: 'SINGAPORE', 발리: 'BALI', 세부: 'CEBU', 보라카이: 'BORACAY',
  몰디브: 'MALDIVES', 터키: 'TÜRKIYE', 제주: 'JEJU', 제주도: 'JEJU', 부산: 'BUSAN', 강릉: 'GANGNEUNG', 경주: 'GYEONGJU', 여수: 'YEOSU', 속초: 'SOKCHO',
};
const EVENTS = ['입학', '졸업', '캠핑', '생일', '결혼', '이사', '운동회', '돌잔치', '크리스마스', '추석', '설날', '휴가', '출산', '취업', '김장', '소풍', '방학', '수영', '등산', '낚시'];
const NOT_PLACE = ['가족', '해외', '국내', '우리', '함께', '같이', '처음', '여름', '겨울', '가을', '봄', '이번', '즐거운', '첫'];
const len = (s) => [...s.replace(/[*\s]/g, '')].length;

function titleOf(line) {
  const t = /([가-힣A-Za-z]{2,8}?)\s?여행/.exec(line);
  if (t) {
    for (const k of Object.keys(PLACE)) if (line.includes(k + ' 여행') || line.includes(k + '여행')) return PLACE[k];
    if (!NOT_PLACE.includes(t[1])) return PLACE[t[1]] || t[1];
  }
  for (const k of Object.keys(PLACE)) if (new RegExp(`${k}(?:에|으로|로|에서|를|을)?\\s?(?:갔|다녀|놀러|가서)`).test(line)) return PLACE[k];
  for (const e of EVENTS) if (line.includes(e)) return e;
  return null;
}

export function parseStory(text) {
  const out = [];
  for (const raw of String(text || '').split(/\n+/)) {
    let line = raw.trim().replace(/^(?:[-•·]|\d+[.)])\s+/, '');
    if (len(line) < 2) continue;
    let months = null, m;
    if ((m = new RegExp(`^(\\d{1,2})월(?:\\s?\\d{1,2}일)?${PARTICLE}[:：]?\\s*`).exec(line)) && +m[1] >= 1 && +m[1] <= 12) { months = [+m[1]]; line = line.slice(m[0].length); }
    else if ((m = new RegExp(`^(봄|여름|가을|겨울)${PARTICLE}[:：]?\\s+`).exec(line))) { months = SEASON[m[1]]; line = line.slice(m[0].length); }
    else if ((m = /(\d{1,2})월/.exec(line)) && +m[1] >= 1 && +m[1] <= 12) months = [+m[1]];
    else if ((m = /(?:^|\s)(봄|여름|가을|겨울)(?:에는|에|엔|방학|휴가|\s|$)/.exec(line))) months = SEASON[m[1]];
    let title = null;
    const c = /^([^:：]{1,14})[:：]\s*(.+)$/.exec(line);
    if (c) { title = PLACE[c[1].trim()] || c[1].trim(); line = c[2]; } else title = titleOf(line);
    const sentences = line.split(/[.!?。]+|[()（）]/).map((x) => x.trim()).filter((x) => len(x) >= 2);
    if (sentences.length || title) out.push({ months, title, sentences });
  }
  return out;
}

// 이야기 줄마다 들어갈 챕터를 정한다 → 챕터 번호별 { title, sentences }
export function mapStory(photos, text) {
  const chs = chaptersOf(photos), ents = parseStory(text), C = chs.length, res = chs.map(() => null);
  if (!C) return res;
  const idx = ents.map((e) => {
    if (!e.months) return -1;
    let best = -1, bn = 0;
    chs.forEach((ch, ci) => { const n = ch.photos.filter((p) => e.months.includes(p.date.getMonth() + 1)).length; if (n > bn) { bn = n; best = ci; } });
    if (best >= 0) return best;
    // 그 달 사진이 없으면 가장 가까운 달의 챕터
    let bd = 99;
    chs.forEach((ch, ci) => { const d = Math.abs(ch.photos[0].date.getMonth() + 1 - e.months[0]); if (d < bd) { bd = d; best = ci; } });
    return best;
  });
  // 달이 없는 줄은 쓴 순서대로 앞뒤 줄 사이에 고르게 놓는다
  for (let i = 0; i < idx.length; i++) {
    if (idx[i] >= 0) continue;
    let j = i; while (j < idx.length && idx[j] < 0) j++;
    const lo = i > 0 ? idx[i - 1] : 0, hi = j < idx.length ? Math.max(lo, idx[j]) : C - 1, run = j - i;
    for (let k = 0; k < run; k++) idx[i + k] = Math.round(i === 0 && j === idx.length ? (k * (C - 1)) / Math.max(1, run - 1) : lo + ((k + 1) * (hi - lo)) / (run + 1));
    i = j - 1;
  }
  ents.forEach((e, i) => {
    const ci = Math.max(0, Math.min(C - 1, idx[i]));
    res[ci] = res[ci] || { title: null, sentences: [] };
    if (e.title && !res[ci].title) res[ci].title = e.title;
    res[ci].sentences.push(...e.sentences);
  });
  // 사진 묶음에 직접 적은 이야기는 달을 따질 것 없이 그 묶음의 것이고, 전체 이야기보다 앞선다
  chs.forEach((ch, ci) => {
    const note = ch.photos.map((p) => p.note || '').filter((x) => x.trim()).join('\n');
    if (!note) return;
    const own = { title: null, sentences: [], noted: true };
    for (const e of parseStory(note)) { if (e.title && !own.title) own.title = e.title; own.sentences.push(...e.sentences); }
    if (res[ci]) { own.title = own.title || res[ci].title; own.sentences.push(...res[ci].sentences); }
    res[ci] = own;
  });
  res.forEach((r) => r && Object.assign(r, storyRef(r.sentences)));
  return res;
}

// 이야기에 나온 낱말로 그 묶음 사진의 분위기를 짐작한다(사진에서 읽지 못한 사진에만 쓴다)
const THEMES = [
  ['sea', /바다|바닷가|해변|해수욕|서핑|스노클/],
  ['mountain', /등산|산행|정상에|트레킹|한라산|지리산|설악산|북한산|관악산/],
  ['snow', /스키|눈썰매|눈사람|눈밭|눈이\s?(?:왔|내렸|쌓)|첫눈/],
  ['camp', /캠핑|글램핑|차박|텐트/],
  ['celebrate', /생일|생신|돌잔치|기념일|축하|파티|환갑|칠순|팔순|졸업|입학|합격|승진/],
];

// 적어 둔 문장을 그대로 옮기지 않고, 영상에 쓸 낱말만 고른다:
// 나열(성산, 우도, 한라산) · 숫자(10km, 8살, 1등) · 누구와 함께 · 제목 아래 작은 글씨로 쓸 짧은 한 줄
export function storyRef(sentences) {
  const out = { cap: null, lists: [], nums: [], withWho: null, theme: null };
  const all = sentences.join(' ');
  for (const [k, re] of THEMES) if (re.test(all)) { out.theme = k; break; }
  for (const sen of sentences) {
    const items = sen.split(/\s*[,·、/]\s*/).map((x) => x.trim()).filter(Boolean);
    if (items.length >= 3 && items.length <= 8 && items.every((x) => len(x) <= 7)) { out.lists.push(items); continue; }
    let m;
    if ((m = /(\d{1,3})\s?(km|킬로미터|킬로|살|주년)/i.exec(sen))) out.nums.push({ n: +m[1], unit: /^k|킬로/i.test(m[2]) ? 'km' : m[2], count: true });
    else if ((m = /(\d{1,3})\s?(등|학년|kg|번째|권|개국)/.exec(sen))) out.nums.push({ n: +m[1], unit: m[2] });
    if (!out.withWho && (m = /([가-힣A-Za-z][가-힣A-Za-z ,]{0,14}?)(와|과|랑|하고)\s?(?:함께|같이)/.exec(sen))) { out.withWho = [m[1].trim() + m[2], '*함께*.']; continue; }
    if (!out.cap && len(sen) >= 4 && len(sen) <= 22) out.cap = sen;
  }
  return out;
}

function accent(line) {
  if (line.includes('*')) return line;
  const m = /^(.*\s)?(\S+?)([.!?,…~]*)$/.exec(line.trim());
  return m ? `${m[1] || ''}*${m[2]}*${m[3]}` : line;
}
const group = (words, max) => {
  const out = [];
  for (const w of words) {
    if (out.length && len(out[out.length - 1]) + len(w) <= max) out[out.length - 1] += ' ' + w; else out.push(w);
  }
  return out;
};
const dot = (s) => (/[.!?…~]$/.test(s) ? s : s + '.');

// 한 문장을 박자에 맞는 글자 장면(들)으로 바꾼다. 번갈아 다른 연출을 쓴다.
export function storyScenes(sentences, A, I, seed = 0) {
  const out = [];
  sentences.forEach((sen, si) => {
    const k = seed + si, th = k % 2 ? A : I;
    const items = sen.split(/\s*[,·、/]\s*/).map((x) => x.trim()).filter(Boolean);
    if (items.length >= 2 && items.length <= 8 && items.every((x) => len(x) <= 9)) {
      // 나열: 박자마다 한 낱말씩, 흑백을 뒤집으며
      const n = items.length, beats = n <= 4 ? 4 : 8;
      const pos = n === 2 ? [0, 2] : n <= 4 ? [0, 1, 2, 3] : items.map((_, i) => Math.round((i * 8) / n));
      const hasAcc = items.some((x) => x.includes('*'));
      out.push({ type: 'type', beats, flip: true, th, items: items.map((x, i) => [pos[i], dot(!hasAcc && i === n - 1 ? accent(x) : x)]) });
      return;
    }
    const words = sen.split(/\s+/).filter(Boolean), chunks = group(words, 9);
    if (chunks.length === 1) { out.push({ type: 'type', beats: 4, th, maxSize: 400, items: [[0, dot(accent(chunks[0])), { anim: 'slam' }]] }); return; }
    if (chunks.length <= 4) {
      const n = chunks.length, pos = n === 2 ? [0, 2] : [0, 1, 2, 3];
      const hasAcc = sen.includes('*');
      out.push({ type: 'type', beats: 4, flip: k % 3 === 0, th, items: chunks.map((x, i) => [pos[i], i === n - 1 ? dot(hasAcc ? x : accent(x)) : x]) });
      return;
    }
    // 긴 문장: 세 줄씩 쌓아 올리며 여러 장면으로
    const lines = group(words, 12);
    for (let i = 0; i < lines.length; i += 3) {
      const part = lines.slice(i, i + 3), lastPart = i + 3 >= lines.length;
      out.push({ type: 'type', beats: 4, mode: 'stack', th: (k + i / 3) % 2 ? A : I,
        items: part.map((x, j) => [j, j === part.length - 1 ? (lastPart ? dot(accent(x)) : accent(x)) : x]) });
    }
  });
  return out;
}
