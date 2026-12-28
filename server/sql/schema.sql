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
    r.Descripcion,
    r.Costo AS Monto,
    CAST(N'reparacion' AS NVARCHAR(20)) AS Origen
FROM dbo.Reparaciones r;
GO
