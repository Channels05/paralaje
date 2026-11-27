# Paralaje

Cámara 3D en el celular. Convierte fotos en **wigglegrams** y fotos 3D animadas, como las cámaras análogas estéreo (Nimslo, Reto 3D), directamente en el navegador.

**En línea:** https://paralaje.pages.dev (también se puede instalar como app desde el navegador).

## Qué hace

- **1 foto con IA:** estima la profundidad, recorta a la persona, rellena el fondo que queda detrás y genera las vistas.
- **Fotos de iPhone en modo Retrato:** usa el mapa de profundidad medido que viene dentro del HEIC, en vez de la IA.
- **Varias fotos, escaneos o video:** paralaje real. Alinea las vistas, endereza el giro de la mano y puede crear vistas intermedias.
- **Movimientos:** Wiggle (4 vistas, como una cámara de 4 lentes), Suave, Órbita y Dolly (zoom de cine). También se mueve arrastrando o inclinando el celular.
- **Recorte:** tocar el sujeto (SlimSAM) o corregir con pincel.
- **Look análogo:** películas (Portra 400, Gold 200, Cinestill 800T, HP5), grano y bordes de negativo o copia.
- **Exporta** GIF, video MP4/WebM y anaglifo rojo/cian, en formato original, 4:5 o 9:16. Se puede compartir con el menú del teléfono.
- **Galería** local (IndexedDB) y funcionamiento sin internet una vez descargadas las IA.

## Cómo funciona

Todo corre en el navegador del usuario; las fotos no se suben a ningún servidor, salvo que se active **Decidir los ajustes con Claude** (ver abajo).

- `app.html` contiene la app completa (HTML, CSS y JavaScript sin framework).
- Las IA corren en un Web Worker con [transformers.js](https://github.com/huggingface/transformers.js) y [onnxruntime-web](https://onnxruntime.ai/).
- Las vistas se dibujan en la tarjeta gráfica con un shader WebGL2 de *ray marching* por capas (fondo rellenado, persona y primer plano). Si no hay WebGL2, se dibujan en el procesador.
- `pwa/` tiene el manifiesto, los íconos, el service worker y las cabeceras de Cloudflare (`_headers`, con COOP/COEP para que la IA use varios núcleos).

## Decisiones con Claude (opcional)

En Capturar → 1 foto se puede activar **Decidir los ajustes con Claude**. La app manda una copia chica de la foto (768 px) y los datos que ya calculó a `functions/api/decidir.js`, una Cloudflare Pages Function que consulta a Claude (`claude-opus-5-5`, salida estructurada con zod). Claude elige el punto quieto, si el recorte de persona es válido (o recorta una mascota u objeto con SlimSAM), el movimiento, el relieve y la película. Si algo falla, se usan los ajustes automáticos.

Necesita dos secretos en Cloudflare Pages (nunca en el código):

```powershell
npx wrangler pages secret put ANTHROPIC_API_KEY --project-name paralaje
npx wrangler pages secret put PARALAJE_CLAVE --project-name paralaje
```

`PARALAJE_CLAVE` es una contraseña propia que se escribe una vez en la app, para que nadie más gaste el saldo de la API. Después de ponerlos, volver a publicar.

**Límite de gasto:** la función acepta como máximo `LIMITE_DIARIO` fotos por día (hora de Chile; 50 por defecto, en `wrangler.toml`). El contador vive en Cloudflare KV (binding `LIMITE`). `GET /api/decidir` muestra cuántas van hoy.

## Desarrollo

```powershell
.\build.ps1          # arma dist/ (página completa + archivos de la app)
python -m http.server 8737 --directory dist
```

Publicar en Cloudflare Pages (proyecto `paralaje`):

```powershell
.\publicar.bat
```

Regenerar los íconos (requiere Pillow): `python herramientas/iconos.py`.

## Modelos de IA

Se descargan desde Hugging Face la primera vez que se usan; no están incluidos en este repositorio. Cada uno tiene su propia licencia: revísala antes de usar la app con fines comerciales.

| Uso | Modelo | Licencia (según su ficha) |
| --- | --- | --- |
| Profundidad | `onnx-community/depth-anything-v2-small` | Apache-2.0 |
| Profundidad, calidad alta | `onnx-community/depth-anything-v2-base` | CC BY-NC 4.0 (no comercial) |
| Recorte de personas | `Xenova/modnet` | ver ficha del modelo |
| Recorte fino (WebGPU) | `onnx-community/BiRefNet_lite-ONNX` | ver ficha del modelo |
| Tocar el sujeto | `Xenova/slimsam-77-uniform` | ver ficha del modelo |
| Relleno del fondo | `andraniksargsyan/migan` (MI-GAN, Picsart) | MIT |
