/**
 * ============================================================================
 * CAPA 3: ENCAPSULAMIENTO DE BASE DE DATOS Y CONCURRENCIA ACID (MOO)
 * ============================================================================
 * Implementa:
 * 1. [PILAR MOO: ENCAPSULAMIENTO] Ningún HTML consulta Firestore directamente.
 * 2. [CONCURRENCIA ACID: runTransaction] Control de stock seguro frente a compras concurrentes.
 * 3. [AUDITORÍA APPEND-ONLY] Historial de estados inmutable y bitácora de stock.
 * 4. [PATRÓN STATE] Integración estricta con puedeTransicionar().
 * 5. [PRECIOS CONGELADOS] Datos embebidos inmutables al momento del pedido.
 */

// ── 0. CATÁLOGO OFICIAL DE BEBIDAS DE PICANTERÍA LA BUENA SAZÓN ─────────────
const CATEGORIA_BEBIDAS_ID = "cat_bebidas_oficial";

const BEBIDAS_OFICIALES = [
  {
    id: "bebida_agua_grande",
    nombre: "Agua Grande",
    descripcion: "Botella de agua purificada sin gas tamaño grande, bien fría.",
    precio: 0.75,
    categoria_id: CATEGORIA_BEBIDAS_ID,
    categoria_nombre: "Bebidas",
    stock_actual: 50,
    tiempo_preparacion: 2,
    imagen_url: "img/bebidas/agua-grande.jpeg",
    activo: true
  },
  {
    id: "bebida_agua_pequena",
    nombre: "Agua Pequeña",
    descripcion: "Botella de agua purificada personal, fresca y ligera.",
    precio: 0.50,
    categoria_id: CATEGORIA_BEBIDAS_ID,
    categoria_nombre: "Bebidas",
    stock_actual: 60,
    tiempo_preparacion: 2,
    imagen_url: "img/bebidas/agua-pequena.jpeg",
    activo: true
  },
  {
    id: "bebida_coca_cola_1l",
    nombre: "Coca-Cola 1L",
    descripcion: "Gaseosa Coca-Cola sabor original de 1 litro, ideal para compartir en mesa.",
    precio: 1.00,
    categoria_id: CATEGORIA_BEBIDAS_ID,
    categoria_nombre: "Bebidas",
    stock_actual: 40,
    tiempo_preparacion: 2,
    imagen_url: "img/bebidas/coca-cola-1l.jpeg",
    activo: true
  },
  {
    id: "bebida_coca_cola_3l",
    nombre: "Coca-Cola 3L",
    descripcion: "Gaseosa Coca-Cola tamaño familiar de 3 litros bien helada.",
    precio: 3.50,
    categoria_id: CATEGORIA_BEBIDAS_ID,
    categoria_nombre: "Bebidas",
    stock_actual: 25,
    tiempo_preparacion: 2,
    imagen_url: "img/bebidas/coca-cola-3l.jpeg",
    activo: true
  },
  {
    id: "bebida_colas_1l",
    nombre: "Colas de 1L",
    descripcion: "Gaseosas de 1 litro en sabores variados (Pepsi, 7Up, Golden Naranja y Manzana).",
    precio: 0.75,
    categoria_id: CATEGORIA_BEBIDAS_ID,
    categoria_nombre: "Bebidas",
    stock_actual: 45,
    tiempo_preparacion: 2,
    imagen_url: "img/bebidas/colas-1l.jpeg",
    activo: true
  },
  {
    id: "bebida_colas_personales",
    nombre: "Colas Personales",
    descripcion: "Gaseosas personales bien heladas en botella de vidrio (Coca-Cola, Fanta, Sprite).",
    precio: 0.50,
    categoria_id: CATEGORIA_BEBIDAS_ID,
    categoria_nombre: "Bebidas",
    stock_actual: 60,
    tiempo_preparacion: 2,
    imagen_url: "img/bebidas/colas-personales.jpeg",
    activo: true
  },
  {
    id: "bebida_fuze_tea",
    nombre: "Fuze Tea",
    descripcion: "Té negro helado Fuze Tea sabor limón, refrescante.",
    precio: 0.75,
    categoria_id: CATEGORIA_BEBIDAS_ID,
    categoria_nombre: "Bebidas",
    stock_actual: 40,
    tiempo_preparacion: 2,
    imagen_url: "img/bebidas/fuze-tea.jpeg",
    activo: true
  },
  {
    id: "bebida_fuze_tea_personal",
    nombre: "Fuze Tea Personal",
    descripcion: "Té helado Fuze Tea en presentación personal.",
    precio: 0.50,
    categoria_id: CATEGORIA_BEBIDAS_ID,
    categoria_nombre: "Bebidas",
    stock_actual: 50,
    tiempo_preparacion: 2,
    imagen_url: "img/bebidas/fuze-tea-personal.jpeg",
    activo: true
  },
  {
    id: "bebida_guitig",
    nombre: "Güitig",
    descripcion: "Agua mineral con gas natural Güitig, perfecta para acompañar mariscos.",
    precio: 0.50,
    categoria_id: CATEGORIA_BEBIDAS_ID,
    categoria_nombre: "Bebidas",
    stock_actual: 50,
    tiempo_preparacion: 2,
    imagen_url: "img/bebidas/guitig.jpeg",
    activo: true
  },
  {
    id: "bebida_inka_cola",
    nombre: "Inca Kola",
    descripcion: "Gaseosa dorada Inca Kola de sabor dulce tradicional.",
    precio: 0.75,
    categoria_id: CATEGORIA_BEBIDAS_ID,
    categoria_nombre: "Bebidas",
    stock_actual: 40,
    tiempo_preparacion: 2,
    imagen_url: "img/bebidas/inka-cola.jpeg",
    activo: true
  },
  {
    id: "bebida_jugos_naturales",
    nombre: "Jugos Naturales",
    descripcion: "Jugo natural de fruta fresca del día preparado en el local.",
    precio: 0.50,
    categoria_id: CATEGORIA_BEBIDAS_ID,
    categoria_nombre: "Bebidas",
    stock_actual: 45,
    tiempo_preparacion: 4,
    imagen_url: "img/bebidas/jugos-naturales.jpeg",
    activo: true
  }
];

/**
 * Sincroniza automáticamente las 11 bebidas oficiales y su categoría en Firestore
 * cuando un administrador inicia sesión o abre cualquier vista.
 */
let _syncBebidasEjecutado = false;
async function sincronizarCatalogoOficialSiAdmin(forzar = false) {
  if (_syncBebidasEjecutado && !forzar) return;
  _syncBebidasEjecutado = true;

  try {
    // 1. Limpiar categoría antigua "Bebidas & Coctelería" y asegurar "Bebidas"
    const catSnap = await db.collection("categorias").get();
    for (const cDoc of catSnap.docs) {
      const cName = (cDoc.data().nombre || "").toLowerCase();
      if (cDoc.id !== CATEGORIA_BEBIDAS_ID && (cName.includes("bebida") || cName.includes("coctel") || cName.includes("cóctel"))) {
        await cDoc.ref.delete();
      }
    }

    const catRef = db.collection("categorias").doc(CATEGORIA_BEBIDAS_ID);
    await catRef.set({
      nombre: "Bebidas",
      icono: "bi-cup-straw",
      activo: true,
      created_at: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

    // 2. Limpiar cócteles anteriores y normalizar bebidas existentes
    const snap = await db.collection("productos").get();
    const existentesPorId = new Set();
    const existentesPorNombre = new Set();
    for (const d of snap.docs) {
      const data = d.data();
      const nombreLower = (data.nombre || "").trim().toLowerCase();
      const catLower = (data.categoria_nombre || "").toLowerCase();

      if (nombreLower.includes("cóctel") || nombreLower.includes("coctel")) {
        await d.ref.delete();
        continue;
      }

      if (catLower.includes("bebida") || catLower.includes("coctel") || catLower.includes("cóctel")) {
        if (data.categoria_id !== CATEGORIA_BEBIDAS_ID || data.categoria_nombre !== "Bebidas") {
          await d.ref.update({
            categoria_id: CATEGORIA_BEBIDAS_ID,
            categoria_nombre: "Bebidas"
          });
        }
      }

      existentesPorId.add(d.id);
      if (nombreLower) {
        existentesPorNombre.add(nombreLower);
      }
    }

    // 3. Crear cada bebida faltante con su ID determinístico
    for (const bebida of BEBIDAS_OFICIALES) {
      if (!existentesPorId.has(bebida.id) && !existentesPorNombre.has(bebida.nombre.trim().toLowerCase())) {
        await db.collection("productos").doc(bebida.id).set({
          nombre: bebida.nombre,
          descripcion: bebida.descripcion,
          precio: bebida.precio,
          categoria_id: bebida.categoria_id,
          categoria_nombre: bebida.categoria_nombre,
          stock_actual: bebida.stock_actual,
          tiempo_preparacion: bebida.tiempo_preparacion,
          imagen_url: bebida.imagen_url,
          activo: true,
          created_at: firebase.firestore.FieldValue.serverTimestamp()
        });
      }
    }
  } catch (err) {
    console.warn("No se pudo sincronizar automáticamente las bebidas:", err);
  }
}

// ── 1. GESTIÓN DE PRODUCTOS / PLATOS DEL MENÚ ───────────────────────────────

/**
 * [ENCAPSULAMIENTO] Obtiene la lista de platos y bebidas con filtros opcionales.
 */
async function listarProductos(categoriaId = null, soloDisponibles = true) {
  try {
    let ref = db.collection("productos");
    if (soloDisponibles) {
      ref = ref.where("activo", "==", true);
    }
    if (categoriaId) {
      ref = ref.where("categoria_id", "==", categoriaId);
    }
    const snapshot = await ref.get();
    const productos = [];
    const nombresExistentes = new Set();
    const idsExistentes = new Set();

    snapshot.forEach(doc => {
      const data = doc.data();
      const nombreLower = (data.nombre || "").trim().toLowerCase();
      if (nombreLower.includes("cóctel") || nombreLower.includes("coctel")) {
        return; // Ocultar cócteles eliminados
      }

      const catLower = (data.categoria_nombre || "").toLowerCase();
      const esCatBebida = data.categoria_id === CATEGORIA_BEBIDAS_ID || catLower.includes("bebida") || catLower.includes("coctel") || catLower.includes("cóctel");
      const itemNormalizado = {
        id: doc.id,
        ...data,
        ...(esCatBebida ? { categoria_id: CATEGORIA_BEBIDAS_ID, categoria_nombre: "Bebidas" } : {})
      };

      productos.push(itemNormalizado);
      idsExistentes.add(doc.id);
      if (nombreLower) nombresExistentes.add(nombreLower);
    });

    // Garantizar que las 11 bebidas oficiales siempre aparezcan disponibles
    // aunque aún no se hayan sincronizado en Firestore desde el panel admin
    BEBIDAS_OFICIALES.forEach(b => {
      const yaExiste = idsExistentes.has(b.id) || nombresExistentes.has(b.nombre.trim().toLowerCase());
      const coincideCat = !categoriaId || categoriaId === b.categoria_id;
      if (!yaExiste && coincideCat) {
        productos.push({ ...b });
      }
    });

    return productos;
  } catch (error) {
    console.error("Error al listar productos:", error);
    // Fallback resiliente si hay error de lectura
    if (!categoriaId || categoriaId === CATEGORIA_BEBIDAS_ID) {
      return BEBIDAS_OFICIALES.map(b => ({ ...b }));
    }
    return [];
  }
}

/**
 * Obtiene un producto por su identificador único.
 */
async function obtenerProducto(id) {
  try {
    const doc = await db.collection("productos").doc(id).get();
    if (doc.exists) return { id: doc.id, ...doc.data() };
    const localBebida = BEBIDAS_OFICIALES.find(b => b.id === id);
    return localBebida ? { ...localBebida } : null;
  } catch (error) {
    console.error("Error al obtener producto:", error);
    return null;
  }
}

/**
 * Crea un nuevo plato en el catálogo (Solo Administradores).
 */
async function crearProducto(datos) {
  try {
    const nuevo = {
      nombre: datos.nombre.trim(),
      descripcion: datos.descripcion ? datos.descripcion.trim() : "",
      precio: parseFloat(datos.precio) || 0,
      categoria_id: datos.categoria_id,
      categoria_nombre: datos.categoria_nombre || "General",
      stock_actual: parseInt(datos.stock_actual, 10) || 0,
      tiempo_preparacion: parseInt(datos.tiempo_preparacion, 10) || 15, // en minutos
      imagen_url: datos.imagen_url || null,
      activo: true,
      created_at: firebase.firestore.FieldValue.serverTimestamp()
    };
    const docRef = await db.collection("productos").add(nuevo);
    return { id: docRef.id, ...nuevo };
  } catch (error) {
    console.error("Error al crear producto:", error);
    throw error;
  }
}

/**
 * Actualiza los datos de un plato existente.
 */
async function actualizarProducto(id, datos) {
  try {
    datos.updated_at = firebase.firestore.FieldValue.serverTimestamp();
    const ref = db.collection("productos").doc(id);
    const snap = await ref.get();
    if (snap.exists) {
      await ref.update(datos);
    } else {
      const base = BEBIDAS_OFICIALES.find(b => b.id === id) || {};
      await ref.set({ ...base, ...datos, activo: true, created_at: firebase.firestore.FieldValue.serverTimestamp() });
    }
    return true;
  } catch (error) {
    console.error("Error al actualizar producto:", error);
    throw error;
  }
}

/**
 * Desactiva un plato (Soft Delete para mantener integridad referencial).
 */
async function eliminarProducto(id) {
  try {
    await db.collection("productos").doc(id).update({
      activo: false,
      deleted_at: firebase.firestore.FieldValue.serverTimestamp()
    });
    return true;
  } catch (error) {
    console.error("Error al desactivar producto:", error);
    throw error;
  }
}
// Eliminar producto definitivamente de Firestore
async function eliminarProductoDefinitivamente(id) {
  await db.collection("productos").doc(id).delete();
}

// ── 2. CONCURRENCIA ACID: CONTROL DE STOCK CON runTransaction ───────────────

/**
 * [CONCURRENCIA ATÓMICA]
 * Evita la sobreventa cuando múltiples comensales ordenan el último plato al mismo tiempo.
 * Garantiza lectura y escritura atómica en Firestore.
 */
async function descontarStock(productoId, cantidad, motivo = "Venta por Pedido", usuarioId = "") {
  const esBebidaOficial = BEBIDAS_OFICIALES.some(b => b.id === productoId);

  await db.runTransaction(async (transaction) => {
    const prodRef = db.collection("productos").doc(productoId);
    const prodDoc = await transaction.get(prodRef);

    if (!prodDoc.exists) {
      if (esBebidaOficial) {
        // Si es una bebida oficial aún no sembrada por un admin, no bloqueamos el pedido
        return;
      }
      throw new Error(`El producto con ID ${productoId} no existe.`);
    }

    const stockActual = prodDoc.data().stock_actual || 0;
    if (stockActual < cantidad) {
      throw new Error(`Stock insuficiente para "${prodDoc.data().nombre}". Disponibles: ${stockActual}, Solicitados: ${cantidad}`);
    }

    // Actualización atómica del stock dentro del candado de la transacción
    transaction.update(prodRef, { 
      stock_actual: stockActual - cantidad,
      updated_at: firebase.firestore.FieldValue.serverTimestamp()
    });
  });

  // [AUDITORÍA APPEND-ONLY]
  // Registra el movimiento en la bitácora inmutable
  await db.collection("movimientos_stock").add({
    producto_id: productoId,
    tipo: "salida",
    cantidad: cantidad,
    motivo: motivo,
    usuario_id: usuarioId,
    created_at: firebase.firestore.FieldValue.serverTimestamp()
  });
}

/**
 * [AUDITORÍA Y DEVOLUCIÓN] Restaura el stock en caso de cancelación de pedido.
 */
async function devolverStock(productoId, cantidad, motivo = "Cancelación de Pedido", usuarioId = "") {
  await db.runTransaction(async (transaction) => {
    const prodRef = db.collection("productos").doc(productoId);
    const prodDoc = await transaction.get(prodRef);
    if (prodDoc.exists) {
      const stockActual = prodDoc.data().stock_actual || 0;
      transaction.update(prodRef, {
        stock_actual: stockActual + cantidad,
        updated_at: firebase.firestore.FieldValue.serverTimestamp()
      });
    }
  });

  await db.collection("movimientos_stock").add({
    producto_id: productoId,
    tipo: "entrada",
    cantidad: cantidad,
    motivo: motivo,
    usuario_id: usuarioId,
    created_at: firebase.firestore.FieldValue.serverTimestamp()
  });
}

// ── 3. GESTIÓN Y CICLO DE VIDA DE PEDIDOS (COMANDAS) ─────────────────────────

/**
 * Crea un nuevo pedido en el restaurante.
 * [DECISIÓN DE DISEÑO: PRECIOS CONGELADOS & DETALLES EMBEBIDOS]
 */
async function crearPedido(datosPedido) {
  try {
    // 1. Descontar stock atómicamente para cada ítem
    for (const item of datosPedido.detalles) {
      await descontarStock(item.producto_id, item.cantidad, "Nuevo Pedido", datosPedido.cliente_id);
    }

    // 2. Estructura del documento de Pedido completo
    const enviarACocinaDirecto = Boolean(datosPedido.enviar_a_cocina);
    const ahoraIso = new Date().toISOString();
    const historialInicial = [
      {
        estado_nuevo: "pendiente",
        fecha: ahoraIso,
        nota: "Pedido emitido por trabajador",
        usuario_id: datosPedido.cliente_id
      }
    ];

    if (enviarACocinaDirecto) {
      historialInicial.push(
        {
          estado_nuevo: "confirmado",
          fecha: ahoraIso,
          nota: "Confirmado automáticamente al enviar a cocina",
          usuario_id: datosPedido.cliente_id
        },
        {
          estado_nuevo: "en_preparacion",
          fecha: ahoraIso,
          nota: "Enviado directo a cocina por trabajador",
          usuario_id: datosPedido.cliente_id
        }
      );
    }

    const pedidoCompleto = {
      cliente_id: datosPedido.cliente_id,
      cliente_nombre: datosPedido.cliente_nombre,
      cliente_email: datosPedido.cliente_email || "",
      cliente_telefono: datosPedido.cliente_telefono || "",
      tipo_servicio: datosPedido.tipo_servicio || "comedor", // "comedor" (mesa) | "retiro" (para llevar)
      mesa_o_direccion: datosPedido.mesa_o_direccion || "Mesa General",
      forma_pago: datosPedido.forma_pago, // "efectivo" | "transferencia" | "tarjeta"
      comprobante_url: datosPedido.comprobante_url || null,
      notas_especiales: datosPedido.notas_especiales || "",
      
      // Montos económicos
      subtotal: parseFloat(datosPedido.subtotal) || 0,
      iva_monto: parseFloat(datosPedido.iva_monto) || 0,
      recargo_empaque: parseFloat(datosPedido.recargo_empaque) || 0,
      total: parseFloat(datosPedido.total) || 0,

      // Datos de Facturación Electrónica asociada
      factura_datos: datosPedido.factura_datos || {
        tipo: "Consumidor Final",
        identificacion: "9999999999999",
        razon_social: "CONSUMIDOR FINAL"
      },

      // [PATRÓN STATE]: Estado inicial
      estado: enviarACocinaDirecto ? "en_preparacion" : "pendiente",
      mesero_id: null,
      tiempo_estimado: null,

      // [PRECIOS CONGELADOS]: Detalles embebidos en el documento
      detalles: datosPedido.detalles.map(item => ({
        producto_id: item.producto_id,
        nombre_producto: item.nombre_producto,
        cantidad: parseInt(item.cantidad, 10),
        precio_unitario: parseFloat(item.precio_unitario),
        subtotal: parseFloat((item.cantidad * item.precio_unitario).toFixed(2))
      })),

      // [AUDITORÍA APPEND-ONLY]: Historial inmutable
      historial: historialInicial,
      created_at: firebase.firestore.FieldValue.serverTimestamp()
    };

    const docRef = await db.collection("pedidos").add(pedidoCompleto);
    return { id: docRef.id, ...pedidoCompleto };
  } catch (error) {
    console.error("Error al crear el pedido:", error);
    throw error;
  }
}

/**
 * [PATRÓN STATE EN ACCIÓN]
 * Cambia el estado del pedido validando rigurosamente que la transición sea permitida.
 */
async function cambiarEstadoPedido(pedidoId, pedidoActual, nuevoEstado, usuarioId, nota = "") {
  // Validar con la máquina de estados definida en auth.js
  if (!puedeTransicionar(pedidoActual.estado, nuevoEstado)) {
    throw new Error(`Transición inválida: No se permite cambiar de "${pedidoActual.estado}" a "${nuevoEstado}".`);
  }

  // Si se cancela el pedido, se devuelve automáticamente el stock reservado
  if (nuevoEstado === "cancelado") {
    for (const item of (pedidoActual.detalles || [])) {
      await devolverStock(item.producto_id, item.cantidad, `Cancelación Pedido #${pedidoId.slice(0, 6)}`, usuarioId);
    }
  }

  // Entrada append-only para el historial
  const nuevaEntradaHistorial = {
    estado_nuevo: nuevoEstado,
    fecha: new Date().toISOString(),
    nota: nota || `Cambio de estado a ${nuevoEstado}`,
    usuario_id: usuarioId
  };

  await db.collection("pedidos").doc(pedidoId).update({
    estado: nuevoEstado,
    historial: firebase.firestore.FieldValue.arrayUnion(nuevaEntradaHistorial),
    updated_at: firebase.firestore.FieldValue.serverTimestamp()
  });

  return true;
}

/**
 * Envía un pedido directamente a cocina ("en_preparacion") respetando el Patrón State.
 */
async function enviarPedidoACocina(pedidoId, pedidoActual, usuarioId) {
  let estadoCursor = pedidoActual.estado;
  if (estadoCursor === "pendiente") {
    await cambiarEstadoPedido(pedidoId, { ...pedidoActual, estado: "pendiente" }, "confirmado", usuarioId, "Confirmado por trabajador");
    estadoCursor = "confirmado";
  }
  if (estadoCursor === "confirmado") {
    await cambiarEstadoPedido(pedidoId, { ...pedidoActual, estado: "confirmado" }, "en_preparacion", usuarioId, "Enviado a cocina por trabajador");
  }
  return true;
}

/**
 * Asigna un mesero a la comanda.
 */
async function asignarPersonalPedido(pedidoId, personalId, personalNombre) {
  try {
    await db.collection("pedidos").doc(pedidoId).update({
      mesero_id: personalId,
      mesero_nombre: personalNombre,
      updated_at: firebase.firestore.FieldValue.serverTimestamp()
    });
    return true;
  } catch (error) {
    console.error("Error al asignar personal:", error);
    throw error;
  }
}

/**
 * Notifica el tiempo estimado de preparación/servicio (5, 10, 15, 25 min).
 */
async function actualizarTiempoEstimado(pedidoId, minutos) {
  try {
    await db.collection("pedidos").doc(pedidoId).update({
      tiempo_estimado: parseInt(minutos, 10),
      updated_at: firebase.firestore.FieldValue.serverTimestamp()
    });
    return true;
  } catch (error) {
    console.error("Error al actualizar tiempo estimado:", error);
    throw error;
  }
}

/**
 * Obtiene los pedidos del cliente autenticado en tiempo real o histórico.
 */
async function listarPedidosUsuario(usuarioId) {
  try {
    const snap = await db.collection("pedidos")
      .where("cliente_id", "==", usuarioId)
      .get();
    const pedidos = [];
    snap.forEach(doc => pedidos.push({ id: doc.id, ...doc.data() }));
    // Ordenar descendente por fecha
    return pedidos.sort((a, b) => (b.created_at?.toMillis?.() || 0) - (a.created_at?.toMillis?.() || 0));
  } catch (error) {
    console.error("Error al listar pedidos del usuario:", error);
    return [];
  }
}

/**
 * Obtiene todos los pedidos para el Panel Admin o Cocina.
 */
async function listarTodosLosPedidos(filtroEstado = null) {
  try {
    let ref = db.collection("pedidos");
    if (filtroEstado && filtroEstado !== "todos") {
      ref = ref.where("estado", "==", filtroEstado);
    }
    const snap = await ref.get();
    const pedidos = [];
    snap.forEach(doc => pedidos.push({ id: doc.id, ...doc.data() }));
    return pedidos.sort((a, b) => (b.created_at?.toMillis?.() || 0) - (a.created_at?.toMillis?.() || 0));
  } catch (error) {
    console.error("Error al obtener todos los pedidos:", error);
    return [];
  }
}

/**
 * Obtiene un pedido específico por ID.
 */
async function obtenerPedido(pedidoId) {
  try {
    const doc = await db.collection("pedidos").doc(pedidoId).get();
    return doc.exists ? { id: doc.id, ...doc.data() } : null;
  } catch (error) {
    console.error("Error al obtener pedido:", error);
    return null;
  }
}

// ── 4. CATEGORÍAS DEL RESTAURANTE ───────────────────────────────────────────

async function listarCategorias() {
  try {
    const snap = await db.collection("categorias").where("activo", "==", true).get();
    const categorias = [];
    let tieneBebidas = false;
    snap.forEach(doc => {
      const d = doc.data();
      const nombreLower = (d.nombre || "").toLowerCase();
      const esBebida = doc.id === CATEGORIA_BEBIDAS_ID || nombreLower.includes("bebida") || nombreLower.includes("coctel") || nombreLower.includes("cóctel");

      if (esBebida) {
        if (!tieneBebidas) {
          categorias.push({
            id: CATEGORIA_BEBIDAS_ID,
            nombre: "Bebidas",
            icono: "bi-cup-straw",
            activo: true
          });
          tieneBebidas = true;
        }
      } else {
        categorias.push({ id: doc.id, ...d });
      }
    });

    if (!tieneBebidas) {
      categorias.push({
        id: CATEGORIA_BEBIDAS_ID,
        nombre: "Bebidas",
        icono: "bi-cup-straw",
        activo: true
      });
    }
    return categorias;
  } catch (error) {
    console.error("Error al listar categorías:", error);
    return [{ id: CATEGORIA_BEBIDAS_ID, nombre: "Bebidas", icono: "bi-cup-straw", activo: true }];
  }
}

async function crearCategoria(nombre, icono = "bi-tag") {
  try {
    const docRef = await db.collection("categorias").add({
      nombre: nombre.trim(),
      icono: icono,
      activo: true,
      created_at: firebase.firestore.FieldValue.serverTimestamp()
    });
    return { id: docRef.id, nombre, icono };
  } catch (error) {
    console.error("Error al crear categoría:", error);
    throw error;
  }
}
// Editar nombre/ícono de categoría y actualizar sus productos asociados en lote
async function editarCategoriaYProductos(catId, nuevoNombre, nuevoIcono, idsProductosSeleccionados) {
  const batch = db.batch();
  const catRef = db.collection("categorias").doc(catId);

  batch.update(catRef, {
    nombre: nuevoNombre,
    icono: nuevoIcono || "bi-tag"
  });

  const snapProductos = await db.collection("productos").get();
  snapProductos.forEach((doc) => {
    const prod = doc.data();
    const estaSeleccionado = idsProductosSeleccionados.includes(doc.id);

    if (estaSeleccionado) {
      batch.update(doc.ref, {
        categoria_id: catId,
        categoria_nombre: nuevoNombre
      });
    } else if (prod.categoria_id === catId) {
      batch.update(doc.ref, {
        categoria_id: "",
        categoria_nombre: "General"
      });
    }
  });

  await batch.commit();
}

async function eliminarCategoria(catId) {
  const batch = db.batch();
  batch.delete(db.collection("categorias").doc(catId));

  const snap = await db.collection("productos").where("categoria_id", "==", catId).get();
  snap.forEach((doc) => {
    batch.update(doc.ref, {
      categoria_id: "",
      categoria_nombre: "General"
    });
  });

  await batch.commit();
}

//5. SUBIDA DE ARCHIVOS (CLOUDINARY / FIREBASE STORAGE)

/**
 * Sube una imagen a la nube evitando colisiones de nombres con timestamp único.
 * Soporta Cloudinary de manera nativa para evitar requerir el plan Blaze de Firebase.
 * @param {File} archivo 
 * @param {string} carpeta 
 * @returns {Promise<string>} URL pública de la imagen
 */
async function subirImagen(archivo) {
  return new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onload = (evento) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const MAX_ANCHO = 600;
        let ancho = img.width;
        let alto = img.height;

        if (ancho > MAX_ANCHO) {
          alto = Math.round((alto * MAX_ANCHO) / ancho);
          ancho = MAX_ANCHO;
        }

        canvas.width = ancho;
        canvas.height = alto;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, ancho, alto);

        // Devuelve la imagen comprimida lista para guardar en Firestore
        const base64Comprimido = canvas.toDataURL("image/jpeg", 0.7);
        resolve(base64Comprimido);
      };
      img.onerror = () => reject(new Error("No se pudo procesar la imagen seleccionada."));
      img.src = evento.target.result;
    };
    lector.onerror = () => reject(new Error("Error al leer el archivo desde la computadora."));
    lector.readAsDataURL(archivo);
  });
}