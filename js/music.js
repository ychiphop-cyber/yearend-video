// 기본 음악: 전래 선율 'Auld Lang Syne'을 이 브라우저 안에서 직접 합성한다(음원 파일 없음).
// 필요한 길이만큼 절을 반복하고, 마지막 음이 끝 장면의 첫 박에 떨어지도록 만든다.
const BPM = 120, SPB = 60 / BPM, T0 = 0.6;
const M = { C4: 60, D4: 62, F4: 65, G4: 67, A4: 69, C5: 72, D5: 74, F5: 77 };
// [음, 길이(박)] 한 절 = 8마디에서 마지막 1박(다음 절의 못갖춘마디)을 뺀 31박
const HEAD_V = [['F4', 1.5], ['F4', 0.5], ['F4', 1], ['A4', 1], ['G4', 1.5], ['F4', 0.5], ['G4', 1], ['A4', 1], ['F4', 1.5], ['F4', 0.5], ['A4', 1], ['C5', 1], ['D5', 3], ['D5', 1]];
const HEAD_C = [['C5', 1.5], ['A4', 0.5], ['A4', 1], ['F4', 1], ['G4', 1.5], ['F4', 0.5], ['G4', 1], ['D5', 1], ['C5', 1.5], ['A4', 0.5], ['A4', 1], ['C5', 1], ['D5', 3], ['F5', 1]];
const TAIL = [['C5', 1.5], ['A4', 0.5], ['A4', 1], ['F4', 1], ['G4', 1.5], ['F4', 0.5], ['G4', 1], ['A4', 1], ['F4', 1.5], ['D4', 0.5], ['D4', 1], ['C4', 1], ['F4', 3]];
// 마디별 화음: [베이스, 화음 구성음...]
const F = [41, 53, 57, 60], C7 = [36, 52, 55, 58], Bb = [34, 53, 58, 62];
const BARS = [F, C7, F, Bb, F, C7, Bb, F];
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

const cache = new Map();
export function sectionsFor(beats) { return Math.max(2, Math.min(12, Math.ceil((beats + 4) / 32))); }
export function defaultMusic(K) {
  if (!cache.has(K)) cache.set(K, render(K));
  return cache.get(K);
}

async function render(K) {
  const sr = 44100, endBeat = 32 * K - 3, endT = T0 + endBeat * SPB, dur = endT + 5.5, N = Math.ceil(dur * sr);
  const ton = new Float32Array(N), drm = new Float32Array(N); // 음정 악기 / 타악기
  const bt = (b) => T0 + b * SPB, TAU = Math.PI * 2;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  // [배음 비율, 크기, 감쇠 빠르기] 높은 배음일수록 빨리 사라져 오르골·건반 같은 소리가 된다
  const PART = { box: [[1, 1, 1], [2, 0.32, 0.55], [3.01, 0.1, 0.4], [5.4, 0.04, 0.22]], keys: [[1, 1, 1], [2, 0.2, 0.55]], sub: [[1, 1, 1], [2, 0.12, 0.7]] };
  function tone(t, m, len, vol, kind = 'box') {
    const i0 = Math.floor(t * sr), n = Math.min(N - i0, Math.floor(len * sr)), att = Math.floor(0.006 * sr);
    if (n <= 0) return;
    for (const [mul, a, dk] of PART[kind]) {
      // sin(w·i)를 점화식으로 계산한다(Math.sin보다 훨씬 빠름)
      const w = (TAU * hz(m) * mul) / sr, k = Math.exp(Math.log(0.0015) / (n * dk)), c = 2 * Math.cos(w);
      let env = vol * a, y = 0, y1 = -Math.sin(w);
      for (let i = 0; i < n; i++) { ton[i0 + i] += y * env * (i < att ? i / att : 1); const y2 = c * y - y1; y1 = y; y = y2; env *= k; }
    }
  }
  function pad(t, len, notes, vol) {
    const i0 = Math.floor(t * sr), n = Math.min(N - i0, Math.floor((len + 0.3) * sr)), a = Math.floor(0.3 * sr), r = Math.floor(0.45 * sr);
    for (const m of notes) {
      const w = (TAU * hz(m)) / sr;
      let ph = 0;
      for (let i = 0; i < n; i++) {
        const e = Math.min(1, i / a, (n - i) / r);
        ton[i0 + i] += (Math.sin(ph) + Math.sin(3 * ph) / 9) * vol * e; ph += w;
      }
    }
  }
  function shake(t, vol, len) {
    const i0 = Math.floor(t * sr), n = Math.min(N - i0, Math.floor(len * sr)), k = Math.exp(Math.log(0.002) / n);
    let env = vol, prev = 0;
    for (let i = 0; i < n; i++) { const x = rnd(); drm[i0 + i] += (x - prev) * env; prev = x; env *= k; }
  }
  function rim(t, vol) {
    const i0 = Math.floor(t * sr), n = Math.min(N - i0, Math.floor(0.05 * sr)), k = Math.exp(Math.log(0.002) / n), w = (TAU * 1700) / sr;
    let env = vol;
    for (let i = 0; i < n; i++) { drm[i0 + i] += Math.sin(w * i) * (0.6 + 0.4 * rnd()) * env; env *= k; }
  }
  function kick(t, vol) {
    const i0 = Math.floor(t * sr), n = Math.min(N - i0, Math.floor(0.24 * sr)), k = Math.exp(Math.log(0.002) / n), sw = 0.11 * sr;
    let env = vol, ph = 0;
    for (let i = 0; i < n; i++) { const f = 42 + 73 * Math.exp((-4 * i) / sw); drm[i0 + i] += Math.sin(ph) * env; ph += (TAU * f) / sr; env *= k; }
  }
  const pause = () => new Promise((r) => setTimeout(r, 0));

  tone(bt(0), M.C4, 1.2, 0.3); // 못갖춘마디
  for (let s = 0; s < K; s++) {
    const last = s === K - 1, chorus = s % 2 === 1, b0 = 1 + 32 * s;
    const lv = s === 0 ? 0 : last && K >= 3 ? 3 : s === 1 && K > 2 ? 1 : 2; // 절이 갈수록 악기가 늘어난다
    const mel = [...(chorus ? HEAD_C : HEAD_V), ...TAIL];
    let b = b0;
    mel.forEach(([n, d], i) => {
      const fin = last && i === mel.length - 1;
      tone(bt(b), M[n], fin ? 4.5 : Math.max(0.9, d * SPB * 1.7), 0.3);
      if (lv >= 3) tone(bt(b), M[n] + 12, fin ? 4 : 0.7, 0.08);
      b += d;
    });
    if (!last) tone(bt(b0 + 31), s % 2 === 0 ? M.D5 : M.C4, 1.2, 0.3); // 다음 절로 넘어가는 1박
    for (let bar = 0; bar < 8; bar++) {
      if (last && bar === 7) break; // 마지막 마디는 끝 화음이 맡는다
      for (let q = 0; q < 4; q++) {
        const ch = bar === 6 && q === 3 ? C7 : BARS[bar], t = bt(b0 + bar * 4 + q), [root, c1, c2, c3] = ch;
        if (lv === 0) tone(t, [c1, c3, c2, c3][q], 1.1, 0.07, 'keys');
        else { tone(t, [c1, c2, c3, c2][q], 0.8, 0.075, 'keys'); tone(t + SPB / 2, [c3, c3, c1 + 12, c3][q], 0.7, 0.05, 'keys'); }
        if (lv >= 1 && (q === 0 || q === 2)) tone(t, q === 0 ? root : root + 7, 0.75, 0.24, 'sub');
        if (lv >= 1) { shake(t, 0.03, 0.05); shake(t + SPB / 2, 0.05, 0.06); }
        if (lv >= 2 && (q === 0 || q === 2)) kick(t, 0.34);
        if (lv >= 2 && (q === 1 || q === 3)) rim(t, 0.07);
      }
      if (lv >= 2) pad(bt(b0 + bar * 4), bar === 6 ? 3 * SPB : 4 * SPB, BARS[bar].slice(1), lv >= 3 ? 0.03 : 0.022);
    }
    await pause(); // 화면이 멈추지 않게 절마다 숨을 돌린다
  }
  [29, 36, 48, 53, 57, 60, 65, 69, 72, 77].forEach((m, i) => tone(endT + i * 0.028, m, 4.6, m < 50 ? 0.22 : 0.13, m < 50 ? 'sub' : 'box'));
  if (K >= 3) kick(endT, 0.34);
  pad(endT, 3.6, [53, 57, 60], 0.03);
  await pause();

  // 가벼운 잔향(콤 필터 4개 + 올패스 2개), 좌우 길이를 조금 달리해 공간감을 준다
  function reverb(off) {
    const out = new Float32Array(N);
    for (const d0 of [1557, 1617, 1491, 1422]) {
      const d = d0 + off, buf = new Float32Array(d);
      let idx = 0, lp = 0;
      for (let i = 0; i < N; i++) { const y = buf[idx]; lp = y * 0.65 + lp * 0.35; buf[idx] = ton[i] + lp * 0.8; if (++idx === d) idx = 0; out[i] += y * 0.25; }
    }
    for (const d0 of [225, 556]) {
      const d = d0 + off, buf = new Float32Array(d);
      let idx = 0;
      for (let i = 0; i < N; i++) { const bo = buf[idx], x = out[i]; buf[idx] = x + bo * 0.5; out[i] = bo - x * 0.5; if (++idx === d) idx = 0; }
    }
    return out;
  }
  const wetL = reverb(0); await pause();
  const wetR = reverb(23); await pause();
  let buf;
  try { buf = new AudioBuffer({ length: N, numberOfChannels: 2, sampleRate: sr }); }
  catch (e) { buf = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(2, N, sr).createBuffer(2, N, sr); }
  const L = buf.getChannelData(0), R = buf.getChannelData(1);
  let peak = 0;
  for (let i = 0; i < N; i++) {
    L[i] = ton[i] + drm[i] + wetL[i] * 0.3; R[i] = ton[i] + drm[i] + wetR[i] * 0.3;
    const a = Math.max(Math.abs(L[i]), Math.abs(R[i])); if (a > peak) peak = a;
  }
  // 봉우리를 부드럽게 눌러 전체 소리를 키운다
  const inv = peak > 0 ? 1 / peak : 1, drive = 1.9, norm = 0.89 / Math.tanh(drive), fadeN = Math.floor(sr * 1.2);
  for (let i = 0; i < N; i++) {
    const g = norm * (i > N - fadeN ? (N - i) / fadeN : 1);
    L[i] = Math.tanh(L[i] * inv * drive) * g; R[i] = Math.tanh(R[i] * inv * drive) * g;
  }
  const beats = [];
  for (let i = 0; bt(i) < dur - 0.05; i++) beats.push(+bt(i).toFixed(4));
  return { name: '기본 음악', builtin: true, audioBuffer: buf, bd: { dur, beats, barOffset: 1, endBeat, percIn: bt(33), bpm: BPM } };
}
