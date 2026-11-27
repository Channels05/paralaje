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
