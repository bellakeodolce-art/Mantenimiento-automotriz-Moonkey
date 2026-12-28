IF OBJECT_ID(N'dbo.Vehiculos', N'U') IS NULL
CREATE TABLE dbo.Vehiculos (
    Id               INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Vehiculos PRIMARY KEY,
    Marca            NVARCHAR(60)  NOT NULL,
    Modelo           NVARCHAR(80)  NOT NULL,
    Anio             SMALLINT      NOT NULL CONSTRAINT CK_Vehiculos_Anio CHECK (Anio BETWEEN 1900 AND 2100),
    Placa            NVARCHAR(20)  NOT NULL CONSTRAINT UQ_Vehiculos_Placa UNIQUE,
    Color            NVARCHAR(40)  NULL,
    KilometrajeActual INT          NOT NULL CONSTRAINT DF_Vehiculos_Km DEFAULT (0) CONSTRAINT CK_Vehiculos_Km CHECK (KilometrajeActual >= 0),
    Notas            NVARCHAR(500) NULL,
    FechaRegistro    DATETIME2     NOT NULL CONSTRAINT DF_Vehiculos_Fecha DEFAULT (SYSDATETIME())
);
GO

IF OBJECT_ID(N'dbo.CambiosAceite', N'U') IS NULL
CREATE TABLE dbo.CambiosAceite (
    Id                 INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_CambiosAceite PRIMARY KEY,
    VehiculoId         INT           NOT NULL CONSTRAINT FK_CambiosAceite_Vehiculos REFERENCES dbo.Vehiculos(Id) ON DELETE CASCADE,
    Fecha              DATE          NOT NULL,
    Kilometraje        INT           NOT NULL CONSTRAINT CK_CambiosAceite_Km CHECK (Kilometraje >= 0),
    TipoAceite         NVARCHAR(60)  NOT NULL,
    Litros             DECIMAL(5,2)  NULL CONSTRAINT CK_CambiosAceite_Litros CHECK (Litros IS NULL OR Litros > 0),
    Costo              DECIMAL(12,2) NOT NULL CONSTRAINT DF_CambiosAceite_Costo DEFAULT (0) CONSTRAINT CK_CambiosAceite_Costo CHECK (Costo >= 0),
    ProximoKilometraje INT           NULL,
    ProximaFecha       DATE          NULL,
    Taller             NVARCHAR(100) NULL,
    Notas              NVARCHAR(400) NULL,
    FechaRegistro      DATETIME2     NOT NULL CONSTRAINT DF_CambiosAceite_Fecha DEFAULT (SYSDATETIME()),
    CONSTRAINT CK_CambiosAceite_ProxKm CHECK (ProximoKilometraje IS NULL OR ProximoKilometraje >= Kilometraje)
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_CambiosAceite_Vehiculo' AND object_id = OBJECT_ID(N'dbo.CambiosAceite'))
CREATE INDEX IX_CambiosAceite_Vehiculo ON dbo.CambiosAceite (VehiculoId, Fecha DESC);
GO

IF OBJECT_ID(N'dbo.Reparaciones', N'U') IS NULL
CREATE TABLE dbo.Reparaciones (
    Id             INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Reparaciones PRIMARY KEY,
    VehiculoId     INT           NOT NULL CONSTRAINT FK_Reparaciones_Vehiculos REFERENCES dbo.Vehiculos(Id) ON DELETE CASCADE,
    Fecha          DATE          NOT NULL,
    Descripcion    NVARCHAR(500) NOT NULL,
    Taller         NVARCHAR(100) NULL,
    Kilometraje    INT           NULL CONSTRAINT CK_Reparaciones_Km CHECK (Kilometraje IS NULL OR Kilometraje >= 0),
    Costo          DECIMAL(12,2) NOT NULL CONSTRAINT DF_Reparaciones_Costo DEFAULT (0) CONSTRAINT CK_Reparaciones_Costo CHECK (Costo >= 0),
    FechaRegistro  DATETIME2     NOT NULL CONSTRAINT DF_Reparaciones_Fecha DEFAULT (SYSDATETIME())
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Reparaciones_Vehiculo' AND object_id = OBJECT_ID(N'dbo.Reparaciones'))
CREATE INDEX IX_Reparaciones_Vehiculo ON dbo.Reparaciones (VehiculoId, Fecha DESC);
GO

IF OBJECT_ID(N'dbo.Recordatorios', N'U') IS NULL
CREATE TABLE dbo.Recordatorios (
    Id                    INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Recordatorios PRIMARY KEY,
    VehiculoId            INT          NOT NULL CONSTRAINT FK_Recordatorios_Vehiculos REFERENCES dbo.Vehiculos(Id) ON DELETE CASCADE,
    Tipo                  NVARCHAR(50) NOT NULL,
    Descripcion           NVARCHAR(300) NULL,
    FechaProgramada       DATE         NULL,
    KilometrajeProgramado INT          NULL CONSTRAINT CK_Recordatorios_Km CHECK (KilometrajeProgramado IS NULL OR KilometrajeProgramado >= 0),
    Completado            BIT          NOT NULL CONSTRAINT DF_Recordatorios_Completado DEFAULT (0),
    FechaCompletado       DATE         NULL,
    FechaRegistro         DATETIME2    NOT NULL CONSTRAINT DF_Recordatorios_Fecha DEFAULT (SYSDATETIME()),
    CONSTRAINT CK_Recordatorios_Programacion CHECK (FechaProgramada IS NOT NULL OR KilometrajeProgramado IS NOT NULL)
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Recordatorios_Vehiculo' AND object_id = OBJECT_ID(N'dbo.Recordatorios'))
CREATE INDEX IX_Recordatorios_Vehiculo ON dbo.Recordatorios (VehiculoId, Completado);
GO

IF OBJECT_ID(N'dbo.Gastos', N'U') IS NULL
CREATE TABLE dbo.Gastos (
    Id            INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Gastos PRIMARY KEY,
    VehiculoId    INT           NOT NULL CONSTRAINT FK_Gastos_Vehiculos REFERENCES dbo.Vehiculos(Id) ON DELETE CASCADE,
    Fecha         DATE          NOT NULL,
    Categoria     NVARCHAR(40)  NOT NULL CONSTRAINT DF_Gastos_Categoria DEFAULT (N'Otro'),
    Descripcion   NVARCHAR(300) NOT NULL,
    Monto         DECIMAL(12,2) NOT NULL CONSTRAINT CK_Gastos_Monto CHECK (Monto >= 0),
    FechaRegistro DATETIME2     NOT NULL CONSTRAINT DF_Gastos_Fecha DEFAULT (SYSDATETIME())
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Gastos_Vehiculo' AND object_id = OBJECT_ID(N'dbo.Gastos'))
CREATE INDEX IX_Gastos_Vehiculo ON dbo.Gastos (VehiculoId, Fecha DESC);
GO

CREATE OR ALTER VIEW dbo.vw_Gastos AS
SELECT
    g.Id,
    g.VehiculoId,
    g.Fecha,
    g.Categoria,
    g.Descripcion,
    g.Monto,
    CAST(N'gasto' AS NVARCHAR(20)) AS Origen
FROM dbo.Gastos g
UNION ALL
SELECT
    c.Id,
    c.VehiculoId,
    c.Fecha,
    CAST(N'Aceite' AS NVARCHAR(40)) AS Categoria,
    CAST(N'Cambio de aceite ' + c.TipoAceite AS NVARCHAR(300)) AS Descripcion,
    c.Costo AS Monto,
    CAST(N'aceite' AS NVARCHAR(20)) AS Origen
FROM dbo.CambiosAceite c
UNION ALL
SELECT
    r.Id,
    r.VehiculoId,
    r.Fecha,
    CAST(N'Reparación' AS NVARCHAR(40)) AS Categoria,
    r.Descripcion AS Descripcion,
    r.Costo AS Monto,
    CAST(N'reparacion' AS NVARCHAR(20)) AS Origen
FROM dbo.Reparaciones r;
GO

-- ============================================================
-- Jeep Service: taller, clientes, órdenes y flujo del diseño UI/UX
-- ============================================================

IF COL_LENGTH('dbo.Vehiculos', 'VIN') IS NULL
ALTER TABLE dbo.Vehiculos ADD VIN NVARCHAR(30) NULL;
GO

IF COL_LENGTH('dbo.Vehiculos', 'ClienteId') IS NULL
ALTER TABLE dbo.Vehiculos ADD ClienteId INT NULL;
GO

IF COL_LENGTH('dbo.Vehiculos', 'EspecificacionAceite') IS NULL
ALTER TABLE dbo.Vehiculos ADD EspecificacionAceite NVARCHAR(80) NULL;
GO

IF COL_LENGTH('dbo.Vehiculos', 'RegistradoPorEmpleadoId') IS NULL
ALTER TABLE dbo.Vehiculos ADD RegistradoPorEmpleadoId INT NULL;
GO

IF OBJECT_ID(N'dbo.Clientes', N'U') IS NULL
CREATE TABLE dbo.Clientes (
    Id             INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Clientes PRIMARY KEY,
    NombreCompleto NVARCHAR(120) NOT NULL,
    Telefono       NVARCHAR(30)  NOT NULL CONSTRAINT UQ_Clientes_Telefono UNIQUE,
    Correo         NVARCHAR(120) NULL,
    PasswordHash   NVARCHAR(256) NULL,
    CuentaActiva   BIT           NOT NULL CONSTRAINT DF_Clientes_Activa DEFAULT (0),
    CreadoEn       DATETIME2     NOT NULL CONSTRAINT DF_Clientes_Fecha DEFAULT (SYSDATETIME())
);
GO

IF OBJECT_ID(N'dbo.Empleados', N'U') IS NULL
CREATE TABLE dbo.Empleados (
    Id             INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Empleados PRIMARY KEY,
    CodigoEmpleado NVARCHAR(20)  NOT NULL CONSTRAINT UQ_Empleados_Codigo UNIQUE,
    NombreCompleto NVARCHAR(120) NOT NULL,
    Sucursal       NVARCHAR(80)  NOT NULL,
    Correo         NVARCHAR(120) NULL,
    PinHash        NVARCHAR(256) NOT NULL,
    Activo         BIT           NOT NULL CONSTRAINT DF_Empleados_Activo DEFAULT (1),
    CreadoEn       DATETIME2     NOT NULL CONSTRAINT DF_Empleados_Fecha DEFAULT (SYSDATETIME())
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_Vehiculos_Clientes')
ALTER TABLE dbo.Vehiculos ADD CONSTRAINT FK_Vehiculos_Clientes FOREIGN KEY (ClienteId) REFERENCES dbo.Clientes(Id);
GO

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_Vehiculos_Empleados')
ALTER TABLE dbo.Vehiculos ADD CONSTRAINT FK_Vehiculos_Empleados FOREIGN KEY (RegistradoPorEmpleadoId) REFERENCES dbo.Empleados(Id);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_Vehiculos_VIN' AND object_id = OBJECT_ID(N'dbo.Vehiculos'))
CREATE UNIQUE INDEX UX_Vehiculos_VIN ON dbo.Vehiculos (VIN) WHERE VIN IS NOT NULL;
GO

IF OBJECT_ID(N'dbo.CodigosAcceso', N'U') IS NULL
CREATE TABLE dbo.CodigosAcceso (
    Id         INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_CodigosAcceso PRIMARY KEY,
    VehiculoId INT          NOT NULL CONSTRAINT FK_CodigosAcceso_Vehiculo REFERENCES dbo.Vehiculos(Id) ON DELETE CASCADE,
    ClienteId  INT          NOT NULL CONSTRAINT FK_CodigosAcceso_Cliente REFERENCES dbo.Clientes(Id),
    Codigo     NVARCHAR(20) NOT NULL CONSTRAINT UQ_CodigosAcceso_Codigo UNIQUE,
    CanalEnvio NVARCHAR(15) NOT NULL CONSTRAINT DF_CodigosAcceso_Canal DEFAULT (N'WhatsApp'),
    Usado      BIT          NOT NULL CONSTRAINT DF_CodigosAcceso_Usado DEFAULT (0),
    ExpiraEn   DATETIME2    NOT NULL,
    CreadoEn   DATETIME2    NOT NULL CONSTRAINT DF_CodigosAcceso_Fecha DEFAULT (SYSDATETIME())
);
GO

IF OBJECT_ID(N'dbo.OrdenesServicio', N'U') IS NULL
CREATE TABLE dbo.OrdenesServicio (
    Id                  INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_OrdenesServicio PRIMARY KEY,
    Folio               NVARCHAR(20)  NOT NULL CONSTRAINT UQ_OrdenesServicio_Folio UNIQUE,
    VehiculoId          INT           NOT NULL CONSTRAINT FK_OrdenesServicio_Vehiculo REFERENCES dbo.Vehiculos(Id) ON DELETE CASCADE,
    EmpleadoId          INT           NULL CONSTRAINT FK_OrdenesServicio_Empleado REFERENCES dbo.Empleados(Id),
    Bahia               NVARCHAR(20)  NOT NULL CONSTRAINT DF_OrdenesServicio_Bahia DEFAULT (N'Bahía 1'),
    DescripcionTrabajo  NVARCHAR(250) NOT NULL,
    EstadoGeneral       NVARCHAR(30)  NOT NULL CONSTRAINT DF_OrdenesServicio_Estado DEFAULT (N'En proceso'),
    PorcentajeAvance    INT           NOT NULL CONSTRAINT DF_OrdenesServicio_Avance DEFAULT (0),
    TotalEstimado       DECIMAL(12,2) NOT NULL CONSTRAINT DF_OrdenesServicio_Total DEFAULT (0),
    CotizacionEstado    NVARCHAR(20)  NOT NULL CONSTRAINT DF_OrdenesServicio_Cotizacion DEFAULT (N'Sin cotización'),
    Diagnostico         NVARCHAR(500) NULL,
    EvidenciaTexto      NVARCHAR(500) NULL,
    EntregaEstimada     DATETIME2     NULL,
    CreadoEn            DATETIME2     NOT NULL CONSTRAINT DF_OrdenesServicio_Fecha DEFAULT (SYSDATETIME())
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_OrdenesServicio_Vehiculo' AND object_id = OBJECT_ID(N'dbo.OrdenesServicio'))
CREATE INDEX IX_OrdenesServicio_Vehiculo ON dbo.OrdenesServicio (VehiculoId, CreadoEn DESC);
GO

IF OBJECT_ID(N'dbo.EtapasProceso', N'U') IS NULL
CREATE TABLE dbo.EtapasProceso (
    Id            INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_EtapasProceso PRIMARY KEY,
    OrdenId       INT          NOT NULL CONSTRAINT FK_EtapasProceso_Orden REFERENCES dbo.OrdenesServicio(Id) ON DELETE CASCADE,
    NumeroPaso    INT          NOT NULL,
    Titulo        NVARCHAR(80) NOT NULL,
    Detalle       NVARCHAR(250) NULL,
    Estado        NVARCHAR(20) NOT NULL CONSTRAINT DF_EtapasProceso_Estado DEFAULT (N'Pendiente'),
    ActualizadoEn DATETIME2    NOT NULL CONSTRAINT DF_EtapasProceso_Fecha DEFAULT (SYSDATETIME())
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_EtapasProceso_Orden' AND object_id = OBJECT_ID(N'dbo.EtapasProceso'))
CREATE INDEX IX_EtapasProceso_Orden ON dbo.EtapasProceso (OrdenId, NumeroPaso);
GO

IF OBJECT_ID(N'dbo.CotizacionConceptos', N'U') IS NULL
CREATE TABLE dbo.CotizacionConceptos (
    Id          INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_CotizacionConceptos PRIMARY KEY,
    OrdenId     INT           NOT NULL CONSTRAINT FK_CotizacionConceptos_Orden REFERENCES dbo.OrdenesServicio(Id) ON DELETE CASCADE,
    Descripcion NVARCHAR(150) NOT NULL,
    Detalle     NVARCHAR(250) NULL,
    Monto       DECIMAL(12,2) NOT NULL CONSTRAINT DF_CotizacionConceptos_Monto DEFAULT (0),
    Requerido   BIT           NOT NULL CONSTRAINT DF_CotizacionConceptos_Requerido DEFAULT (1),
    Aprobado    BIT           NOT NULL CONSTRAINT DF_CotizacionConceptos_Aprobado DEFAULT (1)
);
GO

IF OBJECT_ID(N'dbo.InspeccionPuntos', N'U') IS NULL
CREATE TABLE dbo.InspeccionPuntos (
    Id      INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_InspeccionPuntos PRIMARY KEY,
    OrdenId INT          NOT NULL CONSTRAINT FK_InspeccionPuntos_Orden REFERENCES dbo.OrdenesServicio(Id) ON DELETE CASCADE,
    Grupo   NVARCHAR(80) NOT NULL,
    Nombre  NVARCHAR(120) NOT NULL,
    Detalle NVARCHAR(250) NULL,
    Estado  NVARCHAR(20) NOT NULL CONSTRAINT DF_InspeccionPuntos_Estado DEFAULT (N'Optimo')
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_InspeccionPuntos_Orden' AND object_id = OBJECT_ID(N'dbo.InspeccionPuntos'))
CREATE INDEX IX_InspeccionPuntos_Orden ON dbo.InspeccionPuntos (OrdenId, Id);
GO

IF OBJECT_ID(N'dbo.Mensajes', N'U') IS NULL
CREATE TABLE dbo.Mensajes (
    Id       INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Mensajes PRIMARY KEY,
    OrdenId  INT           NOT NULL CONSTRAINT FK_Mensajes_Orden REFERENCES dbo.OrdenesServicio(Id) ON DELETE CASCADE,
    Emisor   NVARCHAR(15)  NOT NULL CONSTRAINT DF_Mensajes_Emisor DEFAULT (N'asesor'),
    Texto    NVARCHAR(500) NOT NULL,
    CreadoEn DATETIME2     NOT NULL CONSTRAINT DF_Mensajes_Fecha DEFAULT (SYSDATETIME())
);
GO

IF OBJECT_ID(N'dbo.Pagos', N'U') IS NULL
CREATE TABLE dbo.Pagos (
    Id       INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Pagos PRIMARY KEY,
    OrdenId  INT           NOT NULL CONSTRAINT FK_Pagos_Orden REFERENCES dbo.OrdenesServicio(Id) ON DELETE CASCADE,
    Monto    DECIMAL(12,2) NOT NULL CONSTRAINT DF_Pagos_Monto DEFAULT (0),
    Metodo   NVARCHAR(40)  NOT NULL CONSTRAINT DF_Pagos_Metodo DEFAULT (N'Efectivo'),
    Folio    NVARCHAR(20)  NOT NULL,
    CreadoEn DATETIME2     NOT NULL CONSTRAINT DF_Pagos_Fecha DEFAULT (SYSDATETIME())
);
GO
