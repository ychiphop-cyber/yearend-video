// 영상을 mp4(H.264 + AAC)로 만든다. 모든 처리는 이 기기의 브라우저 안에서만 이뤄진다.
import { Muxer, ArrayBufferTarget } from '../vendor/mp4-muxer.mjs';

export function canExport() {
  return 'VideoEncoder' in window && 'VideoFrame' in window;
}
const tick = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });

export async function exportVideo(eng, audioBuffer, opts = {}, onProgress = () => {}) {
  if (!canExport()) throw new Error('이 브라우저는 영상 저장을 지원하지 않아요. 컴퓨터의 크롬(Chrome)이나 엣지(Edge)에서 열어 주세요.');
  const fps = 30, w = 1920, h = 1080, dur = eng.dur, total = Math.ceil(dur * fps);
  const vCfg = { codec: 'avc1.640028', width: w, height: h, bitrate: opts.bitrate ?? 6_000_000, framerate: fps };
  if (!(await VideoEncoder.isConfigSupported(vCfg)).supported) throw new Error('이 기기에서는 1080p 영상 인코딩을 쓸 수 없어요.');
  let aCfg = null;
  if (audioBuffer && 'AudioEncoder' in window) {
    const c = { codec: 'mp4a.40.2', sampleRate: audioBuffer.sampleRate, numberOfChannels: 2, bitrate: 192000 };
    if ((await AudioEncoder.isConfigSupported(c)).supported) aCfg = c;
  }
  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: 'avc', width: w, height: h, frameRate: fps },
    ...(aCfg ? { audio: { codec: 'aac', numberOfChannels: 2, sampleRate: aCfg.sampleRate } } : {}),
    fastStart: 'in-memory',
  });
  let err = null;
  if (aCfg) {
    const aenc = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: (e) => (err = e) });
    aenc.configure(aCfg);
    const sr = audioBuffer.sampleRate;
    const L = audioBuffer.getChannelData(0), R = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : L;
    const nS = Math.min(audioBuffer.length, Math.floor(dur * sr)), CH = 4096;
    const fade = eng.script.fade || 0, f0 = nS - Math.floor(fade * sr);
    for (let i = 0; i < nS; i += CH) {
      const n = Math.min(CH, nS - i), data = new Float32Array(n * 2);
      for (let k = 0; k < n; k++) {
        const g = fade && i + k > f0 ? Math.max(0, 1 - (i + k - f0) / (nS - f0)) : 1;
        data[k] = L[i + k] * g; data[n + k] = R[i + k] * g;
      }
      const ad = new AudioData({ format: 'f32-planar', sampleRate: sr, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((i / sr) * 1e6), data });
      aenc.encode(ad); ad.close();
    }
    await aenc.flush();
  }
  const venc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: (e) => (err = e) });
  venc.configure(vCfg);
  const oc = document.createElement('canvas'); oc.width = w; oc.height = h;
  const octx = oc.getContext('2d');
  for (let f = 0; f < total; f++) {
    if (err) throw err;
    if (opts.signal?.aborted) { venc.close(); throw new Error('취소했어요.'); }
    eng.render(octx, f / fps);
    const vf = new VideoFrame(oc, { timestamp: Math.round((f / fps) * 1e6), duration: Math.round(1e6 / fps) });
    venc.encode(vf, { keyFrame: f % (fps * 2) === 0 });
    vf.close();
    while (venc.encodeQueueSize > 6) await tick();
    if (f % 15 === 0) { onProgress(f / total); await new Promise((r) => setTimeout(r, 8)); }
  }
  await venc.flush();
  muxer.finalize();
  onProgress(1);
  return { blob: new Blob([muxer.target.buffer], { type: 'video/mp4' }), hasAudio: !!aCfg, audioWanted: !!audioBuffer };
}
