# Mantenimiento Automotriz Moonkey — Backend (SQL Server)

Aplicación de mantenimiento automotriz: registro de vehículos, control de cambios de aceite, recordatorios de servicios, historial de reparaciones y control de gastos.

La app móvil (React Native + Expo) la diseña el equipo aparte. Este repositorio contiene el **backend (API REST)** y la **base de datos SQL Server** que consume la app.

```
App móvil (Expo)  ──HTTP/JSON──▶  API REST (Node + Express, puerto 4000)  ──▶  SQL Server (Express, autenticación Windows)
```

> React Native/Expo no se conecta directamente a SQL Server: por seguridad y compatibilidad se usa una API REST intermedia. Por eso el proyecto pasó de SQLite a **SQL Server + API**.

## Estructura

```
server/
  src/
    index.js              Servidor Express, CORS, manejo de errores
    db.js                 Conexión a SQL Server (mssql + msnodesqlv8, Trusted Connection)
    helpers.js            Cálculo de estados (vencido / próximo / pendiente)
    utils.js              Validaciones y errores HTTP
    routes/
      vehiculos.js        CRUD de vehículos + estadísticas por vehículo
      aceites.js          Cambios de aceite (crea recordatorio automático del próximo cambio)
      recordatorios.js    Recordatorios de servicios (crear, listar, completar, eliminar)
      reparaciones.js     Historial de reparaciones
      gastos.js           Gastos adicionales + consolidado (aceites + reparaciones + otros)
      resumen.js          Dashboard: totales, gastos por mes/categoría, alertas
  sql/schema.sql          Esquema de la base de datos (tablas, índices, vista vw_Gastos)
  scripts/
    init-db.js            Crea la base de datos y aplica el esquema (idempotente)
    seed.js               Inserta datos de ejemplo si no hay vehículos
  .env.example            Variables de entorno
  package.json
```

## Requisitos

- Node.js **22 o superior**
- SQL Server Express en ejecución (por defecto la instancia `localhost\SQLEXPRESS`)
- **ODBC Driver 18 for SQL Server** instalado
- El usuario de Windows actual debe tener permisos en la instancia (por defecto `sysadmin` en SQL Express local)

## Puesta en marcha

```powershell
cd server
Copy-Item .env.example .env
npm install
npm run db:init     # crea la base de datos MantenimientoAutomotriz y sus tablas
npm run db:seed     # (opcional) inserta 2 vehículos de ejemplo con historial
npm run dev         # API en http://localhost:4000/api (o: npm start)
```

Variables de entorno (`server/.env`):

| Variable     | Valor por defecto                  |
|--------------|------------------------------------|
| `PORT`       | `4000`                             |
| `DB_SERVER`  | `localhost\SQLEXPRESS`             |
| `DB_DATABASE`| `MantenimientoAutomotriz`          |
| `DB_DRIVER`  | `ODBC Driver 18 for SQL Server`    |

La conexión usa autenticación integrada de Windows (`Trusted_Connection=yes`, `TrustServerCertificate=yes`). No hay contraseñas en el repositorio.

## Esquema de datos

- **Vehiculos**: Marca, Modelo, Anio, Placa (única), Color, KilometrajeActual, Notas.
- **CambiosAceite**: VehiculoId, Fecha, Kilometraje, TipoAceite, Litros, Costo, ProximoKilometraje, ProximaFecha, Taller, Notas.
- **Reparaciones**: VehiculoId, Fecha, Descripcion, Taller, Kilometraje, Costo.
- **Recordatorios**: VehiculoId, Tipo (`Cambio de aceite`, `SOAT`, `Tecnomecánica`, `Revisión general`, etc.), Descripcion, FechaProgramada, KilometrajeProgramado, Completado, FechaCompletado. Requiere al menos fecha o kilometraje.
- **Gastos**: VehiculoId, Fecha, Categoria (`Lavado`, `Seguro`, `Impuestos`, ...), Descripcion, Monto.
- **Vista `vw_Gastos`**: unifica los gastos de `CambiosAceite` (categoría `Aceite`), `Reparaciones` (categoría `Reparación`) y `Gastos` (su categoría). Es la fuente del control de gastos.

Al eliminar un vehículo se eliminan en cascada sus aceites, recordatorios, reparaciones y gastos.

### Reglas automáticas

- Al registrar un **cambio de aceite**:
  - se actualiza `KilometrajeActual` del vehículo si el kilometraje registrado es mayor;
  - se marcan como completados los recordatorios pendientes de tipo `Cambio de aceite` del vehículo, con la fecha del cambio;
  - si se envía `proximoKilometraje` y/o `proximaFecha`, se crea un nuevo recordatorio pendiente `Cambio de aceite` para el próximo servicio.
- Al registrar una **reparación** con kilometraje, se actualiza `KilometrajeActual` si es mayor.
- Estados calculados de recordatorios y próximo aceite: `vencido`, `proximo` (vence en 7 días o 500 km), `pendiente`, `completado`.

## API REST

Base: `http://localhost:4000/api`  
Formato: JSON, campos en `camelCase` y mensajes en español. Fechas en `YYYY-MM-DD` (sin zona horaria). Montos como número. Errores: `{ "error": "mensaje" }` con código 400/404/409/500.

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/health` | Verifica conexión a SQL Server |
| GET | `/resumen` | Dashboard: totales, gastos por mes (últimos 6), por categoría, alertas, próximos aceites, últimos 5 gastos |
| GET | `/vehiculos` | Lista vehículos con estadísticas (`totalGastado`, `proximoAceiteKm`, `proximoAceiteFecha`, `ultimoAceiteFecha`, `recordatoriosPendientes`, ...) |
| GET | `/vehiculos/:id` | Detalle de un vehículo |
| POST | `/vehiculos` | Crear vehículo |
| PUT | `/vehiculos/:id` | Actualizar vehículo |
| DELETE | `/vehiculos/:id` | Eliminar vehículo (cascada) |
| GET | `/aceites?vehiculoId=` | Cambios de aceite (opcional filtro por vehículo) |
| POST | `/aceites` | Registrar cambio de aceite |
| DELETE | `/aceites/:id` | Eliminar cambio de aceite |
| GET | `/recordatorios?vehiculoId=&estado=` | Recordatorios. `estado`: `pendientes`, `completados`, `vencidos`, `proximos`, `alertas` |
| POST | `/recordatorios` | Crear recordatorio |
| PATCH | `/recordatorios/:id/completar` | Marcar como completado (body opcional `{ "fecha": "YYYY-MM-DD" }`) |
| DELETE | `/recordatorios/:id` | Eliminar recordatorio |
| GET | `/reparaciones?vehiculoId=` | Historial de reparaciones |
| POST | `/reparaciones` | Registrar reparación |
| DELETE | `/reparaciones/:id` | Eliminar reparación |
| GET | `/gastos?vehiculoId=&categoria=&desde=&hasta=` | Gastos consolidados + `total`, `porCategoria`, `porMes` |
| POST | `/gastos` | Registrar gasto adicional |
| DELETE | `/gastos/:origen/:id` | Eliminar gasto consolidado. `origen`: `aceite`, `reparacion` o `gasto` |

### Ejemplos

Crear vehículo:

```http
POST /api/vehiculos
Content-Type: application/json

{ "marca": "Toyota", "modelo": "Corolla", "anio": 2020, "placa": "ABC-123", "color": "Blanco", "kilometrajeActual": 45200, "notas": "Vehículo principal" }
```

Registrar cambio de aceite (crea el recordatorio del próximo servicio):

```http
POST /api/aceites
Content-Type: application/json

{ "vehiculoId": 1, "fecha": "2026-12-28", "kilometraje": 45200, "tipoAceite": "5W-30", "litros": 4.5, "costo": 235000, "proximoKilometraje": 50200, "proximaFecha": "2027-06-28", "taller": "Taller Los Pinos" }
```

Crear recordatorio:

```http
POST /api/recordatorios
Content-Type: application/json

{ "vehiculoId": 1, "tipo": "SOAT", "descripcion": "Renovación del SOAT", "fechaProgramada": "2027-01-15" }
```

Respuesta de `GET /api/resumen` (resumida):

```json
{
  "hoy": "2026-12-28",
  "stats": { "vehiculos": 2, "gastoTotal": 3295000, "gastoMes": 205000, "gastoAceite": 730000, "gastoReparaciones": 890000, "gastoOtros": 1675000, "recordatoriosPendientes": 6, "alertas": 3 },
  "gastosPorMes": [{ "mes": "2026-07", "total": 480000 }, "..."],
  "porCategoria": [{ "categoria": "Reparación", "total": 890000 }, "..."],
  "alertas": [{ "id": 2, "tipo": "SOAT", "vehiculo": "Toyota Corolla", "fechaProgramada": "2026-12-23", "estado": "vencido", "..." : "..." }],
  "proximosAceites": [{ "vehiculo": "Mazda CX-5", "proximoKilometraje": 30000, "kilometrajeActual": 29600, "estado": "proximo" }],
  "ultimosGastos": [{ "categoria": "Lavado", "descripcion": "Lavado y encerado", "monto": 25000, "origen": "gasto" }]
}
```

## Conexión desde la app móvil (Expo)

- **Web / emulador iOS**: `http://localhost:4000/api`
- **Emulador Android**: `http://10.0.2.2:4000/api`
- **Dispositivo físico**: `http://<IP-LAN-de-tu-PC>:4000/api` (la API escucha en `0.0.0.0`; permite el puerto 4000 en el firewall de Windows). En Expo usa `EXPO_PUBLIC_API_URL` para configurarla.

CORS está habilitado para todos los orígenes en desarrollo.

## Pruebas rápidas

```powershell
Invoke-RestMethod http://localhost:4000/api/health
Invoke-RestMethod http://localhost:4000/api/resumen
Invoke-RestMethod http://localhost:4000/api/vehiculos
```
