# Guía para Entorno Limpio — Mantenimiento Automotriz

Esta guía detalla los pasos necesarios para desplegar la aplicación en una máquina virgen (Windows).

## 1. Requisitos del Sistema
- **SO**: Windows 10/11.
- **Node.js**: v22 o superior (descargar desde [nodejs.org](https://nodejs.org/)).
- **SQL Server**:
    - Microsoft SQL Server Express (2019 o superior).
    - SQL Server Management Studio (SSMS) (opcional, para gestión).
- **Controladores**: [ODBC Driver 18 for SQL Server](https://learn.microsoft.com/en-us/sql/connect/odbc/download-odbc-driver-for-sql-server).
- **Permisos**: El usuario de Windows debe tener acceso a la instancia de SQL Server (usualmente "SQL Server Authentication" no es necesaria, se usa "Windows Authentication").

## 2. Configuración del Repositorio
1. Clonar el repositorio:
   ```powershell
   git clone <URL_DEL_REPO>
   cd mantenimiento-automotriz
   ```
2. Instalar dependencias:
   - Backend:
     ```powershell
     cd server
     Copy-Item .env.example .env
     npm install
     ```
   - Frontend:
     ```powershell
     cd ..\client
     npm install
     ```

## 3. Base de Datos
Asegúrate de que el servicio `MSSQLSERVER` (o `SQLEXPRESS`) esté en ejecución.
Ejecuta en `server/`:
```powershell
# Crea la base de datos y aplica el esquema
npm run db:init

# (Opcional) Carga los datos iniciales
npm run db:seed

# (Recomendado) Carga la demo completa para pruebas
npm run db:seed:demo

# (Opcional) Restaura por completo la demo base (credenciales, vehículos, órdenes,
# etapas, conceptos, inspecciones, mensajes, pagos e historial demo)
npm run db:seed:demo:restore
```

## 4. Ejecución
En una terminal:
```powershell
cd server
npm run dev
```
En otra terminal:
```powershell
cd client
npm run dev
```
La aplicación estará disponible en `http://localhost:5173`.

## 5. Verificación
1. **Login**: Usa las credenciales demo descritas en el `README.md`.
2. **Logs**: Revisa la consola de `server` en busca de errores de conexión ODBC.
3. **E2E**: Con `server` y `client` en ejecución, ejecuta `npm run test:e2e` en la carpeta `client/` para validar guards, rutas de dueño/asesor y el modal de cobros (usa Edge/Chrome del sistema vía `playwright-core`; si no lo encuentra, define `E2E_BROWSER_PATH` con la ruta del ejecutable).
