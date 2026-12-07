# MiBola8

PWA de billar para llevar tu liga: partidos 1v1 y 2v2, estadísticas, torneos con llave
eliminatoria y asistente AR de tiros. Funciona offline y guarda todo en el dispositivo
(`localStorage`), sin backend.

## Funcionalidades

- **Partidas**: registro 1v1 / 2v2 con puntaje, lugar y notas; validación de empates.
- **Ranking**: ELO, efectividad, forma reciente, racha actual, filtros por periodo y cara a cara.
- **Torneos**: llaves eliminatorias, pases libres, edición/anulación de resultados y partido por el tercer puesto.
- **Jugadores**: perfiles con avatar, apodo, color y estadísticas.
- **Historial**: filtros, copia de seguridad JSON e importación.
- **Ajustes**: puntaje objetivo, modalidad e inclusión del tercer puesto por defecto.
- **Cámara AR**: punto fantasma, tangente de salida, dificultad y detección de bolas (local).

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

## Despliegue en Vercel

1. Importá el repositorio desde [vercel.com/new](https://vercel.com/new).
2. Framework preset: **Next.js** (sin variables de entorno).
3. Deploy.

`vercel.json` ajusta las cabeceras del service worker y del manifest para que la PWA se
actualice correctamente. La cámara requiere HTTPS, que Vercel provee por defecto.

## Datos

Todo se guarda localmente en el navegador. Usá **Ajustes → Exportar** para descargar una
copia de seguridad y **Exportar/Importar** en Historial para migrar entre dispositivos.
