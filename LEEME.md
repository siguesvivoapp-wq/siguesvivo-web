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
