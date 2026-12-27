// 사진을 이 기기 안에서 살펴본다: 얼굴 수, 무엇이 찍혔는지(음식·바다·산·밤 …), 밝기와 색.
// 사진은 어디에도 보내지 않는다. 인식 모델 파일만 처음 한 번 내려받아 브라우저에 저장된다.
const VER = '0.10.14';
const LIB = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VER}`;
const MODELS = 'https://storage.googleapis.com/mediapipe-models';

// 분류 이름(ImageNet) → 우리 갈래. 앞에서부터 먼저 맞는 것을 쓴다.
const LABELS = [
  ['camp', ['mountain tent', 'sleeping bag', 'yurt']],
  ['snow', ['ski', 'snowmobile', 'snowplow', 'dogsled', 'bobsled', 'igloo']],
  ['sea', ['seashore', 'sandbar', 'promontory', 'breakwater', 'catamaran', 'trimaran', 'speedboat', 'lifeboat', 'yawl', 'schooner', 'beacon', 'wreck']],
  ['water', ['lakeside', 'boathouse', 'canoe', 'paddle', 'dock', 'swimming trunks', 'bikini', 'bathing cap', 'snorkel', 'scuba diver']],
  ['mountain', ['alp', 'valley', 'volcano', 'cliff']],
  ['cafe', ['espresso', 'coffee mug', 'eggnog', 'red wine', 'wine bottle', 'beer glass', 'beer bottle', 'goblet', 'cocktail shaker', 'teapot', 'coffeepot', 'cup', 'ice cream', 'ice lolly', 'trifle', 'chocolate sauce', 'bakery', 'confectionery', 'pretzel', 'bagel', 'french loaf', 'dough']],
  ['food', ['plate', 'pizza', 'cheeseburger', 'hotdog', 'hot pot', 'burrito', 'carbonara', 'guacamole', 'consomme', 'mashed potato', 'meat loaf', 'potpie', 'soup bowl', 'wok', 'frying pan', 'restaurant', 'dungeness crab', 'american lobster', 'king crab', 'broccoli', 'cauliflower', 'bell pepper', 'cucumber', 'head cabbage', 'strawberry', 'orange', 'lemon', 'banana', 'pineapple', 'pomegranate', 'fig', 'grocery store', 'butcher shop', 'caldron', 'dutch oven', 'crock pot', 'mixing bowl', 'ladle', 'spatula']],
  ['plane', ['airliner', 'wing', 'airship']],
  ['play', ['swing', 'carousel', 'teddy', 'toyshop', 'jigsaw puzzle', 'balloon', 'maze', 'parachute', 'go-kart', 'bubble']],
  ['flower', ['daisy', 'rapeseed', "yellow lady's slipper", 'greenhouse', 'pot', 'vase', 'hay']],
  ['city', ['church', 'palace', 'castle', 'monastery', 'mosque', 'bell cote', 'triumphal arch', 'obelisk', 'viaduct', 'steel arch bridge', 'suspension bridge', 'dome', 'stupa', 'planetarium', 'library', 'cinema', 'street sign', 'traffic light', 'cab', 'streetcar', 'trolleybus', 'totem pole', 'megalith', 'pier', 'bookshop']],
];
// 물체 찾기(COCO) → 갈래와 점수
const OBJ = {
  cake: ['celebrate', 1.1], dog: ['pet', 1], cat: ['pet', 1],
  bird: ['animal', 0.8], horse: ['animal', 1], sheep: ['animal', 1], cow: ['animal', 1], elephant: ['animal', 1], bear: ['animal', 1], zebra: ['animal', 1], giraffe: ['animal', 1],
  pizza: ['food', 1], donut: ['cafe', 0.9], sandwich: ['food', 0.9], 'hot dog': ['food', 0.9], bowl: ['food', 0.45], 'dining table': ['food', 0.3], fork: ['food', 0.3], knife: ['food', 0.25], spoon: ['food', 0.3],
  cup: ['cafe', 0.3], 'wine glass': ['cafe', 0.5], bottle: ['cafe', 0.15],
  airplane: ['plane', 1], boat: ['water', 0.5], surfboard: ['water', 0.6], kite: ['play', 0.5], skis: ['snow', 0.9], snowboard: ['snow', 0.9], 'teddy bear': ['play', 0.6], 'sports ball': ['play', 0.5], frisbee: ['play', 0.5],
  train: ['ride', 0.9], bus: ['ride', 0.5], bicycle: ['ride', 0.6], car: ['ride', 0.12],
};

let ready = null, tools = null;
// 모델을 불러온다. 일정 시간 안에 안 되면 색·밝기만으로 본다.
export function initVision(timeoutMs = 25000) {
  if (!ready) {
    const load = (async () => {
      const mp = await import(`${LIB}/vision_bundle.mjs`);
      const fs = await mp.FilesetResolver.forVisionTasks(`${LIB}/wasm`);
      const base = (path) => ({ baseOptions: { modelAssetPath: `${MODELS}/${path}`, delegate: 'CPU' }, runningMode: 'IMAGE' });
      const [cls, face, obj] = await Promise.all([
        mp.ImageClassifier.createFromOptions(fs, { ...base('image_classifier/efficientnet_lite0/float32/1/efficientnet_lite0.tflite'), maxResults: 6 }),
        mp.FaceDetector.createFromOptions(fs, { ...base('face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite'), minDetectionConfidence: 0.55 }),
        mp.ObjectDetector.createFromOptions(fs, { ...base('object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite'), scoreThreshold: 0.3, maxResults: 20 }),
      ]);
      tools = { cls, face, obj };
      return true;
    })().catch((e) => { console.warn('vision off:', e && e.message); return false; });
    ready = Promise.race([load, new Promise((r) => setTimeout(() => r(false), timeoutMs))]);
  }
  return ready;
}
export const visionOn = () => !!tools;

const small = document.createElement('canvas');
function shrink(src, w, h, max) {
  const s = Math.min(1, max / Math.max(w, h));
  small.width = Math.max(1, Math.round(w * s)); small.height = Math.max(1, Math.round(h * s));
  const g = small.getContext('2d', { willReadFrequently: true });
  g.drawImage(src, 0, 0, small.width, small.height);
  return g;
}
// 색과 밝기: 밤, 하늘, 초록, 노을
function tone(src, w, h) {
  const g = shrink(src, w, h, 48), W = small.width, H = small.height, d = g.getImageData(0, 0, W, H).data;
  let lum = 0, dark = 0, sky = 0, skyN = 0, green = 0, warm = 0, white = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, r = d[i], gg = d[i + 1], b = d[i + 2];
    const l = (0.299 * r + 0.587 * gg + 0.114 * b) / 255;
    lum += l; if (l < 0.16) dark++;
    if (l > 0.8 && Math.max(r, gg, b) - Math.min(r, gg, b) < 28) white++;
    if (gg > r * 1.08 && gg > b * 1.12 && l > 0.15) green++;
    if (y < H * 0.35) { skyN++; if (b > r * 1.12 && b >= gg * 0.95 && l > 0.35) sky++; if (r > b * 1.5 && r > gg * 1.1 && l > 0.3) warm++; }
  }
  const n = W * H;
  return { lum: lum / n, dark: dark / n, sky: sky / skyN, green: green / n, warm: warm / skyN, white: white / n };
}

// 사진 한 장을 본다 → { faces, faceMax, people, tags: {갈래: 점수}, top, tone, raw }
export async function look(src, w, h) {
  const out = { faces: 0, faceMax: 0, people: 0, tags: {}, top: null, tone: tone(src, w, h), raw: [] };
  const add = (k, v) => { out.tags[k] = (out.tags[k] || 0) + v; };
  if (tools) {
    try {
      shrink(src, w, h, 640);
      const area = small.width * small.height;
      const fr = tools.face.detect(small);
      for (const d of fr.detections || []) {
        const b = d.boundingBox; if (!b) continue;
        out.faces++; out.faceMax = Math.max(out.faceMax, (b.width * b.height) / area);
      }
      const or = tools.obj.detect(small);
      const seen = {};
      for (const d of or.detections || []) {
        const c = d.categories && d.categories[0]; if (!c) continue;
        const name = c.categoryName, b = d.boundingBox, frac = b ? (b.width * b.height) / area : 0;
        if (name === 'person') { if (c.score >= 0.4 && frac > 0.012) out.people++; continue; }
        const m = OBJ[name]; if (!m) continue;
        const v = c.score * m[1] * (seen[name] ? 0.5 : 1); seen[name] = 1;
        add(m[0], v);
      }
      const cr = tools.cls.classify(small);
      for (const c of (cr.classifications && cr.classifications[0] && cr.classifications[0].categories) || []) {
        const name = String(c.categoryName || '').toLowerCase();
        out.raw.push([name, +c.score.toFixed(2)]);
        if (c.score < 0.06) continue;
        const hit = LABELS.find(([, list]) => list.some((x) => (' ' + name.replace(/[,]/g, ' ') + ' ').includes(' ' + x + ' ')));
        if (hit) add(hit[0], c.score);
      }
    } catch (e) { console.warn('look:', e && e.message); }
  }
  const t = out.tone;
  if (t.lum < 0.2 && t.dark > 0.55) add('night', 0.6);
  if (t.warm > 0.5 && t.lum < 0.6) add('sunset', 0.5);
  if (t.sky > 0.6) add('sky', 0.35 + 0.3 * (t.sky - 0.6));
  if (t.green > 0.45) add('green', 0.3 + 0.5 * (t.green - 0.45));
  let best = null;
  for (const [k, v] of Object.entries(out.tags)) if (!best || v > best[1]) best = [k, v];
  out.top = best;
  return out;
}
