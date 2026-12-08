# Fragmento · tienda de cerámica artesanal

Tienda online ligera para **Fragmento** ([@fragmento.sd](https://www.instagram.com/fragmento.sd/)): catálogo con fotos y videos, carrito, solicitudes de compra con número de orden, lista de espera para piezas agotadas, avisos a la propietaria por WhatsApp/email y un panel visual de administración.

- **Tienda pública:** https://gabrielv6.github.io/PortfolioGabrielVargas/fragmento/
- **Panel (online, pedidos y lista de espera):** https://gabrielv6.github.io/PortfolioGabrielVargas/fragmento/admin/
- **Panel completo (en la computadora):** doble clic en `Gabriel IA\Fragmento\Abrir panel Fragmento.bat` (o `fragmento\abrir-panel.bat`) → http://127.0.0.1:8780/admin/
- **Manual para la propietaria:** [MANUAL.md](MANUAL.md)

Es un proyecto independiente dentro del repositorio del portfolio: vive solo en la carpeta `fragmento/` (más un workflow opcional `.github/workflows/fragmento-keepalive.yml`). No modifica ningún archivo del portfolio.

---

## 1. Arquitectura

```
                 ┌───────────────────────── GitHub (repo PortfolioGabrielVargas) ─────────────────────────┐
                 │  fragmento/index.html, js/, css/      ← tienda pública (estática)                       │
 Clientes ─────► │  fragmento/data/site.json             ← marca, colores, contacto, categorías, pedidos   │ ──► GitHub Pages
                 │  fragmento/data/products.json         ← catálogo (precios, estados, stock, fotos)       │
                 │  fragmento/media/                     ← fotos (WEBP optimizadas) y videos cortos         │
                 └──────────────▲─────────────────────────────────────────────────────────────────────────┘
                                │ git commit + push (credenciales Git de la computadora, nunca un token en la web)
 Propietaria ──► Panel local (editor/server.py, solo 127.0.0.1) ── productos, fotos, marca, historial
      │
      └───────► Panel de pedidos (admin/) ── login Supabase Auth ──► Supabase (Postgres + RLS)
                                                                        ▲
 Clientes ── "Confirmar solicitud" / "Avisarme" ──► Edge Function fragmento-api ──┤ valida, anti-spam, recalcula precios
                                                                        │         con el catálogo publicado, guarda
                                                                        └──► WhatsApp Cloud API (Meta) + email (Resend)
```

| Capa | Tecnología | Dónde |
|---|---|---|
| Frontend público | HTML/CSS/JS sin dependencias ni build (módulos ES) | `index.html`, `css/store.css`, `js/store.js`, `js/lib/` |
| Panel administrativo | Misma tecnología | `admin/index.html`, `css/admin.css`, `js/admin.js` |
| Operaciones seguras del catálogo | Python 3 (stdlib) + Git, solo localhost | `editor/server.py`, `abrir-panel.bat` |
| Backend de pedidos | Supabase Edge Function (Deno/TypeScript) | `supabase/functions/fragmento-api/` |
| Base de datos | Supabase Postgres con Row Level Security | `supabase/migrations/` |
| Multimedia | En el propio repo (fotos optimizadas ≤1600 px WEBP, videos ≤40 MB) o enlaces de YouTube/Vimeo | `media/` |
| Integraciones | WhatsApp Business Cloud API (oficial), Resend (email), Cloudflare Turnstile (opcional) | secrets de la Edge Function |

### Qué se reutilizó del portfolio

| Del portfolio | En Fragmento |
|---|---|
| `editor/editor.py`: servidor local solo en 127.0.0.1, control de `Origin`, puerto exclusivo (un solo editor a la vez) | `editor/server.py`, mismo enfoque y además: protección contra *DNS rebinding* (cabecera `Host`), validación completa de datos, detección de archivos por firma |
| Datos en un archivo del repo que la web lee (`js/data.js`) | `data/site.json` + `data/products.json` |
| Guardar = `git pull --rebase` → commit → push, con versión `?v=` para refrescar cachés | Igual, pero el commit se **limita a la carpeta `fragmento/`** y si el push falla por cambios remotos se integra y reintenta |
| Historial y "Volver a esta versión" desde los commits | Igual, y además recupera las fotos borradas de esa versión |
| Deshacer, aviso de cambios sin publicar, `editar.bat` | Deshacer (Ctrl+Z), borrador automático recuperable, aviso al cerrar, `abrir-panel.bat` |

Nuevo: control de conflictos por **revisión** (hash de los datos): si alguien publicó desde otra ventana u otro ordenador, el panel avisa y deja elegir entre cargar lo nuevo o sobrescribir.

---

## 2. Estructura

```
fragmento/
├─ index.html                 tienda pública
├─ admin/index.html           panel
├─ css/  store.css · admin.css
├─ js/   store.js · admin.js
│  └─ lib/ util · catalog · cart · validate · data · api · supa   (lógica compartida)
├─ data/ site.json · products.json
├─ assets/logo.svg
├─ media/products · media/site   (se crean al subir archivos)
├─ editor/server.py           servidor local del panel
├─ abrir-panel.bat
├─ supabase/
│  ├─ config.toml
│  ├─ migrations/20261208000000_fragmento_init.sql
│  └─ functions/fragmento-api/ index.ts · handler.ts · handler.test.ts
├─ tests/test_server.py
├─ README.md · MANUAL.md
```

Toda la personalización (nombre, logo, colores, tipografías, Instagram, WhatsApp/email públicos, textos, categorías, moneda, límites de pedido, conexión del backend) está en `data/site.json` y se edita desde **Marca y ajustes** en el panel.

---

## 3. Requisitos de la computadora de administración

- **Python 3.9+** y **Git** instalados.
- Una copia local que contenga **solo Fragmento** (separada del portfolio, aunque en GitHub compartan repositorio):
  ```bash
  git clone --filter=blob:none --no-checkout https://github.com/GabrielV6/PortfolioGabrielVargas.git Fragmento
  cd Fragmento
  git sparse-checkout set --no-cone "/fragmento/"
  git checkout main
  ```
  Y en la copia del portfolio, para no ver la carpeta de Fragmento: `git sparse-checkout set --no-cone "/*" "!/fragmento/"`.
- Permiso para publicar (push) en el repositorio. Si la propietaria usa **su** computadora, hay que invitarla como colaboradora (GitHub → Settings → Collaborators) y que inicie sesión una vez (Git Credential Manager se abre solo en el primer "Guardar y publicar").

---

## 4. Activar los pedidos online (Supabase) — pendiente de configurar

Mientras no se active, la tienda funciona igual: el cliente arma su pedido y el botón final copia el resumen y abre un mensaje directo de Instagram (o WhatsApp si se configura un WhatsApp comercial público). **No se guarda ni se notifica nada automáticamente** hasta completar estos pasos.

1. **Crear el proyecto**: https://supabase.com → New project (región *South America (São Paulo)*). Plan Free.
2. **Base de datos**: *SQL Editor* → pegar `supabase/migrations/20261208000000_fragmento_init.sql` → *Run*.
3. **Usuaria administradora**:
   - *Authentication → Sign In / Providers*: desactivar **Allow new users to sign up**.
   - *Authentication → Users → Add user → Create new user*: email y contraseña de la propietaria (marcar *Auto Confirm User*).
   - *SQL Editor*:
     ```sql
     insert into public.admins (user_id) select id from auth.users where email = 'EMAIL_DE_LA_PROPIETARIA';
     ```
4. **Edge Function** `fragmento-api`:
   - Opción A (sin instalar nada): *Edge Functions → Deploy a new function → Via Editor*, nombre `fragmento-api`, crear los archivos `index.ts` y `handler.ts` con el contenido de `supabase/functions/fragmento-api/`, y en *Details* desactivar **Verify JWT** (la función hace su propia validación y anti-spam).
   - Opción B (CLI): desde `fragmento/`: `npx supabase login`, `npx supabase link --project-ref <REF>`, `npx supabase functions deploy fragmento-api --no-verify-jwt`.
5. **Secrets** (*Edge Functions → Secrets*): ver la tabla de la sección 6.
6. **Conectar la tienda**: panel → **Marca y ajustes → Conexión de pedidos online**:
   - URL de la función: `https://<REF>.supabase.co/functions/v1/fragmento-api`
   - URL de Supabase: `https://<REF>.supabase.co`
   - Clave pública: *Project Settings → API Keys* → **publishable** (o *anon* legacy). **Nunca** la `secret`/`service_role`: el panel la rechaza.
   - *Guardar y publicar*.
7. **Keep-alive** (los proyectos Free se pausan tras 7 días sin actividad): GitHub → repo → *Settings → Secrets and variables → Actions → Variables* → `FRAGMENTO_API_URL` = la URL de la función. El workflow `fragmento-keepalive` la llama una vez al día. (GitHub desactiva los workflows programados tras 60 días sin actividad en el repo; cada "Guardar y publicar" cuenta como actividad.)
8. **Probar**: hacer un pedido de prueba en la tienda, verlo en *Pedidos* y eliminarlo.

---

## 5. Notificaciones

### WhatsApp (oficial: WhatsApp Business Cloud API de Meta) — pendiente de configurar

Opción más estable y sin riesgo de bloqueo: la API oficial. No se usan automatizaciones no oficiales.

Requisito importante: el aviso se **envía desde un número de empresa** registrado en la API **hacia** el WhatsApp personal de la propietaria. Ese número emisor debe ser distinto del personal (por ejemplo, una SIM nueva o un fijo que pueda recibir el SMS/llamada de verificación).

1. Crear un portfolio empresarial en https://business.facebook.com.
2. https://developers.facebook.com → *Create app* → tipo *Business* → agregar el producto **WhatsApp**.
   - Para probar, Meta ofrece gratis un **número de prueba**; agregar el WhatsApp de la propietaria como destinatario permitido (*API Setup → To*).
   - Para producción: *API Setup → Add phone number* con el número de empresa.
3. **Plantillas** (*WhatsApp Manager → Message templates → Create*), categoría **Utility**, idioma **Spanish (ARG) / es_AR**:
   - `nuevo_pedido`
     ```
     Hola! Tenés un nuevo pedido en la tienda.

     Orden: {{1}}
     Cliente: {{2}}
     Teléfono: {{3}}
     Email: {{4}}
     Productos: {{5}}
     Importe estimado: {{6}}
     Comentarios: {{7}}
     Ver el pedido: {{8}}

     Respondé al cliente para confirmar disponibilidad.
     ```
   - `nueva_solicitud`
     ```
     Hola! Alguien quiere una pieza agotada.

     Producto: {{1}}
     Cliente: {{2}}
     Contacto: {{3}}
     Comentarios: {{4}}
     Ver solicitudes: {{5}}

     La solicitud quedó guardada en el panel.
     ```
4. **Token permanente**: *Business settings → Users → System users* → crear usuario de sistema (admin) → asignarle la app y la cuenta de WhatsApp → *Generate token* con permisos `whatsapp_business_messaging` y `whatsapp_business_management`.
5. *WhatsApp Manager → Payment settings*: agregar un medio de pago (los avisos de plantilla se cobran).
6. Cargar los secrets `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` (en *API Setup*) y `OWNER_WHATSAPP`.

Si WhatsApp falla o no está configurado, el pedido **se guarda igual** y el panel muestra el estado de cada aviso ("enviado", "no configurado" o el error).

### Email de respaldo (Resend) — pendiente de configurar

1. Crear cuenta en https://resend.com **con el email de la propietaria** (así puede enviarse a sí misma sin verificar dominio, desde `onboarding@resend.dev`).
2. *API Keys → Create* → secret `RESEND_API_KEY`; `OWNER_EMAIL` = ese mismo email.
3. Con dominio propio (opcional): verificarlo en Resend y poner `EMAIL_FROM = Fragmento <pedidos@tudominio.com>`.

El email lleva *Reply-To* del cliente cuando dejó correo: responder el email le contesta directamente.

### Anti-spam reforzado (opcional): Cloudflare Turnstile

Gratis. https://dash.cloudflare.com → Turnstile → *Add site* (dominio `gabrielv6.github.io`). La **site key** va en el panel (Conexión de pedidos online) y la **secret key** en el secret `TURNSTILE_SECRET`. Sin Turnstile ya hay: campo trampa (honeypot), tiempo mínimo de llenado, límite por IP (5 pedidos/10 min, 20/día; 10 solicitudes/hora) y validación estricta.

---

## 6. Variables de entorno (secrets de la Edge Function)

| Variable | Obligatoria | Valor / ejemplo |
|---|---|---|
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | automáticas | Las crea Supabase. Nunca salen del servidor. |
| `CATALOG_URL` | sí | `https://gabrielv6.github.io/PortfolioGabrielVargas/fragmento/` (de aquí se leen precios y estados) |
| `ADMIN_URL` | sí | `https://gabrielv6.github.io/PortfolioGabrielVargas/fragmento/admin/` (enlace en los avisos) |
| `ALLOWED_ORIGINS` | sí | `https://gabrielv6.github.io,http://127.0.0.1:8780` |
| `RATE_SALT` | sí | texto aleatorio largo (anonimiza las IP del límite de solicitudes) |
| `OWNER_WHATSAPP` | WhatsApp | número de la propietaria con código de país, solo dígitos: `549XXXXXXXXXX` |
| `WHATSAPP_TOKEN` | WhatsApp | token permanente del usuario de sistema |
| `WHATSAPP_PHONE_NUMBER_ID` | WhatsApp | ID del número emisor |
| `WHATSAPP_TEMPLATE_ORDER` | no | `nuevo_pedido` |
| `WHATSAPP_TEMPLATE_WAITLIST` | no | `nueva_solicitud` |
| `WHATSAPP_TEMPLATE_LANG` | no | `es_AR` |
| `WHATSAPP_API_VERSION` | no | `v23.0` |
| `RESEND_API_KEY` | email | clave de Resend |
| `OWNER_EMAIL` | email | email de la propietaria (admite varios separados por coma) |
| `EMAIL_FROM` | no | `Fragmento <onboarding@resend.dev>` |
| `TURNSTILE_SECRET` | no | secret key de Turnstile |

En la web (`data/site.json`) solo hay datos públicos: URL de la función, URL de Supabase, clave **publishable/anon** y site key de Turnstile.

---

## 7. Servicios y costes

| Servicio | Uso | Coste |
|---|---|---|
| GitHub + GitHub Pages | código, catálogo, fotos, web pública | Gratis |
| Supabase Free | base de datos de pedidos, login de la propietaria, Edge Function | Gratis (500 MB BD, 500.000 invocaciones/mes, 50.000 usuarios). Pro: US$25/mes (backups diarios, sin pausa) |
| WhatsApp Business Cloud API | aviso por cada pedido/solicitud | ≈ US$0,026 por aviso en Argentina (ARS 37,68 + impuestos, tarifa *utility* oct-2026). 100 pedidos/mes ≈ US$2,6. Más el coste de la línea del número emisor |
| Resend | email de respaldo | Gratis hasta 3.000 emails/mes (100/día) |
| Cloudflare Turnstile | anti-bots (opcional) | Gratis |
| Dominio propio (opcional) | p. ej. `fragmento.com.ar` | ~US$10–15/año |

---

## 8. Seguridad

- **Sin secretos en el frontend ni en el repo.** La publicación usa las credenciales Git de la computadora; la base de datos se usa con la clave pública + RLS; las claves de Meta/Resend/Turnstile y la service key viven solo en los secrets de Supabase. El panel rechaza pegar una clave secreta de Supabase.
- **Panel local**: escucha solo en `127.0.0.1`, exige `Origin` y `Host` locales (anti-CSRF y anti-DNS-rebinding), no sirve código (`editor/`, `supabase/`, `.git`, `.py`, `.bat`, `.md`), valida y normaliza todos los datos antes de publicar, acepta solo JPG/PNG/WEBP/MP4/MOV/WEBM verificados por su firma binaria y con tamaño máximo.
- **Pedidos**: los clientes no tocan la base de datos. La función valida datos, ignora precios enviados por el navegador (los recalcula desde el catálogo publicado), rechaza piezas agotadas/desactivadas o por encima del stock, limita tamaño de la solicitud, aplica honeypot, tiempo mínimo, límite por IP (hash con sal) y Turnstile opcional.
- **Base de datos**: RLS en todas las tablas; el rol anónimo no tiene ningún permiso; solo las usuarias de `admins` pueden leer pedidos, y únicamente pueden modificar `status` e `internal_notes` (nunca productos, importes ni datos del cliente). Historial de estados automático.
- **Datos personales**: solo los ve la administradora; el contacto público de la web es únicamente Instagram; se puede eliminar un pedido o solicitud a pedido del cliente; la exportación CSV neutraliza fórmulas (inyección CSV).
- **XSS**: todo texto se escapa al mostrarse; las URL se limitan a `https://` o rutas `media/`/`assets/`.

## 9. Copias de seguridad y versiones

- **Catálogo y marca**: cada "Guardar y publicar" es un commit (historial completo en GitHub y en la computadora). *Historial → Volver a esta versión* restaura también las fotos.
- **Pedidos y lista de espera**: Supabase Free no incluye backups automáticos. Usar **⬇ Copia (CSV)** en *Pedidos* y *Lista de espera* (recomendado: semanal) y guardar los archivos en un lugar privado. Con el plan Pro hay backups diarios.

## 10. Pruebas

```bash
# Desde fragmento/
python -m unittest discover -s tests -v                               # panel local: publicación, conflictos, seguridad, multimedia, historial
deno test supabase/functions/fragmento-api/handler.test.ts            # backend: precios, stock, validación, anti-spam, avisos, CORS
```

## 11. Decisiones y límites conocidos

- La edición del catálogo se hace desde la computadora (como el portfolio): es lo más simple, gratis y seguro (sin tokens de GitHub en ningún servidor). Los pedidos se gestionan también online desde el celular.
- El stock **no se descuenta solo** al recibir una solicitud (todavía no es una venta): al confirmar, la propietaria ajusta el stock en *Productos*. Si el stock llega a 0 la pieza se muestra AGOTADA automáticamente.
- Los precios de un pedido quedan congelados al momento del pedido.
- Videos de más de 40 MB: subirlos a YouTube (pueden ser "no listados") y pegar el enlace.
- GitHub Pages puede tardar 1–2 minutos (y la caché hasta 10) en mostrar los cambios.
