# MiBola8

PWA de billar para llevar tu liga: partidos 1v1 y 2v2, estadísticas, torneos con llave
eliminatoria y asistente AR de tiros. Login con email, sincronización en Supabase y
desbloqueo con huella/Face ID en el móvil.

## Funcionalidades

- **Cuentas**: registro e inicio de sesión con email y contraseña (Supabase Auth).
- **Huella / Face ID**: bloqueo local de la PWA con WebAuthn para abrir en el móvil.
- **Partidas**: registro 1v1 / 2v2 con puntaje, lugar, notas y foto de la mesa; validación de empates.
- **Ranking**: ELO, efectividad, forma reciente, racha actual, filtros por periodo y cara a cara.
- **Torneos**: llaves eliminatorias, pases libres, edición/anulación de resultados, partido por el tercer puesto y foto del ganador.
- **Jugadores**: perfiles con avatar, foto de perfil, apodo, color y estadísticas.
- **Estadísticas**: rendimiento por jugador, parejas 2v2, récords, actividad mensual, lugares y salón de campeones.
- **Amigos y parejas**: buscador de jugadores registrados, solicitudes de amistad, importación al plantel y parejas frecuentes guardadas para 2v2.
- **Historial**: filtros, copia de seguridad JSON e importación.
- **Ajustes**: puntaje objetivo, modalidad, cuenta, seguridad y datos.
- **Cámara AR**: punto fantasma, tangente de salida, dificultad y detección de bolas (local).
- **Sincronización**: cada usuario tiene su liga en Supabase, con Realtime entre dispositivos.

## Desarrollo

Requiere Node.js 20.9+.

```bash
npm install
npm run dev
```

Abrí `http://localhost:3000`.

```bash
npm run typecheck
npm run build
npm run start
```

Sin variables de Supabase la app arranca en **modo local** (sin cuenta). Para probar el
login, configurá Supabase como se explica abajo.

## Supabase (login + sincronización)

1. Creá un proyecto gratis en [supabase.com](https://supabase.com).
2. En **SQL Editor**, ejecutá el contenido de [`supabase/schema.sql`](supabase/schema.sql).
   Incluye la liga por usuario y las tablas sociales (`profiles`, `friendships`,
   `partners`) con sus políticas RLS y el perfil automático al registrarse.
3. En **Authentication → Providers**, dejá **Email** habilitado.
4. Para desarrollo, en **Authentication → Settings** podés desactivar **Confirm email**
   (así el registro inicia sesión al instante).
5. Copiá `.env.example` a `.env.local` y completá:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
6. Reiniciá `npm run dev`.

El esquema crea `league_state` con una fila por usuario y RLS (`auth.uid() = user_id`), así
que cada cuenta solo accede a su propia liga. Realtime propaga los cambios a los demás
dispositivos del mismo usuario.

### Huella / Face ID

En **Ajustes → Cuenta y seguridad** activá el desbloqueo biométrico. Usa WebAuthn (Web
Authentication API) y solo guarda el ID de la credencial en el dispositivo; la huella nunca
sale del teléfono. Requiere HTTPS (localhost también sirve) y un dispositivo con lector
biométrico. Es un bloqueo de acceso local, no reemplaza la contraseña de la cuenta: el botón
**Usar contraseña** cierra la sesión para volver a entrar.

## Despliegue en Vercel

1. Importá el repositorio desde [vercel.com/new](https://vercel.com/new).
2. Framework preset: **Next.js**.
3. Agregá `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY` en
   **Environment Variables**.
4. Deploy.

`vercel.json` ajusta las cabeceras del service worker y del manifest para que la PWA se
actualice correctamente. La cámara y la huella requieren HTTPS, que Vercel provee por
defecto.

## Datos

Cada usuario guarda su liga en Supabase y mantiene una copia local en el navegador para
funcionar offline. Usá **Ajustes → Exportar** para descargar una copia de seguridad y
**Exportar/Importar** en Historial para migrar entre dispositivos. Las fotos de perfil, de
mesa y del campeón se comprimen en el navegador y viajan dentro del JSON de la liga, así que
conviene usar imágenes livianas.


