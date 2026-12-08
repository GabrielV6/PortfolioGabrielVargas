# Manual del panel · Fragmento

Todo se maneja desde el navegador, sin tocar código.

## Abrir el panel

- **En la computadora (todo):** doble clic en **`Abrir panel Fragmento.bat`** (carpeta `Gabriel IA\Fragmento`). Se abre el panel en el navegador. No cierres la ventana negra mientras lo usás.
- **Desde el celular o cualquier lugar (solo pedidos y lista de espera):** https://gabrielv6.github.io/PortfolioGabrielVargas/fragmento/admin/

## Productos

| Quiero… | Cómo |
|---|---|
| Crear un producto | **＋ Nuevo producto** → completá nombre, precio, categoría, descripción, fotos → **Listo**. Empieza *Desactivado*: elegí **Disponible** para que aparezca. |
| Subir fotos | En el producto: **📷 Agregar fotos** (podés elegir varias). Se achican solas. La primera es la portada; ordenalas con ◀ ▶, quitá con 🗑. |
| Agregar un video | **🎬 Agregar video** (hasta 40 MB) o **🔗 Video de YouTube/Vimeo** (pegás el enlace). |
| Cambiar un precio | Escribilo directamente en la lista (o dentro de **Editar**). |
| Marcar AGOTADO | En la lista, cambiá el estado a **Agotado**. Sigue visible con la etiqueta AGOTADO y los clientes pueden pedir aviso. |
| Volver a tener stock | Cambiá el estado a **Disponible** (y el stock si lo usás). Se conservan fotos, precio y descripción. |
| Ocultarlo sin perderlo | Estado **Desactivado**. |
| Controlar el stock | Campo **Stock** (vacío = sin control). En 0 se muestra AGOTADO solo. Con 1 aparece "Última pieza". |
| Cambiar el orden | Arrastrá ⠿ o usá ↑ ↓. |
| Archivar / duplicar / eliminar | Botón **⋯** del producto. *Archivar* lo saca de la lista principal (filtro "Archivados"). *Eliminar* se puede recuperar desde Historial. |
| Destacar | Casilla **Destacado**: su foto puede usarse en la portada. |

## Guardar y publicar

La barra de abajo dice si hay **● Cambios sin publicar**. Cuando termines, **💾 Guardar y publicar**: en 1-2 minutos la tienda se actualiza.

- **👁 Vista previa**: ves la tienda con tus cambios antes de publicar.
- **↶ Deshacer** (o Ctrl+Z): deshace lo último.
- Si cerrás sin publicar, la próxima vez el panel te ofrece recuperar los cambios.
- Si alguien publicó desde otra computadora mientras editabas, el panel te avisa y te deja elegir.

## Historial

Cada publicación queda guardada. **Ver** muestra cómo estaba la tienda; **↩ Volver a esta versión** la restaura (también las fotos borradas) y la publica. No se pierde nada.
Si no había internet al guardar, aparece **Publicar ahora**.

## Pedidos

Cada solicitud llega con un número de orden (ej. `FRG-2026-00012`) y te avisa por WhatsApp/email (cuando esté configurado). Entrá con tu email y contraseña.

- Buscá por número de orden, nombre o teléfono, y filtrá por estado.
- Tocá un pedido para ver cliente, piezas, cantidades e importe, y **Escribir por WhatsApp** (mensaje ya preparado).
- Cambiá el **estado**: Pendiente de revisión → Contactado → Confirmado → En preparación → Listo para entregar → Entregado (o Cancelado).
- **Notas internas**: solo las ves vos.
- Al confirmar una venta, acordate de bajar el **stock** en Productos.
- **⬇ Copia (CSV)**: descarga todos los pedidos (se abre con Excel). Hacelo cada semana y guardalo en un lugar privado.

Recordá: el cliente ve que su pedido **no está confirmado ni pagado** hasta que vos lo contactes.

## Lista de espera

Personas que tocaron **Avisarme** en una pieza agotada. Están agrupadas por pieza; si la pieza vuelve a estar disponible aparece **¡Volvió a estar disponible!**. Contactalas con el enlace de WhatsApp/email y marcá el estado (Nuevo / Contactado / Cerrado).

## Marca y ajustes

Nombre, frase de portada, presentación, logo, foto de portada, colores, tipografías, Instagram, WhatsApp/email públicos (opcionales), envíos, categorías, moneda, límites y mensajes del pedido. Después: **Guardar y publicar**.

## Problemas frecuentes

- **"El panel ya está abierto"**: ya hay una ventana negra abierta; usá esa pestaña.
- **"Guardado, pero sin publicar"**: no había internet o GitHub pidió iniciar sesión. Probá de nuevo desde **Historial → Publicar ahora**.
- **No veo los cambios en la tienda**: esperá 2 minutos y recargá (Ctrl+F5).
- **No puedo entrar en Pedidos**: revisá email/contraseña; si la olvidaste, se cambia en Supabase (Authentication → Users).
