'use strict';

/* ---------- 視窗適配與座標快取 ---------- */
const W = 360;
const H = 640;
const cv = document.getElementById('c');
let g = cv.getContext('2d');
cv.width = W * 2;
cv.height = H * 2;
g.imageSmoothingEnabled = true;

let cvRect = cv.getBoundingClientRect();
function fit() {
  const v = window.visualViewport;
  const w = Math.floor(v ? v.width : innerWidth);
  const h = Math.floor(v ? v.height : innerHeight);
  const k = Math.min(w / W, h / H);
  document.body.style.height = `${h}px`;
  document.body.style.width = `${w}px`;
  cv.style.width = `${Math.floor(W * k)}px`;
  cv.style.height = `${Math.floor(H * k)}px`;
  cvRect = cv.getBoundingClientRect();
}
fit();
['resize', 'orientationchange'].forEach((e) => addEventListener(e, fit));
if (window.visualViewport) window.visualViewport.addEventListener('resize', fit);
[100, 400, 1200].forEach((t) => setTimeout(fit, t));
addEventListener('scroll', () => scrollTo(0, 0));

const FF = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
const C = { mint: '#7fe3c8', red: '#ff3b4e', paper: '#f3efe0', amber: '#ffc83d', ink: '#1b1530', pink: '#ff7ab8' };
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- 外部 WebP 素材按需載入 ---------- */
const IM = {};
const CORE_KEYS = [
  'key', 'hero', 'heart', 'skull', 'aed', 'clip',
  'btn_navy', 'btn_amber', 'btn_pink',
  'bar_frame', 'bar_mint', 'bar_amber', 'bar_red', 'bar_blue',
  'by0', 'by1', 'by2'
];
const ok = (k) => IM[k] && IM[k].complete && IM[k].naturalWidth > 0;

function loadAsset(key) {
  if (IM[key]) return Promise.resolve(IM[key]);
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    if (key === 'key') img.fetchPriority = 'high';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(img);
    img.src = `assets/${key}.webp`;
    IM[key] = img;
  });
}

// 首屏僅預載核心素材，大幅縮短 LCP 與解碼記憶體
CORE_KEYS.forEach((k) => { loadAsset(k); });

function preloadStage(p) {
  if (!p || !p.id) return;
  const id = p.id;
  [
    id, `${id}_lie`, `${id}_hurt`, `${id}_rev`,
    `bg_${id}`, `pt_${id}`, `cr_${id}_0`, `cr_${id}_1`,
    'st_S', 'st_A', 'st_B', 'st_C', 'st_D', 'st_F'
  ].forEach((k) => { loadAsset(k); });
}

/* ---------- Audio：以 AudioContext 時鐘排程 ---------- */
let A = null;
let mst = null;
let muted = false;
let nb = null;
let CAL = null;
try {
  const rawCal = localStorage.cprCal;
  if (rawCal != null) {
    const numCal = Number(rawCal);
    if (Number.isFinite(numCal) && numCal >= -0.05 && numCal <= 0.45) CAL = numCal;
  }
} catch (e) {}

function initA() {
  if (!A) {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) {
        A = new Ctx();
        mst = A.createGain();
        mst.gain.value = muted ? 0 : 1;
        mst.connect(A.destination);
      }
    } catch (e) {}
  }
  if (A && A.state !== 'running') A.resume();
}

const RT = () => (A ? A.currentTime : performance.now() / 1000);
const T = () => RT() - (CAL != null ? CAL : (A ? A.outputLatency || 0.03 : 0));
const nw = () => (A ? A.currentTime : 0);
const NF = (n) => 440 * 2 ** ((n - 69) / 12);

function tone(f, t, d, ty = 'square', v = 0.1, f2 = 0) {
  if (!A || !mst) return;
  const o = A.createOscillator();
  const n = A.createGain();
  o.type = ty;
  o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
  n.gain.setValueAtTime(v, t);
  n.gain.exponentialRampToValueAtTime(0.001, t + d);
  o.connect(n);
  n.connect(mst);
  o.start(t);
  o.stop(t + d + 0.02);
}

function noise(t, d, v, hp) {
  if (!A || !mst) return;
  if (!nb) {
    nb = A.createBuffer(1, A.sampleRate, A.sampleRate);
    const a = nb.getChannelData(0);
    for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
  }
  const s = A.createBufferSource();
  const n = A.createGain();
  const f = A.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = hp;
  s.buffer = nb;
  n.gain.setValueAtTime(v, t);
  n.gain.exponentialRampToValueAtTime(0.001, t + d);
  s.connect(f);
  f.connect(n);
  n.connect(mst);
  s.start(t);
  s.stop(t + d);
}

const S = {
  ui: () => tone(660, nw(), 0.07, 'square', 0.08),
  ok: (p) => tone(p ? 1320 : 990, nw(), 0.07, 'square', 0.07),
  bad: () => tone(150, nw(), 0.2, 'sawtooth', 0.12, 50),
  ecg: () => tone(1046, nw(), 0.06, 'sine', 0.09),
  siren: () => { tone(980, nw(), 0.11, 'square', 0.09); tone(740, nw() + 0.12, 0.11, 'square', 0.09); },
  shock: () => {
    const t = nw();
    for (let i = 0; i < 12; i++) tone(100 + Math.random() * 900, t + i * 0.04, 0.05, 'sawtooth', 0.15);
    noise(t, 0.5, 0.4, 500);
  },
  heal: () => [60, 64, 67, 72].forEach((n, i) => tone(NF(n), nw() + i * 0.06, 0.12, 'triangle', 0.11)),
  win: () => [72, 76, 79, 84].forEach((n, i) => tone(NF(n), nw() + i * 0.12, 0.2, 'square', 0.1))
};

/* 10 種曲風 */
const STY = [
  { n: '芯片浩室', pr: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], bs: [45, 41, 48, 43], kf: 130, sn: 1500, hat: (i) => i % 4 === 2, bp: (i) => (i % 2 ? null : (i % 4 === 2 ? 12 : 0)), bw: 'triangle', lw: 'square', ar: [0, 1, 2, 1], mel: [72, 76, 79, 76, 74, 72, 69, 74] },
  { n: '歐陸舞曲', pr: [[59, 62, 66], [55, 59, 62], [50, 54, 57], [57, 61, 64]], bs: [47, 43, 50, 45], kf: 150, sn: 2500, hat: (i) => i % 2 === 1, bp: (i) => (i % 2 ? 12 : 0), bw: 'square', lw: 'sawtooth', ar: [0, 2, 1, 2], mel: [78, 81, 78, 76, 74, 76, 78, 74] },
  { n: '太空迪斯可', pr: [[52, 55, 59], [48, 52, 55], [55, 59, 62], [50, 54, 57]], bs: [40, 36, 43, 38], kf: 110, sn: 3000, hat: (i) => i % 4 === 2, bp: (i) => (i % 4 === 2 ? 0 : null), bw: 'triangle', lw: 'triangle', ar: [2, 1, 0, 1], mel: [76, 79, 83, 81, 79, 76, 81, 79] },
  { n: '廟會電音', pr: [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]], bs: [48, 45, 41, 43], kf: 120, sn: 1800, hat: (i) => i % 4 === 2, bp: (i) => (i % 4 === 0 ? 0 : (i % 4 === 2 ? 7 : null)), bw: 'square', lw: 'sawtooth', ar: [0, 2, 0, 2], mel: [79, 76, 79, 81, 79, 76, 74, 72] },
  { n: '公路搖滾', pr: [[57, 60, 64], [55, 59, 62], [50, 54, 57], [52, 55, 59]], bs: [45, 43, 38, 40], kf: 140, sn: 2000, hat: (i) => i % 4 === 2, bp: (i) => (i % 2 ? null : 0), bw: 'square', lw: 'sawtooth', ar: [0, 2, 1, 2], mel: [76, 79, 81, 79, 76, 74, 76, 72] },
  { n: '未來貝斯', pr: [[53, 57, 60], [50, 53, 57], [58, 62, 65], [48, 52, 55]], bs: [41, 38, 46, 36], kf: 120, sn: 2800, hat: (i) => i % 2 === 1, bp: (i) => (i % 4 === 0 ? 0 : (i % 4 === 3 ? 12 : null)), bw: 'sawtooth', lw: 'triangle', ar: [2, 1, 0, 1], mel: [77, 79, 81, 84, 81, 79, 77, 72] },
  { n: '夜店電音', pr: [[48, 51, 55], [56, 60, 63], [51, 55, 58], [58, 62, 65]], bs: [36, 44, 39, 46], kf: 160, sn: 3500, hat: (i) => i % 2 === 1, bp: (i) => (i % 4 === 2 ? 0 : null), bw: 'sawtooth', lw: 'square', ar: [0, 1, 2, 1], mel: [72, 75, 77, 79, 82, 79, 77, 75] },
  { n: '爵士搖擺', pr: [[50, 53, 57], [55, 59, 62], [48, 52, 55], [57, 61, 64]], bs: [38, 43, 36, 45], kf: 110, sn: 1200, hat: (i) => i % 4 > 1, bp: (i) => (i % 4 === 0 ? 0 : (i % 4 === 2 ? 7 : null)), bw: 'triangle', lw: 'triangle', ar: [0, 2, 1, 2], mel: [74, 77, 79, 81, 84, 81, 79, 77] },
  { n: '企業放克', pr: [[52, 55, 59], [57, 61, 64], [50, 54, 57], [59, 63, 66]], bs: [40, 45, 38, 47], kf: 125, sn: 2200, hat: (i) => i % 2 === 1, bp: (i) => (i % 4 === 0 ? 0 : (i % 4 === 1 ? 12 : (i % 4 === 3 ? 7 : null))), bw: 'square', lw: 'square', ar: [0, 1, 2, 1], mel: [76, 79, 81, 83, 86, 83, 81, 79] },
  { n: '史詩管風琴', pr: [[50, 53, 57], [58, 62, 65], [53, 57, 60], [48, 52, 55]], bs: [38, 34, 41, 36], kf: 100, sn: 1000, hat: (i) => i % 8 === 4, bp: (i) => (i % 4 === 0 ? 0 : null), bw: 'sawtooth', lw: 'sawtooth', ar: [0, 1, 2, 2], mel: [74, 77, 79, 81, 84, 81, 79, 77] }
];

const M = { on: 0, t0: 0, s: 0, y: 0, timer: null };
function mel(k, tt) {
  if (!A) return;
  const Y = STY[M.y || 0];
  const n = Y.mel[(G.mi = (G.mi || 0) + 1) % Y.mel.length];
  const t = Math.max(nw(), tt || 0);
  tone(NF(n), t, 0.2, Y.lw, k === 2 ? 0.1 : 0.05);
  if (k === 2) {
    tone(NF(n + 12), t, 0.12, 'square', 0.035);
    if ((G.combo || 0) >= 10) tone(NF(n + 7), t + 0.04, 0.1, 'triangle', 0.03);
  }
}

function startBgmTimer() {
  if (M.timer) return;
  M.timer = setInterval(() => {
    if (!A || !M.on || document.hidden) return;
    while (M.t0 + M.s * 0.125 < A.currentTime + 0.2) {
      const Y = STY[M.y || 0];
      const s = M.s++;
      const t = M.t0 + s * 0.125;
      const b = (s >> 4) % 4;
      const i = s % 16;
      if (i % 4 === 0) tone(Y.kf, t, 0.14, 'sine', 0.55, 40);
      if (Y.hat(i) || ((G.combo || 0) >= 10 && i % 2 === 1)) noise(t, 0.03, 0.1, 7000);
      if (i === 4 || i === 12) noise(t, 0.1, 0.18, Y.sn);
      const bo = Y.bp(i);
      if (bo != null) tone(NF(Y.bs[b] + bo), t, 0.1, Y.bw, 0.2);
      tone(NF(Y.pr[b][Y.ar[i % 4]] + 12), t, 0.09, Y.lw, 0.03);
    }
  }, 25);
}

function stopBgmTimer() {
  M.on = 0;
  if (M.timer) {
    clearInterval(M.timer);
    M.timer = null;
  }
}

/* ---------- 繪圖工具 (移除高成本 shadowBlur) ---------- */
const R_ = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };

function txt(s, x, y, sz, c, al = 'center', sh = C.ink) {
  g.font = `900 ${sz}px ${FF}`;
  g.textAlign = al;
  g.textBaseline = 'middle';
  if (sh) {
    g.fillStyle = sh;
    g.fillText(s, x + sz / 14 + 1, y + sz / 14 + 1);
  }
  g.fillStyle = c;
  g.fillText(s, x, y);
}

function wrap(s, x, y, w, sz, c, lh) {
  g.font = `900 ${sz}px ${FF}`;
  let l = '';
  for (const ch of s) {
    if (g.measureText(l + ch).width > w) {
      txt(l, x, y, sz, c, 'left', null);
      y += lh;
      l = ch;
    } else l += ch;
  }
  txt(l, x, y, sz, c, 'left', null);
  return y + lh;
}

let X = 0;
const B = [];
function glow(s, x, y, sz, c) {
  g.font = `900 ${sz}px ${FF}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = Math.max(3, sz / 6);
  g.strokeStyle = '#0a0820';
  g.strokeText(s, x, y);
  g.fillStyle = c;
  g.fillText(s, x, y);
}

const NC = ['#7fe3c8', '#ff3b4e', '#b06cff', '#ffc83d', '#ff9a3c', '#7ab8ff', '#b7ff3c', '#ff6a3c', '#e8c36a', '#a35cff'];
function beatFx(t) {
  if (RM) return;
  const ph = (((t - G.base) / 0.5) % 1 + 1) % 1;
  const a = (1 - ph) * (1 - ph) * 0.16;
  const c = NC[M.y || 0];
  g.globalAlpha = a;
  R_(0, 0, W, H, c);
  g.globalAlpha = 0.08 + a;
  R_(150, 100, 60, RY - 70, c);
  g.globalAlpha = 1;
}

function s3(i, x, y, w, h) {
  const sc = i.height * 0.6;
  const c = Math.min(0.6 * h, w / 2);
  g.drawImage(i, 0, 0, sc, i.height, x, y, c, h);
  g.drawImage(i, sc, 0, i.width - 2 * sc, i.height, x + c, y, w - 2 * c, h);
  g.drawImage(i, i.width - sc, 0, sc, i.height, x + w - c, y, c, h);
}

function btn(s, x, y, w, h, col, fn, fc = C.ink, sz = 18) {
  if (X) return;
  const bk = col === C.pink ? 'btn_pink' : (col === C.amber ? 'btn_amber' : 'btn_navy');
  if (ok(bk)) s3(IM[bk], x - 5, y - 4, w + 10, h + 10);
  else { R_(x + 3, y + 3, w, h, '#000a'); R_(x, y, w, h, col); R_(x, y, w, 3, '#fff6'); }
  const l = s.split('\n');
  l.forEach((t, i) => txt(t, x + w / 2, y + h / 2 + (i - (l.length - 1) / 2) * (sz + 4), sz, fc, 'center', null));
  B.push({ x, y, w, h, fn });
}

function ico(k, x, y, h) {
  const i = IM[k];
  const w = i.width * h / i.height;
  g.drawImage(i, x - w / 2, y - h / 2, w, h);
}

const SKL = ['.XXXXX.', 'XXXXXXX', 'X.XXX.X', 'XXXXXXX', '.XXXXX.', '.X.X.X.'];
function skull(x, y, u) {
  if (ok('skull')) { ico('skull', x, y, 52); return; }
  SKL.forEach((r, j) => { for (let i = 0; i < 7; i++) if (r[i] === 'X') R_(x + (i - 3.5) * u, y + (j - 3) * u, u, u, '#b79cff'); });
}

const HR = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];
function heart(x, y, u, c = C.red) {
  if (u === 3 && ok('heart')) { ico('heart', x, y, 52); return; }
  HR.forEach((r, j) => { for (let i = 0; i < 7; i++) if (r[i] === 'X') R_(x + (i - 3.5) * u, y + (j - 3) * u, u, u, c); });
  R_(x - 2.5 * u, y - 2 * u, u, u, '#fff9');
}

/* 角色與關卡資料 */
const PT = [
  { n: '熬夜趕稿的工程師', s: '工程師', sk: '#f2c7a0', hr: '#2a2a3a', sh: '#5b6bd6', pn: '#33384f', pr: 'laptop', cc: '胸痛，已連續盯 Jira 71 小時', ep: '醒來第一句：「我的 PR 還沒 merge。」', say: '再 commit 一次…' },
  { n: '舉重失敗的肌肉男', s: '肌肉男', sk: '#e0a070', hr: '#4a2a14', sh: '#e8e8e8', pn: '#d23b3b', pr: 'bar', cc: '臥推 180 公斤後昏倒', ep: '醒來第一句：「我還能再推一組。」', say: '這組穩穩的！' },
  { n: '迷路的外星人', s: '外星人', sk: '#8be36a', hr: '#8be36a', sh: '#b06cff', pn: '#3a2a6a', pr: 'ant', cc: '地球重力不適，倒地不起', ep: '掏出星際保險卡：「地球急救，五星好評。」', say: '地球…好重…' },
  { n: '晨運的阿伯', s: '阿伯', sk: '#e8b48a', hr: '#cfcfcf', sh: '#f3efe0', pn: '#3b6a5a', pr: 'cane', cc: '爬完公園七樓階梯後昏倒', ep: '醒來第一句：「少年仔，你壓太大力了。」', say: '運動勇健～' }
];
PT.forEach((p, i) => Object.assign(p, [{ d: '★★ 中等', dec: 0.2, w: [0.07, 0.13], hd: 1.8, off: 0 }, { d: '★★★ 困難', dec: 0.3, w: [0.06, 0.11], hd: 2.2, off: 0 }, { d: '★★★★ 地獄', dec: 0.3, w: [0.055, 0.1], hd: 2.4, off: 0.6 }, { d: '★ 簡單', dec: 0, w: [0.09, 0.16], hd: 1.4, off: 0 }][i]));

const B0 = { sk: '#f2c7a0', hr: '#222', sh: '#68a', pn: '#445', pr: '' };
const HERO = { sk: '#f2c7a0', hr: '#3a2a1a', sh: '#fff', pn: '#2a7a9a', pr: 'doc', id: 'hero' };
const BY = [{ sk: '#e0b090', hr: '#222', sh: '#dd9944', pn: '#344', id: 'by0' }, { sk: '#f2c7a0', hr: '#a33', sh: '#44aa88', pn: '#555', id: 'by1' }, { sk: '#c08a60', hr: '#111', sh: '#aa4466', pn: '#235', id: 'by2' }];

PT.push(...[
  { n: '過勞的外送員', s: '外送員', cc: '連跑 16 小時，單還沒送完', ep: '醒來第一句：「請問我的餐點誰簽收？」', say: '這單超時了！', d: '★ 簡單' },
  { n: '直播主', s: '直播主', cc: '連播 12 小時，觀眾以為是演出', ep: '醒來第一句：「剛剛有人截圖嗎？」', say: '謝謝大哥火箭！', d: '★★ 中等' },
  { n: '夜店 DJ', s: 'DJ', cc: '低頻太強加舞台煙霧後倒地', ep: '醒來第一句：「剛剛那段 BPM 多少？」', say: 'Drop 來了！', d: '★★★ 困難' },
  { n: '火鍋總舖師', s: '總舖師', cc: '廚房高溫加試吃 30 碗後昏倒', ep: '醒來第一句：「我的鍋底有關火嗎？」', say: '湯還沒好！', d: '★★★ 困難' },
  { n: '董事長', s: '董事長', cc: '開完第 11 個會後胸悶倒地', ep: '醒來第一句：「這段時間算加班費嗎？」', say: '再開一個會…', d: '★★★★ 地獄' },
  { n: '迷路的死神', s: '死神', cc: '下班前最後一單，自己先過勞倒下', ep: '醒來第一句：「今天先不收你，你加班太久。」', say: '這單…先欠著…', d: '★★★★ 地獄' }
].map((o) => ({ ...B0, ...o })));
PT.forEach((p, i) => { p.id = ['eng', 'mus', 'ali', 'unc', 'rid', 'str', 'dj', 'chef', 'boss', 'grim'][i]; });

function man0(x, y, u, p, o = {}) {
  g.save();
  g.translate(x, y);
  if (o.lie) g.rotate(-Math.PI / 2);
  g.scale(u, u);
  const r = (a, b, w, h, c) => R_(a, b, w, h, c);
  const m = p.pr === 'bar' ? 1 : 0;
  r(-3, -6, 2, 6, p.pn); r(1, -6, 2, 6, p.pn); r(-3 - m, -13, 6 + 2 * m, 7, p.sh);
  r(-5 - m, -13, 2, 6, p.sh); r(3 + m, -13, 2, 6, p.sh); r(-5 - m, -7, 2, 2, p.sk); r(3 + m, -7, 2, 2, p.sk);
  r(-3, -19, 6, 6, p.sk); r(-3, -19, 6, p.pr === 'ant' ? 0 : 2, p.hr);
  if (o.dead) { r(-2, -16, 1, 1, C.ink); r(1, -16, 1, 1, C.ink); r(-1, -14, 2, 1, C.ink); }
  else { r(-2, -16, 1, 2, C.ink); r(1, -16, 1, 2, C.ink); }
  r(-3, -1, 2, 1, '#111'); r(1, -1, 2, 1, '#111');
  g.restore();
}

function man(x, y, u, p, o = {}) {
  const k = p.id;
  const n = k && (k + (o.lie ? '_lie' : ''));
  if (!n || !ok(n)) return man0(x, y, u, p, o);
  const hu = o.lie && k === (G.p || {}).id && G.pump && T() - G.pump < 0.14 && ok(`${k}_hurt`);
  const i = IM[hu ? `${k}_hurt` : n];
  const s = (u / 12) * (o.lie ? 1.4 : 1);
  const w = i.width * s;
  const h = i.height * s;
  o.lie ? g.drawImage(i, x - w / 2, y - h / 2, w, h) : g.drawImage(i, x - w / 2, y - h, w, h);
}
const lay = (cx, y, u, p, dead = 1) => man(ok(`${p.id || ''}_lie`) ? cx : cx + 10 * u, y, u, p, { lie: 1, dead });

/* 預先繪製備援背景與掃描線 */
const bgc = document.createElement('canvas');
bgc.width = W * 2;
bgc.height = H * 2;
(() => {
  const b = bgc.getContext('2d');
  const r = (x, y, w, h, c) => { b.fillStyle = c; b.fillRect(x, y, w, h); };
  b.scale(2, 2);
  ['#14102b', '#1d1740', '#2a1f55', '#3a2a6a'].forEach((c, i) => r(0, i * 80, W, 80, c));
  r(0, 440, W, 200, '#2b2640');
  r(0, 440, W, 8, '#5a5480');
})();
loadAsset('bg').then((i) => {
  if (i.naturalWidth) {
    const b = bgc.getContext('2d');
    b.imageSmoothingEnabled = true;
    b.drawImage(i, 0, 0, W, H);
  }
});

const slc = document.createElement('canvas');
slc.width = W;
slc.height = H;
(() => {
  const b = slc.getContext('2d');
  b.fillStyle = '#0002';
  for (let y = 0; y < H; y += 3) b.fillRect(0, y, W, 1);
})();

/* ---------- 狀態與粒子 ---------- */
let st = 'load';
let t0 = 0;
let G = {};
let dt = 0;
let lt = 0;
let shake = 0;
let flash = null;
let best = 0;
let BN = null;
let zoom = 0;
let pickPage = 0;
let lastShareUrl = '';
let wakeTimers = [];
const RG = [];
const FT = [];
const PA = [];
const ptrs = new Set();
const P = {};

try { best = +localStorage.cprBest || 0; } catch (e) {}
function clearWakeTimers() { wakeTimers.forEach(clearTimeout); wakeTimers = []; }
const go = (s) => { clearWakeTimers(); st = s; t0 = T(); };
const fx = (s, c, x = 180, y = 400) => FT.push({ s, c, x, y, t: T() });
const spark = (x, y, c, n = 8) => { for (; n--;) PA.push({ x, y, vx: (Math.random() - 0.5) * 200, vy: -Math.random() * 200, l: 0.5, c }); };
const shk = (d) => { if (!RM) shake = T() + d; };
const fl = (c, d = 0.25) => { if (!RM) flash = { c, t: T(), d }; };
const vib = (p) => { try { if (!muted && navigator.vibrate) navigator.vibrate(p); } catch (e) {} };

const FAM = ['家屬：「你剛剛有看過教學嗎？」', '路人：「我拍到了，要傳群組嗎？」', '家屬：「說好的 AED 呢？」', '總醫師：「下次先深呼吸。」'];
let TUT = 0;
try { TUT = +localStorage.cprTut2 || 0; } catch (e) {}
const ORDER = [5, 4, 6, 0, 1, 7, 8, 3, 2, 9];
const DIF = [
  [0.08, 0.075, 0.14, 1.6, 0, 0.5], [0.15, 0.07, 0.13, 1.8, 0.15, 0.6], [0.2, 0.065, 0.12, 2, 0.15, 0.7],
  [0.24, 0.062, 0.115, 2.2, 0.2, 0.8], [0.28, 0.058, 0.11, 2.4, 0.3, 0.9], [0.3, 0.055, 0.105, 2.5, 0.35, 1],
  [0.36, 0.052, 0.1, 2.6, 0.4, 1.05], [0.3, 0.05, 0.098, 2.7, 0.45, 1.1], [0.34, 0.048, 0.095, 2.8, 0.6, 1.15],
  [0.38, 0.045, 0.09, 3, 0.7, 1.25]
];
let RUN = { st: 0, total: 0, practice: false };

function mkD0(i, l) {
  const d = DIF[i];
  return {
    dec: Math.min(0.5, d[0] + 0.05 * l),
    w: [Math.max(0.04, (d[1] - 0.004 * l) * 0.92), Math.max(0.08, (d[2] - 0.006 * l) * 0.92)],
    hd: (d[3] + 0.3 * l) * 1.25,
    off: Math.min(0.8, d[4] + 0.15 * l),
    dr: (d[5] + 0.15 * l) * 1.4
  };
}

function mkD(i, l) {
  const o = mkD0(i, l);
  const e = [[0.5, 0.5, 1.45], [0.6, 0.6, 1.35], [0.85, 0.85, 1.15]][RUN.st] || [1, 1, 1];
  o.hd *= e[0]; o.dr *= e[1]; o.w = o.w.map((v) => v * e[2]);
  return o;
}

const LK = () => [1.3, 1.3, 1.1, 1, 0.9, 0.8][Math.min(RUN.st, 5)];
const QT = () => 2.6 - Math.min(RUN.st, 6) * 0.2;
const CL = () => 2 + Math.min(RUN.st, 4) * 0.25;

function begin() {
  if (TUT) newRun(PT[ORDER[0]]);
  else { G = { tp: 0 }; go('tut'); }
}

function startGame() {
  RUN = { st: 0, total: 0, practice: false };
  if (CAL == null && A) calStart(0);
  else begin();
}

function nextStage() {
  RUN.total += G.score;
  RUN.st++;
  newRun(PT[ORDER[RUN.st % 10]]);
}

function newRun(p) {
  const target = p || PT[(Math.random() * PT.length) | 0];
  preloadStage(target);
  G = {
    d: mkD(RUN.st % 10, (RUN.st / 10) | 0),
    p: target,
    hp: 50,
    stam: 100,
    score: 0,
    combo: 0,
    mx: 0,
    perf: 0,
    good: 0,
    seen: 0,
    ads: 0,
    taps: [],
    ci: 0,
    cons: 0,
    q: [],
    taps2: 0,
    id: (Math.random() * 9e5 + 1e5) | 0
  };
  go('walk');
}

/* ---------- 輸入處理 (含鍵盤操作) ---------- */
const xy = (e) => [(e.clientX - cvRect.left) / cvRect.width * W, (e.clientY - cvRect.top) / cvRect.height * H];
const AD_URL = 'https://uplcm.com/4/12128613';
let adGo = 0;

cv.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  initA();
  const [x, y] = xy(e);
  ptrs.add(e.pointerId);
  for (let i = B.length; i--;) {
    const b = B[i];
    if (x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h) {
      S.ui();
      b.fn();
      return;
    }
  }
  P.sx = P.x = x;
  P.on = 1;
  tap(x, y);
});

cv.addEventListener('pointermove', (e) => { if (P.on) P.x = xy(e)[0]; });

const up = (e) => {
  if (adGo) {
    adGo = 0;
    const win = window.open(AD_URL, '_blank', 'noopener,noreferrer');
    if (!win) location.href = AD_URL;
  }
  ptrs.delete(e.pointerId);
  if (!ptrs.size) {
    if (P.on && st === 'qte2') swipe(P.x - P.sx);
    P.on = 0;
  }
};
addEventListener('pointerup', up);
addEventListener('pointercancel', up);
addEventListener('blur', () => { ptrs.clear(); P.on = 0; });
addEventListener('contextmenu', (e) => e.preventDefault());

// 鍵盤支援：左/Z/A = 愛心，右/X/D = 骷髏，Space/Enter = 拍肩或選單主按鈕
addEventListener('keydown', (e) => {
  const modal = document.getElementById('o');
  if (modal && modal.open) return;
  if (e.repeat) return;
  initA();
  const k = e.key.toLowerCase();
  if (st === 'cpr') {
    if (k === 'arrowleft' || k === 'z' || k === 'a') { e.preventDefault(); pump(0); }
    else if (k === 'arrowright' || k === 'x' || k === 'd') { e.preventDefault(); pump(1); }
  } else if (st === 'qte1' && (k === ' ' || k === 'enter')) {
    e.preventDefault();
    tap(180, 400);
  } else if (st === 'qte2') {
    if (k === 'arrowleft' || k === 'a') { e.preventDefault(); swipe(-80); }
    else if (k === 'arrowright' || k === 'd') { e.preventDefault(); swipe(80); }
  } else if (st === 'cal' && (k === ' ' || k === 'enter')) {
    e.preventDefault();
    calTap();
  } else if ((k === 'enter' || k === ' ') && B.length) {
    e.preventDefault();
    S.ui();
    B[0].fn();
  }
});

document.addEventListener('visibilitychange', () => {
  ptrs.clear();
  P.on = 0;
  if (A) { document.hidden ? A.suspend() : A.resume(); }
  if (st === 'ad') {
    if (document.hidden) G.away = 1;
    else if (G.away && !G.back) G.back = T();
  }
  if (!document.hidden && !rafId) {
    lt = T();
    rafId = requestAnimationFrame(loop);
  }
});

document.getElementById('o-close').addEventListener('click', () => {
  const modal = document.getElementById('o');
  if (typeof modal.close === 'function') modal.close();
  else modal.removeAttribute('open');
});

function tap(x, y) {
  if (st === 'cal') return calTap();
  if (st === 'cpr') pump(x < 180 ? 0 : 1);
  else if (st === 'aed' && G.ph < 2) G.pump = T();
  else if (st === 'qte1' && Math.abs(y - 400) < 120 && !G.done) {
    G.taps2++;
    S.ok(1);
    spark(x, y, C.amber);
    fx('先生！你還好嗎！', C.mint, x, y - 30);
    if (G.taps2 >= 3) {
      G.cons = 1;
      G.done = 1;
      fl('#ffffff', 0.2);
      go('qte2');
      qNext();
    }
  }
}

/* ---------- 按壓判定與連擊回體力 ---------- */
const RY = 490;
function res(n, k, s, c) {
  if (!n.o) G.taps.push(T());
  n.r = k;
  G.seen++;
  G.combo++;
  G.mx = Math.max(G.mx, G.combo);
  G.score += (k === 2 ? 100 : 50) + G.combo * 5;
  G.hp = Math.min(100, G.hp + (k === 2 ? 2 : 0.8));
  G.stam = Math.min(100, G.stam + (k === 2 ? 1.5 : 0));
  if (k === 2) G.perf++;
  else G.good++;
  mel(k, n.t);
  if (k === 2) S.ok(1);
  vib(k === 2 ? 14 : 7);
  fx(s, c, 180 + (Math.random() - 0.5) * 60, RY - 50);
  spark(180, RY, c, k === 2 ? 18 : 8);
  RG.push({ t: T(), c, k });
  if (G.combo > 0 && G.combo % 20 === 0) {
    G.stam = Math.min(100, G.stam + 15);
    S.heal();
    BN = { s: '💉 腎上腺素 +15%', t: T() };
  } else if (G.combo % 10 === 0) {
    BN = { s: `${G.combo} COMBO!`, t: T() };
  }
  if (k === 2) zoom = T();
}

function pen(s, h = 7, sm = 13) {
  vib([30, 40, 30]);
  G.combo = 0;
  G.hp -= h;
  G.stam -= sm;
  shk(0.25);
  S.bad();
  fx(s, C.red, 180 + (Math.random() - 0.5) * 60, RY - 50);
}

function pump(sd) {
  const t = T();
  G.pump = t;
  (G.bs = G.bs || [0, 0])[sd] = t;
  let b = null;
  let bd = 9;
  let w = null;
  let wd = 9;
  for (const n of G.notes) {
    if (!n.r) {
      const a = Math.abs(t - n.t);
      if (a >= 0.23) continue;
      if ((n.dec ? 1 : 0) === sd) { if (a < bd) { bd = a; b = n; } }
      else if (a < wd) { wd = a; w = n; }
    }
  }
  if (!b) {
    if (w) { w.r = -1; G.seen++; return pen(w.dec ? '骷髏要按右邊！' : '愛心要按左邊！', 8, 15); }
    return pen('別亂壓！', 3, 8);
  }
  const d = t - b.t;
  const a = Math.abs(d);
  if (a < G.d.w[0]) res(b, 2, 'PERFECT!', C.amber);
  else if (a < G.d.w[1]) res(b, 1, d < 0 ? 'GOOD 偏快' : 'GOOD 偏慢', C.mint);
  else { b.r = -1; G.seen++; pen(d < 0 ? '太快了！' : '太慢了！'); }
}

/* ---------- 流程 ---------- */
const PAT = [
  ['H.H.S.S.', 'H.S.H.S.', 'H.H.H.S.', 'S.S.H.H.', 'H.S.S.H.', 'HHS.S.H.'],
  ['HH.SS.H.', 'H.HHS.SS', 'HHS.SSH.', 'H.SSH.HH', 'HHH.S.S.', 'S.SSH.HH'],
  ['HHSSHHSS', 'HHH.SSS.', 'H.HHS.SS', 'HSHSHSHS', 'HHHSSSH.', 'SSHHH.SS', 'HH.HHSS.']
];
const EZ = [
  ['H.H.H.H.', 'H...H...', 'H.H.S.H.', 'H...S...'],
  ['H.H.S.S.', 'H.S.H.S.', 'S.S.H.H.', 'H.H.H.S.', 'H...S...']
];

function mkNotes(n, base) {
  const tier = RUN.st < 2 ? -1 : Math.min(2, (RUN.st - 1) >> 1);
  const pool = tier < 0 ? EZ[RUN.st] : PAT[tier];
  let a = pool[(Math.random() * pool.length) | 0];
  let b = a;
  for (let i = 0; b === a && i < 9; i++) b = pool[(Math.random() * pool.length) | 0];
  const bars = Math.ceil(n / 4);
  const N = [];
  for (let i = 0; i < bars; i++) {
    if (i && i % 2 === 0) { a = b; b = pool[(Math.random() * pool.length) | 0]; }
    const p = i % 4 < 2 ? a : b;
    for (let j = 0; j < 8; j++) if (p[j] !== '.') N.push({ t: base + 2 + i * 2 + j * 0.25, r: 0, dec: p[j] === 'S' ? 1 : 0 });
  }
  return N;
}

function mkOld(old, base) {
  const f = old[0].t;
  return old.map((o) => ({ t: base + 2 + (o.t - f), r: 0, dec: o.dec }));
}

function beginCPR(n, old) {
  const base = RT() + 0.25;
  const p = G.p;
  G.base = base;
  G.notes = old ? mkOld(old, base) : mkNotes(n, base);
  M.t0 = base;
  M.s = 0;
  M.y = PT.indexOf(p);
  G.mi = 0;
  M.on = 1;
  startBgmTimer();
  G.lt = T();
  go('cpr');
}

function endCycle() {
  G.ci++;
  stopBgmTimer();
  G.notes = [];
  G.ph = 0;
  G.pt = T();
  G.sd = 0;
  G.ecgLast = -1;
  go('aed');
}

function startRun() {
  G.ok119 = G.q[0];
  G.aed = G.q[1];
  G.hp = 28 + G.cons * 5 + (G.ok119 ? 5 : 0) + (G.aed ? 3 : 0);
  const x = Math.min(RUN.st, 5) * 2;
  G.cyc = (G.aed ? [16, 20, 24] : [26, 24]).map((n) => n + x);
  beginCPR(G.cyc[0]);
}

const qNext = () => { G.dir = Math.random() < 0.5 ? -1 : 1; G.qt0 = T(); };
function swipe(dx) {
  if (G.q.length > 1 || Math.abs(dx) < 50) return;
  const isOk = Math.sign(dx) === G.dir;
  G.q.push(isOk);
  S.ok(isOk);
  fx(isOk ? '收到！' : '路人搞錯方向…', isOk ? C.mint : C.red, 180, 300);
  if (G.q.length < 2) qNext();
  else G.qEnd = T();
}

function showAd(cb) {
  if (window.CPR_ADS && window.CPR_ADS.showRewarded) return window.CPR_ADS.showRewarded(cb);
  G.cb = cb;
  G.away = 0;
  G.back = 0;
  adGo = 1;
  go('ad');
}

function end(k) {
  stopBgmTimer();
  G.k = k;
  if (k !== 'win') {
    const cy = G.cyc || [];
    const rem = (st === 'aed' ? cy.slice(G.ci) : cy.slice(G.ci + 1)).reduce((a, b) => a + b, 0) + (G.notes || []).filter((n) => !n.r).length;
    G.left = Math.max(1, Math.round(rem * 0.5 + 3));
    G.fam = FAM[(Math.random() * FAM.length) | 0];
    fl('#ff3b4e', 0.5);
    shk(0.4);
  }
  const gs = [];
  G.taps.forEach((x, i) => { const d = x - G.taps[i - 1]; if (i && d > 0.35 && d < 0.7) gs.push(d); });
  G.bpm = gs.length ? Math.round(60 * gs.length / gs.reduce((a, b) => a + b)) : 0;
  G.acc = (G.perf + G.good * 0.7) / Math.max(1, G.seen);
  G.ribs = k === 'win' ? Math.max(1, Math.min(6, (G.perf / 10) | 0)) : 0;
  G.gr = k === 'shock' ? 'F' : (k === 'dead' ? 'D' : (G.acc >= 0.9 ? 'S' : (G.acc >= 0.75 ? 'A' : (G.acc >= 0.55 ? 'B' : 'C'))));
  G.v = {
    S: `完美救回！但你壓斷了${G.p.s} ${G.ribs} 根肋骨。`,
    A: '搶救成功。節奏穩得像節拍器，總醫師想把你挖角。',
    B: '救回來了，但節奏時快時慢，病人說他是被吵醒的。',
    C: '節奏太慢，死神已經把人帶走一半了，給過。',
    D: '宣告不治。家屬問：剛剛那是 CPR，還是在拍西瓜？',
    F: 'AED 都喊 Clear 了你還不放手，現在換你躺下了。'
  }[G.gr];
  try {
    G.tot = RUN.total + G.score;
    best = Math.max(best, G.tot);
    localStorage.cprBest = best;
  } catch (e) {}
  if (k === 'win') S.win();
  go(k === 'win' ? 'wake' : 'res');
}

/* ---------- 畫面渲染 ---------- */
const BK = { '#5cff8a': 'bar_mint', '#ffc83d': 'bar_amber', '#ff3b4e': 'bar_red', '#5cc8ff': 'bar_blue' };
function bar(l, y, v, c) {
  txt(l, 14, y + 6, 12, C.paper, 'left');
  const f = Math.max(0, Math.min(1, v / 100));
  const k = BK[c];
  if (ok('bar_frame') && ok(k)) {
    s3(IM.bar_frame, 54, y - 4, 300, 20);
    if (f > 0) {
      const i = IM[k];
      g.drawImage(i, 0, 0, i.width * f, i.height, 64, y + 1, 276 * f, 10);
    }
  } else {
    R_(60, y, 286, 12, '#000');
    R_(62, y + 2, 282 * f, 8, c);
  }
}

function hud() {
  bar('生存值', 12, G.hp, G.hp > 60 ? '#5cff8a' : (G.hp > 30 ? C.amber : C.red));
  bar('體力', 34, G.stam, '#5cc8ff');
  txt(`分數 ${G.score}`, 14, 66, 14, C.paper, 'left');
  txt(`連擊 ${G.combo}`, 346, 66, 14, C.amber, 'right');
  txt(RUN.practice ? `練習：${G.p.s}` : `第 ${RUN.st + 1} 關`, 180, 66, 14, C.mint);
}

/* 藍手套醫護雙手交疊動畫 */
function drawGlovedHands(cx, cy, pressOffset) {
  g.save();
  g.translate(cx, cy + pressOffset);
  const scale = pressOffset > 0 ? 0.94 : 1;
  g.scale(scale, scale);

  // 救護袖口與前臂
  g.fillStyle = '#1e3a5f';
  g.beginPath(); g.roundRect(-14, -44, 28, 22, 6); g.fill();
  g.fillStyle = '#ffffff';
  g.fillRect(-14, -26, 28, 4);

  // 下層左手藍手套
  g.fillStyle = '#2563eb';
  g.strokeStyle = '#0f172a';
  g.lineWidth = 2;
  g.beginPath(); g.roundRect(-20, -22, 40, 24, 10); g.fill(); g.stroke();

  // 上層交疊右手藍手套
  g.fillStyle = '#60a5fa';
  g.beginPath(); g.roundRect(-16, -18, 32, 20, 8); g.fill(); g.stroke();

  // 指節紋路
  g.strokeStyle = '#1d4ed8';
  g.lineWidth = 1.5;
  for (let i = -8; i <= 8; i += 8) {
    g.beginPath(); g.moveTo(i, -12); g.lineTo(i, -2); g.stroke();
  }
  g.restore();
}

const CR = [['by0', 'by2'], ['by1', 'by0'], ['by2', 'by1']];
function crowd(p) {
  const i = PT.indexOf(p);
  return [0, 1].map((j) => (ok(`cr_${p.id}_${j}`) ? `cr_${p.id}_${j}` : CR[i % 3][j]));
}

function scene(t, pm, rest) {
  R_(90, 600, 190, 8, '#0007');
  const bb = Math.abs(Math.sin((t - (G.base || 0)) * 4 * Math.PI)) * 6;
  const cw = crowd(G.p);
  man(44, 440 - bb, 4, { ...B0, id: cw[0] });
  man(316, 440 - bb, 4, { ...B0, id: cw[1] });
  lay(180, 548, 7, G.p, !G.rev);
  const d = pm && t - pm < 0.1 ? 14 : 0;
  if (!rest) drawGlovedHands(180, 526, d);
}

function dTitle() {
  if (ok('key')) g.drawImage(IM.key, 0, 0, W, H);
  else { R_(0, 0, W, H, '#14102b'); glow('CPR 搶救大作戰', 180, 200, 34, C.pink); }

  // 底部漸層遮罩，確保文字與封面救護員不互相干擾
  const gr = g.createLinearGradient(0, 420, 0, H);
  gr.addColorStop(0, '#0a082000');
  gr.addColorStop(0.28, '#0a0820cc');
  gr.addColorStop(1, '#0a0820f2');
  g.fillStyle = gr;
  g.fillRect(0, 420, W, H - 420);

  const so = (s, x, y, sz, c) => {
    g.font = `900 ${sz}px ${FF}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = sz / 3 + 2;
    g.strokeStyle = '#0a0820';
    g.strokeText(s, x, y);
    g.fillStyle = c;
    g.fillText(s, x, y);
  };

  ['點肩膀、滑動指派路人幫忙', '愛心點左邊（◀/Z）、骷髏點右邊（▶/X）', '聽到 CLEAR 立刻放手！'].forEach((s, i) => so(s, 180, 456 + i * 22, 13, C.paper));
  btn('開始值班', 36, 532, 186, 52, C.pink, startGame, '#fff', 22);
  btn('選角練習', 230, 532, 94, 52, C.amber, () => { pickPage = 0; go('pick'); }, C.ink, 15);
  so(`最高分 ${best}`, 180, 602, 13, C.mint);
  so('開發者 Threads @alexchiencsl', 180, 624, 11, C.paper);
  B.push({ x: 70, y: 614, w: 220, h: 20, fn: () => { window.open('https://www.threads.net/@alexchiencsl', '_blank', 'noopener,noreferrer'); } });
  btn('校正延遲', 196, 12, 72, 28, '#3b3556', () => { initA(); calStart(1); }, C.paper, 12);
  btn(muted ? '音效 關' : '音效 開', 276, 12, 72, 28, '#3b3556', () => { muted = !muted; if (mst) mst.gain.value = muted ? 0 : 1; }, C.paper, 12);
}

function dLoad() {
  R_(0, 0, W, H, '#0a0820');
  const f = CORE_KEYS.filter((k) => ok(k)).length / CORE_KEYS.length;
  glow('CPR 搶救大作戰', 180, 250, 26, C.pink);
  txt(`載入中… ${Math.round(f * 100)}%`, 180, 330, 16, C.paper);
  R_(60, 360, 240, 14, '#000');
  R_(62, 362, 236 * f, 10, C.mint);
  if (f >= 1 || performance.now() > 5000) go('title');
}

function calStart(manMode) {
  initA();
  const b = RT() + 1.2;
  G = { man: manMode, cb: b, ds: [], hit: {} };
  for (let i = 0; i < 12; i++) tone(1000, b + i * 0.5, 0.05, 'square', 0.15);
  go('cal');
}

function calTap() {
  const r = RT();
  const i = Math.round((r - G.cb) / 0.5);
  const d = r - (G.cb + i * 0.5);
  if (i >= 2 && i < 12 && !G.hit[i] && Math.abs(d) < 0.35) {
    G.hit[i] = 1;
    G.ds.push(d);
  }
}

function dCal() {
  const r = RT();
  const e = r - G.cb;
  R_(0, 0, W, H, '#0a0820f0');
  txt('延遲校正', 180, 100, 28, C.amber);
  txt('跟著節拍點螢幕（或按空白鍵）10 次', 180, 145, 14, C.paper);
  txt('戴耳機或藍牙時更重要', 180, 170, 12, C.mint);
  const ph = (((e % 0.5) + 0.5) % 0.5) / 0.5;
  g.strokeStyle = '#fff';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(180, 330, 26 + (1 - ph) * 14, 0, 7);
  g.stroke();
  for (let i = 0; i < 10; i++) R_(90 + i * 18, 420, 12, 12, i < G.ds.length ? C.mint : '#3b3556');
  if (G.done) {
    txt(`偏移 ${Math.round(CAL * 1000)} ms`, 180, 480, 18, C.amber);
    if (r > G.done + 1.2) G.man ? go('title') : begin();
  } else if (e > 6.8 || G.ds.length >= 10) {
    if (G.ds.length >= 5) {
      const q = [...G.ds].sort((a, b) => a - b);
      CAL = Math.max(-0.05, Math.min(0.45, q[q.length >> 1]));
      try { localStorage.cprCal = CAL; } catch (x) {}
      G.done = r;
    } else {
      txt('偵測不到點擊，請再試一次', 180, 480, 15, C.red);
      if (e > 8.5) calStart(G.man);
    }
  }
  btn('略過', 130, 560, 100, 40, '#3b3556', () => (G.man ? go('title') : begin()), C.paper, 15);
}

function dWake(t) {
  const e = t - t0;
  const id = G.p.id;
  const last = RUN.st % 10 === 9;
  if (!G.cf) {
    G.cf = 1;
    vib([40, 60, 40]);
    for (let i = 0; i < 4; i++) {
      wakeTimers.push(setTimeout(() => {
        if (st === 'wake') spark(50 + i * 85, 300, [C.amber, C.pink, C.mint, '#fff'][i], 16);
      }, i * 250));
    }
  }
  man(70, 585, 6, HERO);
  man(305, 585, 5, { ...B0, id: crowd(G.p)[1] });
  if (ok(`${id}_rev`)) {
    const r = IM[`${id}_rev`];
    const s = 7 / 12;
    const w = r.width * s;
    const h = r.height * s;
    g.drawImage(r, 190 - w / 2, 585 - h + Math.sin(t * 5) * 2, w, h);
  } else man(190, 585, 7, G.p);
  ico('heart', 180, 215 + Math.sin(t * 4) * 6, 56 + Math.sin(t * 8) * 4);
  glow(last ? '全部救回！' : '救回來了！', 180, 100, 36, C.amber);
  txt(last ? '你是今晚最強的休假醫護' : '自主循環恢復（ROSC）', 180, 142, 15, C.paper);
  R_(40, 320, 280, 58, '#fff');
  R_(176, 378, 12, 10, '#fff');
  wrap(G.p.ep, 52, 338, 256, 13, C.ink, 18);
  if (e > 1.2) btn('查看病歷', 90, 590, 180, 46, C.pink, () => go('res'), '#fff', 20);
}

function dTut(t) {
  R_(0, 0, W, H, '#0a0820ee');
  const p = G.tp;
  const D = [
    ['愛心 ＝ 點左邊', '愛心落到圈圈時，點左半邊螢幕（或按 ◀ / Z）'],
    ['骷髏 ＝ 點右邊', '骷髏落到圈圈時，點右半邊螢幕（或按 ▶ / X）'],
    ['看到 CLEAR 立刻放手！', '手指離開螢幕，否則電到你自己']
  ][p];
  txt(D[0], 180, 90, 26, C.amber);
  const ph = t % 1;
  if (p < 2) {
    g.strokeStyle = ph > 0.9 ? C.amber : '#fff';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(180, 380, ph > 0.9 ? 32 : 26, 0, 7);
    g.stroke();
    (p ? skull : heart)(180, 160 + ph * 220, 3);
    if (ph > 0.88) txt(p ? '點右邊 ▶' : '◀ 點左邊', 180, 300, 28, p ? '#b79cff' : C.red);
  } else {
    R_(50, 190, 260, 150, Math.floor(t * 6) % 2 ? '#ff3b4e' : '#7a0010');
    txt('CLEAR!', 180, 245, 56, '#fff');
    txt('✋ 手離開螢幕', 180, 308, 22, '#fff');
  }
  txt(D[1], 180, 460, 13, C.paper);
  for (let i = 0; i < 3; i++) R_(162 + i * 14, 490, 8, 8, i === p ? C.pink : '#3b3556');
  btn(p < 2 ? '下一步' : '開始值班', 70, 520, 220, 52, C.pink, () => {
    if (p < 2) G.tp++;
    else { TUT = 1; try { localStorage.cprTut2 = 1; } catch (e) {} newRun(PT[ORDER[0]]); }
  }, '#fff', 22);
}

/* 自由選關／練習模式 (支援全部 10 位角色分頁瀏覽) */
function dPick() {
  R_(0, 0, W, H, '#14102bee');
  txt('自由練習：今天要救誰？', 180, 44, 22, C.amber);
  const perPage = 4;
  const totalPages = Math.ceil(PT.length / perPage);
  const list = PT.slice(pickPage * perPage, pickPage * perPage + perPage);
  list.forEach((p, i) => {
    const y = 84 + i * 112;
    const idx = PT.indexOf(p);
    if (!IM[p.id]) loadAsset(p.id);
    btn('', 24, y, 312, 98, '#2b2640', () => {
      RUN = { st: idx, total: 0, practice: true };
      newRun(p);
    });
    man(58, y + 88, 2.6, p);
    txt(p.n, 102, y + 24, 15, C.paper, 'left');
    txt(p.d || '★★ 中等', 102, y + 50, 13, C.amber, 'left');
    txt(`♪ ${STY[idx].n}`, 102, y + 74, 12, C.mint, 'left');
  });
  if (pickPage > 0) btn('◀ 上頁', 24, 550, 96, 42, '#3b3556', () => { pickPage--; }, C.paper, 14);
  btn('返回', 132, 550, 96, 42, C.pink, () => go('title'), '#fff', 15);
  if (pickPage < totalPages - 1) btn('下頁 ▶', 240, 550, 96, 42, '#3b3556', () => { pickPage++; }, C.paper, 14);
  txt(`第 ${pickPage + 1} / ${totalPages} 頁`, 180, 612, 12, C.paper);
}

function dWalk(t) {
  const pr = Math.min(1, (t - t0) / 2.6);
  const f = pr > 0.7;
  txt(RUN.practice ? '自由練習' : `第 ${RUN.st + 1} 關`, 180, 50, 30, C.amber);
  txt('休假中，路過街頭…', 180, 88, 18, C.paper);
  if (f) {
    txt('有人倒下了！！', 180, 120, 26, C.red);
    lay(270, 585, 6, G.p);
  } else {
    man(270, 585, 6, G.p);
    R_(180, 380, 170, 34, '#fff');
    R_(250, 414, 10, 10, '#fff');
    txt(G.p.say, 265, 397, 13, C.ink, 'center', null);
  }
  man(-20 + pr * 200, 585, 6, HERO);
  txt(`遇到：${G.p.n}`, 180, 170, 16, C.amber);
  if (pr >= 1) go('qte1');
}

function dQte1(t) {
  const e = t - t0;
  txt('病患倒下了！', 180, 90, 28, C.amber);
  txt('快拍他的肩膀，連點 3 下', 180, 130, 16, C.paper);
  lay(180, 400, 7, G.p);
  const bounce = Math.sin(t * 14) * 6;
  txt('👆 連點拍肩', 180, 326 + bounce, 18, C.amber);
  for (let i = 0; i < 3; i++) R_(140 + i * 30, 520, 20, 20, i < G.taps2 ? C.mint : '#3b3556');
  R_(40, 570, 280 * (1 - e / 4), 8, C.red);
  if (e > 4 && !G.done) {
    G.done = 1;
    G.cons = 0;
    fx('反應太慢…', C.red, 180, 300);
    go('qte2');
    qNext();
  }
}

function dQte2(t) {
  const n = G.q.length;
  if (n > 1) {
    txt(`119 ${G.q[0] ? '✔' : '✘'}　AED ${G.q[1] ? '✔' : '✘'}`, 180, 260, 26, C.paper);
    if (t > G.qEnd + 1) startRun();
    return;
  }
  const e = t - G.qt0;
  if (e > QT()) {
    G.q.push(false);
    fx('沒人理你…', C.red, 180, 300);
    if (G.q.length < 2) qNext();
    else G.qEnd = t;
    return;
  }
  txt(n ? '你！去拿 AED！' : '你！去打 119！', 180, 110, 28, C.amber);
  txt(n ? '⚡' : '📞', 180, 190, 48, C.paper, 'center', null);
  const dx = P.on ? Math.max(-120, Math.min(120, P.x - P.sx)) : 0;
  man(180 + dx, 440, 7, { ...B0, id: crowd(G.p)[n] });
  lay(180, 560, 3, G.p);
  const slideOffset = Math.sin(t * 10) * 10 * G.dir;
  txt(G.dir < 0 ? '◀◀ 往左滑指派' : '往右滑指派 ▶▶', 180 + slideOffset, 500, 24, Math.floor(t * 4) % 2 ? C.amber : C.paper);
  R_(40, 600, 280 * (1 - e / QT()), 8, C.red);
}

const DM = ['感謝大哥的火箭！', '前排', '這是演的吧', '笑死', '+1', '求連結', '我也要壓'];
function mech(t) {
  const id = G.p.id;
  if (id === 'str') {
    DM.forEach((s, i) => {
      g.globalAlpha = 0.85;
      txt(s, W + 40 - ((t * 60 + i * 95) % (W + 220)), 130 + i * 52, 15, '#fff');
      g.globalAlpha = 1;
    });
  }
  if (id === 'chef') {
    const sp = ((t - G.base) / 3) % 1;
    if (sp > 0 && sp < 0.4) {
      g.globalAlpha = Math.sin((sp / 0.4) * Math.PI) * 0.78;
      R_(120, 200, 120, 200, '#eef');
      g.globalAlpha = 1;
    }
  }
}

function cprBtns(t) {
  // 判定圈與左右按鈕間的微弱導引軌道
  g.strokeStyle = '#ffffff26';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(164, RY + 24); g.lineTo(94, 574);
  g.moveTo(196, RY + 24); g.lineTo(266, 574);
  g.stroke();

  const bs = G.bs || [0, 0];
  [[0, 12, '#ff3b4e', heart], [1, 184, '#8a5cff', skull]].forEach(([i, x, c, fn]) => {
    const on = t - bs[i] < 0.12;
    g.globalAlpha = on ? 0.92 : 0.65;
    g.fillStyle = c;
    g.beginPath();
    g.roundRect(x, 574, 164, 56, 14);
    g.fill();
    g.globalAlpha = 1;
    g.lineWidth = 3;
    g.strokeStyle = on ? '#fff' : '#ffffffaa';
    g.stroke();
    fn(x + 82, 602, 3);
    txt(i ? '右 ▶' : '◀ 左', x + (i ? 132 : 32), 602, 13, '#fff', 'center', C.ink);
  });
}

function dCpr(t) {
  dt = Math.min(0.05, t - G.lt);
  G.lt = t;
  const e = t - G.base;
  const K = (RY - 130) / LK();
  scene(t, G.pump);
  beatFx(t);
  G.hp -= dt * (G.stam <= 0 ? G.d.hd * 2 : G.d.hd);
  G.stam -= dt * G.d.dr;
  R_(150, 120, 60, RY - 90, '#ffffff14');
  g.strokeStyle = '#fff';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(180, RY, 26 * (G.pump && t - G.pump < 0.12 ? 1.15 : 1), 0, 7);
  g.stroke();

  for (const n of G.notes) {
    if (!n.r && t > n.t + 0.2) { n.r = -1; G.seen++; pen('漏拍！', 7, 13); }
    if (!n.r) {
      const y = RY - (n.t - t) * K;
      if (y > 110 && y < RY + 40) {
        g.globalAlpha = G.p.id === 'dj' && y > 300 ? 0.12 : 1;
        (n.dec ? skull : heart)(180, y, 3);
        g.globalAlpha = 1;
      }
    }
  }
  const i = Math.floor(e / 0.5);
  if (e >= 0 && i < 4) txt(['3', '2', '1', '壓！'][i], 180, 280, 64, C.amber);
  mech(t);
  hud();
  cprBtns(t);
  if ((G.stam <= 0 || G.hp <= 12) && G.ads < 2) { stopBgmTimer(); go('rescue'); return; }
  if (G.hp <= 0) return end('dead');
  if (G.notes.every((n) => n.r) && t > G.notes[G.notes.length - 1].t + 0.1) endCycle();
}

function dAed(t) {
  dt = Math.min(0.05, t - lt);
  const e = t - G.pt;
  scene(t, G.pump, 1);
  if (ok('aed')) {
    const a = IM.aed;
    const w = a.width * 0.5;
    const h = a.height * 0.5;
    g.drawImage(a, 350 - w, 604 - h, w, h);
  } else {
    R_(30, 540, 50, 38, '#e23'); R_(36, 546, 38, 6, '#fff'); txt('⚡', 55, 566, 18, '#fff', 'center', null);
  }
  if (G.sd) {
    if (t > G.sd + 1) end('shock');
    txt('⚡ 觸電 ⚡', 180, 250, 40, '#fff');
    return;
  }
  G.hp -= dt;
  if (G.hp <= 0) return end('dead');
  if (G.ph === 0) {
    txt(G.aed ? 'AED 送到了！' : 'AED 姍姍來遲…', 180, 200, 28, C.amber);
    txt('貼上電擊貼片', 180, 240, 18, C.paper);
    if (e > 1.6) { G.ph = 1; G.pt = t; G.w = 1 + Math.random() * 1.1; G.ecgLast = -1; }
  } else if (G.ph === 1) {
    txt('心律分析中…', 180, 200, 28, C.mint);
    txt('保持按壓，等指示', 180, 240, 16, C.paper);
    R_(0, 300, W, 2, C.mint);
    const ecgStep = Math.floor(e / 0.45);
    if (ecgStep !== G.ecgLast) { G.ecgLast = ecgStep; S.ecg(); }
    if (e > G.w) { G.ph = 2; G.pt = t; vib(90); S.siren(); fl('#ff0000', 0.3); shk(0.3); }
  } else if (G.ph === 2) {
    const bl = RM ? 0 : Math.floor(e * 6) % 2;
    R_(0, 0, W, H, bl ? '#ff3b4eaa' : '#7a0010cc');
    txt('CLEAR!', 180, 230, 72, '#fff');
    txt('離開病患！手離開螢幕！', 180, 300, 22, '#fff');
    txt(Math.max(0, CL() - e).toFixed(1), 180, 370, 44, C.amber);
    g.strokeStyle = '#fff';
    g.lineWidth = 3;
    g.beginPath();
    for (let x = 0; x <= W; x += 6) g.lineTo(x, 430 + (Math.random() - 0.5) * 50);
    g.stroke();
    if (Math.floor(e * 4) !== Math.floor((e - dt) * 4)) S.siren();
    if (ptrs.size && e > (RUN.st > 1 ? 0.35 : 0.5)) {
      G.sd = t; vib([200, 60, 200]); S.shock(); fl('#ffffff', 0.4); shk(0.8); return;
    }
    if (e > CL()) {
      vib(120); S.shock(); fl('#ffffff', 0.3); spark(180, 540, C.amber, 24);
      G.score += 300; G.hp = Math.min(100, G.hp + 8);
      if (G.p.id === 'grim' && G.ci >= G.cyc.length && !G.dbl) {
        G.dbl = 1; G.ph = 1; G.pt = t; G.w = 0.35 + Math.random() * 0.4; G.ecgLast = -1;
      } else { G.ph = 3; G.pt = t; G.pump = t; }
    }
  } else {
    txt('放電完成！', 180, 200, 30, C.amber);
    txt(G.ci >= G.cyc.length ? '病患有反應了…' : '繼續按壓！', 180, 240, 18, C.paper);
    if (e > 1.2) G.ci >= G.cyc.length ? end('win') : beginCPR(G.cyc[G.ci]);
  }
  if (G.ph < 2) hud();
}

function dRescue(t) {
  scene(t, 0);
  hud();
  R_(0, 0, W, H, '#000b');
  txt(G.stam <= 0 ? '體力透支！' : '病患心跳快停了！', 180, 150, 30, C.red);
  txt('你的手已經抖到不行…', 180, 195, 15, C.paper);
  btn('📺 觀看廣告\n呼叫總醫師學長姐支援！', 24, 250, 312, 96, C.amber, () => showAd(() => {
    G.ads++;
    G.stam = 100;
    G.hp = Math.max(G.hp, 40) + 20;
    const n = G.notes.filter((x) => !x.r);
    n.length ? beginCPR(n.length, n) : endCycle();
  }), C.ink, 18);
  txt(`剩餘支援 ${2 - G.ads} 次`, 180, 376, 13, C.mint);
  btn('放棄急救', 100, 410, 160, 44, '#4a4468', () => end('dead'), C.paper, 15);
}

function adDone() { const f = G.cb; G.cb = null; if (f) f(true); }
function dAd(t) {
  R_(0, 0, W, H, '#000d');
  txt('廣告已在新分頁開啟', 180, 190, 24, C.paper);
  txt('看完後回到這裡', 180, 232, 16, C.mint);
  txt('總醫師學長就會來支援你', 180, 258, 16, C.mint);
  if (G.back) {
    const e = 2.5 - (t - G.back);
    txt(e > 0 ? String(Math.ceil(e)) : '✔', 180, 350, 60, C.amber);
    if (e <= 0) adDone();
  } else if (t - t0 > 6) {
    btn('我看完廣告了，繼續急救', 30, 310, 300, 52, C.amber, adDone, C.ink, 17);
  }
  btn('再開一次廣告', 30, 400, 140, 42, '#4a4468', () => { adGo = 1; }, C.paper, 14);
  btn('取消', 190, 400, 140, 42, '#4a4468', () => go('rescue'), C.paper, 14);
}

const GP = ['walk', 'qte1', 'qte2', 'cpr', 'aed', 'rescue', 'ad', 'wake'];
const row2 = (l, v, y) => { txt(l, 54, y, 12, '#2a2540', 'left', null); txt(v, 306, y, 12, '#2a2540', 'right', null); };

function drawRes() {
  g.drawImage(bgc, 0, 0, W, H);
  R_(0, 0, W, H, '#0a0820bb');
  const L0 = 54;
  const ink = '#2a2540';
  if (ok('clip')) g.drawImage(IM.clip, 15, 34, 330, 557);
  else { R_(15, 34, 330, 557, '#2b2640'); R_(46, 146, 268, 396, C.paper); }

  txt('急診病歷｜交班單', 180, 192, 16, '#1d3d9a', 'center', null);
  let y = 214;
  txt(`病歷號 CPR-${G.id} LV${(RUN.st % 10) + 1}`, L0, y, 11, '#554', 'left', null);
  txt(G.p.n, 306, y, 12, ink, 'right', null);
  y = wrap(`主訴：${G.p.cc}`, L0, y + 18, 250, 12, ink, 16);
  row2('到院前處置', `意識${G.cons ? '✔' : '✘'} 119${G.ok119 ? '✔' : '✘'} AED${G.aed ? '✔' : '✘'}`, y + 2);
  y += 16;
  R_(L0, y, 252, 1, '#99a');
  [
    ['按壓準確率', `${Math.round(G.acc * 100)}%`],
    ['平均速率', `${G.bpm || '--'} BPM（標準 100–120）`],
    ['最高連擊', `${G.mx}　PERFECT ${G.perf}`],
    ['關卡／總分', `${RUN.practice ? '自由練習' : `第 ${RUN.st + 1} 關`}／${RUN.total + G.score}（最高 ${best}）`]
  ].forEach((r, i) => row2(r[0], r[1], y + 14 + i * 19));
  y += 92;
  R_(L0, y, 252, 1, '#99a');
  y = wrap(`評語：${G.v}`, L0, y + 14, 250, 13, '#1d3d9a', 18);
  if (G.k === 'win') wrap(G.p.ep, L0, y + 2, 250, 11, '#554', 15);
  else {
    y = wrap(`差 ${G.left} 秒就過關了…`, L0, y + 2, 250, 12, '#b0203a', 16);
    wrap(G.fam, L0, y, 250, 11, '#554', 15);
  }
  if (ok(`pt_${G.p.id}`)) {
    R_(52, 474, 56, 56, ink);
    R_(54, 476, 52, 52, '#3b3556');
    g.drawImage(IM[`pt_${G.p.id}`], 54, 476, 52, 52);
    txt('到院狀態', 118, 492, 11, '#554', 'left', null);
    txt(G.k === 'win' ? '自主循環恢復' : (G.k === 'shock' ? '連你也送進急診' : '未能救回'), 118, 512, 13, ink, 'left', null);
  }
  if (ok(`st_${G.gr}`)) {
    g.save();
    g.translate(268, 502);
    g.rotate(-0.25);
    g.drawImage(IM[`st_${G.gr}`], -38, -38, 76, 76);
    g.restore();
  }

  if (X) {
    // 匯出分享模式：補齊底部海報標語
    txt('《CPR 搶救大作戰：BPM 120》', 180, 606, 14, C.amber, 'center');
    txt('你能救回幾個人？立即挑戰！', 180, 626, 12, C.paper, 'center');
  } else {
    const nextAction = RUN.practice ? () => go('pick') : (G.k === 'win' ? nextStage : startGame);
    const nextLabel = RUN.practice ? '回選角練習' : (G.k === 'win' ? (RUN.st % 10 === 9 ? '再挑戰一輪' : '下一關 ▶') : '再救一次！');
    btn(nextLabel, 20, 598, 155, 40, C.pink, nextAction, '#fff', 15);
    btn('📤 分享病歷', 185, 598, 155, 40, C.amber, share, C.ink, 16);
  }
}

function share() {
  const oc = document.createElement('canvas');
  oc.width = W * 2;
  oc.height = H * 2;
  const og = oc.getContext('2d');
  og.imageSmoothingEnabled = true;
  const sv = g;
  og.scale(2, 2);
  g = og;
  X = 1;
  drawRes();
  X = 0;
  g = sv;

  const showShareModal = (blob) => {
    if (!blob) return;
    if (lastShareUrl) URL.revokeObjectURL(lastShareUrl);
    lastShareUrl = URL.createObjectURL(blob);
    const o = document.getElementById('o');
    o.querySelector('img').src = lastShareUrl;
    if (typeof o.showModal === 'function') o.showModal();
    else o.setAttribute('open', '');
  };

  try {
    oc.toBlob(async (b) => {
      try {
        const f = new File([b], 'cpr-report.png', { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [f] })) {
          await navigator.share({ files: [f], text: `我在《CPR 搶救大作戰》拿到 ${G.gr} 級！${G.v}` });
          return;
        }
      } catch (e) { if (e.name === 'AbortError') return; }
      showShareModal(b);
    }, 'image/png');
  } catch (err) {
    showToastFallback();
  }
}

function showToastFallback() {
  const o = document.getElementById('o');
  if (typeof o.showModal === 'function') o.showModal();
}

/* ---------- 主迴圈 (背景自動暫停) ---------- */
let rafId = 0;
function frame() {
  const t = T();
  dt = Math.min(0.05, t - lt || 0);
  B.length = 0;
  g.setTransform(2, 0, 0, 2, 0, 0);
  const s = shake > t ? (Math.random() - 0.5) * 8 : 0;
  g.translate(s, s);
  if (t - zoom < 0.1) {
    const z = 1 + 0.03 * (1 - (t - zoom) / 0.1);
    g.translate(180, 320);
    g.scale(z, z);
    g.translate(-180, -320);
  }
  if (st !== 'res') {
    const pid = GP.includes(st) && G.p ? G.p.id : null;
    const b = pid && ok(`bg_${pid}`) ? IM[`bg_${pid}`] : null;
    if (b) {
      g.drawImage(b, 0, 0, W, H);
      const gr = g.createLinearGradient(0, 0, 0, 84);
      gr.addColorStop(0, '#0a0820b0');
      gr.addColorStop(1, '#0a082000');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, 84);
    } else {
      g.drawImage(bgc, 0, 0, W, H);
      if (pid) {
        g.globalAlpha = 0.18;
        R_(0, 0, W, H, NC[PT.indexOf(G.p)]);
        g.globalAlpha = 1;
      }
    }
  }
  ({
    title: dTitle, walk: dWalk, qte1: dQte1, qte2: dQte2, cpr: dCpr,
    aed: dAed, rescue: dRescue, ad: dAd, res: drawRes, pick: dPick,
    tut: dTut, wake: dWake, load: dLoad, cal: dCal
  })[st](t);
  lt = t;

  for (let i = RG.length; i--;) {
    const r = RG[i];
    const a = (t - r.t) / 0.4;
    if (a > 1) { RG.splice(i, 1); continue; }
    g.globalAlpha = 1 - a;
    g.strokeStyle = r.c;
    g.lineWidth = r.k === 2 ? 6 : 3;
    g.beginPath();
    g.arc(180, RY, 26 + a * (r.k === 2 ? 70 : 40), 0, 7);
    g.stroke();
    g.globalAlpha = 1;
  }
  if (BN) {
    const a = t - BN.t;
    if (a > 1) BN = null;
    else { g.globalAlpha = 1 - a * a; glow(BN.s, 180, 210 - a * 24, 30 + 8 * (1 - a), C.amber); g.globalAlpha = 1; }
  }
  for (let i = FT.length; i--;) {
    const f = FT[i];
    const a = (t - f.t) / 0.8;
    if (a > 1) { FT.splice(i, 1); continue; }
    g.globalAlpha = 1 - a * a;
    txt(f.s, f.x, f.y - a * 40, 20, f.c);
    g.globalAlpha = 1;
  }
  for (let i = PA.length; i--;) {
    const p = PA[i];
    p.l -= dt;
    if (p.l <= 0) { PA.splice(i, 1); continue; }
    p.x += p.vx * dt;
    p.vy += 500 * dt;
    p.y += p.vy * dt;
    R_(p.x, p.y, 4, 4, p.c);
  }
  if (flash) {
    const a = 1 - (t - flash.t) / flash.d;
    if (a <= 0) flash = null;
    else { g.globalAlpha = a * 0.7; R_(0, 0, W, H, flash.c); g.globalAlpha = 1; }
  }
  g.drawImage(slc, 0, 0);
}

function loop() {
  if (document.hidden) { rafId = 0; return; }
  frame();
  rafId = requestAnimationFrame(loop);
}
rafId = requestAnimationFrame(loop);

/* ---------- PWA Service Worker 註冊 ---------- */
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
