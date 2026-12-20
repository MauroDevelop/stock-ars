-- Schema SQL para MariaDB / MySQL
-- Sistema de Gestión de Reventa

USE gestion_reventa;

-- Tabla: productos
CREATE TABLE IF NOT EXISTS productos (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nombre VARCHAR(255) NOT NULL,
    variante VARCHAR(150) NOT NULL,
    categoria VARCHAR(100) NULL,
    piezas_por_paquete INT NOT NULL DEFAULT 1,
    stock_actual INT NOT NULL DEFAULT 0,
    stock_minimo INT NOT NULL DEFAULT 2,
    costo_compra DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    costo_extra DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    porcentaje_recargo DECIMAL(5,2) NOT NULL DEFAULT 50.00,
    imagen_url VARCHAR(500) NULL,
    en_papelera INT NOT NULL DEFAULT 0,
    creado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tabla: ventas
CREATE TABLE IF NOT EXISTS ventas (
    id INT AUTO_INCREMENT PRIMARY KEY,
    producto_id INT NOT NULL,
    cantidad INT NOT NULL,
    precio_unitario DECIMAL(12,2) NOT NULL,
    costo_unitario_momento DECIMAL(12,2) NOT NULL,
    metodo_pago ENUM('Efectivo', 'Transferencia', 'Tarjeta') NOT NULL,
    fecha DATE NOT NULL,
    estado ENUM('activa', 'anulada') NOT NULL DEFAULT 'activa',
    creado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_ventas_productos
        FOREIGN KEY (producto_id)
        REFERENCES productos (id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;