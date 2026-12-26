// 자동 문구: 촬영 날짜·시각·요일·계절만 보고 챕터 제목과 문구를 붙인다.
// 사진 내용은 보지 않으므로, 틀릴 수 있는 말(장소, 표정, 한 일)은 쓰지 않는다.
import { chaptersOf, chapterInfo } from './director.js';

const DAY = 86400000;
const WD = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
const seasonOf = (m) => (m >= 3 && m <= 5 ? '봄' : m >= 6 && m <= 8 ? '여름' : m >= 9 && m <= 11 ? '가을' : '겨울');
const day0 = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const h12 = (h) => (h % 12 === 0 ? 12 : h % 12);

function timeLines(d) {
  const h = d.getHours();
  if (h < 5) return [`새벽 ${h12(h)}시. / 아직 *깨어 있다*.`, '*새벽*까지 / 이어진 날.'];
  if (h < 8) return [`아침 ${h}시. / *일찍* 시작한 날.`, '해 뜨자마자 / *한 장*.'];
  if (h < 11) return [`오전 ${h}시. / 하루의 *시작*.`, `오전 ${h}시. / *부지런한* 날.`];
  if (h < 14) return ['*한낮*. / 딱 좋은 시간.', '*점심* 무렵. / 하루의 한가운데.'];
  if (h < 17) return [`오후 ${h12(h)}시. / *한창*일 때.`, '*오후*는 / 길고 좋았다.'];
  if (h < 20) return [`저녁 ${h12(h)}시. / 하루가 *저문다*.`, '*해 질 무렵*. / 한 장 더.'];
  return [`밤 ${h12(h)}시. / 아직 *안 잔다*.`, '*밤*은 / 이제 시작.'];
}
function weekLines(d) {
  const w = d.getDay();
  if (w === 6) return ['*토요일*은 / 이렇게 썼다.', '역시, / *토요일*.'];
  if (w === 0) return ['*일요일*. / 느긋하게.', '*일요일*이 / 가는 게 아쉬웠다.'];
  if (w === 5) return ['*금요일*이었다. / 그래서 좋았다.', '*금요일*. / 주말이 코앞.'];
  return [`평범한 ${WD[w]}. / 그래서 *한 장*.`, `*${WD[w]}*에도 / 좋은 일은 있다.`];
}
const monthLines = (d) => [`*${d.getMonth() + 1}월*의 / 어느 날.`, `${d.getMonth() + 1}월도 / *이렇게* 갔다.`];
const GENERIC = [
  '그냥, / *좋았던 날*.', '이건 / *남겨야* 했다.', '별일 없이 / *좋았다*.', '이때, / *기억나?*', '다시 봐도 / *좋다*.',
  '이런 날이 / *있었다*.', '잊기 전에 / *한 장*.', '지나고 보니 / *다 좋았다*.', '오래 / *기억할* 날.', '시간 참 / *빠르다*.',
  '한 장 더. / *이유는 없다*.', '사진으로 / *남았다*.', '이 순간을 / *골랐다*.', '*우리*답게.', '오래 두고 / *볼 사진*.',
  '그날의 / *공기*까지.', '이 장면, / *저장*.', '올해의 / *한 컷*.', '말이 / *필요 없다*.', '이 맛에 / *찍는다*.',
  '보고 또 / *본다*.', '참 / *좋은 날*.', '기억은 / *이렇게* 남는다.', '하루가 / *짧았다*.', '*벌써* / 추억이다.',
  '이대로 / *멈췄으면*.', '눈에 / *담았다*.', '*찰칵*.',
];

export function autoCopy(photos) {
  for (const p of photos) {
    if (p.capAuto) { p.caption = ''; p.capAuto = false; }
    if (p.ch && p.ch.auto) p.ch = null;
  }
  if (!photos.length) return;
  const chs = chaptersOf(photos), used = new Map();
  const count = (l) => used.get(l.replace(/\d+시/g, '#시')) || 0;
  const mark = (l) => used.set(l.replace(/\d+시/g, '#시'), count(l) + 1);
  const least = (lines) => lines.reduce((b, l) => (count(l) < count(b) ? l : b), lines[0]);
  let prevSeason = null, prevMonth = 0, turn = 0;
  const firstP = photos[0], lastP = photos[photos.length - 1];
  chs.forEach((ch) => {
    const ps = ch.photos, n = ps.length, a = ps[0].date, b = ps[n - 1].date;
    const days = Math.round((day0(b) - day0(a)) / DAY) + 1, m = a.getMonth() + 1, season = seasonOf(m);
    const trip = days >= 3 && days <= 21 && n >= 8;
    const info = chapterInfo(ch);
    if (!ch.first.ch || !(ch.first.ch.title || ch.first.ch.sub || ch.first.ch.burstLine)) {
      let title, sub;
      if (trip) { title = `${days - 1}박 ${days}일`; sub = info.dateText; }
      else if (season !== prevSeason && n >= 4) { title = season; sub = days === 1 ? info.dateText : `${m}월`; }
      else if (m !== prevMonth) { title = `${m}월`; sub = days === 1 ? `${a.getDate()}일 ${WD[a.getDay()]}` : info.dateText; }
      else { title = `${m}월 ${a.getDate()}일`; sub = days === 1 ? WD[a.getDay()] : `${b.getMonth() + 1}월 ${b.getDate()}일까지`; }
      ch.first.ch = { title, sub, burstLine: '', auto: true };
    }
    prevSeason = season; prevMonth = m;
    const want = Math.max(1, Math.round(n / 4));
    const seenDay = new Set();
    for (let k = 0; k < want; k++) {
      const p = ps[Math.min(n - 1, Math.floor(((k + 0.5) * n) / want))];
      if ((p.caption || '').trim() || p.capOff) continue;
      let line = null;
      if (p === firstP) line = '올해의 / *첫 장*.';
      else if (p === lastP && photos.length > 6) line = '올해의 / *마지막 장*.';
      else if (trip && !seenDay.has(day0(p.date))) {
        const dn = Math.round((day0(p.date) - day0(a)) / DAY) + 1;
        line = dn === 1 ? '*첫째 날*. / 일단 찍었다.' : dn === days ? '*마지막 날*. / 벌써.' : `*${dn}일째*. / ${['사진이 늘어난다.', '아직 한창.', '집 생각은 안 난다.', '시간이 빨리 간다.'][(dn - 2) % 4]}`;
      }
      seenDay.add(day0(p.date));
      if (!line) {
        // 촬영 시각이 확실한 사진만 시각·요일 문구를 쓰고, 한 번 쓴 문구는 되도록 다시 쓰지 않는다
        const kinds = p.exif ? [timeLines(p.date), weekLines(p.date), monthLines(p.date)] : [monthLines(p.date)];
        const c = least(kinds[turn++ % kinds.length]);
        line = count(c) === 0 && turn % 3 !== 0 ? c : least(GENERIC);
      }
      mark(line);
      p.caption = line; p.capAuto = true;
    }
  });
}
