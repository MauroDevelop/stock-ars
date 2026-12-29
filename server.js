const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
require('dotenv').config();

const pool = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

// Configuración de multer para subir imágenes de productos
const uploadsDir = path.join(__dirname, 'public', 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname) || '.jpg';
    cb(null, 'prod-' + uniqueSuffix + ext);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // Máximo 10MB
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Solo se permiten archivos de imagen (JPG, PNG, WEBP, GIF)'));
    }
  }
});

// Middlewares
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Endpoint para subir imágenes solas (drag & drop o selector de archivos)
app.post('/api/upload', (req, res) => {
  upload.single('imagen')(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      return res.status(400).json({ error: `Error de subida: ${err.message}` });
    } else if (err) {
      return res.status(400).json({ error: err.message });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'No se envió ningún archivo de imagen.' });
    }
    const imageUrl = `/uploads/${req.file.filename}`;
    res.json({ url: imageUrl });
  });
});

// ==========================================
// ENDPOINTS DE PRODUCTOS
// ==========================================

// GET /api/productos - Obtener todos los productos activos (no en papelera)
app.get('/api/productos', async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        id,
        nombre,
        variante,
        categoria,
        piezas_por_paquete,
        stock_actual,
        stock_minimo,
        costo_compra,
        costo_extra,
        porcentaje_recargo,
        imagen_url,
        en_papelera,
        ROUND(costo_compra + costo_extra, 2) AS costo_total_unitario,
        ROUND((costo_compra + costo_extra) * (1 + (porcentaje_recargo / 100)), 2) AS precio_sugerido,
        creado_en,
        actualizado_en
      FROM productos
      WHERE en_papelera = 0
      ORDER BY id DESC
    `);
    res.json(rows);
  } catch (error) {
    console.error('Error GET /api/productos:', error);
    res.status(500).json({ error: 'Error al obtener los productos' });
  }
});

// GET /api/papelera - Obtener los productos en la papelera de reciclaje
const getPapeleraHandler = async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        id,
        nombre,
        variante,
        categoria,
        piezas_por_paquete,
        stock_actual,
        stock_minimo,
        costo_compra,
        costo_extra,
        porcentaje_recargo,
        imagen_url,
        en_papelera,
        ROUND(costo_compra + costo_extra, 2) AS costo_total_unitario,
        ROUND((costo_compra + costo_extra) * (1 + (porcentaje_recargo / 100)), 2) AS precio_sugerido,
        creado_en,
        actualizado_en
      FROM productos
      WHERE en_papelera = 1
      ORDER BY id DESC
    `);
    res.json(rows);
  } catch (error) {
    console.error('Error GET /api/papelera:', error);
    res.status(500).json({ error: 'Error al obtener los productos de la papelera' });
  }
};

app.get('/api/papelera', getPapeleraHandler);
app.get('/api/productos/papelera', getPapeleraHandler);

// POST /api/productos - Crear un nuevo producto
app.post('/api/productos', async (req, res) => {
  try {
    const {
      nombre,
      variante,
      categoria = null,
      piezas_por_paquete = 1,
      stock_actual = 0,
      stock_minimo = 2,
      costo_compra = 0.00,
      costo_extra = 0.00,
      porcentaje_recargo = 50.00,
      imagen_url = null
    } = req.body;

    if (!nombre || !variante) {
      return res.status(400).json({ error: 'Nombre y variante son campos requeridos.' });
    }

    const [result] = await pool.query(`
      INSERT INTO productos
      (nombre, variante, categoria, piezas_por_paquete, stock_actual, stock_minimo, costo_compra, costo_extra, porcentaje_recargo, imagen_url)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      nombre,
      variante,
      categoria,
      Number(piezas_por_paquete) || 1,
      Number(stock_actual) || 0,
      Number(stock_minimo) || 2,
      Number(costo_compra) || 0,
      Number(costo_extra) || 0,
      Number(porcentaje_recargo) || 50.00,
      imagen_url || null
    ]);

    const [nuevo] = await pool.query('SELECT * FROM productos WHERE id = ?', [result.insertId]);
    res.status(201).json(nuevo[0]);
  } catch (error) {
    console.error('Error POST /api/productos:', error);
    res.status(500).json({ error: 'Error al crear el producto' });
  }
});

// PUT /api/productos/:id - Actualizar producto existente
app.put('/api/productos/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const {
      nombre,
      variante,
      categoria,
      piezas_por_paquete,
      stock_actual,
      stock_minimo,
      costo_compra,
      costo_extra,
      porcentaje_recargo,
      imagen_url
    } = req.body;

    const [existente] = await pool.query('SELECT * FROM productos WHERE id = ?', [id]);
    if (existente.length === 0) {
      return res.status(404).json({ error: 'Producto no encontrado' });
    }

    await pool.query(`
      UPDATE productos SET
        nombre = COALESCE(?, nombre),
        variante = COALESCE(?, variante),
        categoria = COALESCE(?, categoria),
        piezas_por_paquete = COALESCE(?, piezas_por_paquete),
        stock_actual = COALESCE(?, stock_actual),
        stock_minimo = COALESCE(?, stock_minimo),
        costo_compra = COALESCE(?, costo_compra),
        costo_extra = COALESCE(?, costo_extra),
        porcentaje_recargo = COALESCE(?, porcentaje_recargo),
        imagen_url = ?
      WHERE id = ?
    `, [
      nombre,
      variante,
      categoria,
      piezas_por_paquete,
      stock_actual,
      stock_minimo,
      costo_compra,
      costo_extra,
      porcentaje_recargo,
      imagen_url !== undefined ? imagen_url : existente[0].imagen_url,
      id
    ]);

    const [actualizado] = await pool.query('SELECT * FROM productos WHERE id = ?', [id]);
    res.json(actualizado[0]);
  } catch (error) {
    console.error('Error PUT /api/productos/:id:', error);
    res.status(500).json({ error: 'Error al actualizar el producto' });
  }
});

// DELETE /api/productos/:id - Eliminar producto
app.delete('/api/productos/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const [result] = await pool.query('DELETE FROM productos WHERE id = ?', [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Producto no encontrado' });
    }
    res.json({ mensaje: 'Producto eliminado correctamente' });
  } catch (error) {
    console.error('Error DELETE /api/productos/:id:', error);
    if (error.code === 'ER_ROW_IS_REFERENCED_2') {
      return res.status(400).json({ error: 'No se puede eliminar el producto porque tiene ventas registradas.' });
    }
    res.status(500).json({ error: 'Error al eliminar el producto' });
  }
});

// ==========================================
// PAPELERA DE RECICLAJE
// ==========================================

// PUT /api/productos/:id/papelera - Enviar un producto a la papelera (en_papelera = 1)
app.put('/api/productos/:id/papelera', async (req, res) => {
  try {
    const { id } = req.params;
    const [existente] = await pool.query('SELECT id FROM productos WHERE id = ?', [id]);
    if (existente.length === 0) {
      return res.status(404).json({ error: 'Producto no encontrado' });
    }

    await pool.query('UPDATE productos SET en_papelera = 1 WHERE id = ?', [id]);
    res.json({ mensaje: 'Producto enviado a la papelera de reciclaje' });
  } catch (error) {
    console.error('Error PUT /api/productos/:id/papelera:', error);
    res.status(500).json({ error: 'Error al enviar el producto a la papelera' });
  }
});

// PUT /api/productos/:id/restaurar - Restaurar un producto de la papelera a la galería
// Permite actualizar el stock_actual en el mismo paso si se ingresó nuevo stock.
app.put('/api/productos/:id/restaurar', async (req, res) => {
  try {
    const { id } = req.params;
    const { stock_actual } = req.body;

    const [existente] = await pool.query('SELECT * FROM productos WHERE id = ?', [id]);
    if (existente.length === 0) {
      return res.status(404).json({ error: 'Producto no encontrado' });
    }

    if (stock_actual !== undefined && stock_actual !== null && stock_actual !== '') {
      await pool.query(
        'UPDATE productos SET en_papelera = 0, stock_actual = ? WHERE id = ?',
        [Number(stock_actual) || 0, id]
      );
    } else {
      await pool.query('UPDATE productos SET en_papelera = 0 WHERE id = ?', [id]);
    }

    const [actualizado] = await pool.query('SELECT * FROM productos WHERE id = ?', [id]);
    res.json({ mensaje: 'Producto restaurado a la galería', producto: actualizado[0] });
  } catch (error) {
    console.error('Error PUT /api/productos/:id/restaurar:', error);
    res.status(500).json({ error: 'Error al restaurar el producto' });
  }
});

// DELETE /api/productos/:id/definitivo - Eliminar definitivamente un producto
// y borrar su imagen asociada en public/uploads/ si corresponde.
app.delete('/api/productos/:id/definitivo', async (req, res) => {
  try {
    const { id } = req.params;

    const [existente] = await pool.query('SELECT imagen_url FROM productos WHERE id = ?', [id]);
    if (existente.length === 0) {
      return res.status(404).json({ error: 'Producto no encontrado' });
    }

    const producto = existente[0];
    const [result] = await pool.query('DELETE FROM productos WHERE id = ?', [id]);

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Producto no encontrado' });
    }

    // Borrar imagen asociada en public/uploads/ si corresponde
    if (producto.imagen_url) {
      try {
        const imagePath = path.join(__dirname, 'public', producto.imagen_url);
        if (fs.existsSync(imagePath)) {
          fs.unlinkSync(imagePath);
        }
      } catch (imgErr) {
        console.error('Error borrando imagen:', imgErr);
      }
    }

    res.json({ mensaje: 'Producto eliminado definitivamente' });
  } catch (error) {
    console.error('Error DELETE /api/productos/:id/definitivo:', error);
    if (error.code === 'ER_ROW_IS_REFERENCED_2') {
      return res.status(400).json({ error: 'No se puede eliminar el producto porque tiene ventas registradas.' });
    }
    res.status(500).json({ error: 'Error al eliminar el producto definitivamente' });
  }
});

// ==========================================
// ENDPOINTS DE VENTAS (Con transacciones SQL)
// ==========================================

// GET /api/ventas - Obtener listado de ventas
app.get('/api/ventas', async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        v.id,
        v.producto_id,
        p.nombre AS producto_nombre,
        p.variante AS producto_variante,
        p.imagen_url AS producto_imagen_url,
        v.cantidad,
        v.precio_unitario,
        v.costo_unitario_momento,
        ROUND(v.cantidad * v.precio_unitario, 2) AS total_venta,
        ROUND(v.cantidad * (v.precio_unitario - v.costo_unitario_momento), 2) AS ganancia_venta,
        v.metodo_pago,
        v.fecha,
        v.estado,
        v.creado_en
      FROM ventas v
      JOIN productos p ON v.producto_id = p.id
      ORDER BY v.fecha DESC, v.id DESC
    `);
    res.json(rows);
  } catch (error) {
    console.error('Error GET /api/ventas:', error);
    res.status(500).json({ error: 'Error al obtener las ventas' });
  }
});

// POST /api/ventas - Registrar una venta (Transacción: Valida y descuenta stock)
app.post('/api/ventas', async (req, res) => {
  const connection = await pool.getConnection();
  try {
    const { producto_id, cantidad, precio_unitario, metodo_pago, fecha } = req.body;

    if (!producto_id || !cantidad || cantidad <= 0 || precio_unitario === undefined) {
      return res.status(400).json({ error: 'Datos de venta inválidos (producto_id, cantidad y precio_unitario requeridos).' });
    }

    const metodosValidos = ['Efectivo', 'Transferencia', 'Tarjeta'];
    if (!metodosValidos.includes(metodo_pago)) {
      return res.status(400).json({ error: 'Método de pago inválido.' });
    }

    const fechaVenta = fecha || new Date().toISOString().split('T')[0];

    await connection.beginTransaction();

    // Lock producto para verificar stock y obtener costo actual
    const [prods] = await connection.query(
      'SELECT id, stock_actual, costo_compra, costo_extra FROM productos WHERE id = ? FOR UPDATE',
      [producto_id]
    );

    if (prods.length === 0) {
      await connection.rollback();
      return res.status(404).json({ error: 'El producto especificado no existe.' });
    }

    const producto = prods[0];

    if (producto.stock_actual < cantidad) {
      await connection.rollback();
      return res.status(400).json({
        error: `Stock insuficiente. Stock disponible: ${producto.stock_actual}, solicitado: ${cantidad}`
      });
    }

    const costoUnitarioMomento = Number(producto.costo_compra) + Number(producto.costo_extra);

    // Descontar stock
    await connection.query(
      'UPDATE productos SET stock_actual = stock_actual - ? WHERE id = ?',
      [cantidad, producto_id]
    );

    // Insertar venta
    const [result] = await connection.query(`
      INSERT INTO ventas (producto_id, cantidad, precio_unitario, costo_unitario_momento, metodo_pago, fecha, estado)
      VALUES (?, ?, ?, ?, ?, ?, 'activa')
    `, [producto_id, cantidad, precio_unitario, costoUnitarioMomento, metodo_pago, fechaVenta]);

    await connection.commit();

    const [ventaNueva] = await pool.query('SELECT * FROM ventas WHERE id = ?', [result.insertId]);
    res.status(201).json(ventaNueva[0]);
  } catch (error) {
    await connection.rollback();
    console.error('Error POST /api/ventas:', error);
    res.status(500).json({ error: 'Error al registrar la venta.' });
  } finally {
    connection.release();
  }
});

// PUT /api/ventas/:id - Modificar una venta (Transacción: Ajusta stock)
app.put('/api/ventas/:id', async (req, res) => {
  const connection = await pool.getConnection();
  try {
    const { id } = req.params;
    const { cantidad, precio_unitario, metodo_pago, fecha, estado } = req.body;

    await connection.beginTransaction();

    const [ventas] = await connection.query('SELECT * FROM ventas WHERE id = ? FOR UPDATE', [id]);
    if (ventas.length === 0) {
      await connection.rollback();
      return res.status(404).json({ error: 'Venta no encontrada' });
    }

    const ventaAnterior = ventas[0];
    const productoId = ventaAnterior.producto_id;

    const [prods] = await connection.query('SELECT stock_actual FROM productos WHERE id = ? FOR UPDATE', [productoId]);
    if (prods.length === 0) {
      await connection.rollback();
      return res.status(404).json({ error: 'Producto asociado a la venta no existe' });
    }

    const producto = prods[0];
    const nuevaCantidad = cantidad !== undefined ? Number(cantidad) : ventaAnterior.cantidad;
    const nuevoEstado = estado || ventaAnterior.estado;

    // Ajuste de stock según estado anterior y nuevo
    if (ventaAnterior.estado === 'activa' && nuevoEstado === 'activa') {
      const diffCantidad = nuevaCantidad - ventaAnterior.cantidad;
      if (diffCantidad > 0 && producto.stock_actual < diffCantidad) {
        await connection.rollback();
        return res.status(400).json({
          error: `Stock insuficiente para ampliar la venta. Stock actual: ${producto.stock_actual}, adicional requerido: ${diffCantidad}`
        });
      }
      await connection.query('UPDATE productos SET stock_actual = stock_actual - ? WHERE id = ?', [diffCantidad, productoId]);
    } else if (ventaAnterior.estado === 'activa' && nuevoEstado === 'anulada') {
      // Se anula: devolver stock
      await connection.query('UPDATE productos SET stock_actual = stock_actual + ? WHERE id = ?', [ventaAnterior.cantidad, productoId]);
    } else if (ventaAnterior.estado === 'anulada' && nuevoEstado === 'activa') {
      // Se reactiva: verificar y descontar stock
      if (producto.stock_actual < nuevaCantidad) {
        await connection.rollback();
        return res.status(400).json({
          error: `Stock insuficiente para reactivar la venta. Stock actual: ${producto.stock_actual}, requerido: ${nuevaCantidad}`
        });
      }
      await connection.query('UPDATE productos SET stock_actual = stock_actual - ? WHERE id = ?', [nuevaCantidad, productoId]);
    }

    await connection.query(`
      UPDATE ventas SET
        cantidad = ?,
        precio_unitario = COALESCE(?, precio_unitario),
        metodo_pago = COALESCE(?, metodo_pago),
        fecha = COALESCE(?, fecha),
        estado = ?
      WHERE id = ?
    `, [
      nuevaCantidad,
      precio_unitario,
      metodo_pago,
      fecha,
      nuevoEstado,
      id
    ]);

    await connection.commit();

    const [ventaActualizada] = await pool.query('SELECT * FROM ventas WHERE id = ?', [id]);
    res.json(ventaActualizada[0]);
  } catch (error) {
    await connection.rollback();
    console.error('Error PUT /api/ventas/:id:', error);
    res.status(500).json({ error: 'Error al actualizar la venta' });
  } finally {
    connection.release();
  }
});

// POST /api/ventas/:id/anular - Anular venta y devolver stock (Transacción SQL)
app.post('/api/ventas/:id/anular', async (req, res) => {
  const connection = await pool.getConnection();
  try {
    const { id } = req.params;

    await connection.beginTransaction();

    const [ventas] = await connection.query('SELECT * FROM ventas WHERE id = ? FOR UPDATE', [id]);
    if (ventas.length === 0) {
      await connection.rollback();
      return res.status(404).json({ error: 'Venta no encontrada' });
    }

    const venta = ventas[0];
    if (venta.estado === 'anulada') {
      await connection.rollback();
      return res.status(400).json({ error: 'La venta ya se encuentra anulada' });
    }

    // Devolver stock al producto
    await connection.query(
      'UPDATE productos SET stock_actual = stock_actual + ? WHERE id = ?',
      [venta.cantidad, venta.producto_id]
    );

    // Cambiar estado a anulada
    await connection.query(
      "UPDATE ventas SET estado = 'anulada' WHERE id = ?",
      [id]
    );

    await connection.commit();

    res.json({ mensaje: 'Venta anulada con éxito y stock devuelto al producto.' });
  } catch (error) {
    await connection.rollback();
    console.error('Error POST /api/ventas/:id/anular:', error);
    res.status(500).json({ error: 'Error al anular la venta' });
  } finally {
    connection.release();
  }
});

// ==========================================
// ENDPOINT DE ANÁLISIS Y MÉTRICAS
// ==========================================

// GET /api/analisis - Métricas generales del negocio
app.get('/api/analisis', async (req, res) => {
  try {
    // 1. Resumen general de ventas activas
    const [resumen] = await pool.query(`
      SELECT
        COALESCE(SUM(cantidad * precio_unitario), 0) AS recaudacion_bruta,
        COALESCE(SUM(cantidad * (precio_unitario - costo_unitario_momento)), 0) AS ganancia_neta,
        COALESCE(SUM(cantidad), 0) AS unidades_vendidas,
        COUNT(id) AS total_ventas_activas
      FROM ventas
      WHERE estado = 'activa'
    `);

    // 2. Desglose por método de pago (ventas activas)
    const [metodosPago] = await pool.query(`
      SELECT
        metodo_pago,
        COUNT(id) AS cantidad_operaciones,
        COALESCE(SUM(cantidad), 0) AS unidades,
        COALESCE(SUM(cantidad * precio_unitario), 0) AS recaudacion,
        COALESCE(SUM(cantidad * (precio_unitario - costo_unitario_momento)), 0) AS ganancia
      FROM ventas
      WHERE estado = 'activa'
      GROUP BY metodo_pago
    `);

    // 3. Top 5 productos más vendidos (ventas activas)
    const [topProductos] = await pool.query(`
      SELECT
        p.id,
        p.nombre,
        p.variante,
        SUM(v.cantidad) AS unidades_vendidas,
        ROUND(SUM(v.cantidad * v.precio_unitario), 2) AS total_recaudado,
        ROUND(SUM(v.cantidad * (v.precio_unitario - v.costo_unitario_momento)), 2) AS ganancia_total
      FROM ventas v
      JOIN productos p ON v.producto_id = p.id
      WHERE v.estado = 'activa'
      GROUP BY p.id, p.nombre, p.variante
      ORDER BY unidades_vendidas DESC
      LIMIT 5
    `);

    // 4. Alertas de stock bajo y agotado
    const [alertasStock] = await pool.query(`
      SELECT
        id,
        nombre,
        variante,
        stock_actual,
        stock_minimo,
        CASE
          WHEN stock_actual = 0 THEN 'AGOTADO'
          WHEN stock_actual <= stock_minimo THEN 'STOCK_BAJO'
          ELSE 'OK'
        END AS estado_stock
      FROM productos
      WHERE en_papelera = 0 AND stock_actual <= stock_minimo
      ORDER BY stock_actual ASC, nombre ASC
    `);

    res.json({
      resumen: {
        recaudacion_bruta: Number(resumen[0].recaudacion_bruta),
        ganancia_neta: Number(resumen[0].ganancia_neta),
        unidades_vendidas: Number(resumen[0].unidades_vendidas),
        total_ventas_activas: Number(resumen[0].total_ventas_activas)
      },
      desglose_metodos_pago: metodosPago.map(m => ({
        ...m,
        recaudacion: Number(m.recaudacion),
        ganancia: Number(m.ganancia)
      })),
      top_productos: topProductos,
      alertas_stock: alertasStock
    });
  } catch (error) {
    console.error('Error GET /api/analisis:', error);
    res.status(500).json({ error: 'Error al obtener el análisis de datos' });
  }
});

// ==========================================
// MIGRACIÓN SEGURA: agregar columna en_papelera si no existe
// ==========================================
async function runMigrations() {
  try {
    const [cols] = await pool.query("SHOW COLUMNS FROM productos WHERE Field = 'en_papelera'");
    if (cols.length === 0) {
      await pool.query("ALTER TABLE productos ADD COLUMN en_papelera INT NOT NULL DEFAULT 0 AFTER imagen_url");
      console.log('📦 Migración: columna en_papelera agregada a productos');
    }
  } catch (error) {
    console.error('❌ Error en migración de en_papelera:', error);
  }
}

runMigrations();

// Crear carpeta public si no existe e iniciar servidor
app.listen(PORT, async () => {
  console.log(`🚀 Servidor corriendo en http://localhost:${PORT}`);
});
