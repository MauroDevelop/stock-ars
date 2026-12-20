// ==========================================
// ESTADO GLOBAL & UTILIDADES
// ==========================================

const storedRounding = localStorage.getItem('stock Ars_rounding');
const state = {
  productos: [],
  filteredProductos: [],
  papelera: [],
  ventas: [],
  analisis: null,
  roundingStep: storedRounding !== null ? Number(storedRounding) : 500,
  searchTerm: '',
  filterCategoria: '',
  filterStock: '',
  selectedMetodoPago: 'Efectivo'
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => document.querySelectorAll(selector);

// Formateo moneda ARS
const formatARS = (amount) => {
  const val = Number(amount) || 0;
  return `$ ${new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 }).format(val)}`;
};

// Aplicar redondeo global al múltiplo más cercano del paso seleccionado
const applyRounding = (rawPrice) => {
  const step = state.roundingStep;
  if (!step || step <= 0) return Math.round(Number(rawPrice) || 0);
  return Math.round((Number(rawPrice) || 0) / step) * step;
};

// Notificaciones Toast In-Page
const showToast = (message, type = 'success') => {
  const container = $('#toast-container');
  if (!container) return;

  if (container.showPopover) {
    try {
      if (container.matches(':popover-open')) {
        container.hidePopover();
      }
      container.showPopover();
    } catch (e) {
      try { container.showPopover(); } catch (err) {}
    }
  }

  const toast = document.createElement('div');
  toast.className = `toast-item ${type}`;
  const icon = type === 'error' ? '⚠️' : type === 'warning' ? '⚡' : '✓';
  toast.innerHTML = `<span class="toast-icon" aria-hidden="true">${icon}</span><span class="toast-text">${message}</span>`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(6px)';
    toast.style.transition = 'all 180ms ease-out';
    setTimeout(() => {
      toast.remove();
      if (container.showPopover && container.children.length === 0 && container.matches(':popover-open')) {
        try { container.hidePopover(); } catch (e) {}
      }
    }, 200);
  }, 4000);
};

// Referencias al modal de producto
const btnRedondearModal = $('#prod-redondear-modal');

// ==========================================
// DROP ZONE: IMAGEN DE PRODUCTO (drag & drop)
// ==========================================

const dropZone = $('#drop-zone');
const prodImagenFile = $('#prod-imagen-file');
const prodImagenUrlInput = $('#prod-imagen-url');
const dropZonePrompt = $('#drop-zone-prompt');
const dropZonePreview = $('#drop-zone-preview');
const dropZoneError = $('#drop-zone-error');
const previewImagenSrc = $('#preview-imagen-src');
const btnBrowseFile = $('#btn-browse-file');
const btnQuitarImagen = $('#btn-quitar-imagen');
const prodCostoPaquete = $('#prod-costo-paquete');
const prodPiezas = $('#prod-piezas');
const prodCostoCompra = $('#prod-costo-compra');

let imagenFileSeleccionada = null; // File listo para subir (nuevo o reemplazado)
let imagenUrlExistente = null;     // url ya guardada en BD (al editar)

// Muestra la vista previa de una imagen (File o URL)
const mostrarPreviewImagen = (fuente, esArchivo = false) => {
  if (esArchivo && fuente) {
    previewImagenSrc.src = URL.createObjectURL(fuente);
    imagenFileSeleccionada = fuente;
  } else if (fuente) {
    previewImagenSrc.src = fuente;
    imagenFileSeleccionada = null;
    imagenUrlExistente = fuente;
    prodImagenUrlInput.value = fuente;
  } else {
    limpiarPreviewImagen();
    return;
  }
  dropZonePrompt.classList.add('hidden');
  dropZonePreview.classList.remove('hidden');
};

const limpiarPreviewImagen = () => {
  previewImagenSrc.src = '';
  imagenFileSeleccionada = null;
  imagenUrlExistente = null;
  prodImagenUrlInput.value = '';
  prodImagenFile.value = '';
  dropZonePrompt.classList.remove('hidden');
  dropZonePreview.classList.add('hidden');
  ocultarErrorImagenModal();
};

const mostrarErrorImagenModal = (mensaje) => {
  if (!dropZoneError) return;
  dropZoneError.textContent = mensaje;
  dropZoneError.classList.remove('hidden');
};

const ocultarErrorImagenModal = () => {
  if (!dropZoneError) return;
  dropZoneError.classList.add('hidden');
};

// Selector de archivos desde el botón "buscar en tu equipo"
btnBrowseFile?.addEventListener('click', () => {
  prodImagenFile.value = '';
  prodImagenFile.click();
});

prodImagenFile?.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  if (!file.type.startsWith('image/')) {
    mostrarErrorImagenModal('Seleccioná un archivo de imagen válido (PNG, JPG, WEBP, GIF)');
    showToast('Seleccioná un archivo de imagen válido (PNG, JPG, WEBP, GIF)', 'error');
    return;
  }
  ocultarErrorImagenModal();
  mostrarPreviewImagen(file, true);
});

// Quitar imagen seleccionada / existente
btnQuitarImagen?.addEventListener('click', () => {
  limpiarPreviewImagen();
  showToast('Imagen removida del producto');
});

// Drag & drop sobre la zona
dropZone?.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('dragover');
});

dropZone?.addEventListener('dragleave', () => {
  dropZone.classList.remove('dragover');
});

dropZone?.addEventListener('drop', (e) => {
  e.preventDefault();
  dropZone.classList.remove('dragover');
  const file = e.dataTransfer.files[0];
  if (!file) return;
  if (!file.type.startsWith('image/')) {
    mostrarErrorImagenModal('Soltá un archivo de imagen válido (PNG, JPG, WEBP, GIF)');
    showToast('Soltá un archivo de imagen válido (PNG, JPG, WEBP, GIF)', 'error');
    return;
  }
  ocultarErrorImagenModal();
  mostrarPreviewImagen(file, true);
});

// ==========================================
// NAVEGACIÓN ENTRE PESTAÑAS
// ==========================================

const switchView = (viewName) => {
  $$('.nav-tab').forEach(tab => {
    tab.classList.toggle('active', tab.dataset.view === viewName);
  });
  $$('.view-section').forEach(sec => {
    sec.classList.toggle('active', sec.id === `view-${viewName}`);
  });

  if (viewName === 'ventas') {
    renderVentaProductSelect();
    loadVentas();
  } else if (viewName === 'analisis') {
    loadAnalisis();
  } else if (viewName === 'papelera') {
    loadPapelera();
  } else if (viewName === 'productos') {
    loadProductos();
  }
};

$$('.nav-tab').forEach(tab => {
  tab.addEventListener('click', () => switchView(tab.dataset.view));
});

// ==========================================
// API HELPERS
// ==========================================

const api = {
  // Productos
  async getProductos() {
    const res = await fetch('/api/productos');
    if (!res.ok) throw new Error('Error al obtener productos');
    return res.json();
  },
  async createProducto(data) {
    const res = await fetch('/api/productos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Error al crear producto');
    }
    return res.json();
  },
  async updateProducto(id, data) {
    const res = await fetch(`/api/productos/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Error al actualizar producto');
    }
    return res.json();
  },
  async uploadImage(file) {
    const formData = new FormData();
    formData.append('imagen', file);
    const res = await fetch('/api/upload', {
      method: 'POST',
      body: formData
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Error al subir la imagen');
    }
    return res.json();
  },

  // Ventas
  async getVentas() {
    const res = await fetch('/api/ventas');
    if (!res.ok) throw new Error('Error al obtener ventas');
    return res.json();
  },
  async createVenta(data) {
    const res = await fetch('/api/ventas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Error al registrar venta');
    }
    return res.json();
  },
  async updateVenta(id, data) {
    const res = await fetch(`/api/ventas/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Error al actualizar venta');
    }
    return res.json();
  },
  async anularVenta(id) {
    const res = await fetch(`/api/ventas/${id}/anular`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Error al anular venta');
    }
    return res.json();
  },

  // Análisis
  async getAnalisis() {
    const res = await fetch('/api/analisis');
    if (!res.ok) throw new Error('Error al obtener análisis');
    return res.json();
  },

  // Papelera de reciclaje
  async getPapelera() {
    const res = await fetch('/api/papelera');
    if (!res.ok) throw new Error('Error al obtener la papelera');
    return res.json();
  },
  async enviarAPapelera(id) {
    const res = await fetch(`/api/productos/${id}/papelera`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' }
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Error al enviar el producto a la papelera');
    }
    return res.json();
  },
  async restaurarProducto(id, stock_actual) {
    const res = await fetch(`/api/productos/${id}/restaurar`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stock_actual })
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Error al restaurar el producto');
    }
    return res.json();
  },
  async eliminarDefinitivo(id) {
    const res = await fetch(`/api/productos/${id}/definitivo`, {
      method: 'DELETE'
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Error al eliminar el producto');
    }
    return res.json();
  }
};

// ==========================================
// BARRA COLAPSABLE FILTROS & REDONDEO
// ==========================================

const btnFiltros = $('#toggle-filtros');
const panelFiltros = $('#panel-filtros');

function cerrarPanelFiltros() {
  if (btnFiltros.getAttribute('aria-expanded') === 'true') {
    btnFiltros.setAttribute('aria-expanded', 'false');
    panelFiltros.classList.add('hidden');
  }
}

btnFiltros?.addEventListener('click', (e) => {
  e.stopPropagation();
  const isExpanded = btnFiltros.getAttribute('aria-expanded') === 'true';
  if (isExpanded) {
    cerrarPanelFiltros();
  } else {
    btnFiltros.setAttribute('aria-expanded', 'true');
    panelFiltros.classList.remove('hidden');
  }
});

$('#btn-listo-filtros')?.addEventListener('click', (e) => {
  e.stopPropagation();
  cerrarPanelFiltros();
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    cerrarPanelFiltros();
  }
});

document.addEventListener('click', (e) => {
  if (!panelFiltros.classList.contains('hidden')) {
    const clickedInside = panelFiltros.contains(e.target) || btnFiltros.contains(e.target);
    if (!clickedInside) {
      cerrarPanelFiltros();
    }
  }
});

$$('#rounding-pills .pill-btn').forEach(btn => {
  if (Number(btn.dataset.round) === state.roundingStep) {
    btn.classList.add('active');
  } else {
    btn.classList.remove('active');
  }

  btn.addEventListener('click', () => {
    state.roundingStep = Number(btn.dataset.round);
    localStorage.setItem('stock Ars_rounding', String(state.roundingStep));
    $$('#rounding-pills .pill-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    renderGrid();
    showToast(`Redondeo actualizado: ${state.roundingStep === 0 ? 'Sin redondeo' : formatARS(state.roundingStep)}`);
  });
});

$('#search-productos')?.addEventListener('input', (e) => {
  state.searchTerm = e.target.value.trim().toLowerCase();
  renderGrid();
});

$('#filter-categoria')?.addEventListener('change', (e) => {
  state.filterCategoria = e.target.value;
  renderGrid();
});

$('#filter-stock')?.addEventListener('change', (e) => {
  state.filterStock = e.target.value;
  renderGrid();
});

// ==========================================
// VISTA 1: PRODUCTOS
// ==========================================

const filterAndSortProductos = () => {
  const term = state.searchTerm;
  const cat = state.filterCategoria;
  const stockFilter = state.filterStock;

  state.filteredProductos = state.productos.filter(p => {
    const matchesSearch =
      !term ||
      p.nombre.toLowerCase().includes(term) ||
      (p.variante && p.variante.toLowerCase().includes(term));

    const matchesCat = !cat || p.categoria === cat;

    let matchesStock = true;
    if (stockFilter === 'disponible') {
      matchesStock = p.stock_actual > 0;
    } else if (stockFilter === 'bajo') {
      matchesStock = p.stock_actual > 0 && p.stock_actual <= p.stock_minimo;
    } else if (stockFilter === 'agotado') {
      matchesStock = p.stock_actual === 0;
    }

    return matchesSearch && matchesCat && matchesStock;
  });
};

const updateCategoryOptions = () => {
  const select = $('#filter-categoria');
  if (!select) return;
  const cats = [...new Set(state.productos.map(p => p.categoria).filter(Boolean))].sort();
  const currentVal = select.value;
  select.innerHTML = `<option value="">Todas las categorías</option>` +
    cats.map(c => `<option value="${c}" ${c === currentVal ? 'selected' : ''}>${c}</option>`).join('');
};

const renderGrid = () => {
  filterAndSortProductos();
  const grid = $('#grid-productos');
  if (!grid) return;

  if (state.filteredProductos.length === 0) {
    grid.innerHTML = `<div style="grid-column: 1 / -1; text-align: center; padding: 40px; color: var(--text-muted);">No se encontraron productos con los filtros actuales.</div>`;
    return;
  }

  grid.innerHTML = state.filteredProductos.map(p => {
    const costoReal = Number(p.costo_compra) + Number(p.costo_extra);
    const rawSug = costoReal * (1 + Number(p.porcentaje_recargo) / 100);
    const precioFinal = applyRounding(rawSug);
    const monogram = (p.nombre || 'P').charAt(0).toUpperCase();

    let stockClass = '';
    let stockLabel = `${p.stock_actual} u`;
    if (p.stock_actual === 0) {
      stockClass = 'out';
      stockLabel = '0 u';
    } else if (p.stock_actual <= p.stock_minimo) {
      stockClass = 'low';
    }

    return `
      <article class="product-card" data-id="${p.id}">
        <div class="card-visual">
          ${p.imagen_url ? `<img class="card-img" src="${p.imagen_url}" alt="${p.nombre}">` : `<span class="card-monogram">${monogram}</span>`}
          <span class="stock-pill ${stockClass}">${stockLabel}</span>
        </div>
        <div class="card-info">
          <div class="card-nombre" title="${p.nombre}">${p.nombre}</div>
          <div class="card-variante">${p.variante || ''}</div>
          <div class="card-precio">${formatARS(precioFinal)}</div>
        </div>
      </article>
    `;
  }).join('');

  $$('.product-card').forEach(card => {
    card.addEventListener('click', () => {
      const id = Number(card.dataset.id);
      openDrawer(id);
    });
  });
};

const closeDrawer = () => {
  const drawer = $('#drawer-producto');
  drawer.classList.remove('open');
  drawer.setAttribute('aria-hidden', 'true');
};

$$('[data-close-drawer]').forEach(el => {
  el.addEventListener('click', closeDrawer);
});

const openDrawer = (id) => {
  const p = state.productos.find(prod => prod.id === id);
  if (!p) return;

  const costoReal = Number(p.costo_compra) + Number(p.costo_extra);
  const pct = Number(p.porcentaje_recargo);
  const rawSug = costoReal * (1 + pct / 100);
  const precioFinal = applyRounding(rawSug);
  const gananciaNeta = precioFinal - costoReal;

  const body = $('#drawer-body');
  body.innerHTML = `
    <div class="drawer-header-contenido">
      ${p.imagen_url ? `<img class="drawer-imagen" src="${p.imagen_url}" alt="${p.nombre}">` : `<span class="card-monogram" style="font-size: 3rem;">${(p.nombre || 'P').charAt(0).toUpperCase()}</span>`}
      <div>
        <h2 class="drawer-title">${p.nombre}</h2>
        <p class="drawer-subtitle">${p.variante || ''} ${p.categoria ? `· ${p.categoria}` : ''}</p>
      </div>
    </div>

    <div class="drawer-section-box">
      <div class="drawer-row">
        <span class="drawer-row-label">Stock actual</span>
        <span class="drawer-row-value">${p.stock_actual} u (mín. ${p.stock_minimo} u)</span>
      </div>
      <div class="drawer-row">
        <span class="drawer-row-label">Piezas por paquete</span>
        <span class="drawer-row-value">${p.piezas_por_paquete} pz</span>
      </div>
    </div>

    <div class="drawer-section-box">
      <div class="drawer-row">
        <span class="drawer-row-label">Costo compra / u</span>
        <span class="drawer-row-value">${formatARS(p.costo_compra)}</span>
      </div>
      <div class="drawer-row">
        <span class="drawer-row-label">+ Costo extra / u</span>
        <span class="drawer-row-value">${formatARS(p.costo_extra)}</span>
      </div>
      <div class="drawer-row" style="border-top: 1px solid rgba(56,102,65,0.12); padding-top: 8px;">
        <span class="drawer-row-label">= Costo real / u</span>
        <span class="drawer-row-value accent-text">${formatARS(costoReal)}</span>
      </div>
    </div>

    <div class="drawer-section-box">
      <div class="drawer-row">
        <span class="drawer-row-label">% Recargo configurado</span>
        <span class="drawer-row-value">${pct}%</span>
      </div>
      <div class="drawer-row">
        <span class="drawer-row-label">Precio sugerido (redondeo ${state.roundingStep ? formatARS(state.roundingStep) : 'off'})</span>
        <span class="drawer-row-value accent-text">${formatARS(precioFinal)}</span>
      </div>
      <div class="drawer-row">
        <span class="drawer-row-label">Ganancia neta / u</span>
        <span class="drawer-row-value profit-text">${formatARS(gananciaNeta)}</span>
      </div>
    </div>

    <div class="drawer-actions">
      <button class="btn-secondary" id="btn-drawer-editar">Editar producto</button>
      <button class="btn-papelera" id="btn-drawer-papelera">🗑️ Enviar a papelera</button>
      <button class="btn-primary" id="btn-drawer-vender">Vender</button>
    </div>
  `;

  $('#btn-drawer-editar').addEventListener('click', () => {
    closeDrawer();
    openProductoModal(p);
  });

  $('#btn-drawer-papelera').addEventListener('click', () => {
    closeDrawer();
    openPapeleraConfirm(p);
  });

  $('#btn-drawer-vender').addEventListener('click', () => {
    closeDrawer();
    switchView('ventas');
    setTimeout(() => {
      const sel = $('#venta-producto');
      if (sel) {
        sel.value = String(p.id);
        sel.dispatchEvent(new Event('change'));
      }
    }, 60);
  });

  const drawer = $('#drawer-producto');
  drawer.classList.add('open');
  drawer.setAttribute('aria-hidden', 'false');
};

// ==========================================
// MODAL CREAR / EDITAR PRODUCTO (<dialog>)
// ==========================================

const modal = $('#modal-producto');
const form = $('#form-producto');

let isManualPrecioEdit = false; // flag para evitar bucles entre inputs
let skipCostoPaqueteSync = false; // evita bucle costo-paquete <-> costo-unitario
let skipCostoUnitarioSync = false;

const calcularPrecioDesdeInputs = () => {
  const compra = Number($('#prod-costo-compra').value) || 0;
  const extra = Number($('#prod-costo-extra').value) || 0;
  const pct = Number($('#prod-porcentaje').value) || 0;

  const costoReal = compra + extra;
  const rawSug = costoReal * (1 + pct / 100);
  const precioFinal = btnRedondearModal.checked ? applyRounding(rawSug) : Math.round(rawSug);
  const ganancia = precioFinal - costoReal;

  $('#preview-costo-real').textContent = formatARS(costoReal);
  $('#preview-precio-sugerido').textContent = formatARS(precioFinal);
  $('#preview-ganancia').textContent = formatARS(ganancia);

  if (!isManualPrecioEdit) {
    $('#prod-precio-venta').value = precioFinal;
  }

  return { costoReal, precioFinal, ganancia };
};

// Usuario escribe en Costo del paquete: calcula costo/u = paquete / piezas
const actualizarDesdeCostoPaquete = () => {
  const piezas = Number($('#prod-piezas').value) || 1;
  const costoPaquete = Number($('#prod-costo-paquete').value) || 0;

  if (costoPaquete > 0 && !skipCostoUnitarioSync) {
    skipCostoPaqueteSync = true;
    $('#prod-costo-compra').value = (costoPaquete / piezas).toFixed(2);
    setTimeout(() => { skipCostoPaqueteSync = false; }, 0);
  }
  calcularPrecioDesdeInputs();
};

// Usuario escribe en Costo compra/u: calcula paquete = costo/u * piezas
const actualizarDesdeCostoUnitario = () => {
  const piezas = Number($('#prod-piezas').value) || 1;
  const compra = Number($('#prod-costo-compra').value) || 0;

  if (!skipCostoPaqueteSync) {
    skipCostoUnitarioSync = true;
    $('#prod-costo-paquete').value = (compra * piezas).toFixed(2);
    setTimeout(() => { skipCostoUnitarioSync = false; }, 0);
  }
  calcularPrecioDesdeInputs();
};

const recalcularPrecioDesdePorcentaje = () => {
  isManualPrecioEdit = false;
  calcularPrecioDesdeInputs();
};

const recalcularPorcentajeDesdePrecio = () => {
  const compra = Number($('#prod-costo-compra').value) || 0;
  const extra = Number($('#prod-costo-extra').value) || 0;
  const costoReal = compra + extra;
  const precioIngresado = Number($('#prod-precio-venta').value) || 0;

  $('#preview-costo-real').textContent = formatARS(costoReal);
  $('#preview-precio-sugerido').textContent = formatARS(precioIngresado);
  $('#preview-ganancia').textContent = formatARS(precioIngresado - costoReal);

  if (costoReal > 0 && precioIngresado > 0) {
    const nuevoPct = ((precioIngresado - costoReal) / costoReal) * 100;
    isManualPrecioEdit = true;
    $('#prod-porcentaje').value = nuevoPct.toFixed(2);
  }

  // Si el usuario escribe un precio manual, desmarcar redondeo automático para esta edición
  btnRedondearModal.checked = false;
};

// Escuchas de inputs forward
['#prod-costo-extra', '#prod-porcentaje'].forEach(sel => {
  $(sel)?.addEventListener('input', recalcularPrecioDesdePorcentaje);
});

// Costo del paquete -> costo/u
$('#prod-costo-paquete')?.addEventListener('input', actualizarDesdeCostoPaquete);

// Piezas por paquete -> si hay costo de paquete, recalcular costo/u; si no, recalcular paquete desde costo/u
$('#prod-piezas')?.addEventListener('input', () => {
  const costoPaquete = Number($('#prod-costo-paquete').value) || 0;
  const compra = Number($('#prod-costo-compra').value) || 0;
  if (costoPaquete > 0) {
    actualizarDesdeCostoPaquete();
  } else if (compra > 0) {
    actualizarDesdeCostoUnitario();
  }
});

// Costo compra/u -> paquete
$('#prod-costo-compra')?.addEventListener('input', actualizarDesdeCostoUnitario);

// Escucha reverse: usuario tipea precio manual
$('#prod-precio-venta')?.addEventListener('input', recalcularPorcentajeDesdePrecio);

// Escucha del toggle de redondeo
btnRedondearModal?.addEventListener('change', recalcularPrecioDesdePorcentaje);

const openProductoModal = (prod = null) => {
  form.reset();
  limpiarPreviewImagen(); // reset del drop zone
  if (prod) {
    $('#modal-producto-titulo').textContent = 'Editar producto';
    $('#prod-id').value = prod.id;
    $('#prod-nombre').value = prod.nombre || '';
    $('#prod-variante').value = prod.variante || '';
    $('#prod-categoria').value = prod.categoria || '';
    $('#prod-piezas').value = prod.piezas_por_paquete || 1;
    $('#prod-stock').value = prod.stock_actual ?? 0;
    $('#prod-stock-min').value = prod.stock_minimo ?? 2;
    $('#prod-porcentaje').value = prod.porcentaje_recargo ?? 50;
    $('#prod-costo-compra').value = prod.costo_compra ?? 0;
    $('#prod-costo-paquete').value = ((prod.costo_compra ?? 0) * (prod.piezas_por_paquete || 1)).toFixed(2);
    $('#prod-costo-extra').value = prod.costo_extra ?? 0;
    if (prod.imagen_url) {
      mostrarPreviewImagen(prod.imagen_url, false);
    }
  } else {
    $('#modal-producto-titulo').textContent = 'Nuevo producto';
    $('#prod-id').value = '';
    $('#prod-porcentaje').value = 50;
    $('#prod-costo-compra').value = 0;
    $('#prod-costo-paquete').value = 0;
    $('#prod-costo-extra').value = 0;
  }
  btnRedondearModal.checked = true;
  calcularPrecioDesdeInputs();
  modal.showModal();

  // Mostrar u ocultar el botón "Enviar a papelera" solo en modo edición
  const btnModalPapelera = $('#btn-modal-papelera');
  if (btnModalPapelera) {
    if (prod) {
      btnModalPapelera.classList.remove('hidden');
      btnModalPapelera.onclick = () => {
        modal.close();
        openPapeleraConfirm(prod);
      };
    } else {
      btnModalPapelera.classList.add('hidden');
    }
  }
};

$('#btn-nuevo-producto')?.addEventListener('click', () => openProductoModal(null));
$('#btn-cerrar-modal')?.addEventListener('click', () => modal.close());
$('#btn-cancelar-modal')?.addEventListener('click', () => modal.close());

form?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const idVal = $('#prod-id').value;
  const payload = {
    nombre: $('#prod-nombre').value.trim(),
    variante: $('#prod-variante').value.trim(),
    categoria: $('#prod-categoria').value.trim() || null,
    piezas_por_paquete: Number($('#prod-piezas').value) || 1,
    stock_actual: Number($('#prod-stock').value) || 0,
    stock_minimo: Number($('#prod-stock-min').value) || 2,
    porcentaje_recargo: Number($('#prod-porcentaje').value) || 50,
    costo_compra: Number($('#prod-costo-compra').value) || 0,
    costo_extra: Number($('#prod-costo-extra').value) || 0,
    imagen_url: $('#prod-imagen-url').value.trim() || null
  };

  // Si hay una imagen nueva seleccionada (drag & drop o buscador), subirla primero
  if (imagenFileSeleccionada) {
    try {
      const { url } = await api.uploadImage(imagenFileSeleccionada);
      payload.imagen_url = url;
    } catch (err) {
      mostrarErrorImagenModal(err.message);
      showToast(err.message, 'error');
      return;
    }
  }

  try {
    if (idVal) {
      await api.updateProducto(idVal, payload);
      showToast('Producto actualizado correctamente');
    } else {
      await api.createProducto(payload);
      showToast('Producto creado correctamente');
    }
    modal.close();
    await loadProductos();
    if (state.analisis) await loadAnalisis();
  } catch (err) {
    showToast(err.message, 'error');
  }
});

// ==========================================
// PAPELERA DE RECICLAJE
// ==========================================

const btnVerPapelera = $('#btn-ver-papelera');
const btnVolverPapelera = $('#btn-volver-galeria-papelera');

btnVerPapelera?.addEventListener('click', () => {
  switchView('papelera');
});

btnVolverPapelera?.addEventListener('click', () => {
  switchView('productos');
});

const loadPapelera = async () => {
  try {
    state.papelera = await api.getPapelera();
    renderPapelera();
  } catch (err) {
    showToast(err.message, 'error');
  }
};

const renderPapelera = () => {
  const grid = $('#grid-papelera');
  const empty = $('#papelera-vacia');
  if (!grid || !empty) return;

  // Actualizar badge del header
  const badge = $('#header-papelera-badge');
  if (badge) {
    badge.textContent = String(state.papelera.length);
    badge.classList.toggle('hidden', state.papelera.length === 0);
  }

  if (state.papelera.length === 0) {
    grid.innerHTML = '';
    empty.style.display = 'block';
    return;
  }

  empty.style.display = 'none';
  grid.innerHTML = state.papelera.map(p => {
    const costoReal = Number(p.costo_compra) + Number(p.costo_extra);
    const monogram = (p.nombre || 'P').charAt(0).toUpperCase();

    return `
      <article class="papelera-card" data-id="${p.id}">
        <div class="papelera-visual">
          ${p.imagen_url ? `<img class="card-img" src="${p.imagen_url}" alt="${p.nombre}">` : `<span class="papelera-monogram">${monogram}</span>`}
        </div>
        <div class="papelera-info">
          <div class="papelera-nombre" title="${p.nombre}">${p.nombre}</div>
          <div class="papelera-variante">${p.variante || ''}</div>
          <div class="papelera-stock">Stock: ${p.stock_actual} u</div>
        </div>
        <div class="papelera-actions">
          <button class="btn-restaurar" data-action="restaurar-papelera" data-id="${p.id}">Agregar stock y restaurar</button>
          <button class="btn-eliminar-definitivo" data-action="eliminar-definitivo" data-id="${p.id}">Eliminar definitivamente</button>
        </div>
      </article>
    `;
  }).join('');

  $$('[data-action="restaurar-papelera"]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = Number(btn.dataset.id);
      openRestaurarPapeleraModal(id);
    });
  });

  $$('[data-action="eliminar-definitivo"]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = Number(btn.dataset.id);
      const p = state.papelera.find(prod => prod.id === id);
      if (p) openEliminarDefinitivoConfirm(p);
    });
  });
};

// Confirmar enviar a papelera
const modalPapelera = $('#modal-papelera');
let papeleraConfirmId = null;

$('#btn-cerrar-papelera')?.addEventListener('click', () => modalPapelera.close());
$('#btn-cancelar-papelera')?.addEventListener('click', () => modalPapelera.close());

const openPapeleraConfirm = (p) => {
  papeleraConfirmId = p.id;
  $('#papelera-copy').textContent = `¿Enviar "${p.nombre}" (${p.variante || ''}) a la papelera de reciclaje? Se ocultará de la galería principal pero se podrá restaurar más tarde.`;
  modalPapelera.showModal();
};

$('#btn-confirmar-papelera')?.addEventListener('click', async () => {
  const id = papeleraConfirmId;
  if (!id) return;
  try {
    await api.enviarAPapelera(id);
    showToast('Producto enviado a la papelera de reciclaje');
    modalPapelera.close();
    papeleraConfirmId = null;
    await loadProductos();
    if (state.analisis) await loadAnalisis();
  } catch (err) {
    showToast(err.message, 'error');
  }
});

// Restaurar de papelera (con nuevo stock opcional)
const modalRestaurar = $('#modal-restaurar-papelera');
let restaurarId = null;

$('#btn-cerrar-restaurar-papelera')?.addEventListener('click', () => modalRestaurar.close());
$('#btn-cancelar-restaurar-papelera')?.addEventListener('click', () => modalRestaurar.close());

const openRestaurarPapeleraModal = (id) => {
  const p = state.papelera.find(prod => prod.id === id);
  if (!p) return;
  restaurarId = id;
  $('#restaurar-id').value = String(id);
  $('#restaurar-nombre').textContent = `Restaurar "${p.nombre}" (${p.variante || ''})`;
  $('#restaurar-stock').value = String(p.stock_actual);
  modalRestaurar.showModal();
};

$('#form-restaurar-papelera')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = restaurarId;
  if (!id) return;
  const stockVal = $('#restaurar-stock').value.trim();
  const stock_actual = stockVal === '' ? undefined : Number(stockVal);
  try {
    await api.restaurarProducto(id, stock_actual);
    showToast('Producto restaurado a la galería');
    modalRestaurar.close();
    restaurarId = null;
    $('#restaurar-stock').value = '0';
    await loadPapelera();
    await loadProductos();
    if (state.analisis) await loadAnalisis();
  } catch (err) {
    showToast(err.message, 'error');
  }
});

// Confirmar eliminación definitiva
const modalEliminarDef = $('#modal-eliminar-definitivo');
let eliminarDefId = null;

$('#btn-cerrar-eliminar-definitivo')?.addEventListener('click', () => modalEliminarDef.close());
$('#btn-cancelar-eliminar-definitivo')?.addEventListener('click', () => modalEliminarDef.close());

const openEliminarDefinitivoConfirm = (p) => {
  eliminarDefId = p.id;
  $('#eliminar-definitivo-copy').textContent = `¿Estás seguro de que querés eliminar definitivamente "${p.nombre}" (${p.variante || ''})? Esta acción no se puede deshacer y se borrará su imagen asociada.`;
  modalEliminarDef.showModal();
};

$('#btn-confirmar-eliminar-definitivo')?.addEventListener('click', async () => {
  const id = eliminarDefId;
  if (!id) return;
  try {
    await api.eliminarDefinitivo(id);
    showToast('Producto eliminado definitivamente');
    modalEliminarDef.close();
    eliminarDefId = null;
    await loadPapelera();
    if (state.analisis) await loadAnalisis();
  } catch (err) {
    showToast(err.message, 'error');
  }
});

// ==========================================
// VISTA 2: VENTAS
// ==========================================

const todayISO = () => new Date().toISOString().split('T')[0];

const renderVentaProductSelect = () => {
  const sel = $('#venta-producto');
  if (!sel) return;
  const prev = sel.value;
  sel.innerHTML = `<option value="">Seleccioná un producto...</option>` +
    state.productos.map(p =>
      `<option value="${p.id}" ${p.stock_actual <= 0 ? 'disabled' : ''}>
        ${p.nombre} (${p.variante || ''}) — Stock: ${p.stock_actual} u
      </option>`
    ).join('');
  if (prev) sel.value = prev;
};

$('#venta-producto')?.addEventListener('change', (e) => {
  const id = Number(e.target.value);
  const p = state.productos.find(prod => prod.id === id);
  if (p) {
    const costoReal = Number(p.costo_compra) + Number(p.costo_extra);
    const rawSug = costoReal * (1 + Number(p.porcentaje_recargo) / 100);
    const precioFinal = applyRounding(rawSug);
    $('#venta-precio').value = precioFinal;
  }
});

$$('#venta-pagos .pill-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    $$('#venta-pagos .pill-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    state.selectedMetodoPago = btn.dataset.method;
  });
});

$('#form-venta')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    producto_id: Number($('#venta-producto').value),
    cantidad: Number($('#venta-cantidad').value),
    precio_unitario: Number($('#venta-precio').value),
    metodo_pago: state.selectedMetodoPago,
    fecha: $('#venta-fecha').value
  };

  if (!payload.producto_id || payload.cantidad <= 0 || !payload.precio_unitario) {
    showToast('Completá todos los campos obligatorios', 'error');
    return;
  }

  try {
    await api.createVenta(payload);
    showToast('Venta registrada con éxito');
    $('#venta-cantidad').value = '1';
    await loadProductos();
    await loadVentas();
    renderVentaProductSelect();
  } catch (err) {
    showToast(err.message, 'error');
  }
});

const renderVentasList = () => {
  const container = $('#ventas-list');
  if (!container) return;

  if (state.ventas.length === 0) {
    container.innerHTML = `<div style="text-align: center; padding: 32px; color: var(--text-muted);">Aún no hay ventas registradas.</div>`;
    return;
  }

  container.innerHTML = state.ventas.map(v => {
    const isAnulada = v.estado === 'anulada';
    return `
      <div class="venta-item ${isAnulada ? 'anulada' : ''}" data-id="${v.id}">
        <div class="venta-main-info">
          <span class="venta-producto-nombre">${v.producto_nombre}</span>
          <span class="venta-meta-row">
            <span>${v.producto_variante || ''}</span>
            <span>· ${v.fecha}</span>
            <span>· ${v.metodo_pago}</span>
            ${isAnulada ? '<span class="stock-pill out" style="position:static; display:inline-block;">ANULADA</span>' : ''}
          </span>
          <div class="venta-numbers">
            <span>${v.cantidad} u × ${formatARS(v.precio_unitario)}</span>
            <strong>Total: ${formatARS(v.total_venta)}</strong>
          </div>
        </div>
        <div class="venta-actions">
          <button class="btn-secondary btn-mini" data-action="editar-venta" data-id="${v.id}" ${isAnulada ? 'disabled' : ''}>Editar</button>
          <button class="btn-secondary btn-mini" data-action="anular-venta" data-id="${v.id}" ${isAnulada ? 'disabled' : ''}>Anular</button>
        </div>
      </div>
    `;
  }).join('');

  $$('[data-action="editar-venta"]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = Number(btn.dataset.id);
      openEditarVentaModal(id);
    });
  });

  $$('[data-action="anular-venta"]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = Number(btn.dataset.id);
      openAnularVentaModal(id);
    });
  });
};

// Modal Editar Venta
const modalEditarVenta = $('#modal-editar-venta');
$('#btn-cerrar-editar-venta')?.addEventListener('click', () => modalEditarVenta.close());
$('#btn-cancelar-editar-venta')?.addEventListener('click', () => modalEditarVenta.close());

const openEditarVentaModal = (id) => {
  const v = state.ventas.find(venta => venta.id === id);
  if (!v) return;
  $('#edit-venta-id').value = v.id;
  $('#edit-venta-cantidad').value = v.cantidad;
  $('#edit-venta-precio').value = v.precio_unitario;
  $('#edit-venta-fecha').value = v.fecha;
  $('#edit-venta-metodo').value = v.metodo_pago;
  modalEditarVenta.showModal();
};

$('#form-editar-venta')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = $('#edit-venta-id').value;
  const payload = {
    cantidad: Number($('#edit-venta-cantidad').value),
    precio_unitario: Number($('#edit-venta-precio').value),
    fecha: $('#edit-venta-fecha').value,
    metodo_pago: $('#edit-venta-metodo').value
  };

  try {
    await api.updateVenta(id, payload);
    showToast('Venta actualizada correctamente');
    modalEditarVenta.close();
    await loadProductos();
    await loadVentas();
  } catch (err) {
    showToast(err.message, 'error');
  }
});

// Modal Anular Venta
const modalAnularVenta = $('#modal-anular-venta');
$('#btn-cerrar-anular-venta')?.addEventListener('click', () => modalAnularVenta.close());
$('#btn-cancelar-anular-venta')?.addEventListener('click', () => modalAnularVenta.close());

const openAnularVentaModal = (id) => {
  $('#modal-anular-venta').dataset.id = String(id);
  modalAnularVenta.showModal();
};

$('#btn-confirmar-anular-venta')?.addEventListener('click', async () => {
  const id = $('#modal-anular-venta').dataset.id;
  try {
    await api.anularVenta(id);
    showToast('Venta anulada y stock devuelto');
    modalAnularVenta.close();
    await loadProductos();
    await loadVentas();
  } catch (err) {
    showToast(err.message, 'error');
  }
});

// ==========================================
// VISTA 3: ANÁLISIS
// ==========================================

const renderAnalisis = (data) => {
  if (!data) return;
  const r = data.resumen;

  $('#kpi-recaudacion').textContent = formatARS(r.recaudacion_bruta);
  $('#kpi-ganancia').textContent = formatARS(r.ganancia_neta);
  $('#kpi-unidades').textContent = `${r.unidades_vendidas} u`;
  $('#kpi-alertas').textContent = String(data.alertas_stock.length);

  // Barras Métodos de Pago
  const maxMetodo = Math.max(...data.desglose_metodos_pago.map(m => Number(m.recaudacion)), 1);
  $('#metodos-pago-bars').innerHTML = data.desglose_metodos_pago.length
    ? data.desglose_metodos_pago.map(m => {
        const pctWidth = Math.round((Number(m.recaudacion) / maxMetodo) * 100);
        return `
          <div class="progress-bar-item">
            <div class="progress-bar-header">
              <span class="progress-bar-label">${m.metodo_pago}</span>
              <span class="progress-bar-value">${formatARS(m.recaudacion)} (${m.cantidad_operaciones} op.)</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width: ${pctWidth}%"></div>
            </div>
          </div>
        `;
      }).join('')
    : `<div style="color: var(--text-muted); font-size: 0.88rem;">Sin ventas registradas.</div>`;

  // Barras Top Productos
  const maxTop = Math.max(...data.top_productos.map(p => Number(p.unidades_vendidas)), 1);
  $('#top-productos-bars').innerHTML = data.top_productos.length
    ? data.top_productos.map(p => {
        const pctWidth = Math.round((Number(p.unidades_vendidas) / maxTop) * 100);
        return `
          <div class="progress-bar-item">
            <div class="progress-bar-header">
              <span class="progress-bar-label" title="${p.nombre}">${p.nombre}</span>
              <span class="progress-bar-value">${p.unidades_vendidas} u · ${formatARS(p.total_recaudado)}</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill earth" style="width: ${pctWidth}%"></div>
            </div>
          </div>
        `;
      }).join('')
    : `<div style="color: var(--text-muted); font-size: 0.88rem;">Sin ventas registradas.</div>`;

  // Alertas de stock
  const alertas = data.alertas_stock;
  $('#alertas-stock-list').innerHTML = alertas.length
    ? alertas.map(a => `
        <div class="alerta-item">
          <div class="alerta-info">
            <span class="alerta-nombre">${a.nombre}</span>
            <span class="alerta-stock-num">${a.stock_actual} u disp. (mín. ${a.stock_minimo} u) · ${a.estado_stock === 'AGOTADO' ? 'AGOTADO' : 'STOCK BAJO'}</span>
          </div>
          <button class="btn-secondary btn-mini" data-reponer-id="${a.id}">Reponer</button>
        </div>
      `).join('')
    : `<div style="color: var(--color-3); padding: 10px 0; font-weight: 500;">Todo el stock está por encima del mínimo.</div>`;

  $$('[data-reponer-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = Number(btn.dataset.reponerId);
      const p = state.productos.find(prod => prod.id === id);
      if (p) openProductoModal(p);
    });
  });
};

// ==========================================
// CARGA DE DATOS
// ==========================================

const loadProductos = async () => {
  try {
    const data = await api.getProductos();
    state.productos = data;
    updateCategoryOptions();
    renderGrid();
    renderVentaProductSelect();

    const hasAlerts = data.some(p => p.stock_actual <= p.stock_minimo);
    $('#header-alert-dot')?.classList.toggle('hidden', !hasAlerts);

    // Actualizar badge del contador de papelera si se está en la vista de productos
    const badge = $('#header-papelera-badge');
    if (badge) {
      // Se refresca al entrar a la vista de papelera; aquí solo se asegura que no quede desincronizado
      const papeleraCount = state.papelera.length;
      badge.textContent = String(papeleraCount);
      badge.classList.toggle('hidden', papeleraCount === 0);
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
};

const loadVentas = async () => {
  try {
    state.ventas = await api.getVentas();
    renderVentasList();
  } catch (err) {
    showToast(err.message, 'error');
  }
};

const loadAnalisis = async () => {
  try {
    state.analisis = await api.getAnalisis();
    renderAnalisis(state.analisis);

    const hasAlerts = state.analisis.alertas_stock.length > 0;
    $('#header-alert-dot')?.classList.toggle('hidden', !hasAlerts);
  } catch (err) {
    showToast(err.message, 'error');
  }
};

document.addEventListener('DOMContentLoaded', () => {
  const fechaInput = $('#venta-fecha');
  if (fechaInput) fechaInput.value = todayISO();
  loadProductos();
});