# Jeep Service — Mantenimiento Automotriz (Moonkey)

Aplicación full stack de mantenimiento automotriz con estética editorial "Jeep Service — Cherokee Heritage": frontend móvil (React + Vite) para dueños y asesores, y backend REST (Express + SQL Server) con autenticación por rol.

```
Frontend React/Vite (puerto 5173)  ──/api──▶  API Express (puerto 4000)  ──▶  SQL Server Express (Trusted Connection)
```

## Capturas

Vistas móviles (390×844) de la app en ejecución con los datos demo:

| Login | Inicio dueño | Proceso |
|---|---|---|
| <img src="docs/screenshots/login.png" width="230" alt="Login"> | <img src="docs/screenshots/inicio.png" width="230" alt="Inicio dueño"> | <img src="docs/screenshots/proceso.png" width="230" alt="Proceso de servicio"> |
| **Panel asesor** | **Cobros asesor** | |
| <img src="docs/screenshots/asesor-panel.png" width="230" alt="Panel asesor"> | <img src="docs/screenshots/asesor-cobros.png" width="230" alt="Cobros asesor"> | |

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
  test/                     Pruebas unitarias (node:test) de helpers del frontend
  e2e/smoke.mjs             Prueba E2E Playwright: guards, rutas dueño/asesor, modal accesible y públicas
server/                     API Express + SQL Server
  test/                     Pruebas unitarias (node:test) de seguridad, authz y validadores
  src/
    index.js                Servidor, CORS con allowlist, manejo de errores
    security.js             Hash de contraseñas/PIN, sesiones con TTL, rate limiting y requireAuth/requireRole
    authz.js                Validación de pertenencia de vehículos y órdenes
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
    seed-demo.js            Crea o restaura por completo la demo Jeep Service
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
npm run db:seed:demo  # crea o restaura los datos demo Jeep Service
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

Datos demo: vehículos Jeep Cherokee XJ 4x4 1992 (`XJ-92-4X4`), Wrangler Rubicon 2023 (`JEP-804-B`) y Grand Cherokee L (`JEP-903-C`); órdenes `OS-8841` (En proceso, 65%, Por aprobar), `OS-8845` (Cotización, 20%, Sin cotización) y `OS-8839` (Pagado, folio `F-1042`).

`db:seed:demo` crea o **restaura por completo** el entorno demo: reinicia contraseñas/PIN demo y `CuentaActiva`, reabre `JEEP-8492` por 7 días, devuelve vehículos, órdenes, etapas, cotizaciones, inspecciones, mensajes, pagos, aceites, reparaciones y recordatorios a su estado base. Para los 3 vehículos demo elimina historial adicional (gastos, aceites, reparaciones, recordatorios y órdenes extra); no toca datos de otros clientes/vehículos. Úsalo para volver a la demo limpia después de probar la app.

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
cd client; npm test   # helpers de formato, estados y totales (7 pruebas)
```

Prueba E2E en el repo (requiere backend y frontend corriendo, y Edge o Chrome instalado; no modifica datos):

```powershell
cd client
npm run test:e2e
# Opcional: $env:E2E_BASE_URL='http://127.0.0.1:5173'; $env:E2E_BROWSER_PATH='C:\ruta\a\msedge.exe'
```

Valida guards, 18 rutas de dueño/asesor, páginas públicas y accesibilidad del modal de pago (foco inicial, `Tab`/`Shift+Tab` atrapados, `Escape` cierra y devuelve el foco, bloqueo de scroll).

Validado con backend + SQL Server locales:

- `npm test` en `server/` y `client/`: 24 pruebas aprobadas, 0 fallidas.
- `npm run test:e2e`: E2E aprobado sin errores de consola.
- Accesibilidad: modal de pago con trampa de foco, cierre con `Escape`, restauración de foco al botón origen y `focus-visible` global en controles; `Proceso` muestra “Entrega estimada · 17:30 h” y `Cotización` la hora de registro.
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
- **CI**: `.github/workflows/ci.yml` ejecuta `npm ci` + `npm test` en backend (Windows, por la dependencia nativa de SQL Server) y `npm ci` + `npm test` + `npm run build` en frontend (Linux) para cada push a `main` y pull request.
- **Escalado**: las sesiones, códigos de recuperación y contadores de rate limiting viven en memoria del proceso; si se despliegan varias instancias, mueve esos datos a un almacén compartido (Redis/SQL) y comparte el límite de intentos.
- **Base de datos**: aplica `npm run db:init` (idempotente) y, si quieres datos de demostración, `npm run db:seed:demo`; para un entorno real no ejecutes el seed demo.

## Solución de problemas

- **La API no conecta a SQL Server**: verifica que el servicio `SQL Server (SQLEXPRESS)` esté iniciado, que exista la base `MantenimientoAutomotriz` (`npm run db:init`) y que el ODBC Driver 18 esté instalado.
- **Error 401 en el frontend**: la sesión expiró o el backend se reinició (las sesiones viven en memoria); vuelve a iniciar sesión.
- **Error de CORS**: agrega el origen del frontend a `CORS_ORIGINS` en `server/.env` y reinicia el backend.
- **Puerto ocupado**: cambia `PORT` en `server/.env` y el proxy de `client/vite.config.js` si corresponde.
- **Código de activación usado/expirado o demo alterada**: ejecuta `cd server && npm run db:seed:demo` para restaurar la demo completa (credenciales, órdenes, pagos, historial y `JEEP-8492` por 7 días).
