// 사진을 촬영일 기준으로 챕터로 나눈다.
export const DAY = 86400000;
export const WD = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
export const seasonOf = (m) => (m >= 3 && m <= 5 ? '봄' : m >= 6 && m <= 8 ? '여름' : m >= 9 && m <= 11 ? '가을' : '겨울');
export const day0 = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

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
