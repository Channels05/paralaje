# Paralaje

Cámara 3D en el celular. Convierte fotos en **wigglegrams** y fotos 3D animadas, como las cámaras análogas estéreo (Nimslo, Reto 3D), directamente en el navegador.

**En línea:** https://paralaje.pages.dev (también se puede instalar como app desde el navegador).

## Qué hace

- **1 foto con IA:** estima la profundidad, recorta a la persona, rellena el fondo que queda detrás y genera las vistas. También **varias fotos en lote**, que quedan guardadas en la galería.
- **Fotos de iPhone en modo Retrato:** usa el mapa de profundidad medido que viene dentro del HEIC, en vez de la IA.
- **Varias fotos, escaneos o video:** paralaje real. Elige los cuadros del video por recorrido y nitidez, alinea las vistas, endereza el giro de la mano y puede crear vistas intermedias con IA (en video, automático).
- **Movimientos:** Wiggle (4 vistas, como una cámara de 4 lentes), Suave, Órbita y Dolly (zoom de cine). Con vistas reales, Órbita y Dolly se crean con IA desde el cuadro central. También se mueve arrastrando o inclinando el celular.
- **Flash:** botón en el visor con tres modos: apagado, «Sí» (la linterna se enciende solo al disparar o grabar) y «Fijo» (queda encendida, útil para el video). Con la cámara frontal, la pantalla se pone blanca al disparar. Si la cámara trasera no tiene linterna disponible en el navegador, el botón no aparece.
- **Lentes y orientación:** con la cámara trasera se elige el lente (0,5×, 1×, 2× o teleobjetivo, según los que entregue el teléfono; 2× usa el zoom si no hay teleobjetivo). Las fotos y videos salen en horizontal si el teléfono se gira de lado («Auto»), o se fija «Vertical» u «Horizontal» con el botón del centro. Con la pantalla girada, Capturar usa todo el alto para el visor y deja los controles a la derecha.
- **Recorte:** tocar el sujeto (SlimSAM) o corregir con pincel.
- **Look análogo:** películas (Portra 400, Gold 200, Cinestill 800T, HP5), grano y bordes de negativo o copia.
- **Exporta** GIF, WebP animado (donde el navegador lo permite), video MP4/WebM de 6 o 15 s y anaglifo rojo/cian, en formato original, 4:5 o 9:16. Se puede compartir con el menú del teléfono.
- **Galería** local (IndexedDB) y funcionamiento sin internet una vez descargadas las IA.
- **Ajustes** (pestaña propia): calidad de la IA, suavizado del video, Claude, relleno en la nube, contraseña y uso de hoy.
- **Informar un problema** (en Ajustes): copia un resumen técnico sin fotos ni contraseñas, con los tiempos de cada paso. El registro sobrevive si Safari recarga la app.

## Cómo funciona

Todo corre en el navegador del usuario; las fotos no se suben a ningún servidor, salvo que se activen **Claude** o el **relleno en la nube** (ver abajo).

- `app.html` contiene la app completa (HTML, CSS y JavaScript sin framework).
- Las IA corren en un Web Worker con [transformers.js](https://github.com/huggingface/transformers.js) y [onnxruntime-web](https://onnxruntime.ai/).
- Las vistas se dibujan en la tarjeta gráfica con un shader WebGL2 de *ray marching* por capas (fondo rellenado, persona y primer plano). Si no hay WebGL2, se dibujan en el procesador.
- `pwa/` tiene el manifiesto, los íconos, el service worker y las cabeceras de Cloudflare (`_headers`, con COOP/COEP para que la IA use varios núcleos).
- `functions/api/` son las Cloudflare Pages Functions (`decidir`, `revisar`, `rellenar`); `lib/claude.js` tiene lo común (contraseña, límite diario, errores).

## Funciones en la nube (opcionales)

**Claude** (Ajustes → «Decidir los ajustes con Claude»): la app manda una copia chica de la foto (768 px) y los datos que ya calculó a `/api/decidir`, que consulta a Claude (`claude-opus-5-5`, salida estructurada con zod). Claude elige el punto quieto, si el recorte de persona es válido (o recorta una mascota u objeto con SlimSAM), el movimiento, el relieve y la película. Con «Claude revisa el resultado», después mira las dos vistas de los extremos (`/api/revisar`) y la app corrige una vez el relieve o el recorte. Si algo falla, se usan los ajustes automáticos.

**Relleno en la nube** (Ajustes → «Rellenar el fondo en la nube»): `/api/rellenar` manda la zona alrededor de la persona, con el hueco pintado de gris, a FLUX.2 [klein] 4B en Workers AI. La app usa solo los píxeles del hueco, con borde difuminado y el tono emparejado. Si falla, usa el relleno del teléfono (MI-GAN).

Necesitan dos secretos en Cloudflare Pages (nunca en el código):

```powershell
npx wrangler pages secret put ANTHROPIC_API_KEY --project-name paralaje
npx wrangler pages secret put PARALAJE_CLAVE --project-name paralaje
```

`PARALAJE_CLAVE` es una contraseña propia que se escribe una vez en la app, para que nadie más gaste el saldo. Después de ponerlos, volver a publicar.

**Límites diarios** (hora de Chile, en `wrangler.toml`): `LIMITE_DIARIO` consultas a Claude (hoy 10; cada foto usa 1, o 2 con la revisión) y `LIMITE_RELLENO` rellenos en la nube (hoy 30). Los contadores viven en Cloudflare KV (binding `LIMITE`). `GET /api/decidir` muestra cuántas consultas van hoy.

## Desarrollo

```powershell
.\build.ps1          # arma dist/ (página completa + archivos de la app)
python -m http.server 8737 --directory dist
```

Pruebas automáticas (alineación con videos sintéticos, cámara simulada, movimientos, WebP, informe; con `?pruebas=completas` también órbita desde video, pincel, relleno en la nube, Claude y lote con respuestas simuladas):

```powershell
.\pruebas\ejecutar.ps1   # luego abrir http://127.0.0.1:8741/pagina.html?pruebas
```

Las pruebas rápidas también corren solas en GitHub Actions en cada subida (`.github/workflows/pruebas.yml`, con Playwright y Chromium sin pantalla). En este computador, sin abrir el navegador: `.\build.ps1` y luego `$env:PW_CHANNEL = "msedge"; node pruebas/ci.mjs`.

**Publicación automática:** cada subida a `main` que pasa las pruebas se publica sola en Cloudflare Pages (trabajo `publicar` en `.github/workflows/pruebas.yml`). Requiere dos secretos en GitHub (Settings → Secrets and variables → Actions): `CLOUDFLARE_API_TOKEN`, con permiso *Cloudflare Pages: Edit*, y `CLOUDFLARE_ACCOUNT_ID`.

Publicar a mano en Cloudflare Pages (proyecto `paralaje`):

```powershell
.\publicar.bat
```

Regenerar los íconos (requiere Pillow): `python herramientas/iconos.py`.

## Modelos de IA

Los del teléfono se descargan desde Hugging Face la primera vez que se usan; no están incluidos en este repositorio. Cada uno tiene su propia licencia: revísala antes de usar la app con fines comerciales.

| Uso | Modelo | Licencia (según su ficha) |
| --- | --- | --- |
| Profundidad | `onnx-community/depth-anything-v2-small` | Apache-2.0 |
| Profundidad, calidad alta | `onnx-community/depth-anything-v2-base` | CC BY-NC 4.0 (no comercial) |
| Recorte de personas | `Xenova/modnet` | ver ficha del modelo |
| Recorte fino (WebGPU; en iPhone solo con calidad alta) | `onnx-community/BiRefNet_lite-ONNX` | ver ficha del modelo |
| Tocar el sujeto | `Xenova/slimsam-77-uniform` | ver ficha del modelo |
| Relleno del fondo | `andraniksargsyan/migan` (MI-GAN, Picsart) | MIT |
| Relleno en la nube (opcional) | `@cf/black-forest-labs/flux-2-klein-4b` (Workers AI) | ver condiciones de Cloudflare |

## Licencia

El código de Paralaje es [MIT](LICENSE). Los modelos de IA tienen sus propias licencias (tabla de arriba).
