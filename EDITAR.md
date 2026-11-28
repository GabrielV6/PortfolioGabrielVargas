# Cómo actualizar el portfolio (sin IA)

## Cambio de trabajo: `editar.bat` (recomendado)

1. Doble clic en **`editar.bat`**. Se abre un formulario en tu navegador (no cierres la ventana negra mientras lo usas).
2. Rellena:
   - **Fechas:** fin del puesto actual e inicio del nuevo.
   - **Nuevo puesto:** empresa, rol, lugar, logo (opcional) y tareas (una por línea; `**texto**` = negrita).
   - **Cabecera y "Sobre mí":** ciudad, etiquetas bajo la foto, titular, resumen y primer párrafo de "Sobre mí". Vienen rellenos con lo actual; cámbialos para que hablen del nuevo puesto. Si queda alguna mención al puesto anterior, el editor te avisa antes de publicar.
   - **Proyecto destacado** (opcional): sustituye a la tarjeta grande de Proyectos.
   - Los campos en inglés son opcionales; si los dejas vacíos se usa el español.
3. Pulsa **Actualizar y publicar**. La web se actualiza en GitHub en 1-2 minutos.

Qué hace automáticamente:
- Pone la fecha de fin a tu puesto actual y lo pasa a segundo plano.
- Coloca el nuevo puesto primero en la experiencia, resaltado, y en la cabecera.
- Actualiza el título de la pestaña, la vista previa al compartir en LinkedIn/WhatsApp y el pie de página.
- Recalcula proyectos, países y años de experiencia.
- Hace commit y push a GitHub.

Si marcas **"Solo guardar en mi ordenador"**, no publica: revisa con doble clic en `index.html` y publica después con `publicar.bat`.

## Corregir cualquier texto: pestaña "Editar todo"

En el mismo editor (`editar.bat`), la pestaña **Editar todo** muestra todas las secciones de la web: cabecera, experiencia, proyectos, "Qué aporto", habilidades, educación, idiomas y contacto. Puedes corregir textos, añadir o quitar elementos (`+ Añadir`, `✕ Quitar`) y reordenarlos (`↑ ↓`). Luego pulsa **Guardar y publicar**.

Se calculan solos: años de experiencia (desde "Inicio de tu carrera"), número de proyectos, países y, en los textos de "Sobre mí", `{años}`, `{proyectos}` y `{clientes}`.

## Deshacer un error: pestaña "Historial / deshacer"

Muestra tus últimas publicaciones. Pulsa **↩ Volver a esta versión** en la versión anterior al error y la web vuelve a como estaba (se publica sola). No se pierde nada: lo deshecho queda en el historial y también puedes volver a ello.

También puedes quitar un elemento concreto desde **Editar todo** (`✕ Quitar`). Si quitas el puesto actual a mano, recuerda dejar vacío el campo "Hasta" del puesto anterior para que vuelva a ser el actual; con el Historial eso se hace solo.

## Otros cambios

- **Corregir un texto a mano:** `js/data.js` (formato JSON: claves y textos entre comillas dobles, comas entre elementos). Luego `publicar.bat`.
- **CV:** reemplaza `assets/GabrielVargas_CV.pdf` (mismo nombre) y ejecuta `publicar.bat`.
- **Foto:** reemplaza `assets/profile.jpg`.

> Si una sección aparece vacía tras editar `data.js` a mano, falta una coma o unas comillas. Pulsa F12 → *Console* para ver el error.

## Requisitos

- Python instalado (ya lo tienes en este ordenador).
- En otro ordenador: instala Python y Git, y clona el repositorio:
  `git clone https://github.com/GabrielV6/PortfolioGabrielVargas.git`
