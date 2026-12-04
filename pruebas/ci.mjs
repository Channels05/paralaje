// Corre las pruebas rápidas en un navegador sin pantalla (Playwright) y termina con error si alguna falla.
// Lo usa GitHub Actions (.github/workflows/pruebas.yml). En este computador:
//   .\build.ps1   y luego   $env:PW_CHANNEL = "msedge"; node pruebas/ci.mjs   (usa el Edge instalado)
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const dir = path.join(root, "pruebas");
let html = fs.readFileSync(path.join(root, "dist", "index.html"), "utf8");
html = html.replace("<head>", '<head>\n<script src="camara-simulada.js"></script>')
  .replace("</body>", '<script src="escena.js"></script>\n<script src="pruebas.js"></script>\n</body>');
fs.writeFileSync(path.join(dir, "pagina.html"), html);

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8" };
const server = http.createServer((req, res) => {
  const name = path.normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^([/\\])+/, "");
  const file = path.join(dir, name);
  if (!file.startsWith(dir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(8741, "127.0.0.1", r));

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined });
let code = 1;
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.log("Error en la página:", e.message));
  await page.goto("http://127.0.0.1:8741/pagina.html?pruebas");
  const r = await (await page.waitForFunction(() => window.__resultado, null, { timeout: 240000, polling: 1000 })).jsonValue();
  for (const x of r.results) console.log(`${x.ok ? "OK   " : "FALLA"} ${x.name}${x.detail ? "  (" + x.detail + ")" : ""}`);
  // Teléfono de lado (844×390, como un iPhone 14 girado), con la cámara entregando la imagen en horizontal.
  const lado = await browser.newPage({ viewport: { width: 844, height: 390 } });
  await lado.goto("http://127.0.0.1:8741/pagina.html?camara=horizontal");
  await lado.waitForTimeout(2500);
  const h = await lado.evaluate(() => {
    const vis = (q) => { const r = document.querySelector(q).getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { r, ok: !!(e && e.closest(q)) }; };
    const f = vis(".finder"), sh = vis("#shutter"), fl = vis("#flip");
    const dentro = (r) => r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1;
    return { ok: f.ok && sh.ok && fl.ok && dentro(f.r) && dentro(sh.r) && f.r.height > innerHeight * 0.85 && f.r.width > f.r.height,
      detalle: `visor ${Math.round(f.r.width)}×${Math.round(f.r.height)}, disparador ${sh.ok && dentro(sh.r) ? "visible" : "tapado"}` };
  });
  console.log(`${h.ok ? "OK   " : "FALLA"} Teléfono de lado: el visor usa toda la altura y nada lo tapa  (${h.detalle})`);
  r.results.push({ ok: h.ok });
  const bad = r.results.filter((x) => !x.ok).length;
  console.log(bad ? `\n${bad} de ${r.results.length} pruebas fallaron.` : `\nLas ${r.results.length} pruebas pasaron.`);
  code = bad ? 1 : 0;
} catch (err) {
  console.log("No se pudieron correr las pruebas:", err.message);
} finally {
  await browser.close();
  server.close();
}
process.exit(code);
