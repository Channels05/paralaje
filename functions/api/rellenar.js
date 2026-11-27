// Cloudflare Pages Function: POST /api/rellenar
// Relleno del fondo en la nube (opcional): recibe la zona de la foto alrededor de la persona, con el hueco pintado de
// gris, y le pide a FLUX.2 [klein] (Workers AI) que lo rellene con el fondo. La app usa solo los píxeles del hueco.
// Protegido con la contraseña de Paralaje y con un tope diario propio (LIMITE_RELLENO) en el mismo contador KV.
import { json, imagenValida } from "../../lib/claude.js";

const MODELO_RELLENO = "@cf/black-forest-labs/flux-2-klein-4b";
const PROMPT = "Fill the flat gray area with the background that would naturally be behind it, continuing the surrounding " +
  "scene, walls, objects, textures, light and perspective. Remove any person. Keep every other pixel exactly the same. Photo, realistic.";

const claveDelDia = () => "relleno:" + new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" });

// GET /api/rellenar: cuántos rellenos van hoy (sin datos privados), para «Uso de hoy» en Ajustes.
export async function onRequestGet({ env }) {
  if (!env.LIMITE) return json({ error: "Falta el contador (KV LIMITE)." }, 503);
  const limite = Math.max(0, parseInt(env.LIMITE_RELLENO || "30", 10) || 0);
  return json({ limite, usadas: parseInt((await env.LIMITE.get(claveDelDia())) || "0", 10) || 0 });
}

export async function onRequestPost({ request, env }) {
  if (!env.AI) return json({ error: "El relleno en la nube no está configurado (Workers AI)." }, 503);
  if (!env.PARALAJE_CLAVE || !env.LIMITE) return json({ error: "El servidor no está configurado." }, 503);
  if (request.headers.get("x-paralaje-clave") !== env.PARALAJE_CLAVE) return json({ error: "Contraseña de Paralaje incorrecta." }, 401);
  const limite = Math.max(0, parseInt(env.LIMITE_RELLENO || "30", 10) || 0);
  const usadas = parseInt((await env.LIMITE.get(claveDelDia())) || "0", 10) || 0;
  if (usadas >= limite) return json({ error: `Se llegó al límite de ${limite} rellenos en la nube por hoy.` }, 429);
  let body;
  try { body = await request.json(); } catch (e) { return json({ error: "Pedido inválido." }, 400); }
  const w = Math.round(Number(body.width)), h = Math.round(Number(body.height));
  if (!imagenValida(body.image) || !(w >= 256 && w <= 1024 && h >= 256 && h <= 1024)) return json({ error: "Imagen inválida." }, 400);
  await env.LIMITE.put(claveDelDia(), String(usadas + 1), { expirationTtl: 172800 });
  try {
    const bytes = Uint8Array.from(atob(body.image), (c) => c.charCodeAt(0));
    const form = new FormData();
    form.append("prompt", PROMPT);
    form.append("input_image_0", new Blob([bytes], { type: "image/jpeg" }), "foto.jpg");
    form.append("width", String(w));
    form.append("height", String(h));
    const req = new Response(form);
    const out = await env.AI.run(MODELO_RELLENO, { multipart: { body: req.body, contentType: req.headers.get("content-type") } });
    if (!out || typeof out.image !== "string") return json({ error: "El modelo de relleno respondió en un formato inesperado." }, 502);
    return json({ image: out.image, limite, usadas: usadas + 1 });
  } catch (err) {
    return json({ error: "No se pudo rellenar en la nube: " + String((err && err.message) || err).slice(0, 200) }, 502);
  }
}
