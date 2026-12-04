// Cámara simulada para pruebas: un lienzo que se desliza (paralaje en 3 capas) entregado como getUserMedia.
(function () {
  const land = /camara=horizontal/.test(location.search), W = land ? 960 : 720, H = land ? 720 : 960, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  let s0 = 3; const R = () => { s0 = (s0 * 1664525 + 1013904223) >>> 0; return s0 / 4294967296; };
  const mk = (w, h) => { const k = document.createElement('canvas'); k.width = w; k.height = h; return k; };
  const bg = mk(1300, 1300); let q = bg.getContext('2d'); q.fillStyle = '#6a7d8c'; q.fillRect(0, 0, 1300, 1300);
  for (let i = 0; i < 1100; i++) { q.fillStyle = `hsl(${R() * 360 | 0},45%,${30 + R() * 40 | 0}%)`; q.fillRect(R() * 1300, R() * 1300, 6 + R() * 50, 6 + R() * 50); }
  const sub = mk(360, 700); q = sub.getContext('2d'); q.fillStyle = '#d9a37a'; q.beginPath(); q.arc(180, 150, 110, 0, 7); q.fill(); q.fillStyle = '#2a4a6a'; q.fillRect(40, 280, 280, 420);
  for (let j = 0; j < 200; j++) { q.fillStyle = `hsl(${R() * 360 | 0},60%,40%)`; q.fillRect(40 + R() * 280, R() * 700, 9, 9); }
  window.__cam = { frozen: false, t0: performance.now(), opened: 0, live: 0, torch: false, torchOns: 0, device: null, zoom: 1 };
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
  // Lentes como los entrega el iPhone (la «dual» es virtual y la app no debe ofrecerla).
  const DEVS = [['ancho', 'Back Camera'], ['ultra', 'Back Ultra Wide Camera'], ['dual', 'Back Dual Wide Camera'], ['frontal', 'Front Camera']];
  navigator.mediaDevices.enumerateDevices = async () => DEVS.map(([deviceId, label]) => ({ kind: 'videoinput', deviceId, label, groupId: '' }));
  navigator.mediaDevices.getUserMedia = async (cons) => {
    await new Promise((r) => setTimeout(r, 150));
    __cam.opened++;
    const v = (cons && cons.video) || {};
    const id = (v.deviceId && v.deviceId.exact) || (v.facingMode && v.facingMode.ideal === 'user' ? 'frontal' : 'ancho');
    __cam.device = id; __cam.zoom = 1;
    const s = c.captureStream(30);
    __cam.live++;
    s.getVideoTracks()[0].addEventListener('ended', () => __cam.live--);
    // Linterna simulada: el track dice que la tiene y anota cuándo se enciende y se apaga.
    const tr = s.getVideoTracks()[0];
    tr.getCapabilities = () => (id === 'ancho' ? { torch: true, zoom: { min: 1, max: 5, step: 0.1 } } : { torch: id !== 'frontal' });
    tr.getSettings = () => ({ deviceId: id, facingMode: id === 'frontal' ? 'user' : 'environment', width: W, height: H });
    tr.applyConstraints = async (c) => {
      const a = (c && c.advanced && c.advanced[0]) || {};
      if (typeof a.torch === 'boolean') { if (a.torch && !__cam.torch) __cam.torchOns++; __cam.torch = a.torch; }
      if (typeof a.zoom === 'number') __cam.zoom = a.zoom;
    };
    const stop = s.getVideoTracks()[0].stop.bind(s.getVideoTracks()[0]);
    s.getVideoTracks()[0].stop = () => { if (s.getVideoTracks()[0].readyState === 'live') __cam.live--; stop(); };
    return s;
  };
})();
