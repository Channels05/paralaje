// Pruebas automáticas de Paralaje. Las corre pruebas/ejecutar.ps1 (o abrir la página armada con ?pruebas).
// Rápidas (sin internet): alineación de video y de 3 fotos, cámara (varios videos seguidos y cámara congelada),
// movimientos con vistas reales y botón de informe. Con ?pruebas=completas, además las que descargan la IA:
// órbita desde un video y volver, pincel, y Claude con una respuesta simulada.
(async () => {
  const P = window.__paralaje;
  if (!P) return;
  const S = P.S, $ = (q) => document.querySelector(q), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const completas = /pruebas=completas/.test(location.search);
  const results = [], errores = [];
  addEventListener('error', (e) => errores.push(e.message));
  addEventListener('unhandledrejection', (e) => errores.push(String(e.reason && e.reason.message || e.reason)));
  const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); render(); };
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;inset:auto 8px 8px 8px;max-height:45vh;overflow:auto;z-index:99999;background:#111d;color:#fff;font:12px/1.4 ui-monospace,monospace;padding:10px;border-radius:10px';
  document.body.append(box);
  function render(done) {
    const bad = results.filter((r) => !r.ok).length;
    box.innerHTML = `<b>Pruebas ${done ? (bad ? `— ${bad} fallaron` : '— todo bien') : '— corriendo…'}</b><br>` +
      results.map((r) => `${r.ok ? '✅' : '❌'} ${r.name} <span style="opacity:.7">${r.detail}</span>`).join('<br>');
  }
  const until = async (fn, ms = 60000) => { const t0 = performance.now(); while (performance.now() - t0 < ms) { if (fn()) return true; await wait(300); } return false; };
  const status = () => $('#status').textContent;

  // 1) Alineación de video sintético: error en la figura respecto de la posición real.
  const alinear = (seed, harsh) => {
    const { frames, truth } = makeScene(seed, harsh);
    const idx = P.chooseFrames(frames) || P.pickFrames(frames.map((_, i) => i));
    P.useVideoFrames(idx.map((i) => frames[i]));
    S.anchor = { x: truth[idx[0]].x, y: truth[idx[0]].y }; P.align();
    const e = idx.map((i, j) => Math.hypot(S.offsets[j].x - (truth[i].x - truth[idx[0]].x), S.offsets[j].y - (truth[i].y - truth[idx[0]].y)));
    return { medio: e.reduce((a, b) => a + b) / e.length, max: Math.max(...e) };
  };
  await wait(500);
  // Sin suavizado automático en las pruebas rápidas (descargaría la IA); se prueba aparte en las completas.
  const suavizarAntes = localStorage.getItem('paralaje-suavizar');
  localStorage.setItem('paralaje-suavizar', '0');
  for (const seed of [7, 11, 23, 5, 99, 123, 2024]) {
    const r = alinear(seed, false);
    check(`Video sintético ${seed}: alineación`, r.max < 4, `${r.medio.toFixed(2)} px medio, ${r.max.toFixed(2)} px máx`);
    await wait(30);
  }
  // 2) Tres fotos separadas (paso grande entre vistas).
  {
    const { frames, truth } = makeScene(11, false), idx = [2, 9, 16];
    P.setRealFrames(idx.map((i) => frames[i]), 'Listo.');
    S.anchor = { x: truth[idx[0]].x, y: truth[idx[0]].y }; P.align();
    const e = idx.map((i, j) => Math.hypot(S.offsets[j].x - (truth[i].x - truth[idx[0]].x), S.offsets[j].y - (truth[i].y - truth[idx[0]].y)));
    check('Tres fotos: alineación', Math.max(...e) < 1.5, `${Math.max(...e).toFixed(2)} px máx`);
    check('Tres fotos: sin giros inventados', !/Giro/.test(status()));
  }
  // 3) Movimientos con vistas reales.
  {
    const { frames } = makeScene(23, false);
    P.useVideoFrames(P.chooseFrames(frames).map((i) => frames[i]));
    const pressed = () => [...document.querySelectorAll('#seg-motion button')].find((b) => b.getAttribute('aria-pressed') === 'true')?.dataset.motion;
    check('Video: fila de movimiento visible', !$('#motion-row').hidden);
    check('Video: parte en Suave', pressed() === 'smooth' && P.sequence().length === 10, P.sequence().join(','));
    await P.setMotion('wiggle');
    check('Video: Wiggle usa 4 vistas', new Set(P.sequence()).size === 4 && pressed() === 'wiggle', P.sequence().join(','));
    await P.setMotion('smooth');
  }
  // 4) Cámara simulada: tres videos seguidos y cámara congelada.
  if (window.__cam) {
    $('[data-n="v"]').click(); await wait(300);
    let ok = 0;
    for (let k = 0; k < 3; k++) {
      P.showTab('cap'); await wait(800);
      $('#shutter').click(); await wait(2900);
      if (!$('#view-edit').hidden && S.frames.length === 6) ok++;
    }
    check('Cámara: tres videos seguidos', ok === 3, `${ok} de 3`);
    check('Cámara: nunca dos abiertas', __cam.live <= 1, `abiertas ahora: ${__cam.live}`);
    P.showTab('cap'); await wait(900); __cam.frozen = true; await wait(400);
    $('#shutter').click(); await wait(2700); __cam.frozen = false; await wait(1200);
    check('Cámara congelada: avisa y se reinicia', /congel/.test(P.informe()) && $('#view-edit').hidden, $('#hud-hint').textContent);
    // Flash: con la trasera se usa la linterna solo mientras graba; en «Fijo» queda encendida; en la frontal, la pantalla.
    const flashAntes = localStorage.getItem('paralaje-flash');
    P.showTab('cap'); await wait(900);
    const cicla = (m) => { for (let i = 0; i < 3 && S.flash !== m; i++) $('#flash').click(); };
    cicla('on');
    const ons = __cam.torchOns; let durante = false;
    $('#shutter').click(); for (let i = 0; i < 10; i++) { await wait(100); durante = durante || __cam.torch; }
    await wait(2400);
    check('Flash: la linterna se enciende al grabar y se apaga', !$('#flash').hidden && durante && !__cam.torch && __cam.torchOns > ons, `encendidas ${__cam.torchOns - ons}, ahora ${__cam.torch}`);
    P.showTab('cap'); await wait(900); cicla('torch'); await wait(100);
    check('Flash: «Fijo» deja la linterna encendida', __cam.torch && $('#flash-label').textContent === 'Fijo');
    cicla('on'); $('#flip').click(); await wait(900);
    let pantalla = false;
    $('#shutter').click(); for (let i = 0; i < 10; i++) { await wait(60); pantalla = pantalla || !$('#screen-flash').hidden; }
    await wait(2400);
    check('Flash frontal: la pantalla se pone blanca y vuelve', pantalla && $('#screen-flash').hidden && !__cam.torch);
    P.showTab('cap'); await wait(600); $('#flip').click(); await wait(900); cicla('off');
    if (flashAntes === null) localStorage.removeItem('paralaje-flash'); else localStorage.setItem('paralaje-flash', flashAntes);
    // Botones del visor: se pueden tocar (el del flash llegó a estirarse y tapar al de cambiar de cámara).
    P.showTab('cap'); await wait(900);
    const tocable = (q) => { const r = $(q).getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!(e && e.closest(q)); };
    check('Visor: cámara, flash y orientación se pueden tocar', tocable('#flip') && tocable('#flash') && tocable('#orient'), ['#flip', '#flash', '#orient'].map((q) => q + ' ' + Math.round($(q).getBoundingClientRect().width) + 'px').join(', '));
    const f = $('.finder');
    check('Visor: misma forma que la cámara', Math.abs(f.clientWidth / f.clientHeight - 0.75) < 0.02, (f.clientWidth / f.clientHeight).toFixed(3));
    // Lentes: 0,5 (ultra gran angular aparte), 1 y 2 (zoom de la 1×); la «dual» no aparece.
    const chips = () => [...document.querySelectorAll('#lenses button')].map((b) => b.textContent).join(' ');
    check('Lentes: 0,5, 1× y 2', !$('#lenses').hidden && chips() === '0,5 1× 2', chips());
    const lente = (t) => [...document.querySelectorAll('#lenses button')].find((b) => b.textContent.replace('×', '') === t).click();
    lente('0,5'); await wait(900);
    const ultra = __cam.device === 'ultra' && S.lens === '0.5' && chips() === '0,5× 1 2' && __cam.live === 1;
    lente('2'); await wait(900);
    const zoom2 = __cam.device === 'ancho' && __cam.zoom === 2 && S.lens === '2';
    cicla('torch'); await wait(100);
    const juntos = __cam.torch && __cam.zoom === 2; // la linterna no borra el zoom
    cicla('off'); lente('1'); await wait(300);
    check('Lentes: cambia de cámara y de zoom', ultra && zoom2 && juntos && __cam.zoom === 1 && __cam.device === 'ancho', `ultra ${ultra}, 2× ${zoom2}, linterna+zoom ${juntos}, ahora ${__cam.device} ${__cam.zoom}×`);
    $('#flip').click(); await wait(900);
    const sinLentes = $('#lenses').hidden;
    $('#flip').click(); await wait(900);
    check('Lentes: la frontal no los muestra y al volver parte en 1×', sinLentes && S.lens === '1' && !$('#lenses').hidden, chips());
    // Foto horizontal: el teléfono de lado (borde derecho abajo) gira la foto; la guía se muestra girada de vuelta.
    const orientAntes = localStorage.getItem('paralaje-orientacion');
    while (S.orient !== 'auto') $('#orient').click();
    const inclina = (beta, gamma) => window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta, gamma }));
    $('[data-n="3"]').click(); await wait(200);
    inclina(5, 85); await wait(50);
    const lado = $('#orient').dataset.side === 'h' && P.captureRot() === 90;
    $('#shutter').click(); await wait(700);
    const c0 = S.captures[0];
    inclina(85, 2); await wait(50);
    $('#shutter').click(); await wait(700); // ya enderezado: la serie sigue en horizontal
    const c1 = S.captures[1];
    check('Horizontal: el teléfono de lado guarda la foto acostada', lado && c0 && c0.canvas.width > c0.canvas.height && c0.rot === 90 && c1 && c1.rot === 90 && /rotate\(-90deg\)/.test($('#ghost').style.transform),
      c0 ? `${c0.canvas.width}×${c0.canvas.height}, giro ${c0.rot}, segunda ${c1 && c1.rot}` : 'sin captura');
    S.captures = []; P.showTab('cap'); await wait(300);
    $('#orient').click(); // auto → horizontal fijo
    const fijo = P.captureRot() === -90 && $('#orient-label').textContent === 'Horizontal';
    $('#orient').click(); // → vertical
    inclina(5, 85); await wait(50);
    check('Horizontal: «Horizontal» y «Vertical» fijan la orientación', fijo && P.captureRot() === 0 && $('#orient-label').textContent === 'Vertical');
    $('#orient').click(); inclina(85, 2);
    if (orientAntes === null) localStorage.removeItem('paralaje-orientacion'); else localStorage.setItem('paralaje-orientacion', orientAntes);
    $('[data-n="v"]').click();
    P.showTab('edit');
  }
  // 4b) WebP animado (donde el navegador sabe crear WebP): se decodifica y trae un cuadro por vista de la secuencia.
  if (P.WEBP_OK && window.ImageDecoder) {
    const { frames } = makeScene(5, false);
    P.useVideoFrames(P.chooseFrames(frames).map((i) => frames[i]));
    await P.setMotion('wiggle');
    const seq = P.sequence(); let runs = 0; seq.forEach((v, k) => { if (k === 0 || seq[k - 1] !== v) runs++; });
    const r = await P.buildWebp(), dec = new ImageDecoder({ data: await r.blob.arrayBuffer(), type: 'image/webp' });
    await dec.tracks.ready;
    const n = dec.tracks.selectedTrack.frameCount, f = await dec.decode({ frameIndex: Math.min(2, n - 1) });
    check('WebP animado: se decodifica con todos sus cuadros', n === runs && f.image.displayWidth > 100, `${n} cuadros (esperados ${runs}), ${Math.round(r.blob.size / 1024)} KB`);
    f.image.close(); dec.close();
    await P.setMotion('smooth');
  }
  // 5) Botón «Informar un problema» (si existe): arma el informe sin datos de la foto.
  if ($('#report-btn')) {
    const txt = P.informe();
    check('Informe: se arma', /Paralaje/.test(txt) && txt.length < 6000, `${txt.length} caracteres`);
    check('Informe: sin claves ni imágenes', !/data:image|sk-ant|paralaje-claude-clave/.test(txt));
  }

  if (completas) {
    // 6) Órbita desde un video (descarga la IA de profundidad) y volver al video.
    const { frames } = makeScene(7, false);
    P.useVideoFrames(P.chooseFrames(frames).map((i) => frames[i]));
    const real = S.frames.slice();
    P.setMotion('orbit');
    await until(() => !S.busy && /^Listo|No se pudo/.test(status()), 120000);
    check('Órbita desde video: se crea con IA', S.depth && S.depth.motion === 'orbit', status().slice(0, 60));
    check('Órbita desde video: guarda las vistas reales', S.realKeep && S.realKeep.every((c) => c.width > 0));
    $('#back-real').click(); await wait(600);
    check('Volver al video: recupera las 6 vistas', !S.depth && S.frames.length === 6 && real.every((c) => c.width > 0));
    // 7) Pincel: abrir, pintar, aplicar.
    P.setMotion('orbit');
    await until(() => !S.busy && S.depth, 120000);
    $('#brush-btn').click(); await wait(400);
    const o = $('#out'), r = o.getBoundingClientRect();
    const ev = (t, x, y, b) => o.dispatchEvent(new PointerEvent(t, { bubbles: true, clientX: r.left + x * r.width, clientY: r.top + y * r.height, buttons: b, pointerId: 1 }));
    for (let k = 0; k < 5; k++) { ev('pointerdown', 0.35, 0.3 + k * 0.05, 1); for (let i = 1; i <= 8; i++) ev('pointermove', 0.35 + i * 0.03, 0.3 + k * 0.05, 1); ev('pointerup', 0.6, 0.3 + k * 0.05, 0); }
    // Relleno en la nube simulado: devuelve todo rojo; la app debe usarlo solo dentro del hueco.
    const nubeAntes = [localStorage.getItem('paralaje-relleno-nube'), localStorage.getItem('paralaje-claude-clave')];
    localStorage.setItem('paralaje-relleno-nube', '1'); localStorage.setItem('paralaje-claude-clave', 'prueba');
    const fetchNube = window.fetch; let rellenos = 0;
    window.fetch = async (u, op) => {
      if (String(u).includes('/api/rellenar')) {
        rellenos++; const b = JSON.parse(op.body), c = document.createElement('canvas'); c.width = b.width; c.height = b.height;
        const g = c.getContext('2d'); g.fillStyle = '#ff0000'; g.fillRect(0, 0, c.width, c.height);
        return new Response(JSON.stringify({ image: c.toDataURL('image/png').split(',')[1], limite: 30, usadas: 1 }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      return fetchNube(u, op);
    };
    $('#tool-done').click();
    await until(() => /Recorte aplicado|No se pudo aplicar/.test(status()), 120000);
    window.fetch = fetchNube;
    localStorage.setItem('paralaje-relleno-nube', nubeAntes[0] || '0'); if (nubeAntes[1] == null) localStorage.removeItem('paralaje-claude-clave'); else localStorage.setItem('paralaje-claude-clave', nubeAntes[1]);
    check('Pincel: aplica el recorte', /Recorte aplicado/.test(status()), status().slice(0, 50));
    {
      const d = S.depth, px = (fx, fy) => { const i = (Math.round(fy * (d.h - 1)) * d.w + Math.round(fx * (d.w - 1))) * 4; return [d.bgPix[i], d.bgPix[i + 1], d.bgPix[i + 2]]; };
      const dentro = px(0.5, 0.4), fuera = px(0.05, 0.95);
      check('Relleno en la nube: se usa dentro del hueco', rellenos === 1 && dentro[0] > 150 && dentro[1] < 120, `${rellenos} pedido; dentro rgb ${dentro.join(',')}`);
      check('Relleno en la nube: no toca fuera del hueco', !(fuera[0] > 200 && fuera[1] < 60), `fuera rgb ${fuera.join(',')}`);
    }
    // 8) Claude con respuestas simuladas: decide (relieve 6, Portra) y la revisión pide bajar el relieve a 3.
    const guardado = {}, llaves = ['paralaje-claude', 'paralaje-claude-clave', 'paralaje-claude-revisar'];
    for (const k of llaves) guardado[k] = localStorage.getItem(k);
    localStorage.setItem('paralaje-claude', '1'); localStorage.setItem('paralaje-claude-clave', 'prueba'); localStorage.setItem('paralaje-claude-revisar', '1');
    const fetchReal = window.fetch, pedidos = [];
    window.fetch = async (u, o) => {
      const url = String(u), body = o && o.body ? JSON.parse(o.body) : {};
      const resp = (obj) => new Response(JSON.stringify(obj), { status: 200, headers: { 'content-type': 'application/json' } });
      if (url.includes('/api/decidir')) { pedidos.push('decidir'); return resp({ decision: { sujeto: { x: 0.5, y: 0.45, tipo: 'objeto', descripcion: 'la figura' }, recorte_persona_valido: false, fondo: 'medio', movimiento: 'smooth', relieve: 6, pelicula: 'portra', explicacion: 'Prueba de decisión.' }, limite: 10, usadas: 1 }); }
      if (url.includes('/api/revisar')) { pedidos.push('revisar:' + (body.imagenes || []).length); return resp({ revision: { veredicto: 'ajustar', problemas: ['relieve_exagerado'], relieve: 3, quitar_recorte: false, explicacion: 'Relieve exagerado: lo bajé a 3 %.' }, limite: 10, usadas: 2 }); }
      return fetchReal(u, o);
    };
    try {
      const { frames: fr } = makeScene(23, false);
      await P.makeDepth3D(fr[8]);
      check('Claude: consulta decidir y revisar (2 imágenes)', pedidos.join(',') === 'decidir,revisar:2', pedidos.join(','));
      check('Claude: aplica la corrección de relieve', $('#strength').value === '3' && /Claude corrigió/.test(status()), `relieve ${$('#strength').value} %`);
      check('Claude: aplica la película que eligió', $('#look').value === 'portra');
    } finally {
      window.fetch = fetchReal;
      for (const k of llaves) { if (guardado[k] == null) localStorage.removeItem(k); else localStorage.setItem(k, guardado[k]); }
    }
  }

  if (completas) {
    // 9) Video con suavizado automático: 6 vistas reales + 10 intermedias, sin tocar nada.
    localStorage.setItem('paralaje-suavizar', '1');
    const { frames } = makeScene(99, false);
    await P.useVideoFrames(P.chooseFrames(frames).map((i) => frames[i]));
    // Mientras se suaviza en segundo plano, los botones de movimiento tienen que responder al tiro.
    const pressed = () => [...document.querySelectorAll('#seg-motion button')].find((b) => b.getAttribute('aria-pressed') === 'true')?.dataset.motion;
    const enCurso = P.smoothBusy();
    await P.setMotion('wiggle');
    check('Video: Wiggle responde mientras se suaviza', enCurso && pressed() === 'wiggle' && !S.busy, `suavizando: ${enCurso}`);
    await until(() => !P.smoothBusy(), 120000);
    check('Video: se suaviza solo con IA', S.frames.length === 16 && /intermedias/.test(status()), `${S.frames.length} vistas`);
    check('Video: el suavizado respeta el Wiggle elegido', pressed() === 'wiggle' && new Set(P.sequence()).size === 4, P.sequence().join(','));
    // Una foto nueva cancela el suavizado en curso (no se aplica encima del 3D nuevo).
    P.useVideoFrames(P.chooseFrames(frames).map((i) => frames[i]));
    const corriendo = P.smoothBusy();
    await P.makeDepth3D(makeScene(5, false).frames[9]);
    await wait(3000);
    check('Foto nueva cancela el suavizado del video', corriendo && !P.smoothBusy() && S.depth && !/intermedias/.test(status()), status().slice(0, 50));
    // El caso de Felipe: con el suavizado automático, grabar un video y en seguida otro (antes decía «procesando» y no pasaba nada).
    if (window.__cam) {
      $('[data-n="v"]').click();
      P.showTab('cap'); await wait(900);
      $('#shutter').click(); await wait(2900);
      const primero = !$('#view-edit').hidden && P.smoothBusy();
      P.showTab('cap'); await wait(900);
      $('#shutter').click(); await wait(2900);
      check('Segundo video mientras se suaviza el primero', primero && !$('#view-edit').hidden && /6 cuadros reales|Suavizando/.test(status()) && S.frames.length >= 6 && !/procesando/.test($('#hud-hint').textContent), `${status().slice(0, 45)} | ${$('#hud-hint').textContent}`);
      await until(() => !P.smoothBusy(), 120000);
    }
    // 10) Lote: dos fotos con IA, guardadas en la galería sin tocar nada más.
    const contar = () => new Promise((res) => {
      const q = indexedDB.open('paralaje', 2); // misma versión que la app; si no existe la tabla, la crea igual que ella
      q.onupgradeneeded = () => { if (!q.result.objectStoreNames.contains('trabajos')) q.result.createObjectStore('trabajos', { keyPath: 'id' }); };
      q.onsuccess = () => { const db = q.result, t = db.transaction('trabajos').objectStore('trabajos').count(); t.onsuccess = () => { res(t.result); db.close(); }; };
    });
    const antes = await contar(), dt = new DataTransfer();
    for (const seed of [7, 11]) { const c = makeScene(seed, false).frames[9]; dt.items.add(new File([await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9))], `lote${seed}.jpg`, { type: 'image/jpeg' })); }
    const inp = $('#file-batch'); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true }));
    await until(() => /Listo el lote/.test(status()), 180000);
    const despues = await contar();
    check('Lote: dos fotos quedan en la galería', despues - antes === 2, status().slice(0, 70));
  }
  if (suavizarAntes == null) localStorage.removeItem('paralaje-suavizar'); else localStorage.setItem('paralaje-suavizar', suavizarAntes);
  check('Sin errores de JavaScript', !errores.length, errores.slice(0, 3).join(' | '));
  window.__resultado = { ok: results.every((r) => r.ok), results };
  render(true);
})();
