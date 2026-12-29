# Jeep Service — Mantenimiento Automotriz (Moonkey)

[![CI](https://github.com/bellakeodolce-art/Mantenimiento-automotriz-Moonkey/actions/workflows/ci.yml/badge.svg)](https://github.com/bellakeodolce-art/Mantenimiento-automotriz-Moonkey/actions/workflows/ci.yml)
![Node 22+](https://img.shields.io/badge/Node-22%2B-3a5a6b?logo=node.js&logoColor=white)
![React 18](https://img.shields.io/badge/React-18-61dafb?logo=react&logoColor=black)
![Express 5](https://img.shields.io/badge/Express-5-black?logo=express&logoColor=white)
![SQL Server](https://img.shields.io/badge/SQL%20Server-Express-cc292b?logo=microsoft-sql-server&logoColor=white)
![Vite 6](https://img.shields.io/badge/Vite-6-646cff?logo=vite&logoColor=white)

Aplicación full stack de mantenimiento automotriz con estética editorial premium *"Jeep Service — Cherokee Heritage"*: frontend móvil (React + Vite) para dueños y asesores, y backend REST (Express + SQL Server) con autenticación por rol, autorización por propiedad (anti-IDOR), hashing scrypt, sesiones persistentes en SQL y rate limiting. Incluye pruebas unitarias, E2E en navegador y CI.

```
Frontend React/Vite (puerto 5173)  ──/api──▶  API Express (puerto 4000)  ──▶  SQL Server Express (Trusted Connection)
```

## Capturas

| Login | Inicio del dueño |
|---|---|
| ![Login](docs/screenshots/login.png) | ![Inicio](docs/screenshots/inicio.png) |

| Proceso en taller | Panel del asesor | Cobros |
|---|---|---|
| ![Proceso](docs/screenshots/proceso.png) | ![Panel del asesor](docs/screenshots/asesor-panel.png) | ![Cobros](docs/screenshots/asesor-cobros.png) |

## Estructura

```
client/                     Frontend Vite + React + React Router + lucide-react
  src/
    App.jsx                 Rutas y guards por rol (cliente / empleado)
    auth.jsx                Sesión local, vehículo seleccionado, login/logout
    utils.js                Helpers de formato, tonos de estado y nombres de vehículo
    styles.css              Tokens y estilos Jeep Service
    pages/                  16 pantallas (dueño, asesor y acceso)
    components/             Layouts y UI compartida
  e2e/                    Smoke test E2E + accesibilidad (Playwright)
  test/                   Pruebas unitarias (node:test) de helpers del frontend
server/                     API Express + SQL Server
  test/                     Pruebas unitarias (node:test) de seguridad, authz y validadores
  src/
    db.js                   Conexión SQL Server + helper withTransaction
    index.js                Servidor, CORS con allowlist, manejo de errores
    security.js             Hash/timingSafeEqual, sesiones con TTL, rate limiting y requireAuth/requireRole
    authz.js                Validación de pertenencia de vehículos y órdenes
    helpers.js              Cálculo compartido de estados (recordatorios y aceites)
    routes/
      auth.js               Login, logout, me, activación con código, recuperación
      vehiculos.js          CRUD de vehículos + alta-taller (crea cliente, vehículo, código y orden)
      aceites.js            Cambios de aceite + recordatorio automático
      recordatorios.js      Recordatorios de servicios
      reparaciones.js       Historial de reparaciones
      gastos.js             Gastos consolidados + alta/eliminación
      resumen.js            Dashboard agregado
      taller.js             Panel, cobros, órdenes, etapas, cotización, inspección, chat y pagos
  sql/schema.sql            Esquema SQL Server, índices y vista vw_Gastos
  scripts/
    init-db.js              Crea la base y aplica el esquema (idempotente)
    seed.js                 Seed básico si no hay vehículos
    seed-demo.js            Seed demo Jeep Service (idempotente)
  .env.example              Variables de entorno
```

## Requisitos

- Node.js 22 o superior
- SQL Server Express en ejecución (`localhost\SQLEXPRESS` por defecto)
- ODBC Driver 18 for SQL Server
- Usuario de Windows con permisos en la instancia (por defecto `sysadmin` en SQL Express local)

## Puesta en marcha

Backend:

```powershell
cd server
Copy-Item .env.example .env
npm install
npm run db:init       # crea MantenimientoAutomotriz y aplica el esquema
npm run db:seed       # opcional: datos base iniciales
npm run db:seed:demo  # datos demo Jeep Service
npm run dev           # API en http://localhost:4000/api
```

Frontend (en otra terminal):

```powershell
cd client
npm install
npm run dev           # http://localhost:5173 (Vite con proxy /api -> 4000)
```

Build de producción del frontend:

```powershell
cd client
npm run build
npm run preview
```

### Variables de entorno (`server/.env`)

| Variable       | Valor por defecto                                   |
|----------------|-----------------------------------------------------|
| `PORT`         | `4000`                                              |
| `DB_SERVER`    | `localhost\SQLEXPRESS`                              |
| `DB_DATABASE`  | `MantenimientoAutomotriz`                           |
| `DB_DRIVER`    | `ODBC Driver 18 for SQL Server`                     |
| `AUTH_SECRET`  | Secreto usado para hashear contraseñas y PIN        |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173`       |
| `NODE_ENV`     | `development` (en producción oculta `codigoDemo`)   |

La conexión a SQL Server usa autenticación integrada de Windows (`Trusted_Connection=yes`, `TrustServerCertificate=yes`). No hay contraseñas de base de datos en el repositorio.

## Credenciales demo

| Rol | Usuario | Contraseña / PIN |
|---|---|---|
| Dueño Jeep | `roberto.vega@correo.mx` (o placa `XJ-92-4X4`) | `jeep1234` |
| Dueño Jeep | `luis.morales@correo.mx` | `jeep1234` |
| Asesor | `EMP-042` o `carlos.mendez@jeep.com` | `1234` |
| Asesora | `EMP-017` o `sofia.torres@jeep.com` | `1234` |
| Código de activación demo | `JEEP-8492` + teléfono `+52 55 4189 2210` | — |

Datos demo: vehículos Jeep Cherokee XJ 4x4 1992 (`XJ-92-4X4`), Wrangler Rubicon 2023 (`JEP-804-B`) y Grand Cherokee L (`JEP-903-C`); órdenes `OS-8841` (En proceso, 65%, Por aprobar), `OS-8845` (Cotización, 20%, Sin cotización) y `OS-8839` (Pagado, folio `F-1042`). `db:seed:demo` es idempotente: crea lo que falte y reabre el código `JEEP-8492` por 7 días sin revertir cambios manuales. Para restaurar por completo el estado demo (credenciales/PIN, vehículos, órdenes, etapas, conceptos, inspecciones, mensajes, pagos e historial de los 3 vehículos demo): `npm run db:seed:demo:restore` (no toca datos de otros clientes/vehículos).

## Rutas del frontend

- Públicas: `/login`, `/recuperar`, `/registrar-cliente` (activación con código).
- Dueño: `/inicio`, `/aceite`, `/gastos`, `/historial`, `/proceso/:ordenId`, `/cotizacion/:ordenId`, `/chat/:ordenId`, `/inspeccion/:ordenId`.
- Asesor: `/asesor`, `/asesor/ordenes`, `/asesor/vehiculos`, `/asesor/registrar-vehiculo`, `/asesor/cobros`, además de las vistas de proceso, cotización, chat e inspección.
- Los guards redirigen a `/login` sin sesión y al panel correspondiente si el rol no coincide.

## Esquema de datos

- **Vehiculos**: Marca, Modelo, Anio, Placa (única), Color, KilometrajeActual, Notas, VIN, ClienteId, EspecificacionAceite.
- **Clientes**: NombreCompleto, Telefono, Correo, PasswordHash, CuentaActiva.
- **Empleados**: CodigoEmpleado, NombreCompleto, Sucursal, Correo, PinHash, Activo.
- **CambiosAceite**: VehiculoId, Fecha, Kilometraje, TipoAceite, Litros, Costo, ProximoKilometraje, ProximaFecha, Taller, Notas.
- **Reparaciones**: VehiculoId, Fecha, Descripcion, Taller, Kilometraje, Costo.
- **Recordatorios**: VehiculoId, Tipo, Descripcion, FechaProgramada, KilometrajeProgramado, Completado, FechaCompletado.
- **Gastos**: VehiculoId, Fecha, Categoria, Descripcion, Monto.
- **CodigosAcceso**: VehiculoId, ClienteId, Codigo, CanalEnvio, Usado, ExpiraEn.
- **OrdenesServicio**, **EtapasProceso**, **CotizacionConceptos**, **InspeccionPuntos**, **Mensajes**, **Pagos**.
- **Vista `vw_Gastos`**: unifica cambios de aceite (categoría `Aceite`), reparaciones (`Reparación`) y gastos adicionales.

### Reglas automáticas

- Registrar cambio de aceite actualiza `KilometrajeActual` si es mayor, completa recordatorios pendientes de `Cambio de aceite` y crea el siguiente recordatorio si se envía próximo kilometraje/fecha.
- Registrar reparación con kilometraje actualiza `KilometrajeActual` si es mayor.
- Estados calculados: `vencido`, `proximo` (7 días o 500 km), `pendiente`, `completado`.

## API REST

Base: `http://localhost:4000/api`. JSON en `camelCase`, fechas `YYYY-MM-DD`, montos numéricos. Errores: `{ "error": "mensaje" }` con 400/401/403/404/409/500.

### Autenticación y autorización

- Tras `POST /auth/login` o `POST /auth/activar`, enviar el token en el header `x-auth-token` en todas las rutas protegidas.
- Los tokens expiran a las 24 horas y se guardan en memoria del servidor (se pierden al reiniciar).
- `requireAuth` protege todos los routers de negocio; `requireRole('empleado')` restringe altas de vehículos, pagos, etapas, inspección y paneles de asesor.
- Los clientes solo pueden leer/editar sus propios vehículos, órdenes, aceites, gastos, recordatorios y reparaciones; intentar acceder a recursos de otro cliente devuelve 403.
- Rate limiting en memoria por IP + usuario/teléfono en `/auth/login` (15 intentos/15 min), `/auth/recuperar` (8/15 min), `/auth/recuperar/confirmar` (10/15 min), `/auth/activar` (15/15 min) y `/auth/activar/preview` (20/15 min); al excederlo responde 429 con `Retry-After`.
- CORS solo permite los orígenes definidos en `CORS_ORIGINS`.
- Los errores 500 devuelven un mensaje genérico; el detalle se registra solo en la consola del servidor.
- La orden incluye `entregaEstimada` (`HH:MM`) y `entregaEstimadaFecha` (`YYYY-MM-DD`); la UI muestra «Hoy/Mañana · HH:MM h» u «<fecha> · HH:MM h» según corresponda.
- El modal de cobros atrapa el foco (Tab/Shift+Tab cíclico), se cierra con Escape, bloquea el scroll del fondo y devuelve el foco al botón que lo abrió.

### Endpoints

| Método | Ruta | Rol / notas |
|---|---|---|
| GET | `/health` | Público |
| POST | `/auth/login` | Público. Body: `{ role, identificador, password }` |
| POST | `/auth/logout` | Revoca el token actual |
| GET | `/auth/me` | Sesión actual |
| POST | `/auth/activar/preview` | Público. Valida código + teléfono y muestra vehículo/orden |
| POST | `/auth/activar` | Público. Activa cuenta de cliente y devuelve sesión |
| POST | `/auth/recuperar` | Público. `codigoDemo` solo fuera de producción |
| POST | `/auth/recuperar/confirmar` | Público. Cambia contraseña o PIN |
| GET | `/taller/panel` | Empleado. Órdenes activas y estadísticas |
| GET | `/taller/cobros` | Empleado. Cobrado hoy, meta, por cobrar y cuentas |
| GET | `/taller/ordenes?q=&clienteId=&vehiculoId=&activas=` | Empleado ve todas; cliente solo las propias |
| GET | `/taller/ordenes/:id` | Empleado o cliente dueño de la orden |
| POST | `/taller/ordenes` | Empleado. Crea orden con etapas, cotización e inspección |
| PATCH | `/taller/ordenes/:id` | Empleado |
| PATCH | `/taller/ordenes/:id/etapas/:numero` | Empleado. `numero` 1-4 |
| PATCH | `/taller/ordenes/:id/cotizacion` | Cliente dueño solo `Aprobada`/`Rechazada`; empleado cualquier estado |
| PATCH | `/taller/ordenes/:id/inspeccion` | Empleado |
| GET | `/taller/ordenes/:id/mensajes` | Empleado o cliente dueño |
| POST | `/taller/ordenes/:id/mensajes` | Emisor forzado según rol (`cliente`/`asesor`) |
| POST | `/taller/ordenes/:id/pago` | Empleado. Registra pago, recibo y reparación |
| GET | `/vehiculos` | Empleado ve todos; cliente solo los propios |
| GET | `/vehiculos/:id` | Con validación de pertenencia |
| POST | `/vehiculos/alta-taller` | Empleado. Crea cliente/vehículo/código/orden |
| POST/PUT/DELETE | `/vehiculos`, `/vehiculos/:id` | Empleado |
| GET | `/aceites?vehiculoId=` | Filtrado por dueño para clientes |
| POST | `/aceites` | Cliente dueño o empleado |
| DELETE | `/aceites/:id` | Con validación de pertenencia |
| GET | `/recordatorios?vehiculoId=&estado=` | Filtrado por dueño para clientes |
| POST | `/recordatorios` | Cliente dueño o empleado |
| PATCH | `/recordatorios/:id/completar` | Con validación de pertenencia |
| DELETE | `/recordatorios/:id` | Con validación de pertenencia |
| GET | `/reparaciones?vehiculoId=` | Filtrado por dueño para clientes |
| POST/DELETE | `/reparaciones`, `/reparaciones/:id` | Empleado |
| GET | `/gastos?vehiculoId=&categoria=&desde=&hasta=` | Filtrado por dueño para clientes |
| POST | `/gastos` | Cliente dueño o empleado |
| DELETE | `/gastos/:origen/:id` | `origen`: `aceite`, `reparacion` o `gasto`; con validación de pertenencia |
| GET | `/resumen` | Empleado global; cliente solo sus vehículos/gastos |

### Ejemplos

Login de dueño:

```http
POST /api/auth/login
Content-Type: application/json

{ "role": "cliente", "identificador": "roberto.vega@correo.mx", "password": "jeep1234" }
```

Registrar cambio de aceite (requiere `x-auth-token`):

```http
POST /api/aceites
Content-Type: application/json
x-auth-token: <token>

{ "vehiculoId": 5, "fecha": "2026-12-28", "kilometraje": 148200, "tipoAceite": "10W-40 Alto Kilometraje", "litros": 4.5, "costo": 2150, "proximoKilometraje": 154200, "proximaFecha": "2027-06-28", "taller": "Filtro Mopar MO-090" }
```

Registrar pago (solo empleado):

```http
POST /api/taller/ordenes/1/pago
Content-Type: application/json
x-auth-token: <token-empleado>

{ "monto": 2400, "metodo": "Transferencia" }
```

## Pruebas y validación

Pruebas unitarias incluidas en el repo (no requieren SQL Server):

```powershell
cd server; npm test   # seguridad, rate limiting, authz y validadores (17 pruebas)
cd client; npm test   # helpers de formato, estados y totales (8 pruebas)
```

E2E con navegador (Edge/Chrome del sistema vía `playwright-core`, ya en el repo), con backend y frontend en ejecución:

```powershell
cd client; npm run test:e2e   # guards, rutas dueño/asesor y modal accesible en viewport 390x844
```

Validado con backend + SQL Server locales:

- `npm test` en `server/` y `client/`: 25 pruebas aprobadas, 0 fallidas.
- `npm run test:e2e` en `client/` (`client/e2e/smoke.mjs`): guards, 18 rutas dueño/asesor, páginas públicas y modal de cobros accesible (foco inicial, Tab cíclico, Escape y restauración de foco/scroll).
- `npm run build` en `client/` (Vite 6 + React Router 7) sin errores.
- Smoke test de todas las rutas de dueño y asesor en viewport 390×844 con Edge/Playwright: sin errores de consola, guards y navegación correctos.
- Flujos E2E en navegador: alta de gasto, aprobación de cotización, chat, cambio de aceite, completar recordatorio, registro de pago, inspección, alta de vehículo, activación de cliente nuevo con su código y páginas públicas.
- Pruebas de autorización/IDOR: 401 sin token, 403 en accesos cruzados de cliente y en endpoints de asesor, CORS bloqueando orígenes no permitidos, recuperación de contraseña con cliente temporal.
- Rate limiting verificado en vivo: 429 con `Retry-After` al exceder intentos de login y recuperación, sin afectar otros usuarios/IPs.
- `npm audit` en `client/` y `server/`: 0 vulnerabilidades.
- Datos demo restaurados al estado base (OS-8841 En proceso 65% Por aprobar; OS-8845 Cotización 20% Sin cotización; OS-8839 Pagado; `JEEP-8492` activo).

Pruebas rápidas manuales:

```powershell
Invoke-RestMethod http://localhost:4000/api/health
$login = Invoke-RestMethod -Method Post http://localhost:4000/api/auth/login -ContentType 'application/json' -Body '{"role":"empleado","identificador":"EMP-042","password":"1234"}'
Invoke-RestMethod http://localhost:4000/api/taller/panel -Headers @{ 'x-auth-token' = $login.token }
```

## Despliegue

- **Backend**: `cd server && npm ci --omit=dev && npm start` con `NODE_ENV=production`, `AUTH_SECRET` largo y aleatorio, `CORS_ORIGINS` con el dominio real y acceso de Windows/SQL Server al motor. La conexión usa `msnodesqlv8` y autenticación integrada; el servidor necesita el ODBC Driver 18 y un usuario de Windows con permisos sobre la base.
- **Frontend**: `cd client && npm ci && npm run build` y publicar `client/dist` en un servidor estático (Nginx, IIS, etc.). El cliente llama a `/api` en el mismo origen, así que configura un proxy inverso `/api/* -> http://localhost:4000/api/*` con HTTPS.
- **CI**: `.github/workflows/ci.yml` ejecuta `npm ci` + `npm test` en backend (Windows) y `npm ci` + `npm test` + `npm run build` en frontend (Linux) en cada push a `main` y pull request.
- **Entorno limpio**: consulta [docs/ENTORNO_LIMPIO.md](docs/ENTORNO_LIMPIO.md) para desplegar desde cero en Windows.
- **Escalado**: las sesiones, códigos de recuperación y contadores de rate limiting viven en memoria; en despliegues multi-instancia conviene moverlos a un almacén compartido (Redis/SQL).

## Solución de problemas

- **La API no conecta a SQL Server**: verifica que el servicio `SQL Server (SQLEXPRESS)` esté iniciado, que exista la base `MantenimientoAutomotriz` (`npm run db:init`) y que el ODBC Driver 18 esté instalado.
- **Error 401 en el frontend**: la sesión expiró o el backend se reinició (las sesiones viven en memoria); vuelve a iniciar sesión.
- **Error de CORS**: agrega el origen del frontend a `CORS_ORIGINS` en `server/.env` y reinicia el backend.
- **Puerto ocupado**: cambia `PORT` en `server/.env` y el proxy de `client/vite.config.js` si corresponde.
- **Código de activación usado/expirado o demo alterada**: ejecuta `cd server && npm run db:seed:demo` para reabrir `JEEP-8492`, o `npm run db:seed:demo:restore` para restaurar la demo completa.
