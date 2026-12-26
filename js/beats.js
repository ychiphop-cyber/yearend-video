// 브라우저에서 음악의 박 위치를 찾는다 (온셋 → 템포 추정 → 동적계획법 박 추적).
import { PRESETS } from './presets.js';

function fftTables(N) {
  const rev = new Uint32Array(N), cos = new Float32Array(N / 2), sin = new Float32Array(N / 2);
  const bits = Math.log2(N);
  for (let i = 0; i < N; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); rev[i] = r; }
  for (let i = 0; i < N / 2; i++) { cos[i] = Math.cos((2 * Math.PI * i) / N); sin[i] = Math.sin((2 * Math.PI * i) / N); }
  return { rev, cos, sin };
}
function fft(re, im, tb) {
  const N = re.length;
  for (let i = 0; i < N; i++) { const j = tb.rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let size = 2; size <= N; size <<= 1) {
    const half = size >> 1, step = N / size;
    for (let i = 0; i < N; i += size) {
      for (let j = 0, k = 0; j < half; j++, k += step) {
        const c = tb.cos[k], s = -tb.sin[k];
        const xr = re[i + j + half] * c - im[i + j + half] * s, xi = re[i + j + half] * s + im[i + j + half] * c;
        re[i + j + half] = re[i + j] - xr; im[i + j + half] = im[i + j] - xi;
        re[i + j] += xr; im[i + j] += xi;
      }
    }
  }
}

export async function decodeAudio(arrayBuffer) {
  const AC = window.AudioContext || window.webkitAudioContext;
  const ac = new AC({ sampleRate: 44100 });
  const buf = await ac.decodeAudioData(arrayBuffer.slice(0));
  ac.close && ac.close();
  return buf;
}

export async function analyzeBeats(audioBuffer, opts = {}) {
  const dur = audioBuffer.duration;
  const preset = PRESETS.find((p) => Math.abs(p.dur - dur) < 0.6);
  if (preset) return { ...preset, dur, bpm: 123, preset: preset.name };

  const sr = 22050;
  const off = new OfflineAudioContext(1, Math.ceil(dur * sr), sr);
  const src = off.createBufferSource(); src.buffer = audioBuffer; src.connect(off.destination); src.start();
  const x = (await off.startRendering()).getChannelData(0);

  const N = 1024, Hop = 256, fps = sr / Hop, nb = N / 2 + 1;
  const tb = fftTables(N), win = new Float32Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1));
  const nfr = Math.max(2, 1 + Math.floor((x.length - N) / Hop));
  const flux = new Float32Array(nfr), rms = new Float32Array(nfr);
  const re = new Float32Array(N), im = new Float32Array(N);
  let prev = new Float32Array(nb), cur = new Float32Array(nb);
  for (let f = 0; f < nfr; f++) {
    let e = 0;
    for (let i = 0; i < N; i++) { const v = x[f * Hop + i] || 0; re[i] = v * win[i]; im[i] = 0; e += v * v; }
    rms[f] = Math.sqrt(e / N);
    fft(re, im, tb);
    let s = 0;
    for (let k = 0; k < nb; k++) { const L = Math.log1p(100 * Math.hypot(re[k], im[k])); cur[k] = L; if (f > 0 && L > prev[k]) s += L - prev[k]; }
    flux[f] = s;
    const t = prev; prev = cur; cur = t;
    if (f % 2000 === 0) await new Promise((r) => setTimeout(r));
  }
  // 국소 평균을 빼고 표준화
  const kw = Math.round(fps * 0.5) | 1, half = kw >> 1;
  const on = new Float32Array(nfr);
  let acc = 0; const pre = new Float64Array(nfr + 1);
  for (let i = 0; i < nfr; i++) { acc += flux[i]; pre[i + 1] = acc; }
  let sq = 0;
  for (let i = 0; i < nfr; i++) {
    const a = Math.max(0, i - half), b = Math.min(nfr, i + half + 1);
    const v = Math.max(0, flux[i] - (pre[b] - pre[a]) / (b - a));
    on[i] = v; sq += v * v;
  }
  const sd = Math.sqrt(sq / nfr) || 1;
  for (let i = 0; i < nfr; i++) on[i] /= sd;
  // 평활
  const hk = [0.0, 0.0381, 0.1464, 0.3087, 0.5, 0.3087, 0.1464, 0.0381, 0.0].map((v, i, a) => v);
  const hs = hk.reduce((a, b) => a + b, 0);
  const osm = new Float32Array(nfr);
  for (let i = 0; i < nfr; i++) { let s = 0; for (let j = -4; j <= 4; j++) s += (on[i + j] || 0) * hk[j + 4]; osm[i] = s / hs; }

  // 템포: 자기상관 + 120bpm 근처 선호
  let mean = 0; for (let i = 0; i < nfr; i++) mean += osm[i]; mean /= nfr;
  const maxLag = Math.ceil((60 / 60) * fps * 3) + 2;
  const acf = new Float64Array(maxLag + 1);
  for (let lag = 0; lag <= maxLag; lag++) { let s = 0; for (let i = 0; i + lag < nfr; i++) s += (osm[i] - mean) * (osm[i + lag] - mean); acf[lag] = s; }
  let best = 120, bs = -Infinity;
  for (let bpm = 62; bpm <= 185; bpm += 0.5) {
    const lag = (60 / bpm) * fps;
    const g = (m) => acf[Math.min(maxLag, Math.round(lag * m))];
    const sc = (g(1) + 0.5 * g(2) + 0.33 * g(3)) * Math.exp(-0.5 * Math.pow(Math.log2(bpm / 118) / 0.7, 2));
    if (sc > bs) { bs = sc; best = bpm; }
  }
  // 박 추적
  const period = (60 / best) * fps, tight = opts.tight ?? 200;
  const lo = Math.round(period / 2), hi = Math.round(period * 2);
  const score = Float64Array.from(osm), back = new Int32Array(nfr).fill(-1);
  const cost = [];
  for (let o = -hi; o <= -lo; o++) cost.push(-tight * Math.pow(Math.log(-o / period), 2));
  for (let i = hi; i < nfr; i++) {
    let bj = -1, bv = -Infinity;
    for (let c = 0, o = -hi; o <= -lo; o++, c++) { const v = score[i + o] + cost[c]; if (v > bv) { bv = v; bj = i + o; } }
    score[i] = osm[i] + bv; back[i] = bj;
  }
  let i = nfr - 1, bv = -Infinity;
  for (let j = Math.max(0, nfr - Math.round(period * 2)); j < nfr; j++) if (score[j] > bv) { bv = score[j]; i = j; }
  const idx = [i];
  while (back[i] >= 0) { i = back[i]; idx.push(i); }
  idx.reverse();
  const beats = idx.map((k) => Math.round((((k + 1) * Hop) / sr) * 1000) / 1000);
  // 마디 첫 박: 4박 중 온셋이 가장 센 위상
  let barOffset = 0, bm = -Infinity;
  for (let p = 0; p < 4; p++) { let s = 0, n = 0; for (let k = p; k < idx.length; k += 4) { s += on[idx[k]]; n++; } if (n && s / n > bm) { bm = s / n; barOffset = p; } }
  // 음악이 실제로 끝나는 지점
  const sorted = Float32Array.from(rms).sort(), ref = sorted[Math.floor(nfr * 0.95)] || 1;
  let endF = nfr - 1; while (endF > 0 && rms[endF] < ref * 0.06) endF--;
  const musicEnd = ((endF + 1) * Hop) / sr;
  let endBeat = barOffset;
  for (let k = barOffset; k < beats.length; k += 4) if (beats[k] <= musicEnd - 0.8) endBeat = k;
  return { dur, beats, barOffset, endBeat, percIn: beats[Math.min(beats.length - 1, barOffset + 8)], bpm: best };
}

// 음악 없이 만들 때 쓰는 120bpm 격자
export function synthBeats(nBeats) {
  const beats = [];
  for (let i = 0; i <= nBeats + 16; i++) beats.push(Math.round((0.6 + i * 0.5) * 1000) / 1000);
  return { dur: 0, beats, barOffset: 0, endBeat: nBeats, percIn: 0.6 + 4, bpm: 120, synth: true };
}
