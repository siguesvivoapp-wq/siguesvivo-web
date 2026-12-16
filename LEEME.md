# Web ¿Sigues vivo? · lista de espera con contador

- `index.html`: la web. Los formularios guardan el email en `/api/registro` y el contador lee `/api/contador`.
- `netlify/functions/`: registro (sin duplicados), contador público y exportación privada.
- `privacidad.html`: política de privacidad. **Rellena los datos entre [CORCHETES]** antes de publicar.

## Publicar (una vez)
1. Sube esta carpeta a un repositorio de GitHub.
2. Netlify → Add new site → Import an existing project → GitHub → elige el repositorio → Deploy.
3. Netlify → Site configuration → Environment variables → añade `EXPORT_KEY` con una clave larga que solo sepas tú.

## Descargar la lista (el día del lanzamiento)
Abre `https://TU-WEB/api/exportar?clave=TU_CLAVE` (y `&pagina=2`, `3`… si hay más de 1.000).
Importa el CSV en Brevo o MailerLite y envía el email de lanzamiento con enlace de baja.

## Cambiar precios
Los precios y lo que incluye cada plan están en un único bloque de datos dentro de `index.html`
(`<script type="application/json" id="planes-data">`). Tras editarlo, ejecuta:

    python3 herramientas/precios.py

Regenera las tarjetas en el HTML (así se ven aunque no cargue JavaScript).
`python3 herramientas/precios.py --comprobar` avisa si el HTML no está al día.

## Lista de espera (functions/api)
- Cada registro guarda: email, para quién, fecha, origen (botón o plan), utm_source, utm_campaign y la prueba del consentimiento (fecha, versión y texto exacto de las dos casillas).
- Si cambias el texto de las casillas en index.html, cambia también `CONSENTIMIENTO` (texto y versión) en `functions/api/[[ruta]].js`.
- Para saber qué vídeo o red trae inscritos, enlaza la web con UTM, por ejemplo: `https://siguesvivo-web.pages.dev/?utm_source=tiktok&utm_campaign=v7`.
- Exportar a CSV: `/api/exportar?clave=…` (la clave está en las variables de Cloudflare, no aquí).

## Marcadores por rellenar
[TU FOTO] y [TU HISTORIA] (sección «Quiénes somos», oculta hasta rellenarla), [IMAGEN COMPARTIR] (hay una provisional, compartir.png), [CÓDIGO ANALÍTICA] y [SERVICIO FORMULARIO].
