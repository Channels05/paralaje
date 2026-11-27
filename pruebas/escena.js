// Escena sintética para probar la alineación sin cámara: fondo, postes y una figura en tres profundidades.
// La cámara se desliza de lado con velocidad dispareja, temblor vertical y barrido de movimiento. Como la escena es
// inventada, se sabe dónde está la figura en cada cuadro (`truth`) y se puede medir el error de la app en píxeles.
// harsh = true: barrido fuerte (como un obturador muy lento); false: barrido normal.
window.makeScene = function (seed, harsh = false) {
  const N = 20, W = 675, H = 900, D = 110;
  let s0 = seed; const R = () => { s0 = (s0 * 1664525 + 1013904223) >>> 0; return s0 / 4294967296; };
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const bg = mk(1100, 1200); let g = bg.getContext('2d'); g.fillStyle = '#6a7d8c'; g.fillRect(0, 0, 1100, 1200);
  for (let i = 0; i < 900; i++) { g.fillStyle = `hsl(${R() * 360 | 0},${30 + R() * 40 | 0}%,${30 + R() * 40 | 0}%)`; g.fillRect(R() * 1100, R() * 1200, 6 + R() * 50, 6 + R() * 50); }
  const mid = mk(1100, 1200); g = mid.getContext('2d');
  for (let i = 0; i < 9; i++) { const x = 40 + i * 125 + R() * 30; g.fillStyle = `hsl(${R() * 360 | 0},45%,40%)`; g.fillRect(x, 250 + R() * 200, 46, 900); g.fillStyle = 'rgba(255,255,255,.5)'; for (let j = 0; j < 20; j++) g.fillRect(x + R() * 40, 300 + R() * 800, 5, 5); }
  const sub = mk(360, 700); g = sub.getContext('2d');
  g.fillStyle = '#d9a37a'; g.beginPath(); g.arc(180, 150, 110, 0, 7); g.fill(); g.fillStyle = '#2a4a6a'; g.fillRect(40, 280, 280, 420);
  for (let j = 0; j < 160; j++) { g.fillStyle = `rgba(${R() * 255 | 0},${R() * 255 | 0},${R() * 255 | 0},.85)`; const a = R() * 7, r = R() * 100; g.fillRect(180 + Math.cos(a) * r - 3, 150 + Math.sin(a) * r - 3, 6, 6); g.fillRect(50 + R() * 260, 290 + R() * 400, 7, 7); }
  const sp = [0, 0, 2, 6, 10, 14, 14, 6, 2, 8, 14, 16, 12, 8, 4, 2, 0, 0, 0, 0], tot = sp.reduce((a, b) => a + b); let acc = 0; const U = sp.map((v) => (acc += v) / tot);
  const shake = []; let sy = 0; for (let i = 0; i < N; i++) { sy += (R() - 0.5) * 4; shake.push({ x: (R() - 0.5) * 3, y: sy }); }
  const K = { bg: 0.14, mid: 0.45, sub: 1 }, truth = [], frames = [], blur = [];
  for (let i = 0; i < N; i++) {
    const c = mk(W, H), x = c.getContext('2d', { willReadFrequently: true });
    const L = Math.max(1, Math.round((sp[i] / tot) * D * (harsh ? 0.9 : 0.35))); blur.push(L);
    const draw = (b) => { const u = U[i];
      x.drawImage(bg, -200 - K.bg * u * D + shake[i].x + b * K.bg, -150 + shake[i].y);
      x.drawImage(mid, -200 - K.mid * u * D + shake[i].x + b * K.mid, -150 + shake[i].y);
      x.drawImage(sub, W / 2 - 180 - K.sub * u * D + shake[i].x + b, 260 + shake[i].y); };
    for (let j = 0; j < L; j++) { x.globalAlpha = 1 / (j + 1); draw(j - (L - 1) / 2); } x.globalAlpha = 1;
    truth.push({ x: W / 2 - K.sub * U[i] * D + shake[i].x, y: 410 + shake[i].y });
    frames.push(c);
  }
  return { frames, truth, blur };
};
