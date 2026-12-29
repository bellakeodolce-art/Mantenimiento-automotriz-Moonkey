# Pendientes — Jeep Service (Mantenimiento Automotriz Moonkey)

Actualizado: 28 dic 2026

## Estado actual

- Backend Express + SQL Server operativo en `http://localhost:4000/api`, con autenticación por token, autorización por rol, ownership por cliente y CORS restringido.
- Frontend Vite + React en `client/` con las 16 pantallas/vistas (dueño y asesor), guards por rol, tema Jeep Service y build de producción OK.
- Validación en navegador (Edge/Playwright, viewport 390×844) y flujos E2E completados sin errores de consola.
- Datos demo restaurados al estado base y código `JEEP-8492` activo por 7 días.
- Pruebas unitarias en repo: 17 backend + 7 frontend (`npm test`), todas aprobadas. Rate limiting activo en login/activación/recuperación. Imports y helpers sin usar eliminados.
- Commit local listo; push pendiente porque Git no tiene credenciales de GitHub en esta sesión.

## 1. Validación funcional en navegador

- [x] Smoke test de todas las rutas de dueño y asesor; guards de sesión/rol verificados.
- [x] Dueño: login, inicio, aceite (registrar cambio y completar recordatorio), gastos (agregar y eliminar), historial, proceso, cotización (aprobar), chat e inspección (solo lectura).
- [x] Asesor: panel, órdenes, vehículos, registrar vehículo (código y orden generados), cobros (pago de OS-8841), proceso, cotización, inspección (guardar y revertir) y chat.
- [x] Activación de cliente nuevo con el código generado desde `alta-taller` y entrada al proceso.
- [x] Recuperación de contraseña con cliente temporal (código demo, rechazo de código incorrecto, cambio y login con nueva contraseña).
- [x] Casos de error de API: 401 sin token, 403 en accesos cruzados y endpoints de asesor, CORS bloqueando origen no permitido.
- [x] Restaurar datos demo tras las pruebas (OS-8841/OS-8845/OS-8839, recordatorios, pagos, sin registros E2E residuales).

## 2. Ajustes y deuda técnica del frontend

- [x] Limpiar imports y helpers sin usar en páginas, `ui.jsx` y helpers de `utils.js`.
- [ ] Revisar fidelidad visual final contra las 14 pantallas de Stitch (detalles menores de espaciado/textos).
- [ ] Revisar accesibilidad avanzada (foco atrapado en modales, navegación completa por teclado).
- [x] Añadir pruebas unitarias dentro del repo con `node:test` (`client/test/utils.test.js`, `server/test/*.test.js`) y scripts `npm test`.
- [ ] Opcional: añadir Playwright E2E al repo (hoy los scripts de navegador son temporales fuera del repo).
- [ ] Opcional: mostrar `entregaEstimada`/`horaEntrega` con formato más explícito donde aplique.

## 3. Seguridad del backend

- [x] Middleware `requireAuth` y `requireRole` aplicado a todos los routers de negocio; 401/403 consistentes.
- [x] Filtrado por dueño en vehículos, aceites, recordatorios, reparaciones, gastos, resumen, órdenes, mensajes y cotización (anti-IDOR).
- [x] Roles restringidos: alta de vehículo, pagos, etapas, inspección, panel y cobros solo empleado; cliente solo aprueba/rechaza su cotización.
- [x] Emisor de mensajes forzado según el rol de la sesión y `empleadoId` de alta tomado de la sesión.
- [x] Sesiones con TTL de 24 h y CORS por allowlist (`CORS_ORIGINS`).
- [x] `codigoDemo` de recuperación oculto cuando `NODE_ENV=production`.
- [x] Rate limiting en memoria por IP + usuario/teléfono en login, activación, preview y recuperación (429 + `Retry-After`); verificado en vivo.
- [x] Errores 500 con mensaje genérico; detalle SQL solo en consola del servidor.
- [ ] Opcional: persistencia de sesiones/códigos en almacén externo (por ejemplo Redis) y rate limiting compartido si se despliega en varias instancias.

## 4. Datos y base de datos

- [ ] Validar en una máquina limpia: requisitos (Node 22+, SQL Server Express, ODBC Driver 18, permisos Windows), `npm run db:init`, `npm run db:seed`, `npm run db:seed:demo`.
- [ ] Opcional: hacer que `db:seed:demo` restaure también estados de órdenes/pagos/contraseñas demos (hoy es idempotente para crear datos faltantes y reabrir `JEEP-8492`, pero no revierte cambios manuales).
- [x] Confirmar que las pruebas de pago/alta no dejen registros duplicados ni alteren totales tras la limpieza.

## 5. Documentación, git y entrega

- [x] Actualizar `README.md` con frontend, backend, credenciales, rutas, endpoints, seguridad, pruebas y solución de problemas.
- [x] `npm audit` en `client/` y `server/` con 0 vulnerabilidades (React Router actualizado a 7.18.8).
- [x] `npm run build` final en `client/` OK.
- [x] Commit local con frontend, backend, pruebas, `README.md` y `PENDIENTES.md`.
- [ ] Push a `origin/main`: bloqueado por credenciales de GitHub ausentes; ejecutar `git push origin main` tras autenticarse (`gh auth login` o Git Credential Manager).
- [ ] Opcional: añadir capturas de pantalla al README y enlace al diseño original.

## 6. Opcional / siguientes iteraciones

- [ ] Envío real de WhatsApp/SMS (hoy simulado con confirmación en UI).
- [ ] Notificaciones push/correo, evidencia fotográfica real y recibos descargables.
- [ ] Multi-sucursal/roles adicionales, CI (build + pruebas) y guía de despliegue.
