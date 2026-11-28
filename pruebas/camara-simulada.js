// Cámara simulada para pruebas: un lienzo que se desliza (paralaje en 3 capas) entregado como getUserMedia.
(function () {
  const W = 720, H = 960, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  let s0 = 3; const R = () => { s0 = (s0 * 1664525 + 1013904223) >>> 0; return s0 / 4294967296; };
  const mk = (w, h) => { const k = document.createElement('canvas'); k.width = w; k.height = h; return k; };
  const bg = mk(1300, 1300); let q = bg.getContext('2d'); q.fillStyle = '#6a7d8c'; q.fillRect(0, 0, 1300, 1300);
  for (let i = 0; i < 1100; i++) { q.fillStyle = `hsl(${R() * 360 | 0},45%,${30 + R() * 40 | 0}%)`; q.fillRect(R() * 1300, R() * 1300, 6 + R() * 50, 6 + R() * 50); }
  const sub = mk(360, 700); q = sub.getContext('2d'); q.fillStyle = '#d9a37a'; q.beginPath(); q.arc(180, 150, 110, 0, 7); q.fill(); q.fillStyle = '#2a4a6a'; q.fillRect(40, 280, 280, 420);
  for (let j = 0; j < 200; j++) { q.fillStyle = `hsl(${R() * 360 | 0},60%,40%)`; q.fillRect(40 + R() * 280, R() * 700, 9, 9); }
  window.__cam = { frozen: false, t0: performance.now(), opened: 0, live: 0, torch: false, torchOns: 0 };
  function draw() {
    if (!__cam.frozen) {
      const t = (performance.now() - __cam.t0) / 1000, u = (Math.sin(t * 2.2) + 1) / 2; // va y viene
      g.drawImage(bg, -250 - u * 25, -150 + Math.sin(t * 7) * 2);
      g.drawImage(sub, W / 2 - 180 - u * 140, 250);
      g.fillStyle = `rgb(${(t * 40) % 255 | 0},0,0)`; g.fillRect(0, 0, 3, 3); // "ruido": cambia siempre
    }
  }
  setInterval(draw, 16); // temporizador y no requestAnimationFrame: sigue dibujando aunque la pestaña esté oculta
  const real = navigator.mediaDevices && navigator.mediaDevices.getUserMedia;
  navigator.mediaDevices.getUserMedia = async () => {
    await new Promise((r) => setTimeout(r, 150));
    __cam.opened++;
    const s = c.captureStream(30);
    __cam.live++;
    s.getVideoTracks()[0].addEventListener('ended', () => __cam.live--);
    // Linterna simulada: el track dice que la tiene y anota cuándo se enciende y se apaga.
    const tr = s.getVideoTracks()[0];
    tr.getCapabilities = () => ({ torch: true });
    tr.applyConstraints = async (c) => { const t = c && c.advanced && c.advanced[0] && c.advanced[0].torch; if (typeof t === 'boolean') { __cam.torch = t; if (t) __cam.torchOns++; } };
    const stop = s.getVideoTracks()[0].stop.bind(s.getVideoTracks()[0]);
    s.getVideoTracks()[0].stop = () => { if (s.getVideoTracks()[0].readyState === 'live') __cam.live--; stop(); };
    return s;
  };
})();
