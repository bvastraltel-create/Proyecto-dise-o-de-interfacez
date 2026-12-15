CREATE DATABASE asociacion_db
    WITH
    OWNER = postgres
    ENCODING = 'UTF8'
    LC_COLLATE = 'Spanish_Mexico.1252'
    LC_CTYPE = 'Spanish_Mexico.1252'
    LOCALE_PROVIDER = 'libc'
    TABLESPACE = pg_default
    CONNECTION LIMIT = -1
    IS_TEMPLATE = False;


-- Tipos para postgresql
DROP TABLE IF EXISTS detalle_pagos, pagos, egresos, cargos, usuarios CASCADE;
DROP TYPE IF EXISTS rol_usuario, tipo_cargo_enum, estatus_cargo_enum, metodo_pago_enum CASCADE;

CREATE TYPE rol_usuario AS ENUM ('ADMIN', 'MIEMBRO');
CREATE TYPE tipo_cargo_enum AS ENUM ('CUOTA_MENSUAL', 'EXTRAORDINARIO');
CREATE TYPE estatus_cargo_enum AS ENUM ('PENDIENTE', 'PARCIAL', 'LIQUIDADO');
CREATE TYPE metodo_pago_enum AS ENUM ('EFECTIVO', 'TRANSFERENCIA', 'TARJETA');

-- Tablas

CREATE TABLE usuarios (
    id_usuario SERIAL PRIMARY KEY,
    numero_socio VARCHAR(20) UNIQUE,
    nombre_completo VARCHAR(120) NOT NULL,
    correo VARCHAR(100) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    rol rol_usuario NOT NULL DEFAULT 'MIEMBRO',
    cuota_mensual_base DECIMAL(10,2) NOT NULL DEFAULT 0.00 CHECK (cuota_mensual_base >= 0),
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    fecha_registro TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE cargos (
    id_cargo SERIAL PRIMARY KEY,
    id_usuario INT NOT NULL REFERENCES usuarios(id_usuario) ON DELETE RESTRICT,
    tipo_cargo tipo_cargo_enum NOT NULL,
    concepto VARCHAR(150) NOT NULL,
    periodo_mes SMALLINT NULL CHECK (periodo_mes BETWEEN 1 AND 12),
    periodo_anio SMALLINT NULL CHECK (periodo_anio >= 2000),
    monto_total DECIMAL(10,2) NOT NULL CHECK (monto_total > 0),
    monto_pagado DECIMAL(10,2) NOT NULL DEFAULT 0.00 CHECK (monto_pagado >= 0),
    saldo_pendiente DECIMAL(10,2) NOT NULL CHECK (saldo_pendiente >= 0),
    estatus estatus_cargo_enum NOT NULL DEFAULT 'PENDIENTE',
    fecha_emision DATE NOT NULL DEFAULT CURRENT_DATE,
    fecha_vencimiento DATE NULL,
    CONSTRAINT chk_cuadre_cargo CHECK (monto_pagado + saldo_pendiente = monto_total)
);

CREATE TABLE pagos (
    id_pago SERIAL PRIMARY KEY,
    id_usuario INT NOT NULL REFERENCES usuarios(id_usuario) ON DELETE RESTRICT,
    registrado_por INT NOT NULL REFERENCES usuarios(id_usuario) ON DELETE RESTRICT,
    fecha_pago TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    monto_total_recibido DECIMAL(10,2) NOT NULL CHECK (monto_total_recibido > 0),
    metodo_pago metodo_pago_enum NOT NULL,
    referencia VARCHAR(80) NULL
);

CREATE TABLE detalle_pagos (
    id_detalle SERIAL PRIMARY KEY,
    id_pago INT NOT NULL REFERENCES pagos(id_pago) ON DELETE CASCADE,
    id_cargo INT NOT NULL REFERENCES cargos(id_cargo) ON DELETE RESTRICT,
    monto_abonado DECIMAL(10,2) NOT NULL CHECK (monto_abonado > 0)
);

CREATE TABLE egresos (
    id_egreso SERIAL PRIMARY KEY,
    registrado_por INT NOT NULL REFERENCES usuarios(id_usuario) ON DELETE RESTRICT,
    concepto VARCHAR(150) NOT NULL,
    categoria VARCHAR(60) NOT NULL,
    monto DECIMAL(10,2) NOT NULL CHECK (monto > 0),
    fecha_egreso TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    comprobante_ref VARCHAR(100) NULL
);

-- Stored Procedure

CREATE OR REPLACE PROCEDURE sp_registrar_abono(
    p_id_usuario INT,
    p_registrado_por INT,
    p_id_cargo INT,
    p_monto_abonado DECIMAL(10,2),
    p_metodo_pago metodo_pago_enum,
    p_referencia VARCHAR(80)
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_saldo_actual DECIMAL(10,2);
    v_monto_total DECIMAL(10,2);
    v_nuevo_pagado DECIMAL(10,2);
    v_nuevo_saldo DECIMAL(10,2);
    v_id_pago INT;
BEGIN
    SELECT saldo_pendiente, monto_total, monto_pagado
    INTO v_saldo_actual, v_monto_total, v_nuevo_pagado
    FROM cargos
    WHERE id_cargo = p_id_cargo AND id_usuario = p_id_usuario
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'El cargo no existe o no pertenece al socio seleccionado.';
    END IF;

    IF p_monto_abonado <= 0 OR p_monto_abonado > v_saldo_actual THEN
        RAISE EXCEPTION 'El monto abonado ($%) excede el saldo insoluto ($%).', p_monto_abonado, v_saldo_actual;
    END IF;

    INSERT INTO pagos (id_usuario, registrado_por, monto_total_recibido, metodo_pago, referencia)
    VALUES (p_id_usuario, p_registrado_por, p_monto_abonado, p_metodo_pago, p_referencia)
    RETURNING id_pago INTO v_id_pago;

    INSERT INTO detalle_pagos (id_pago, id_cargo, monto_abonado)
    VALUES (v_id_pago, p_id_cargo, p_monto_abonado);

    v_nuevo_pagado := v_nuevo_pagado + p_monto_abonado;
    v_nuevo_saldo := v_monto_total - v_nuevo_pagado;

    UPDATE cargos
    SET monto_pagado = v_nuevo_pagado,
        saldo_pendiente = v_nuevo_saldo,
        estatus = CASE WHEN v_nuevo_saldo = 0 THEN 'LIQUIDADO'::estatus_cargo_enum ELSE 'PARCIAL'::estatus_cargo_enum END
    WHERE id_cargo = p_id_cargo;
END;
$$;

CREATE OR REPLACE FUNCTION fn_corte_caja(p_fecha_inicio DATE, p_fecha_fin DATE)
RETURNS TABLE (
    saldo_inicial DECIMAL(10,2),
    ingresos_periodo DECIMAL(10,2),
    egresos_periodo DECIMAL(10,2),
    flujo_neto DECIMAL(10,2),
    saldo_final_caja DECIMAL(10,2)
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_inicial DECIMAL(10,2);
    v_ingresos DECIMAL(10,2);
    v_egresos DECIMAL(10,2);
BEGIN
    SELECT COALESCE(SUM(monto_total_recibido), 0) - COALESCE((SELECT SUM(monto) FROM egresos WHERE DATE(fecha_egreso) < p_fecha_inicio), 0)
    INTO v_inicial
    FROM pagos WHERE DATE(fecha_pago) < p_fecha_inicio;

    SELECT COALESCE(SUM(monto_total_recibido), 0)
    INTO v_ingresos
    FROM pagos WHERE DATE(fecha_pago) BETWEEN p_fecha_inicio AND p_fecha_fin;

    SELECT COALESCE(SUM(monto), 0)
    INTO v_egresos
    FROM egresos WHERE DATE(fecha_egreso) BETWEEN p_fecha_inicio AND p_fecha_fin;

    RETURN QUERY SELECT
        v_inicial,
        v_ingresos,
        v_egresos,
        (v_ingresos - v_egresos),
        (v_inicial + v_ingresos - v_egresos);
END;
$$;

-- Datos de prueba

INSERT INTO usuarios (numero_socio, nombre_completo, correo, password_hash, rol, cuota_mensual_base) VALUES
(NULL, 'Ana Sofía Mendoza', 'admin@asociacion.org', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'ADMIN', 0.00),
('SOC-001', 'Carlos Alberto Ruiz', 'carlos.ruiz@correo.com', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'MIEMBRO', 500.00),
('SOC-002', 'Mariana López Vega', 'mariana.lopez@correo.com', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'MIEMBRO', 500.00);

INSERT INTO cargos (id_usuario, tipo_cargo, concepto, periodo_mes, periodo_anio, monto_total, saldo_pendiente, fecha_emision) VALUES
(2, 'CUOTA_MENSUAL', 'Cuota Ordinaria Marzo 2026', 3, 2026, 500.00, 500.00, '2026-03-01'),
(2, 'EXTRAORDINARIO', 'Certificación Anual', NULL, NULL, 1200.00, 1200.00, '2026-03-05'),
(3, 'CUOTA_MENSUAL', 'Cuota Ordinaria Marzo 2026', 3, 2026, 500.00, 500.00, '2026-03-01');

CALL sp_registrar_abono(2, 1, 1, 300.00, 'TRANSFERENCIA', 'SPEI-998812');

INSERT INTO egresos (registrado_por, concepto, categoria, monto, fecha_egreso, comprobante_ref) VALUES
(1, 'Compra de papelería y tóner', 'Papelería', 120.00, CURRENT_TIMESTAMP, 'FACT-A402');