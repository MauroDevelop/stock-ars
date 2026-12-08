-- Carga inicial de productos de ejemplo (generada desde compra.example.json)
-- Modo de desglose: PAQUETES / BULTOS (por defecto)

USE gestion_reventa;

INSERT INTO productos (nombre, variante, categoria, piezas_por_paquete, stock_actual, stock_minimo, costo_compra, costo_extra, porcentaje_recargo)
VALUES
('Ejemplo de Producto Uno', 'Rojo / Talle único', NULL, 10, 1, 2, 4200.00, 0.00, 50.00),
('Ejemplo de Producto Dos', 'Azul / Talle M', NULL, 1, 2, 2, 9800.00, 0.00, 50.00);
