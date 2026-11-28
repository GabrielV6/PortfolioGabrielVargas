# Cómo editar y publicar el portfolio (sin IA)

Todo se hace en 3 pasos: **editar `js/data.js` → revisar → `publicar.bat`**.

## 1. Editar

Abre `js/data.js` con VS Code o el Bloc de notas. Ahí está todo lo que cambia con el tiempo:

| Sección | Qué controla |
|---|---|
| `perfil` | Cabecera: puesto, empresa, ciudad, titular y resumen |
| `experiencia` | Línea de tiempo de la sección "Experiencia" |
| `proyectos` | Tarjetas de la sección "Proyectos" |

Reglas:
- Texto en dos idiomas: `{ es: "Hola", en: "Hello" }`. Si es igual en ambos, basta con `"Texto"`.
- Negrita: `<strong>texto</strong>`.
- Cada bloque `{ ... }` termina con una coma.
- El número de proyectos, los países y los años de experiencia se calculan solos.

### Ejemplo: cambio de trabajo

1. En `perfil`, cambia `empresa`, `puesto`, `ciudad` y el `resumen`.
2. En `experiencia`, al trabajo de Deloitte ponle `hasta: "06/2027"` (la fecha en que terminas) y `destacado: false`.
3. Pega este bloque **arriba del todo** dentro de `experiencia: [` y rellénalo:

```js
    {
      cargo: "Nombre del puesto",
      empresa: "Nueva Empresa",
      desde: "07/2027",
      hasta: null,
      lugar: { es: "Madrid, España", en: "Madrid, Spain" },
      proyecto: { es: "Proyecto: ...", en: "Project: ..." },
      destacado: true,
      tareas: [
        { es: "Tarea 1 en español.", en: "Task 1 in English." },
        { es: "Tarea 2 en español.", en: "Task 2 in English." },
      ],
    },
```

4. (Opcional) En `proyectos`, quita `destacado: true` del proyecto de Naturgy y añade el nuevo proyecto con `destacado: true`, copiando cualquier tarjeta existente.

### Otros cambios

- **CV:** reemplaza `assets/GabrielVargas_CV.pdf` por el nuevo con el mismo nombre.
- **Foto:** reemplaza `assets/profile.jpg` (imagen cuadrada).
- **"Sobre mí", "Qué aporto", "Habilidades" y "Contacto":** el texto en español está en `index.html` y el inglés en `js/main.js` (objeto `EN`), con la misma clave `data-i18n`.

## 2. Revisar

Haz doble clic en `index.html` para verlo en el navegador. Pulsa **EN** para revisar el inglés.

> Si una sección aparece vacía, casi siempre falta una coma o unas comillas en `data.js`. Pulsa F12 → pestaña *Console* para ver la línea con el error.

## 3. Publicar

Haz doble clic en **`publicar.bat`**, escribe una descripción corta (por ejemplo "Nuevo trabajo en X") y pulsa Enter.
En 1-2 minutos la web se actualiza en https://gabrielv6.github.io/PortfolioGabrielVargas/

Si usas otro ordenador, primero clona el repositorio:
`git clone https://github.com/GabrielV6/PortfolioGabrielVargas.git`
