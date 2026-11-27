// Cloudflare Pages Function: POST /api/revisar
// Claude revisa el 3D ya creado: recibe las dos vistas de los extremos y dice si se ve bien o qué ajustar (relieve,
// quitar el recorte de persona). La app corrige una sola vez. Configuración y límite diario: ver lib/claude.js.
import { z } from "zod";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { MODELO, cliente, json, guardias, contar, imagenValida, errorClaude } from "../../lib/claude.js";

const Revision = z.object({
  veredicto: z.enum(["bien", "ajustar"]),
  problemas: z.array(z.enum(["bordes_rotos", "fondo_estirado", "relieve_exagerado", "relieve_escaso", "recorte_malo", "sujeto_se_mueve", "ninguno"])),
  relieve: z.number(),
  quitar_recorte: z.boolean(),
  explicacion: z.string(),
});

const SYSTEM = `Eres el revisor de calidad de Paralaje, una app que convierte una foto en una foto 3D animada (wigglegram).
La app ya creó las vistas. Recibes las dos vistas de los extremos del movimiento (primera y última) y los ajustes que
usó. Al animarse, la app alterna entre vistas como estas. Juzga si el efecto se verá natural.

Qué buscar comparando las dos vistas:
- bordes_rotos: halos, pixeles estirados o "rasgados" en el contorno del sujeto (pelo, hombros, orejas, dedos).
- fondo_estirado: zonas del fondo que se ven derretidas, repetidas o borrosas detrás del sujeto.
- relieve_exagerado: el fondo salta tanto entre vistas que se ve falso o mareador. Sobre 6 % suele ser demasiado si el
  fondo está cerca.
- relieve_escaso: casi no se nota el 3D aunque hay distancia entre sujeto y fondo.
- recorte_malo: el recorte de persona se llevó parte del fondo pegada al sujeto, o dejó atrás partes del cuerpo.
- sujeto_se_mueve: el sujeto principal debería quedar casi quieto y se desplaza mucho.

Responde:
- veredicto: "bien" si se ve natural; "ajustar" si un cambio de relieve o quitar el recorte lo mejoraría claramente.
- problemas: los que veas (o ["ninguno"]).
- relieve: el relieve recomendado en % (entre 2 y 8). Si está bien, repite el actual.
- quitar_recorte: true solo si el recorte de persona está activo y empeora el resultado (recorte_malo grave).
- explicacion: una frase corta en español para el usuario (por ejemplo: "Bordes rotos en el pelo: bajé el relieve a 3 %").`;

export async function onRequestPost({ request, env }) {
  const g = await guardias(request, env);
  if (g instanceof Response) return g;
  let body;
  try { body = await request.json(); } catch (e) { return json({ error: "Pedido inválido." }, 400); }
  const imgs = Array.isArray(body.imagenes) ? body.imagenes : [];
  if (imgs.length !== 2 || !imgs.every(imagenValida)) return json({ error: "Se esperan dos imágenes válidas." }, 400);
  const contexto = typeof body.contexto === "string" ? body.contexto.slice(0, 2000) : "";
  const usadas = await contar(env, g.usadas);
  try {
    const response = await cliente(env).beta.messages.parse({
      model: MODELO,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: betaZodOutputFormat(Revision) },
      system: SYSTEM,
      messages: [{
        role: "user",
        content: [
          { type: "text", text: "Vista del primer extremo:" },
          { type: "image", source: { type: "base64", media_type: "image/jpeg", data: imgs[0] } },
          { type: "text", text: "Vista del otro extremo:" },
          { type: "image", source: { type: "base64", media_type: "image/jpeg", data: imgs[1] } },
          { type: "text", text: `Ajustes que usó la app:\n${contexto}\n\nRevisa el resultado.` },
        ],
      }],
    });
    if (response.stop_reason === "refusal") return json({ error: "Claude no quiso revisar esta foto." }, 422);
    const revision = response.parsed_output;
    if (!revision) return json({ error: "Claude respondió en un formato inesperado." }, 502);
    return json({ revision, modelo: response.model, limite: g.limite, usadas });
  } catch (err) {
    return errorClaude(err);
  }
}
