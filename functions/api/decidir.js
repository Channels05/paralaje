// Cloudflare Pages Function: POST /api/decidir
// Claude mira la foto y decide cómo hacer el 3D (sujeto, punto quieto, distancia del fondo, movimiento, relieve,
// película). La clave de Anthropic vive solo aquí, como secreto de Cloudflare (ANTHROPIC_API_KEY); la app manda
// además una contraseña propia (PARALAJE_CLAVE) para que nadie más gaste el saldo.
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";

const Decision = z.object({
  sujeto: z.object({
    x: z.number(), // 0 = borde izquierdo … 1 = borde derecho
    y: z.number(), // 0 = arriba … 1 = abajo
    tipo: z.enum(["persona", "mascota", "objeto", "paisaje", "otro"]),
    descripcion: z.string(),
  }),
  recorte_persona_valido: z.boolean(),
  fondo: z.enum(["cerca", "medio", "lejos"]),
  movimiento: z.enum(["wiggle", "smooth", "orbit", "dolly"]),
  relieve: z.number(),
  pelicula: z.enum(["none", "portra", "gold", "cinestill", "hp5"]),
  explicacion: z.string(),
});

const SYSTEM = `Eres el director de fotografía de Paralaje, una app que convierte una sola foto en una foto 3D animada
(wigglegram): separa la escena por profundidad y mueve una cámara virtual para que lo cercano y lo lejano se desplacen
distinto. Recibes la foto y datos que la app ya calculó. Decide los ajustes para que el resultado se vea natural y bonito,
no exagerado ni falso.

Criterios:
- sujeto: el punto que debe quedar quieto, en coordenadas normalizadas de la imagen (0 a 1). Si es una persona, entre los
  ojos; si es una mascota, su cabeza; si es un objeto, su centro visual. En un paisaje, el elemento principal del plano medio.
- recorte_persona_valido: true solo si el sujeto principal es claramente una persona (o varias) en primer plano. Si la app
  detectó una "persona" pero en la foto no la hay, o es muy pequeña o de fondo, responde false.
- fondo: qué tan lejos está el fondo del sujeto. Una selfie contra la pared de una pieza es "cerca"; una calle o un
  paisaje es "lejos".
- relieve: porcentaje del ancho de la imagen que se desplaza el fondo entre las vistas extremas, entre 2 y 8. Con el fondo
  cerca usa poco (2 a 4) para que no se vea falso; con el fondo lejos puedes usar 5 a 8.
- movimiento: "smooth" (barrido suave, el más natural y la opción por defecto), "wiggle" (4 vistas a saltos, look de cámara
  3D análoga; para fotos con estética retro o callejera), "orbit" (giro circular; para retratos y objetos con fondo lejano)
  o "dolly" (zoom de cine; solo si hay un sujeto claro y bastante distancia hasta el fondo).
- pelicula: el look que mejor le queda a la luz y al color de la foto: "portra" (piel y luz cálida suave), "gold"
  (exteriores soleados), "cinestill" (noche o luces artificiales), "hp5" (blanco y negro; contraste o escenas sin color
  interesante) o "none" si la foto ya se ve bien así.
- explicacion: una sola frase en español, corta, que la app muestra al usuario (por ejemplo: "Selfie con la pared cerca:
  movimiento suave y relieve bajo para que se vea natural").`;

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

// Límite de gasto: cuántas fotos se le pueden mandar a Claude por día (hora de Chile). El contador vive en Cloudflare
// KV (binding LIMITE). KV no es atómico: con dos fotos al mismo segundo puede contar una de menos, lo que no importa aquí.
const limiteDiario = (env) => Math.max(0, parseInt(env.LIMITE_DIARIO || "50", 10) || 0);
const claveDelDia = () => "dia:" + new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" }); // dia:2026-11-27
async function usadasHoy(env) { return parseInt((await env.LIMITE.get(claveDelDia())) || "0", 10) || 0; }

// GET /api/decidir: estado del límite (sin datos privados), para revisar que el contador funciona.
export async function onRequestGet({ env }) {
  if (!env.LIMITE) return json({ error: "Falta el contador (KV LIMITE)." }, 503);
  return json({ limite: limiteDiario(env), usadas: await usadasHoy(env) });
}

export async function onRequestPost({ request, env }) {
  if (!env.ANTHROPIC_API_KEY || !env.PARALAJE_CLAVE) return json({ error: "Claude no está configurado en el servidor." }, 503);
  if (!env.LIMITE) return json({ error: "Falta el contador del límite diario en el servidor." }, 503); // sin contador no se gasta
  if (request.headers.get("x-paralaje-clave") !== env.PARALAJE_CLAVE) return json({ error: "Contraseña de Paralaje incorrecta." }, 401);
  const limite = limiteDiario(env), usadas = await usadasHoy(env);
  if (usadas >= limite) return json({ error: `Se llegó al límite de ${limite} fotos con Claude por hoy.`, limite, usadas }, 429);

  let body;
  try { body = await request.json(); } catch (e) { return json({ error: "Pedido inválido." }, 400); }
  const image = typeof body.image === "string" ? body.image : "";
  if (!image || image.length > 2_000_000 || !/^[A-Za-z0-9+/=]+$/.test(image)) return json({ error: "Imagen inválida o demasiado grande." }, 400);
  const contexto = typeof body.contexto === "string" ? body.contexto.slice(0, 2000) : "";

  // Se cuenta antes de llamar a Claude: también gastan saldo los pedidos que después fallan. Dura 2 días y se borra solo.
  await env.LIMITE.put(claveDelDia(), String(usadas + 1), { expirationTtl: 172800 });

  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  try {
    const response = await client.beta.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      // Si Claude declina analizar una foto, la API reintenta en el mismo pedido con el modelo de respaldo adecuado.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: betaZodOutputFormat(Decision) },
      system: SYSTEM,
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: "image/jpeg", data: image } },
          { type: "text", text: `Datos que calculó la app:\n${contexto}\n\nDecide los ajustes para esta foto.` },
        ],
      }],
    });
    if (response.stop_reason === "refusal") return json({ error: "Claude no quiso analizar esta foto." }, 422);
    const decision = response.parsed_output;
    if (!decision) return json({ error: "Claude respondió en un formato inesperado." }, 502);
    return json({ decision, modelo: response.model, limite, usadas: usadas + 1 });
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) return json({ error: "La clave de Anthropic del servidor no es válida." }, 502);
    if (err instanceof Anthropic.RateLimitError) return json({ error: "Claude está ocupado; intenta en un momento." }, 429);
    if (err instanceof Anthropic.BadRequestError) return json({ error: "Claude rechazó el pedido: " + err.message }, 502);
    if (err instanceof Anthropic.APIError) return json({ error: `Error de la API de Claude (${err.status}).` }, 502);
    return json({ error: "No se pudo contactar a Claude." }, 502);
  }
}
