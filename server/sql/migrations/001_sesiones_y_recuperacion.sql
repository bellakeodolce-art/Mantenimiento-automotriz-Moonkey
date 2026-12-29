IF OBJECT_ID(N'dbo.Sesiones', N'U') IS NULL
CREATE TABLE dbo.Sesiones (
    Token     NVARCHAR(96)  NOT NULL CONSTRAINT PK_Sesiones PRIMARY KEY,
    Role      NVARCHAR(20)  NOT NULL,
    UserId    INT           NOT NULL,
    Nombre    NVARCHAR(120) NULL,
    CreatedAt BIGINT        NOT NULL,
    ExpiresAt BIGINT        NOT NULL
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Sesiones_ExpiresAt' AND object_id = OBJECT_ID(N'dbo.Sesiones'))
CREATE INDEX IX_Sesiones_ExpiresAt ON dbo.Sesiones (ExpiresAt);
GO

IF OBJECT_ID(N'dbo.CodigosRecuperacion', N'U') IS NULL
CREATE TABLE dbo.CodigosRecuperacion (
    Identificador NVARCHAR(120) NOT NULL CONSTRAINT PK_CodigosRecuperacion PRIMARY KEY,
    Codigo        NVARCHAR(10)  NOT NULL,
    ExpiresAt     BIGINT        NOT NULL
);
GO
