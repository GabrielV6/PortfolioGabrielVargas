# Portfolio · Gabriel Vargas

Sitio estático (HTML/CSS/JS), sin build, listo para GitHub Pages.

## Publicar en GitHub Pages
1. Reemplaza el contenido del repo `PortfolioGabrielVargas` por los archivos de esta carpeta (`index.html`, `css/`, `js/`, `assets/`).
2. `git add .` → `git commit -m "Nuevo portfolio"` → `git push`
3. En GitHub: **Settings → Pages → Source: Deploy from a branch → `main` / root**.

## Formulario de contacto (envía a tu correo)
Usa [FormSubmit](https://formsubmit.co), gratis y sin backend.
1. Tras publicar, envía un mensaje de prueba desde la web.
2. FormSubmit enviará a **ecgabrielec@hotmail.com** un correo para **activar** el formulario. Pulsa el enlace.
3. (Opcional) Para ocultar tu email del código, reemplaza `CONTACT_EMAIL` en `js/main.js` por el alias aleatorio que te da FormSubmit.

## Editar contenido
- Textos en español: `index.html` (elementos con `data-i18n`)
- Textos en inglés: objeto `EN` en `js/main.js`, con la misma clave `data-i18n`
- Colores de los modos claro y oscuro: variables `[data-theme="dark"]` y `[data-theme="light"]` al inicio de `css/styles.css`
- CV: reemplaza `assets/GabrielVargas_CV.pdf`

El idioma por defecto es español. El tema sigue la preferencia del sistema operativo. Ambas elecciones se recuerdan en el navegador del visitante.