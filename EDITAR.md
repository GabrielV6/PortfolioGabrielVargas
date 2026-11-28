# Cómo editar y publicar el portfolio (sin IA)

1. Doble clic en **`editar.bat`**. Se abre **tu propio portfolio en modo edición** en el navegador (no cierres la ventana negra mientras lo usas).
2. **Haz clic en cualquier texto y escribe**, como en LinkedIn. Pulsa **Enter** o haz clic fuera para confirmar (**Esc** cancela). **Ctrl+B** pone negrita.
3. **Pasa el ratón** por un puesto, proyecto, tarea, etiqueta o tarjeta: aparece una barrita para **↑ ↓ moverlo**, **☆ destacarlo** o **✕ eliminarlo**.
4. Los botones **+ tarea**, **+ etiqueta**, **+ puesto**, **+ proyecto**… añaden elementos nuevos en su sitio. Un elemento nuevo que dejes vacío desaparece solo.
5. **💾 Guardar y publicar** (barra de abajo) lo sube a GitHub; la web se actualiza en 1-2 minutos.

La barra de abajo indica si tienes **cambios sin publicar**. Si intentas cerrar la página con cambios pendientes, te avisa.

## Inglés

Cambia arriba a **EN** y edita los textos igual: se guarda la versión en inglés. Si un texto no tiene versión en inglés, se muestra el español.

## Cosas que se cambian con un clic

- **Foto:** clic en tu foto → eliges la imagen (se recorta cuadrada sola).
- **Logo de una empresa:** clic en el logo del puesto.
- **Bandera de un proyecto:** clic en la bandera → código del país (es, ar, cl…).
- **Enlaces** (LinkedIn, WhatsApp, email, enlace de proyecto): clic en el enlace.
- **Fechas:** escribe `MM/AAAA`. En "Presente" deja vacío si sigue siendo tu puesto actual.
- **Años de experiencia:** clic en el número → fecha de inicio de tu carrera (los años se calculan solos).

## Cambio de trabajo

Botón **🆕 Nuevo puesto** de la barra inferior: fechas, empresa, puesto, logo, tareas, cabecera y "Sobre mí". El puesto actual pasa a segundo plano automáticamente (fecha de fin, sin resaltar) y el nuevo ocupa la cabecera y el primer lugar.

## Si te equivocas

- **Antes de publicar:** **↶ Deshacer** (o Ctrl+Z) deshace los últimos cambios.
- **Después de publicar:** elimina o corrige lo que añadiste y vuelve a pulsar **Guardar y publicar**.
- **Volver atrás del todo:** **🕘 Historial** → **↩ Volver a esta versión** en la versión anterior al error. Se publica sola y no se pierde nada.

## Datos que se calculan solos

Años de experiencia, número de proyectos, países, y en "Sobre mí" los comodines `{años}`, `{proyectos}` y `{clientes}` (al hacer clic en el párrafo los verás tal cual).

## Otros

- **CV:** reemplaza `assets/GabrielVargas_CV.pdf` (mismo nombre) y ejecuta `publicar.bat`.
- **Requisitos:** Python y Git (ya instalados en este ordenador). En otro ordenador: instálalos y clona el repositorio con
  `git clone https://github.com/GabrielV6/PortfolioGabrielVargas.git`