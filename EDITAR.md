# Cómo editar y publicar el portfolio (sin IA)

1. Doble clic en **`editar.bat`**. Se abre **tu propio portfolio en modo edición** en el navegador (no cierres la ventana negra mientras lo usas).
2. Cada sección tiene un botón **✏️ Editar**. En Experiencia y Proyectos también puedes **hacer clic directamente en un puesto o proyecto**.
3. Se abre un panel lateral donde puedes:
   - corregir textos (columna izquierda en español, derecha en inglés; si dejas el inglés vacío, se usa el español);
   - **+ Añadir**, **✕ Eliminar** y reordenar (**↑ ↓**) puestos, proyectos, tareas, etiquetas, tarjetas…;
   - usar `**texto**` para poner negrita.
4. **Aplicar** te muestra el cambio en la página. **💾 Guardar y publicar** (en el panel o en la barra de abajo) lo sube a GitHub; la web se actualiza en 1-2 minutos.

La barra de abajo indica si tienes **cambios sin publicar**. Si intentas cerrar la página con cambios pendientes, te avisa.

## Cambio de trabajo

Botón **🆕 Nuevo puesto** de la barra inferior: fechas, empresa, puesto, logo, tareas, cabecera y "Sobre mí". El puesto actual pasa a segundo plano automáticamente (fecha de fin, sin resaltar) y el nuevo ocupa la cabecera y el primer lugar.

## Si te equivocas

- **Lo más sencillo:** abre la sección, elimina o corrige lo que añadiste y vuelve a pulsar **Guardar y publicar**.
- **Volver atrás del todo:** botón **🕘 Historial** → **↩ Volver a esta versión** en la versión anterior al error. Se publica sola y no se pierde nada.

## Datos que se calculan solos

Años de experiencia (desde "Inicio de tu carrera" en la Cabecera), número de proyectos, países, y en "Sobre mí" los comodines `{años}`, `{proyectos}` y `{clientes}`.

## Otros

- **CV:** reemplaza `assets/GabrielVargas_CV.pdf` (mismo nombre) y ejecuta `publicar.bat`.
- **Foto:** reemplaza `assets/profile.jpg` y ejecuta `publicar.bat`.
- **Requisitos:** Python y Git (ya instalados en este ordenador). En otro ordenador: instálalos y clona el repositorio con
  `git clone https://github.com/GabrielV6/PortfolioGabrielVargas.git`
