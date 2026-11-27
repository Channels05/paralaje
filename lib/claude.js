// Partes comunes de las funciones que consultan a Claude (/api/decidir y /api/revisar).
// La clave de Anthropic vive solo como secreto de Cloudflare (ANTHROPIC_API_KEY); la app manda además una contraseña
// propia (PARALAJE_CLAVE) para que nadie más gaste el saldo. Hay un tope de consultas por día (LIMITE_DIARIO).
import Anthropic from "@anthropic-ai/sdk";

export const MODELO = "claude-opus-5-5";
export const cliente = (env) => new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });

export const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

// Límite de gasto: consultas a Claude por día (hora de Chile). El contador vive en Cloudflare KV (binding LIMITE).
// KV no es atómico: con dos consultas al mismo segundo puede contar una de menos, lo que no importa aquí.
export const limiteDiario = (env) => Math.max(0, parseInt(env.LIMITE_DIARIO || "10", 10) || 0);
const claveDelDia = () => "dia:" + new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" }); // dia:2026-11-27
export async function usadasHoy(env) { return parseInt((await env.LIMITE.get(claveDelDia())) || "0", 10) || 0; }

// Revisa configuración, contraseña y límite. Devuelve una Response de error, o { limite, usadas } si se puede seguir.
export async function guardias(request, env) {
  if (!env.ANTHROPIC_API_KEY || !env.PARALAJE_CLAVE) return json({ error: "Claude no está configurado en el servidor." }, 503);
  if (!env.LIMITE) return json({ error: "Falta el contador del límite diario en el servidor." }, 503); // sin contador no se gasta
  if (request.headers.get("x-paralaje-clave") !== env.PARALAJE_CLAVE) return json({ error: "Contraseña de Paralaje incorrecta." }, 401);
  const limite = limiteDiario(env), usadas = await usadasHoy(env);
  if (usadas >= limite) return json({ error: `Se llegó al límite de ${limite} consultas a Claude por hoy.`, limite, usadas }, 429);
  return { limite, usadas };
}
// Se cuenta antes de llamar a Claude: también gastan saldo los pedidos que después fallan. Dura 2 días y se borra solo.
export async function contar(env, usadas) {
  await env.LIMITE.put(claveDelDia(), String(usadas + 1), { expirationTtl: 172800 });
  return usadas + 1;
}

export const imagenValida = (b64) => typeof b64 === "string" && b64.length > 0 && b64.length <= 2_000_000 && /^[A-Za-z0-9+/=]+$/.test(b64);

// Convierte un error del SDK en una respuesta para la app.
export function errorClaude(err) {
  if (err instanceof Anthropic.AuthenticationError) return json({ error: "La clave de Anthropic del servidor no es válida." }, 502);
  if (err instanceof Anthropic.RateLimitError) return json({ error: "Claude está ocupado; intenta en un momento." }, 429);
  if (err instanceof Anthropic.BadRequestError) return json({ error: "Claude rechazó el pedido: " + err.message }, 502);
  if (err instanceof Anthropic.APIError) return json({ error: `Error de la API de Claude (${err.status}).` }, 502);
  return json({ error: "No se pudo contactar a Claude." }, 502);
}
