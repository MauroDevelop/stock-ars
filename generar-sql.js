const fs = require('fs');
const path = require('path');

// Archivos de entrada y salida
const INPUT_FILE = path.join(__dirname, 'compra.json');
const OUTPUT_FILE = path.join(__dirname, 'productos_iniciales.sql');

// Opción por flag de línea de comandos: --desglosar
const desglosarUnidades = process.argv.includes('--desglosar');

function escaparSQL(str) {
  if (str === null || str === undefined) return '';
  return String(str).replace(/'/g, "''");
}

function generarSQL() {
  if (!fs.existsSync(INPUT_FILE)) {
    console.error(`Error: No se encontró el archivo ${INPUT_FILE}`);
    process.exit(1);
  }

  const rawData = fs.readFileSync(INPUT_FILE, 'utf8');
  let data;
  try {
    data = JSON.parse(rawData);
  } catch (e) {
    console.error('Error al parsear compra.json:', e.message);
    process.exit(1);
  }

  const articulos = data.articulos || [];

  if (!Array.isArray(articulos) || articulos.length === 0) {
    console.warn('El archivo compra.json no contiene un array "articulos" válido o está vacío.');
    process.exit(0);
  }

  // Mapa para agrupar duplicados por nombre_producto + variante
  const mapaProductos = new Map();

  for (const art of articulos) {
    const nombre = (art.nombre_producto || '').trim();
    const variante = (art.variante || '').trim();
    const key = `${nombre}|||${variante}`;

    const piezasPaqueteRaw = art.piezas_por_paquete;
    const piezasPorPaquete = (piezasPaqueteRaw && Number(piezasPaqueteRaw) > 0) ? Number(piezasPaqueteRaw) : 1;
    const cantidadPaquetes = Number(art.cantidad) || 1;
    const montoTotal = Number(art.monto_con_descuento_ars) || 0;

    let stockCalculado = 0;
    let costoCalculado = 0;
    let piezasPaqueteFinal = 1;

    if (desglosarUnidades) {
      // Modo desglosado por unidad individual
      stockCalculado = cantidadPaquetes * piezasPorPaquete;
      costoCalculado = piezasPorPaquete > 0 ? (montoTotal / piezasPorPaquete) : montoTotal;
      piezasPaqueteFinal = 1;
    } else {
      // Modo por paquete / bulto original
      stockCalculado = cantidadPaquetes;
      costoCalculado = montoTotal; // costo por paquete pagado
      piezasPaqueteFinal = piezasPorPaquete;
    }

    if (mapaProductos.has(key)) {
      const exist = mapaProductos.get(key);
      // Sumar stock
      const nuevoStock = exist.stock_actual + stockCalculado;
      // Promedio ponderado del costo unitario si hubiera diferencias
      const costoTotalExistente = exist.stock_actual * exist.costo_compra;
      const costoTotalNuevo = stockCalculado * costoCalculado;
      const nuevoCostoUnitario = nuevoStock > 0 ? (costoTotalExistente + costoTotalNuevo) / nuevoStock : 0;

      exist.stock_actual = nuevoStock;
      exist.costo_compra = nuevoCostoUnitario;
    } else {
      mapaProductos.set(key, {
        nombre,
        variante,
        piezas_por_paquete: piezasPaqueteFinal,
        stock_actual: stockCalculado,
        costo_compra: costoCalculado
      });
    }
  }

  let sqlOutput = `-- Carga inicial de productos generada automáticamente desde compra.json\n`;
  sqlOutput += `-- Modo de desglose: ${desglosarUnidades ? 'UNIDADES INDIVIDUALES (--desglosar)' : 'PAQUETES / BULTOS (por defecto)'}\n`;
  sqlOutput += `-- Fecha de generación: ${new Date().toISOString()}\n\n`;
  sqlOutput += `USE gestion_reventa;\n\n`;
  sqlOutput += `INSERT INTO productos (nombre, variante, categoria, piezas_por_paquete, stock_actual, stock_minimo, costo_compra, costo_extra, porcentaje_recargo)\nVALUES\n`;

  const values = [];

  for (const prod of mapaProductos.values()) {
    const nombreEsc = escaparSQL(prod.nombre);
    const varianteEsc = escaparSQL(prod.variante);
    const piezas = prod.piezas_por_paquete;
    const stock = prod.stock_actual;
    const costo = prod.costo_compra.toFixed(2);

    values.push(`('${nombreEsc}', '${varianteEsc}', NULL, ${piezas}, ${stock}, 2, ${costo}, 0.00, 50.00)`);
  }

  sqlOutput += values.join(',\n') + ';\n';

  fs.writeFileSync(OUTPUT_FILE, sqlOutput, 'utf8');

  console.log(`✅ Archivo '${OUTPUT_FILE}' generado con éxito.`);
  console.log(`📦 Productos procesados (únicos): ${mapaProductos.size}`);
  console.log(`⚙️ Modo utilizado: ${desglosarUnidades ? 'Desglosado por Unidad (--desglosar)' : 'Por Paquete/Bulto'}`);
}

generarSQL();
