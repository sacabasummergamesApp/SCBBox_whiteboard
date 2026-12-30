# Pizarra del box

Pizarra digital para un box de CrossFit. La TV muestra el entreno del día y un temporizador. El entrenador lo controla desde el móvil con un panel protegido por clave.

- **Pizarra (TV):** `https://<tu-dominio>/`
- **Panel (móvil):** `https://<tu-dominio>/#panel`

## Funciones

**Pizarra**
- Entreno del día por tipo: Cross, Endurance, Gimnástico, Haltero e Híbrido. Muestra de 1 a 5 casillas y ajusta el tamaño de letra para que quepa.
- Las líneas que terminan en `:` se muestran como títulos en amarillo.
- Temporizador grande con colores por fase: preparados, trabajo, descanso y fin.
- Pitidos 3-2-1 y final (Web Audio). Hay que pulsar «Activar sonido» una vez por pantalla.
- En el móvil se apila en una columna y tiene un filtro por tipo de entreno que solo afecta a ese dispositivo.
- Filtro fijo por URL para una TV por zona o un QR por clase: `?ses=cro|end|gim|hal|hib|todos`.
- Se actualiza sola al cambiar de día o de semana.

**Panel** (pestañas Entreno, Temporizador y Ajustes)
- Editar el entreno por día y tipo, o pegar la semana completa.
- Elegir qué día y qué tipo muestra la TV, o dejarlo en «Auto (hoy)».
- Temporizadores: cuenta atrás, cronómetro (con tope opcional), intervalos y personalizado (bloques de trabajo/descanso con rondas). Todo en minutos.
- Temporizadores rápidos guardados con nombre y compartidos entre móviles.
- Ajustes:
  - logo (SVG/PNG)
  - semana (automática o fija)
  - días con clase
  - hora de cambio al día siguiente
  - tamaño de letra
  - tipo de pitido
  - segundos de preparados
  - vaciar la semana
  - enlaces y QR

Los cambios de contenido y de ajustes de la pizarra se aplican al pulsar **Publicar en la TV**. El temporizador y el logo se aplican al momento.

## Stack

- Frontend: JavaScript sin framework y [Vite](https://vite.dev).
- Backend: una función serverless de Vercel (`api/state.js`).
- Datos: [Upstash Redis](https://upstash.com) (REST).
- Sincronización: cada pantalla pide el estado cada 2–5 s. El temporizador usa la hora del servidor, así que todas las pantallas marcan lo mismo.

```
api/state.js     API: GET público, POST con clave (save, timer, presets, logo, verify)
src/main.js      arranque y enrutado (#panel)
src/tv.js        pizarra
src/admin.js     panel y login
src/timer.js     temporizador y controles
src/sound.js     pitidos
src/api.js       llamadas al servidor y sincronización
src/state.js     estado compartido y utilidades de fecha
src/style.css    estilos
vite.config.js   servidor de desarrollo con la API local
vercel.json      build y cabeceras de seguridad (CSP)
```

## Desarrollo local

Requisitos: Node 18 o superior.

```bash
npm install
cp .env.example .env.local   # rellena las variables
npm run dev                  # http://localhost:5173
```

- Vite sirve también `api/state.js`, así que no hace falta `vercel dev`.
- Si `.env.local` no tiene credenciales de Upstash, se usa un Redis en memoria que se pierde al parar Vite. En ese caso la clave del panel es `CLAVE_PROPIETARIO`, o `local` si esa variable está vacía.
- Para usar un backend desplegado en lugar del local: `API_TARGET=https://<tu-app>.vercel.app npm run dev`.
- Para probar desde el móvil en la misma red: `npm run dev -- --host` y abre la IP del ordenador, con el puerto 5173.

## Variables de entorno

| Variable | Descripción |
|---|---|
| `UPSTASH_REDIS_REST_URL` | URL REST de Upstash Redis (también vale `KV_REST_API_URL`). |
| `UPSTASH_REDIS_REST_TOKEN` | Token REST de Upstash Redis (también vale `KV_REST_API_TOKEN`). |
| `CLAVE_PROPIETARIO` | Clave para entrar al panel. |

## Despliegue en Vercel

1. Conecta el repositorio en Vercel (Settings → Git).
2. Añade las variables de entorno en Settings → Environment Variables.
3. Haz push a `main` y Vercel ejecuta `npm run build` y publica `dist/`.

## Seguridad

- La lectura (GET) es pública. Las escrituras exigen la clave, que se compara en tiempo constante. Hay un límite de 5 intentos fallidos por minuto e IP.
- Todos los datos se validan y se recortan en el servidor.
- El logo se muestra con `<img>`, así que un SVG nunca ejecuta scripts. El servidor solo acepta SVG o PNG de 200 KB como máximo.
- `vercel.json` aplica CSP (`script-src 'self'`), `X-Frame-Options`, `nosniff` y `Referrer-Policy`.
- No subas `.env.local`: está en `.gitignore`.
