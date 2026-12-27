// 타이포 모션 엔진: 박자 격자 위에 장면을 올리고, 시각 t의 한 프레임을 캔버스에 그린다 (결정적 렌더).
export const W = 1920, H = 1080;
const FONT = 'Pretendard';
const SCRIPT_FONT = '"Snell Roundhand", "Savoye LET", "Apple Chancery", "Segoe Script", cursive';
const SERIF = '"AppleMyungjo", "Nanum Myeongjo", "Noto Serif KR", "Batang", serif';
const fontOf = (f) => (f === 'serif' ? SERIF : f || FONT);

export const ease = {
  outExpo: (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x)),
  outCubic: (x) => 1 - Math.pow(1 - x, 3),
  outBack: (x) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); },
  inOut: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
};
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const rnd = (seed) => { const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// ---------- 텍스트 ----------
const parseCache = new Map();
function parse(text) {
  let r = parseCache.get(text);
  if (r) return r;
  const chars = [], acc = [];
  let on = false;
  for (const ch of text) { if (ch === '*') { on = !on; continue; } chars.push(ch); acc.push(on); }
  r = { chars, acc };
  parseCache.set(text, r);
  return r;
}
const measCache = new Map();
function measure(ctx, text, weight, track, font) {
  const key = text + '|' + weight + '|' + track + (font ? '|' + font : '');
  let m = measCache.get(key);
  if (m) return m;
  const { chars } = parse(text);
  ctx.save();
  ctx.font = `${weight} 100px ${fontOf(font)}`;
  const xs = []; let x = 0;
  for (const ch of chars) { xs.push(x); x += ctx.measureText(ch).width + track * 100; }
  ctx.restore();
  m = { w: Math.max(0, x - track * 100), xs };
  measCache.set(key, m);
  return m;
}
function fitSize(ctx, text, weight, maxW, maxSize, track = -0.025, font) {
  const m = measure(ctx, text, weight, track, font);
  return Math.min(maxSize, (maxW / m.w) * 100);
}
// y는 베이스라인. o.t = 등장 후 경과 시간(초). 음수면 그리지 않음.
function drawText(ctx, text, x, y, size, o = {}) {
  const t = o.t ?? 99;
  if (t < 0) return 0;
  const weight = o.weight ?? 900, track = o.track ?? -0.025, anim = o.anim ?? 'rise';
  const { chars, acc } = parse(text);
  const m = measure(ctx, text, weight, track, o.font);
  const k = size / 100, tw = m.w * k;
  const x0 = o.align === 'center' ? x - tw / 2 : o.align === 'right' ? x - tw : x;
  let alpha = o.alpha ?? 1;
  ctx.save();
  ctx.font = `${weight} ${size}px ${fontOf(o.font)}`;
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  if (anim === 'pop') {
    const sc = 0.5 + 0.5 * ease.outBack(clamp01(t / 0.34));
    const cx = x0 + tw / 2, cy = y - size * 0.36;
    ctx.translate(cx, cy); ctx.scale(sc, sc); ctx.translate(-cx, -cy);
    alpha *= clamp01(t / 0.06);
  } else if (anim === 'drop') {
    ctx.translate(0, -(1 - ease.outBack(clamp01(t / 0.36))) * size * 0.9);
    alpha *= clamp01(t / 0.06);
  } else if (anim === 'punch' || anim === 'slam') {
    const from = anim === 'slam' ? 2.6 : 1.18, d = anim === 'slam' ? 0.34 : 0.22;
    const sc = from + (1 - from) * ease.outExpo(clamp01(t / d));
    const cx = x0 + tw / 2, cy = y - size * 0.36;
    ctx.translate(cx, cy); ctx.scale(sc, sc); ctx.translate(-cx, -cy);
    alpha *= clamp01(t / 0.05);
  } else if (anim === 'fade') {
    alpha *= clamp01(t / 0.4);
  } else if (anim === 'rise') {
    ctx.beginPath(); ctx.rect(x0 - size, y - size * 1.0, tw + 2 * size, size * 1.3); ctx.clip();
  }
  const stagger = Math.min(0.03, 0.26 / Math.max(1, chars.length)), dur = o.dur ?? 0.5;
  for (let i = 0; i < chars.length; i++) {
    let dy = 0, a = alpha;
    if (anim === 'rise') {
      const p = ease.outExpo(clamp01((t - i * stagger) / dur));
      dy = (1 - p) * size * 1.05; a = alpha * clamp01(p * 5);
    }
    if (anim === 'type' && t < i * (o.typeStep ?? 0.045)) continue;
    if (a <= 0.003) continue;
    ctx.globalAlpha = a;
    ctx.fillStyle = acc[i] ? (o.accent ?? o.color) : o.color;
    ctx.fillText(chars[i], x0 + m.xs[i] * k, y + dy);
  }
  ctx.restore();
  return tw;
}

// ---------- 사진 ----------
function drawCover(ctx, img, x, y, w, h, zoom = 1, fx = 0.5, fy = 0.4) {
  const ir = img.width / img.height, r = w / h;
  let sw, sh;
  if (ir > r) { sh = img.height; sw = sh * r; } else { sw = img.width; sh = sw / r; }
  sw /= zoom; sh /= zoom;
  ctx.drawImage(img, (img.width - sw) * fx, (img.height - sh) * fy, sw, sh, x, y, w, h);
}
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function cardBox(img, maxW, maxH) {
  const a = img.width / img.height;
  let w = maxW, h = w / a;
  if (h > maxH) { h = maxH; w = h * a; }
  return [w, h];
}
function drawCard(ctx, img, cx, cy, w, h, o = {}) {
  const sc = o.scale ?? 1, a = o.alpha ?? 1;
  if (a <= 0.003) return;
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(o.rot ?? 0); ctx.scale(sc, sc);
  ctx.globalAlpha = a;
  ctx.shadowColor = `rgba(0,0,0,${o.shadow ?? 0.3})`; ctx.shadowBlur = 70; ctx.shadowOffsetY = 26;
  ctx.fillStyle = '#000'; rr(ctx, -w / 2, -h / 2, w, h, o.radius ?? 26); ctx.fill();
  ctx.shadowColor = 'transparent';
  rr(ctx, -w / 2, -h / 2, w, h, o.radius ?? 26); ctx.clip();
  drawCover(ctx, img, -w / 2, -h / 2, w, h, o.zoom ?? 1, o.fx ?? 0.5, o.fy ?? 0.4);
  ctx.restore();
}
// 카드 등장: 살짝 아래에서 튀어 오르며 커짐
function cardIn(t, d = 0.5) {
  if (t < 0) return { scale: 1, alpha: 0, dy: 0 };
  const p = clamp01(t / d);
  return { scale: 0.86 + 0.14 * ease.outBack(p), alpha: clamp01(t / 0.08), dy: (1 - ease.outExpo(p)) * 50 };
}

// ---------- 타임라인 ----------
export function buildTimeline(script, bd) {
  const beats = bd.beats, n = beats.length;
  const beatAt = (i) => {
    if (i <= 0) return beats[0] + i * (beats[1] - beats[0]);
    if (i >= n - 1) return beats[n - 1] + (i - (n - 1)) * (beats[n - 1] - beats[n - 2]);
    const k = Math.floor(i);
    return beats[k] + (i - k) * (beats[k + 1] - beats[k]);
  };
  let cur = bd.barOffset;
  const scenes = [];
  const first = beatAt(cur);
  scenes.push({ type: 'pre', th: script.scenes[0].th, start: 0, end: first, dur: first, bt: (b) => b * 0.5, soft: true, idx: 0 });
  script.scenes.forEach((src, i) => {
    const s = { ...src };
    const c0 = cur;
    s.start = beatAt(c0);
    s.end = s.type === 'end' ? (script.dur ?? bd.dur) : beatAt(c0 + s.beats);
    s.dur = s.end - s.start;
    s.bt = (b) => beatAt(c0 + b) - s.start;
    s.soft = s.start < bd.percIn - 0.01;
    s.idx = i + 1; s.beat0 = c0;
    cur += s.beats ?? 0;
    scenes.push(s);
  });
  return { scenes, totalBeats: cur - bd.barOffset, dur: script.dur ?? bd.dur };
}

// ---------- 엔진 ----------
export class Engine {
  constructor(script, beatsData, images = {}) {
    this.script = script;
    this.tl = buildTimeline(script, beatsData);
    this.scenes = this.tl.scenes;
    this.dur = this.tl.dur;
    this.img = images;
  }
  // 사진은 그대로, 영상 클립은 장면 안 시간에 맞는 프레임을 돌려준다(끝나면 되감으며 왕복)
  im(id, t = 0) {
    const v = this.img[id];
    if (!v || !v.frames) return v;
    const n = v.frames.length;
    if (n === 1) return v.frames[0];
    if (v.times && v.len > 0) { // 찍힌 시각대로: 끝까지 가면 거꾸로 돌아온다
      let x = Math.max(0, t) % (2 * v.len); if (x > v.len) x = 2 * v.len - x;
      let lo = 0, hi = n - 1;
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (v.times[mid] <= x) lo = mid; else hi = mid - 1; }
      return v.frames[lo];
    }
    const k = Math.max(0, Math.floor(t * v.fps)) % (2 * n - 2);
    return v.frames[k < n ? k : 2 * n - 2 - k];
  }
  static async loadFonts(base = './fonts/Pretendard-') {
    const faces = [['Black', '900'], ['ExtraBold', '800'], ['Bold', '700'], ['Medium', '500'], ['Light', '300']];
    await Promise.all(faces.map(async ([n, w]) => {
      const f = new FontFace(FONT, `url(${base}${n}.woff2)`, { weight: w });
      await f.load(); document.fonts.add(f);
    }));
  }
  sceneAt(t) {
    const sc = this.scenes;
    let lo = 0, hi = sc.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (sc[mid].start <= t) lo = mid; else hi = mid - 1; }
    return lo;
  }
  render(ctx, t) {
    t = Math.max(0, Math.min(this.dur - 0.001, t));
    const i = this.sceneAt(t), s = this.scenes[i], lt = t - s.start;
    ctx.save();
    ctx.setTransform(ctx.canvas.width / W, 0, 0, ctx.canvas.height / H, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    const tr = s.in, td = s.inDur ?? 0.3;
    if (tr && lt < td && i > 0) {
      const p = ease.outExpo(lt / td);
      if (tr === 'flash') {
        this.drawScene(ctx, s, lt);
        ctx.globalAlpha = (1 - p) * 0.85; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
      } else if (tr === 'zoom') {
        const prev = this.scenes[i - 1];
        this.drawScene(ctx, prev, prev.dur - 0.002);
        ctx.save(); ctx.globalAlpha = clamp01(lt / 0.06);
        const z = 1 + 0.3 * (1 - p);
        ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.translate(-W / 2, -H / 2);
        this.drawScene(ctx, s, lt); ctx.restore();
      } else {
        const prev = this.scenes[i - 1];
        const dir = tr === 'pushR' ? -1 : 1;
        if (tr === 'wipe') {
          this.drawScene(ctx, prev, prev.dur - 0.002);
          ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W * p, H); ctx.clip();
          this.drawScene(ctx, s, lt); ctx.restore();
        } else { // push / pushR
          ctx.save(); ctx.translate(-dir * W * p, 0); this.drawScene(ctx, prev, prev.dur - 0.002); ctx.restore();
          ctx.save(); ctx.translate(dir * W * (1 - p), 0); this.drawScene(ctx, s, lt); ctx.restore();
        }
      }
    } else {
      this.drawScene(ctx, s, lt);
    }
    ctx.restore();
  }
  // 반 마디(2박)마다 살짝 튕기는 값 0..1
  pulse(s, lt, every = 2) {
    if (s.soft) return 0;
    const per = s.dur / s.beats;
    const b = Math.floor(lt / per / every) * every;
    return Math.exp(-7 * Math.max(0, lt - s.bt(b)));
  }
  drawScene(ctx, s, lt) {
    const th = s.th;
    ctx.save();
    ctx.fillStyle = th.bg; ctx.fillRect(0, 0, W, H);
    const fn = this['scene_' + s.type];
    if (fn) fn.call(this, ctx, s, lt, th);
    if (s.label && s.type !== 'pre') this.drawLabel(ctx, s, lt, th);
    ctx.restore();
  }
  drawLabel(ctx, s, lt, th) {
    const col = (s.type === 'photo' && s.layout === 'full') || s._lw ? '#fff' : s._lfg ?? th.fg;
    ctx.save();
    ctx.globalAlpha = 0.6;
    ctx.font = `700 26px ${FONT}`; ctx.fillStyle = col; ctx.textBaseline = 'alphabetic';
    if ('letterSpacing' in ctx) ctx.letterSpacing = '5px';
    ctx.textAlign = 'left'; ctx.fillText(s.label, 72, 84);
    ctx.textAlign = 'right'; ctx.fillText(this.script.title ?? '', W - 72, 84);
    ctx.restore();
  }
  drawGhost(ctx, s, lt, th) {
    if (!s.ghost) return;
    ctx.save();
    ctx.font = `700 430px ${SCRIPT_FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.globalAlpha = (s.ghostAlpha ?? 0.1) * clamp01(lt / 0.5);
    ctx.fillStyle = th.ac;
    ctx.translate(W / 2 - 50 * (lt / s.dur), H / 2 + (s.ghostY ?? 0)); ctx.rotate(-0.07);
    const k = Math.min(1, 1780 / ctx.measureText(s.ghost).width); ctx.scale(k, k);
    ctx.fillText(s.ghost, 0, 0);
    ctx.restore();
  }
  // 줄 묶음을 세로로 쌓아 그림. lines: [beat, text, {s, dim, w}]
  drawLines(ctx, s, lt, lines, o) {
    const { x, cy, maxW, maxSize, align = 'left', color, accent, anim } = o;
    const fnt = (lo) => lo.font ?? o.font;
    const szs = lines.map(([, text, lo = {}]) => fitSize(ctx, text, lo.w ?? o.weight ?? 900, maxW, maxSize * (lo.s ?? 1), -0.025, fnt(lo)));
    let base = Math.min(...lines.map(([, , lo = {}], i) => szs[i] / (lo.s ?? 1)));
    const sizes = lines.map(([, , lo = {}]) => base * (lo.s ?? 1));
    const lh = 1.16, total = sizes.reduce((a, b) => a + b * lh, 0);
    let y = o.bottom != null ? o.bottom - total : o.top != null ? o.top : cy - total / 2;
    lines.forEach(([b, text, lo = {}], i) => {
      const size = sizes[i];
      y += size * lh;
      drawText(ctx, text, x, y - size * 0.22, size, {
        t: lt - s.bt(b), align, color: lo.c ?? color, accent, weight: lo.w ?? o.weight ?? 900, font: fnt(lo),
        alpha: lo.dim ? 0.55 : 1, anim: lo.anim ?? anim ?? (s.soft ? 'rise' : 'rise'),
      });
    });
  }

  // ----- 장면 종류 -----
  scene_pre(ctx, s, lt, th) {
    ctx.save();
    ctx.globalAlpha = 0.5 * clamp01(lt / 0.6);
    ctx.fillStyle = th.fg; ctx.fillRect(W / 2 - 3, H / 2 - 60, 6, 120 * clamp01(lt / s.dur));
    ctx.restore();
  }
  scene_type(ctx, s, lt, th) {
    const items = s.items;
    this.drawGhost(ctx, s, lt, th);
    if (s.mode === 'stack') {
      this.drawLines(ctx, s, lt, items, { x: W / 2, cy: H / 2, maxW: 1560, maxSize: s.maxSize ?? 190, align: 'center', color: th.fg, accent: th.ac, anim: s.anim });
      return;
    }
    // swap: 박마다 한 덩어리씩 교체
    let k = -1;
    for (let i = 0; i < items.length; i++) if (lt >= s.bt(items[i][0]) - 1e-6) k = i;
    if (k < 0) return;
    const [b, text, lo = {}] = items[k];
    let bg = th.bg, fg = th.fg;
    if (s.flip && k % 2 === 1) { bg = th.fg; fg = th.bg; ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H); }
    const size = fitSize(ctx, text, 900, 1600, (s.maxSize ?? 330) * (lo.s ?? 1));
    drawText(ctx, text, W / 2, H / 2 + size * 0.36, size, {
      t: lt - s.bt(b), align: 'center', color: fg, accent: th.ac, anim: lo.anim ?? s.anim ?? (s.soft ? 'rise' : 'punch'),
    });
  }
  scene_title(ctx, s, lt, th) {
    if (s.panels) {
      const n = s.panels.length, pw = W / n;
      s.panels.forEach((c, i) => {
        const p = ease.outExpo(clamp01((lt - s.bt(i * 0.5)) / 0.4));
        ctx.fillStyle = c; ctx.fillRect(i * pw, 0, pw + 1, H * p);
      });
    }
    this.drawGhost(ctx, s, lt, th);
    const size = fitSize(ctx, s.big, 900, 1640, 440);
    const tb = s.bigAt ?? 0;
    drawText(ctx, s.big, W / 2, H / 2 + size * 0.34, size, { t: lt - s.bt(tb), align: 'center', color: th.fg, accent: th.ac, anim: s.anim ?? 'slam', track: -0.03 });
    if (s.sub) {
      ctx.save();
      if ('letterSpacing' in ctx) ctx.letterSpacing = '10px';
      const t = lt - s.bt(tb + 2);
      if (t >= 0) {
        ctx.globalAlpha = clamp01(t / 0.3);
        ctx.font = `700 58px ${FONT}`; ctx.fillStyle = th.fg; ctx.textAlign = 'center';
        ctx.fillText(s.sub, W / 2, H / 2 + size * 0.34 + 140 + (1 - ease.outExpo(clamp01(t / 0.4))) * 30);
      }
      ctx.restore();
    }
  }
  scene_count(ctx, s, lt, th) {
    const n = s.to - s.from + 1, step = (s.beats - 0.5) / n;
    let k = Math.min(n - 1, Math.max(0, Math.floor(lt / (s.bt(step) || 0.25))));
    const tk = lt - s.bt(k * step), last = k === n - 1;
    drawText(ctx, s.label, W / 2, 250, 96, { t: lt, align: 'center', color: th.fg, accent: th.ac, anim: 'rise' });
    const num = String(s.from + k), size = 640;
    const m = measure(ctx, num, 900, -0.025), nw = m.w * size / 100;
    const uw = last ? measure(ctx, s.unit, 900, -0.025).w * 2.6 : 0;
    const x = W / 2 - (nw + uw) / 2;
    drawText(ctx, num, x, 860, size, { t: tk, color: last ? th.ac : th.fg, anim: 'punch' });
    if (last) drawText(ctx, s.unit, x + nw + 24, 860, 260, { t: tk - 0.08, color: th.fg, anim: 'rise' });
  }
  scene_photo(ctx, s, lt, th) {
    const img = this.im(s.p, lt);
    const pu = this.pulse(s, lt);
    const lay = s.layout;
    const [fx, fy] = s.focus ?? [0.5, 0.4];
    if (lay === 'full') {
      const z = 1.05 + 0.07 * (lt / s.dur) + 0.02 * pu;
      drawCover(ctx, img, 0, 0, W, H, z, fx, fy);
      const g = ctx.createLinearGradient(0, H * 0.3, 0, H);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.78)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(0, 0, W, H);
      if (s.lines) this.drawLines(ctx, s, lt, s.lines, { x: W / 2, bottom: 1000, maxW: 1640, maxSize: s.maxSize ?? 150, align: 'center', color: '#fff', accent: th.acOnPhoto ?? '#FFD23F' });
      return;
    }
    this.drawGhost(ctx, s, lt, th);
    const rot = (s.idx % 2 ? 1 : -1) * 0.022;
    const ci = cardIn(lt);
    const zoom = 1.02 + 0.05 * (lt / s.dur);
    if (lay === 'solo') {
      const [cw, ch] = cardBox(img, 1560, 900);
      drawCard(ctx, img, W / 2, H / 2 + ci.dy, cw, ch, { rot: rot * 0.5, scale: ci.scale * (1 + 0.02 * pu), alpha: ci.alpha, zoom, fx, fy });
      return;
    }
    if (lay === 'top') {
      const [cw, ch] = cardBox(img, 1120, 640);
      drawCard(ctx, img, W / 2, 392 + ci.dy, cw, ch, { rot, scale: ci.scale * (1 + 0.02 * pu), alpha: ci.alpha, zoom, fx, fy });
      if (s.lines) this.drawLines(ctx, s, lt, s.lines, { x: W / 2, bottom: 1040, maxW: 1640, maxSize: s.maxSize ?? 122, align: 'center', color: th.fg, accent: th.ac });
      return;
    }
    if (lay === 'mid') {
      const [cw, ch] = cardBox(img, s.cardW ?? 560, 800);
      drawCard(ctx, img, W / 2, H / 2 + ci.dy, cw, ch, { rot, scale: ci.scale * (1 + 0.02 * pu), alpha: ci.alpha, zoom, fx, fy });
      const side = (W - cw) / 2 - 120;
      const [a, b] = s.lines;
      const size = Math.min(fitSize(ctx, a[1], 900, side, 170), fitSize(ctx, b[1], 900, side, 170));
      drawText(ctx, a[1], W / 2 - cw / 2 - 64, H / 2 + size * 0.36, size, { t: lt - s.bt(a[0]), align: 'right', color: th.fg, accent: th.ac });
      drawText(ctx, b[1], W / 2 + cw / 2 + 64, H / 2 + size * 0.36, size, { t: lt - s.bt(b[0]), align: 'left', color: th.fg, accent: th.ac });
      return;
    }
    // L / R: 카드 한쪽, 글자 반대쪽
    const portrait = img.height > img.width;
    const [cw, ch] = cardBox(img, portrait ? 680 : 900, portrait ? 880 : 800);
    const m = 110;
    const cx = lay === 'L' ? m + cw / 2 : W - m - cw / 2;
    drawCard(ctx, img, cx, H / 2 + ci.dy, cw, ch, { rot, scale: ci.scale * (1 + 0.02 * pu), alpha: ci.alpha, zoom, fx, fy });
    const tx = lay === 'L' ? m + cw + 90 : m;
    const tw = W - cw - 2 * m - 90;
    if (s.lines) this.drawLines(ctx, s, lt, s.lines, { x: lay === 'L' ? tx : tx + tw, cy: H / 2, maxW: tw, maxSize: s.maxSize ?? 170, align: lay === 'L' ? 'left' : 'right', color: th.fg, accent: th.ac });
  }
  scene_burst(ctx, s, lt, th) {
    const per = s.per ?? 1, n = s.ps.length;
    const k = Math.min(n - 1, Math.max(0, Math.floor(lt / s.bt(per))));
    this.drawGhost(ctx, s, lt, th);
    const hasLines = !!s.lines || !!s.finale;
    const cy = hasLines ? 455 : 540, maxH = hasLines ? 700 : 860;
    for (let j = Math.max(0, k - 3); j <= k; j++) {
      const t = lt - s.bt(j * per);
      const img = this.im(s.ps[j], t);
      const seed = s.idx * 13 + j * 7;
      const rot = (rnd(seed) - 0.5) * 0.16, ox = (rnd(seed + 1) - 0.5) * 150, oy = (rnd(seed + 2) - 0.5) * 50;
      const [cw, ch] = cardBox(img, 1040, maxH);
      const p = ease.outExpo(clamp01(t / 0.3));
      const age = k - j;
      drawCard(ctx, img, W / 2 + ox, cy + oy, cw, ch, {
        rot: rot + (1 - p) * 0.08, scale: 1.3 - 0.3 * p, alpha: clamp01(t / 0.05), zoom: 1.03, shadow: 0.3,
        fx: 0.5, fy: 0.4,
      });
      if (age > 0) { // 아래 깔린 카드는 살짝 어둡게
        ctx.save(); ctx.translate(W / 2 + ox, cy + oy); ctx.rotate(rot);
        ctx.globalAlpha = Math.min(0.5, 0.2 * age) * ease.outExpo(clamp01((lt - s.bt((j + 1) * per)) / 0.2));
        ctx.fillStyle = th.bg; rr(ctx, -cw / 2, -ch / 2, cw, ch, 26); ctx.fill(); ctx.restore();
      }
    }
    if (s.lines) this.drawLines(ctx, s, lt, s.lines, { x: W / 2, bottom: 1030, maxW: 1640, maxSize: s.maxSize ?? 120, align: 'center', color: th.fg, accent: th.ac });
    if (s.finale) {
      let f = null;
      for (const it of s.finale) if (lt >= s.bt(it[0]) - 1e-6) f = it;
      if (f) drawText(ctx, f[1], W / 2, 1000, 130, { t: lt - s.bt(f[0]), align: 'center', color: th.fg, accent: th.ac, anim: 'punch' });
    }
  }
  scene_collage(ctx, s, lt, th) {
    const n = s.ps.length;
    this.drawGhost(ctx, s, lt, th);
    const slotW = (W - 200) / n, boxW = slotW - 50, boxH = 650;
    s.ps.forEach((id, i) => {
      const t = lt - s.bt(s.at ? s.at[i] : i);
      const img = this.im(id, t);
      const ci = cardIn(t, 0.45);
      const [cw, ch] = cardBox(img, boxW, boxH);
      const rot = ((i % 2 ? 1 : -1) * 0.035) + (rnd(s.idx + i) - 0.5) * 0.02;
      drawCard(ctx, img, 100 + slotW * (i + 0.5), 440 + (i % 2 ? 24 : -14) + ci.dy, cw, ch, { rot, scale: ci.scale, alpha: ci.alpha, zoom: 1.03 });
    });
    if (s.lines) this.drawLines(ctx, s, lt, s.lines, { x: W / 2, bottom: 1030, maxW: 1640, maxSize: s.maxSize ?? 110, align: 'center', color: th.fg, accent: th.ac });
  }
  // ===== 키네틱 타이포(k): 박마다 화면 전체가 바뀌는 단계(steps)들의 연속 =====
  // step: { at, t | build | flip, p | ps | mask, pos, lay, inv, th, rows, cap, flash, s, max, anim, font }
  blurOf(id) {
    this._blur ??= {};
    let c = this._blur[id];
    if (c) return c;
    c = document.createElement('canvas'); c.width = 160; c.height = 90;
    const g = c.getContext('2d');
    g.filter = 'blur(5px)';
    drawCover(g, this.im(id, 0), -10, -10, 180, 110, 1, 0.5, 0.45);
    return (this._blur[id] = c);
  }
  stepTheme(s, st, th0) {
    let th = st.th ? (s.themes?.[st.th] ?? th0) : th0;
    if (st.inv) th = th.inv ?? { bg: th.fg, fg: th.bg, ac: th.ac };
    return th;
  }
  kLay(st) {
    const img = this.im(st.p, 0);
    const hasText = st.t != null || !!st.build || !!st.flip;
    const lay = st.lay ?? (img.height > img.width * 1.1 ? 'tall' : 'full');
    const pos = st.pos ?? (lay === 'tall' ? (hasText ? 'l' : 'c') : 'c');
    return { lay, pos, hasText, key: st.p + '|' + lay + '|' + (lay === 'tall' ? (pos === 'l' ? 'l' : pos === 'r' ? 'r' : 'c') : '') };
  }
  scene_k(ctx, s, lt, th0) {
    const steps = s.steps;
    let k = 0;
    for (let i = 0; i < steps.length; i++) if (lt >= s.bt(steps[i].at) - 1e-6) k = i;
    const st = steps[k];
    const t = Math.max(0, lt - s.bt(st.at));
    const th = this.stepTheme(s, st, th0);
    s._lfg = th.fg; s._lw = false;
    ctx.fillStyle = th.bg; ctx.fillRect(0, 0, W, H);
    if (lt < s.bt(steps[0].at) - 1e-6) return;
    const anim = st.anim ?? (s.soft ? 'rise' : 'punch');
    let box = { x: W / 2, cy: H / 2, maxW: st.maxW ?? 1640, maxSize: (st.max ?? 300) * (st.s ?? 1), align: 'center', color: th.fg, accent: th.ac };
    if (st.rows) this.kRows(ctx, st, lt, th);
    if (st.ps) box = this.kCells(ctx, s, st, lt, th, box);
    else if (st.mask) this.kMask(ctx, s, st, t, th);
    else if (st.p) box = this.kPhoto(ctx, s, steps, k, lt, th, box);
    if (st.build) this.kBuild(ctx, s, st, lt, box, anim);
    if (st.flip) this.kFlip(ctx, s, st, lt, box);
    if (st.t != null) {
      const lines = typeof st.t === 'string' ? [[st.at, st.t, {}]] : st.t.map(([b, tx, lo]) => [st.at + b, tx, lo ?? {}]);
      this.drawLines(ctx, s, lt, lines, { ...box, anim, font: st.font, weight: st.w });
    }
    if (st.cap) this.kCap(ctx, st.cap, t, box.color, st.capY);
    if (s.ov) this.kOver(ctx, s, lt, th);
    if (st.flash) { ctx.save(); ctx.globalAlpha = (1 - ease.outExpo(clamp01(t / 0.3))) * 0.85; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  }
  // 사진 한 장: 가로 사진은 화면 가득, 세로 사진은 흐린 바탕 위에 화면 높이로 세우고 글자는 옆에
  kPhoto(ctx, s, steps, k, lt, th, box) {
    const st = steps[k], L = this.kLay(st);
    let k0 = k;
    while (k0 > 0 && steps[k0 - 1].p && !steps[k0 - 1].mask && this.kLay(steps[k0 - 1]).key === L.key) k0--;
    const tt = lt - s.bt(steps[k0].at);
    const img = this.im(st.p, tt);
    const ent = ease.outExpo(clamp01(tt / 0.42));
    const pu = this.pulse(s, lt, 1) * 0.012;
    const [fx, fy] = st.focus ?? [0.5, 0.4];
    const acOn = th.acOn ?? '#FFD23F';
    const txt = L.hasText || !!s.ov;
    s._lw = true;
    const grad = (y0, y1, a) => { const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${a})`); ctx.fillStyle = g; ctx.fillRect(0, Math.min(y0, y1), W, Math.abs(y1 - y0)); };
    if (L.lay === 'full') {
      drawCover(ctx, img, 0, 0, W, H, 1.03 + 0.1 * (1 - ent) + 0.012 * Math.min(tt, 8) + pu, fx, fy);
      if (L.hasText && L.pos === 'b') { grad(H * 0.45, H, 0.82); return { ...box, bottom: 1010, cy: undefined, maxSize: (st.max ?? 150) * (st.s ?? 1), color: '#fff', accent: acOn }; }
      if (L.hasText && L.pos === 't') { grad(H * 0.55, 0, 0.82); return { ...box, top: 110, cy: undefined, maxSize: (st.max ?? 150) * (st.s ?? 1), color: '#fff', accent: acOn }; }
      if (L.hasText) { ctx.fillStyle = `rgba(0,0,0,${st.dark ?? 0.36})`; ctx.fillRect(0, 0, W, H); }
      return { ...box, color: '#fff', accent: acOn };
    }
    ctx.drawImage(this.blurOf(st.p), 0, 0, W, H);
    const side = L.pos === 'l' ? 1 : L.pos === 'r' ? -1 : 0;
    ctx.fillStyle = `rgba(0,0,0,${st.dark ?? (side ? 0.5 : 0.2)})`; ctx.fillRect(0, 0, W, H);
    const pw = Math.min(W * 0.62, H * img.width / img.height);
    const px = (side === 0 ? W / 2 - pw / 2 : side > 0 ? W - pw : 0) + (1 - ent) * 160 * (side || 1);
    ctx.save();
    ctx.globalAlpha = clamp01(tt / 0.08);
    ctx.beginPath(); ctx.rect(px, 0, pw, H); ctx.clip();
    drawCover(ctx, img, px, 0, pw, H, 1.02 + 0.012 * Math.min(tt, 8) + pu, fx, fy);
    ctx.restore();
    if (side !== 0) return { ...box, x: side > 0 ? 110 : pw + 90, align: 'left', maxW: W - pw - 200, maxSize: (st.max ?? 190) * (st.s ?? 1), color: '#fff', accent: acOn };
    if (txt && L.pos === 'b') grad(H * 0.5, H, 0.85);
    else if (L.hasText) { ctx.fillStyle = `rgba(0,0,0,${st.dark2 ?? 0.3})`; ctx.fillRect(0, 0, W, H); }
    return L.pos === 'b' ? { ...box, bottom: 1010, cy: undefined, maxSize: (st.max ?? 140) * (st.s ?? 1), color: '#fff', accent: acOn } : { ...box, color: '#fff', accent: acOn };
  }
  // 사진 여러 장을 칸으로: 세로 띠(기본) 또는 grid: [열, 행]
  kCells(ctx, s, st, lt, th, box) {
    const n = st.ps.length, [cols, rows] = st.grid ?? [n, 1];
    const cw = W / cols, ch = H / rows, gap = st.gap ?? 0.5, g = 8;
    st.ps.forEach((id, i) => {
      const tt = lt - s.bt(st.at + i * gap);
      if (tt < 0) return;
      const p = ease.outExpo(clamp01(tt / 0.4));
      const x = (i % cols) * cw, y = Math.floor(i / cols) * ch, hh = ch * p;
      ctx.save();
      ctx.beginPath(); ctx.rect(x + g / 2, (i % 2 ? y : y + ch - hh) + g / 2, cw - g, Math.max(0, hh - g)); ctx.clip();
      drawCover(ctx, this.im(id, tt), x, y, cw, ch, 1.03 + 0.1 * (1 - p) + 0.01 * Math.min(tt, 8), 0.5, st.fy ?? 0.42);
      ctx.restore();
    });
    s._lw = true;
    const rel = st.t == null ? (st.build ? Math.min(...st.build.map((w) => w[0])) : null) : typeof st.t === 'string' ? 0 : Math.min(...st.t.map((l) => l[0]));
    if (rel != null) {
      const tx = lt - s.bt(st.at + rel);
      if (tx > 0) { ctx.fillStyle = `rgba(0,0,0,${(st.dark ?? 0.42) * clamp01(tx / 0.2)})`; ctx.fillRect(0, 0, W, H); }
    }
    return { ...box, color: '#fff', accent: th.acOn ?? '#FFD23F' };
  }
  // 큰 글자 안에 사진을 채운다. open(박)이 오면 글자가 커지며 사진 전체로 열린다
  kMask(ctx, s, st, t, th) {
    const img = this.im(st.p, t);
    const off = (this._off ??= Object.assign(document.createElement('canvas'), { width: W, height: H }));
    const g = off.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, W, H);
    const size = fitSize(g, st.mask, 900, st.maskW ?? 1720, st.maskMax ?? 780, -0.04);
    const to = st.open != null ? t - (s.bt(st.at + st.open) - s.bt(st.at)) : -1;
    const u = to > 0 ? clamp01(to / 0.6) : 0;
    const sc = (1 + 0.45 * (1 - ease.outExpo(clamp01(t / 0.45)))) * (1 + Math.pow(u, 3) * 24);
    const [fx, fy] = st.focus ?? [0.5, 0.45];
    g.save(); g.translate(W / 2, H / 2 + (st.dy ?? 0)); g.scale(sc, sc);
    drawText(g, st.mask, 0, size * 0.36, size, { align: 'center', color: '#000', track: -0.04, anim: 'none' });
    g.restore();
    g.globalCompositeOperation = 'source-in';
    drawCover(g, img, 0, 0, W, H, 1.04 + 0.015 * t, fx, fy);
    g.globalCompositeOperation = 'source-over';
    ctx.save(); ctx.globalAlpha = clamp01(t / 0.06); ctx.drawImage(off, 0, 0, W, H); ctx.restore();
    if (u > 0.5) {
      ctx.save(); ctx.globalAlpha = clamp01((u - 0.5) / 0.4); drawCover(ctx, img, 0, 0, W, H, 1.04 + 0.015 * t, fx, fy); ctx.restore();
      if (u > 0.8) s._lw = true;
    }
  }
  // 바탕에 같은 말이 줄줄이 흘러간다
  kRows(ctx, st, lt, th) {
    const r = typeof st.rows === 'string' ? { t: [st.rows] } : Array.isArray(st.rows) ? { t: st.rows } : st.rows;
    const n = r.n ?? 6, rh = H / n, size = rh * 0.78, sp = r.speed ?? 90;
    ctx.save();
    ctx.font = `900 ${size}px ${FONT}`; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    ctx.fillStyle = r.ac ? th.ac : th.fg; ctx.globalAlpha = r.a ?? 0.1;
    for (let i = 0; i < n; i++) {
      const unit = r.t[i % r.t.length] + '  ';
      const uw = ctx.measureText(unit).width;
      let x = (((lt * sp * (i % 2 ? 1 : -1) + i * 137) % uw) + uw) % uw - uw;
      for (; x < W; x += uw) ctx.fillText(unit, x, rh * i + rh * 0.8);
    }
    ctx.restore();
  }
  // 한 단어씩 붙으며 문장이 완성된다 (붙을 때마다 줄 전체가 다시 가운데로)
  kBuild(ctx, s, st, lt, box, anim) {
    const words = st.build.map(([b, w, o]) => ({ b: st.at + b, w, o: o ?? {} }));
    const lines = [];
    words.forEach((w) => { if (!lines.length || w.o.nl) lines.push([]); lines[lines.length - 1].push(w); });
    const size = Math.min(...lines.map((ln) => fitSize(ctx, ln.map((w) => w.w).join(' '), 900, box.maxW, box.maxSize)));
    const sp = size * 0.24, lh = size * 1.18, tot = lines.length * lh;
    const top = box.bottom != null ? box.bottom - tot : box.top != null ? box.top : (box.cy ?? H / 2) - tot / 2;
    lines.forEach((ln, li) => {
      const ws = ln.map((w) => measure(ctx, w.w, 900, -0.025).w * size / 100);
      const vis = ln.filter((w) => lt >= s.bt(w.b) - 1e-6).length;
      if (!vis) return;
      const lay = (n) => {
        const tw = ws.slice(0, n).reduce((a, b) => a + b, 0) + sp * (n - 1);
        let x = box.align === 'center' ? box.x - tw / 2 : box.x;
        return ws.slice(0, n).map((w) => { const r = x; x += w + sp; return r; });
      };
      const cur = lay(vis), prev = vis > 1 ? lay(vis - 1) : cur;
      const p = ease.outExpo(clamp01((lt - s.bt(ln[vis - 1].b)) / 0.26));
      const y = top + lh * (li + 1) - size * 0.3;
      for (let i = 0; i < vis; i++) {
        const x = i < vis - 1 ? prev[i] + (cur[i] - prev[i]) * p : cur[i];
        drawText(ctx, ln[i].w, x, y, size, { t: lt - s.bt(ln[i].b), color: box.color, accent: box.accent, anim: ln[i].o.anim ?? anim });
      }
    });
  }
  // 첫 글자만 굴러서 바뀐다 (이해 → 오해)
  kFlip(ctx, s, st, lt, box) {
    const f = st.flip, size = fitSize(ctx, f.a + f.rest, 900, box.maxW, st.max ?? 560);
    const mw = (x) => measure(ctx, x, 900, -0.025).w * size / 100;
    const wa = mw(f.a), wb = mw(f.b), slot = Math.max(wa, wb), wr = mw(f.rest);
    const x0 = box.x - (slot + wr) / 2, y = (box.cy ?? H / 2) + size * 0.36;
    const t = lt - s.bt(st.at), tf = lt - s.bt(st.at + f.at);
    const p = tf > 0 ? ease.outExpo(clamp01(tf / 0.45)) : 0;
    drawText(ctx, f.rest, x0 + slot, y, size, { t, color: box.color, anim: 'punch' });
    ctx.save(); ctx.beginPath(); ctx.rect(x0 - size * 0.3, y - size * 0.95, slot + size * 0.3, size * 1.2); ctx.clip();
    if (p < 1) drawText(ctx, f.a, x0 + (slot - wa) / 2, y - p * size * 1.1, size, { t: tf > 0 ? 99 : t, color: box.color, alpha: 1 - p, anim: tf > 0 ? 'none' : 'punch' });
    if (p > 0) drawText(ctx, f.b, x0 + (slot - wb) / 2, y + (1 - p) * size * 1.1, size, { color: box.accent, anim: 'none' });
    ctx.restore();
  }
  kCap(ctx, cap, t, color, y = 1010) {
    ctx.save();
    if ('letterSpacing' in ctx) ctx.letterSpacing = '8px';
    ctx.globalAlpha = 0.85 * clamp01((t - 0.15) / 0.3);
    ctx.font = `700 40px ${FONT}`; ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(cap, W / 2, y);
    ctx.restore();
  }
  // 장면 전체에 걸친 글자: 사진이 빠르게 바뀌는 동안 위에 얹힌다. ov: [[박, 글자|null, {s, pos, dark}]]
  kOver(ctx, s, lt, th) {
    let it = null;
    for (const o of s.ov) if (lt >= s.bt(o[0]) - 1e-6) it = o;
    if (!it || it[1] == null) return;
    const lo = it[2] ?? {};
    ctx.save(); ctx.fillStyle = `rgba(0,0,0,${lo.dark ?? 0.32})`; ctx.fillRect(0, 0, W, H); ctx.restore();
    const size = fitSize(ctx, it[1], 900, 1640, (lo.max ?? 300) * (lo.s ?? 1));
    drawText(ctx, it[1], W / 2, lo.pos === 'b' ? 980 : H / 2 + size * 0.36, size, { t: lt - s.bt(it[0]), align: 'center', color: '#fff', accent: th.acOn ?? '#FFD23F', anim: lo.anim ?? (s.soft ? 'rise' : 'punch') });
  }
  // 숫자가 박자마다 하나씩: 위에는 지나온 숫자들의 코스, 가운데엔 지금 숫자. 마지막엔 단위와 함께 크게
  scene_seq(ctx, s, lt, th) {
    const n = s.to - s.from + 1, per = s.per ?? 0.5, b0 = s.at0 ?? 0;
    let k = -1;
    for (let i = 0; i < n; i++) if (lt >= s.bt(b0 + i * per) - 1e-6) k = i;
    const last = k === n - 1;
    const e = last && s.endTh ? s.endTh : th;
    s._lfg = e.fg;
    ctx.fillStyle = e.bg; ctx.fillRect(0, 0, W, H);
    const x0 = 250, x1 = W - 250, ry = 262, ly = ry + 44;
    const sx = (i) => x0 + ((x1 - x0) * i) / (n - 1);
    const tk = k >= 0 ? lt - s.bt(b0 + k * per) : 0;
    ctx.save();
    ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.strokeStyle = e.fg; ctx.globalAlpha = 0.16; ctx.beginPath(); ctx.moveTo(x0, ly); ctx.lineTo(x1, ly); ctx.stroke();
    if (k >= 0) {
      const head = k === 0 ? x0 : sx(k - 1) + (sx(k) - sx(k - 1)) * ease.outExpo(clamp01(tk / 0.2));
      ctx.globalAlpha = 1; ctx.strokeStyle = e.ac; ctx.beginPath(); ctx.moveTo(x0, ly); ctx.lineTo(head, ly); ctx.stroke();
      ctx.fillStyle = e.ac; ctx.beginPath(); ctx.arc(head, ly, 12, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    for (let i = 0; i < n; i++) {
      const ti = lt - s.bt(b0 + i * per), on = ti >= 0;
      drawText(ctx, String(s.from + i), sx(i), ry, 84, { t: on ? ti : 99, align: 'center', color: i === k ? e.ac : e.fg, alpha: on ? 1 : 0.14, weight: 800, anim: on ? 'punch' : 'none' });
    }
    if (k < 0) { if (s.pre) drawText(ctx, s.pre, W / 2, 700, 150, { t: lt, align: 'center', color: e.fg, accent: e.ac, anim: 'punch' }); return; }
    const num = String(s.from + k), size = last ? 560 : 600, us = 250;
    const nw = (measure(ctx, num, 900, -0.025).w * size) / 100;
    const uw = last ? (measure(ctx, s.unit, 900, -0.025).w * us) / 100 + 24 : 0;
    const x = W / 2 - (nw + uw) / 2, y = 860;
    drawText(ctx, num, x, y, size, { t: tk, color: last ? e.ac : e.fg, anim: last ? 'slam' : 'punch' });
    if (last) drawText(ctx, s.unit, x + nw + 24, y, us, { t: tk - 0.1, color: e.fg, anim: 'rise' });
    if (s.sub) { const ts = lt - s.bt(s.sub[0]); if (ts >= 0) drawText(ctx, s.sub[1], W / 2, 1020, 100, { t: ts, align: 'center', color: e.fg, accent: e.ac, anim: 'punch' }); }
    if (last) { ctx.save(); ctx.globalAlpha = (1 - ease.outExpo(clamp01(tk / 0.3))) * 0.8; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  }
  scene_end(ctx, s, lt, th) {
    this.drawGhost(ctx, s, lt, th);
    const size = fitSize(ctx, s.big, 900, 1500, 520);
    drawText(ctx, s.big, W / 2, 600, size, { t: lt, align: 'center', color: th.fg, accent: th.ac, anim: 'slam', track: -0.03 });
    (s.lines || []).forEach(([sec, text, lo = {}], i) => {
      drawText(ctx, text, W / 2, 770 + i * 96, lo.size ?? 64, { t: lt - sec, align: 'center', color: th.fg, accent: th.ac, weight: lo.w ?? 700, anim: 'rise', alpha: lo.dim ? 0.6 : 1 });
    });
  }
}
