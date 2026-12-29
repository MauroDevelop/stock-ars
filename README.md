# Stock ARS

App sencilla para llevar el stock de reventa, calcular precios en ARS con redondeo a $500 / $1.000, registrar ventas y ver cuánto se gana.

Está hecha en Node.js + Express para el backend y HTML/CSS/JS para el frontend, con MariaDB como base de datos.

---

## Qué hace cada sección

**Productos** — Galería de productos con buscador, filtros por categoría y estado de stock (disponible, bajo stock, sin stock). Calcula automáticamente el costo real por unidad, el precio de venta sugerido y la ganancia neta. Hay un botón `+ Nuevo producto` que abre un formulario con cálculo bidireccional: si tocás el costo, el % de recargo o el precio de venta, se recalculan los demás solos. El redondeo está activo por defecto a múltiplos de $500.

Al hacer clic en cualquier producto de la galería se abre un **modal centrado de detalle**:
- **Encabezado:** Nombre del producto, variante y categoría con el badge de stock (`En stock`, `Stock bajo` o `Sin stock`).
- **Cuerpo en 2 columnas:** Columna izquierda con la imagen del producto y columna derecha con dos tarjetas de información:
  - *Inventario y costos:* Stock actual, piezas por paquete, costo de compra/u, costo extra/u y costo real/u destacado.
  - *Precio y ganancia:* Precio sugerido de venta destacado en tamaño hero, % de recargo y ganancia neta/u.
- **Footer sobrio:** Botón sutil ghost `Enviar a papelera` a la izquierda y botones `Editar producto` (secundario) y `Vender` (principal) a la derecha.

Cada producto puede tener una imagen: al crear o editar un producto podés subirla arrastrándola a la zona de drop o buscándola en tu equipo. Se valida que sea un archivo de imagen (PNG, JPG, WEBP, GIF, hasta 10 MB), si seleccionás otro tipo (por ejemplo un PDF) se muestra un aviso rojo dentro del mismo formulario y un toast de error. Las imágenes se suben a `/api/upload` y se guardan en `public/uploads/`, guardando la URL en la columna `imagen_url` de la tabla `productos`. En la galería y en el modal de detalle se muestra la imagen del producto (o un monograma si no tiene).

Para compras por paquete, el formulario incluye un campo `Costo del paquete ($ ARS)` que se sincroniza automáticamente con `Costo compra / unidad` según las piezas del paquete: al escribir el costo total del paquete se calcula el costo individual, y al escribir el costo por unidad se calcula el total del paquete. Los campos aceptan valores con decimales (`step="any"`) y al editar un producto sin subir una nueva imagen ni hacer clic en "Quitar imagen", la imagen existente se conserva intacta.

**Ventas** — Historial completo de ventas registradas presentado en una tabla detallada con fecha, miniatura/monograma del producto, cantidad, precio unitario, total cobrado, método de pago, estado (`Activa` / `ANULADA`) y acciones para editar o anular. Para registrar una nueva venta, se utiliza el botón "Vender" directamente desde el modal de detalle de cualquier producto en la galería, el cual despliega la vista interna de venta con selección de cantidad, fecha, precio unitario y método de pago (Efectivo, Transferencia, Tarjeta). Valida que haya stock suficiente y lo descuenta automáticamente de la base de datos (la anulación devuelve el stock). El modal incluye contención estricta de desborde horizontal para mantener la alineación fluida en cualquier resolución.

**Análisis** — Tablero con recaudación bruta, ganancia neta real, unidades vendidas, desglose por método de pago, top productos más vendidos y alertas de stock bajo o agotado.

**Notificaciones (toasts)** — Los mensajes de éxito/error se muestran en una esquina inferior derecha mediante `popover="manual"` (capa superior del navegador). Los toasts de error tienen fondo rojo de alto contraste, icono `⚠️`.

**Papelera de reciclaje** — Los productos que ya no se venden pueden enviarse a una papelera en lugar de borrarse directamente. Desde la galería de productos, el modal de detalle o el formulario de edición (botón `🗑️ Enviar a papelera`) se ocultan de la vista principal pero se conservan en la base de datos con la marca `en_papelera = 1`.

En la vista "Papelera de reciclaje" se listan con imagen, nombre, variante y stock. Desde cada tarjeta se puede:
- **Restaurar a la galería**, opcionalmente indicando un nuevo stock (vuelve a `en_papelera = 0` y reaparece en productos y en el análisis).
- **Eliminar definitivamente**, que borra el registro y su imagen asociada en `public/uploads/` (no se deshace).

El tablero de Análisis excluye automáticamente los productos en papelera (no aparecen en stock bajo/agotado ni en los top de ventas). Al iniciar el servidor, si la columna `en_papelera` no existe en la tabla `productos`, se agrega automáticamente con una migración segura (`ALTER TABLE ... ADD COLUMN`), por lo que no hace falta ejecutar SQL a mano en bases ya creadas.

---

## Cómo levantarlo desde cero

### 1. Clonar e instalar dependencias

```bash
git clone https://github.com/MauroDevelop/stock-ars.git
cd stock-ars
npm install
```

### 2. Armar el archivo de entorno

Copiá el ejemplo y completá con tus datos:

```bash
cp .env.example .env
```

Abrí `.env` y poné tu usuario y contraseña de MariaDB. Lo que importa es `DB_USER`, `DB_PASSWORD` y `DB_NAME`.

### 3. Crear la base de datos y el usuario

Entrá a MariaDB y creá la base y un usuario para esta app:

```sql
CREATE DATABASE gestion_reventa CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'reventa_user'@'localhost' IDENTIFIED BY 'tu_contraseña';
GRANT ALL PRIVILEGES ON gestion_reventa.* TO 'reventa_user'@'localhost';
FLUSH PRIVILEGES;
```

Ajustá `DB_USER` y `DB_PASSWORD` en tu `.env` si usaste otros nombres.

### 4. Cargar el esquema

```bash
mysql -u reventa_user -p gestion_reventa < schema.sql
```

Esto crea las tablas `productos` y `ventas`.

### 5. (Opcional) Cargar productos de prueba

Si tenés un `compra.json` con tus compras, podés convertirlo a SQL para importar masivamente:

```bash
node generar-sql.js
mysql -u reventa_user -p gestion_reventa < productos_iniciales.sql
```

También podés probar con los ejemplos incluidos:

```bash
mysql -u reventa_user -p gestion_reventa < productos_iniciales.example.sql
```

### 6. Correr la app

```bash
npm run dev
```

Abrí `http://localhost:3000` en el navegador.

---

## Stack y archivos del repositorio

- `server.js` — API REST y servidor Express
- `db.js` — Conexión a MariaDB
- `schema.sql` — Tablas de la base de datos
- `generar-sql.js` — Convierte `compra.json` en sentencias SQL de inserción
- `public/index.html` — Pantallas (Productos, Ventas, Análisis)
- `public/styles.css` — Estilos (diseño Minimal Stock UI)
- `public/app.js` — Lógica del frontend
- `.env.example` — Plantilla de variables de entorno
- `compra.example.json` / `productos_iniciales.example.sql` — Ejemplos de datos

No hace falta instalar nada más: no usa frameworks frontend ni librerías de gráficos.
