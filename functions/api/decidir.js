// Cloudflare Pages Function: POST /api/decidir
// Claude mira la foto y decide cómo hacer el 3D (sujeto, punto quieto, distancia del fondo, movimiento, relieve,
// película). Configuración, contraseña y límite diario: ver lib/claude.js.
import { z } from "zod";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { MODELO, cliente, json, guardias, contar, imagenValida, errorClaude, limiteDiario, usadasHoy } from "../../lib/claude.js";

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

// GET /api/decidir: estado del límite (sin datos privados), para revisar que el contador funciona.
export async function onRequestGet({ env }) {
  if (!env.LIMITE) return json({ error: "Falta el contador (KV LIMITE)." }, 503);
  return json({ limite: limiteDiario(env), usadas: await usadasHoy(env) });
}

export async function onRequestPost({ request, env }) {
  const g = await guardias(request, env);
  if (g instanceof Response) return g;
  let body;
  try { body = await request.json(); } catch (e) { return json({ error: "Pedido inválido." }, 400); }
  if (!imagenValida(body.image)) return json({ error: "Imagen inválida o demasiado grande." }, 400);
  const contexto = typeof body.contexto === "string" ? body.contexto.slice(0, 2000) : "";
  const usadas = await contar(env, g.usadas);
  try {
    const response = await cliente(env).beta.messages.parse({
      model: MODELO,
      max_tokens: 16000,
      // Si Claude declina analizar una foto, la API reintenta en el mismo pedido con el modelo de respaldo adecuado.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: betaZodOutputFormat(Decision) },
      system: SYSTEM,
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: "image/jpeg", data: body.image } },
          { type: "text", text: `Datos que calculó la app:\n${contexto}\n\nDecide los ajustes para esta foto.` },
        ],
      }],
    });
    if (response.stop_reason === "refusal") return json({ error: "Claude no quiso analizar esta foto." }, 422);
    const decision = response.parsed_output;
    if (!decision) return json({ error: "Claude respondió en un formato inesperado." }, 502);
    return json({ decision, modelo: response.model, limite: g.limite, usadas });
  } catch (err) {
    return errorClaude(err);
  }
}
