/**
 * ============================================================================
 * CAPA 2: AUTENTICACIÓN, CONTROL DE ROLES Y PATRONES DE DISEÑO (MOO)
 * ============================================================================
 * Implementa:
 * 1. [PILAR MOO: POLIMORFISMO] en la función protegerPagina()
 * 2. [PATRÓN DE DISEÑO: STATE] en la máquina de estados de pedidos
 * 3. [PILAR MOO: HERENCIA DE ROLES] (trabajador, administrador, mesero)
 * 4. [SEGURIDAD] Atajo invisible Ctrl+Shift+A para el panel de administración
 */

// ── 0. RESOLUCIÓN INTELIGENTE DE RUTAS (Soporta Live Server y Firebase Hosting) ─
/**
 * Resuelve rutas de forma inteligente para que funcione tanto en Firebase Hosting
 * (/catalogo.html) como en Live Server de VS Code (/public/catalogo.html).
 */
function resolverRuta(ruta) {
  const clean = ruta.replace(/^\//, "");
  const path = window.location.pathname;

  // Si se está ejecutando desde Live Server con /public/ en la URL
  if (path.includes("/public/")) {
    const base = path.substring(0, path.indexOf("/public/") + 8);
    return window.location.origin + base + clean;
  }

  // Si estamos en entorno de hosting donde la raíz es /public
  return "/" + clean;
}

function navegarA(ruta) {
  window.location.href = resolverRuta(ruta);
}

// ── 1. PATRÓN STATE: MÁQUINA DE ESTADOS FINITOS DE UN PEDIDO ───────────────
/**
 * [PATRÓN STATE]
 * Evita condicionales desordenados dispersos en el código. Define estrictamente
 * qué transiciones de estado son válidas en el ciclo de vida de una comanda
 * (consumo en mesa o para llevar en el local).
 */
const TRANSICIONES_VALIDAS = {
  pendiente: ["confirmado", "cancelado"],
  confirmado: ["en_preparacion", "cancelado"],
  en_preparacion: ["listo_para_servir", "cancelado"],
  listo_para_servir: ["entregado"],
  entregado: [], // Estado terminal (inmutable)
  cancelado: []  // Estado terminal (inmutable)
};

/**
 * Valida si un cambio de estado está permitido por las reglas del negocio.
 * @param {string} estadoActual 
 * @param {string} nuevoEstado 
 * @returns {boolean}
 */
function puedeTransicionar(estadoActual, nuevoEstado) {
  const permitidos = TRANSICIONES_VALIDAS[estadoActual] || [];
  return permitidos.includes(nuevoEstado);
}

// ── 2. POLIMORFISMO: PROTECCIÓN Y DISPATCH DE PÁGINAS ───────────────────────
/**
 * [PILAR MOO: POLIMORFISMO]
 * La misma función protegerPagina() produce comportamientos distintos según el rol
 * del usuario y ejecuta polimórficamente la función iniciarPagina() de cada vista.
 * @param {Array<string>} rolesPermitidos - Lista de roles con permiso (ej. ['administrador'])
 */
function protegerPagina(rolesPermitidos = []) {
  auth.onAuthStateChanged(async (user) => {
    // Si la ruta requiere roles y no hay usuario autenticado -> Redirige al login
    if (!user) {
      if (rolesPermitidos.length > 0) {
        navegarA("login.html");
        return;
      }
      // Si la página es pública y tiene iniciarPagina()
      if (typeof iniciarPagina === "function") {
        iniciarPagina(null);
      }
      return;
    }

    try {
      // Obtener datos del perfil y rol desde Firestore
      const userDoc = await db.collection("usuarios").doc(user.uid).get();
      const datosUsuario = userDoc.exists ? userDoc.data() : { rol: "trabajador" };

      // Migrar cuentas heredadas de "cliente" a "trabajador" automáticamente
      if (datosUsuario.rol === "cliente" || !datosUsuario.rol) {
        datosUsuario.rol = "trabajador";
        if (userDoc.exists) {
          db.collection("usuarios").doc(user.uid).update({ rol: "trabajador" }).catch(() => {});
        }
      }

      // Si el usuario es administrador y existe el sincronizador en db.js, asegura catálogo oficial
      if (datosUsuario.rol === "administrador" && typeof sincronizarCatalogoOficialSiAdmin === "function") {
        sincronizarCatalogoOficialSiAdmin().catch(err => console.warn("Sync catálogo:", err));
      }

      // Si la página restringe roles específicos
      if (rolesPermitidos.length > 0 && !rolesPermitidos.includes(datosUsuario.rol)) {
        mostrarToast("No tienes permisos para acceder a esta sección.", "warning");
        setTimeout(() => {
          if (datosUsuario.rol === "administrador") {
            navegarA("admin/dashboard.html");
          } else if (datosUsuario.rol === "mesero" || datosUsuario.rol === "repartidor") {
            navegarA("repartidor/entregas.html");
          } else {
            navegarA("catalogo.html");
          }
        }, 1200);
        return;
      }

      // Actualizar información en el Navbar si existe
      actualizarNavbarUsuario(user, datosUsuario);

      // [POLIMORFISMO EN ACCIÓN]
      // Cada página define su propio método iniciarPagina() con su comportamiento específico
      if (typeof iniciarPagina === "function") {
        iniciarPagina(datosUsuario, user);
      }
    } catch (error) {
      console.error("Error al verificar perfil de usuario:", error);
    }
  });
}

// ── 3. SEGURIDAD: ATAJO INVISIBLE Ctrl+Shift+A ─────────────────────────────
/**
 * No existe ningún botón en la interfaz pública que revele el panel de administración.
 * Solo administradores autenticados que conozcan el atajo pueden acceder.
 */
document.addEventListener("keydown", async (e) => {
  if (e.ctrlKey && e.shiftKey && (e.key === "A" || e.key === "a")) {
    e.preventDefault();
    const user = auth.currentUser;
    if (!user) {
      mostrarToast("Inicia sesión como administrador para acceder", "info");
      return;
    }

    try {
      const doc = await db.collection("usuarios").doc(user.uid).get();
      if (doc.exists && doc.data().rol === "administrador") {
        mostrarToast("Acceso de Administrador concedido...", "success");
        setTimeout(() => {
          navegarA("admin/dashboard.html");
        }, 600);
      } else {
        mostrarToast("Acceso denegado: Se requiere rol de Administrador", "error");
      }
    } catch (err) {
      console.error("Error validando rol de administrador:", err);
    }
  }
});

// ── 4. OPERACIONES DE AUTENTICACIÓN ─────────────────────────────────────────

/**
 * Inicia sesión con correo y contraseña.
 */
async function iniciarSesion(email, password) {
  try {
    const cred = await auth.signInWithEmailAndPassword(email, password);
    const doc = await db.collection("usuarios").doc(cred.user.uid).get();
    let rol = doc.exists ? doc.data().rol : "trabajador";
    if (rol === "cliente" || !rol) {
      rol = "trabajador";
      if (doc.exists) {
        db.collection("usuarios").doc(cred.user.uid).update({ rol: "trabajador" }).catch(() => {});
      }
    }
    mostrarToast("¡Bienvenido a Picantería La Buena Sazón!", "success");
    return { user: cred.user, rol };
  } catch (error) {
    console.error("Error al iniciar sesión:", error);
    let msg = "Error al iniciar sesión";
    if (error.code === "auth/user-not-found" || error.code === "auth/wrong-password" || error.code === "auth/invalid-login-credentials") {
      msg = "Credenciales incorrectas.";
    } else if (error.code === "auth/invalid-email") {
      msg = "Formato de correo no válido.";
    }
    mostrarToast(msg, "error");
    throw error;
  }
}

/**
 * Registra un nuevo trabajador en Firebase Auth y crea su documento en Firestore.
 */
async function registrarUsuario(nombre, email, password, telefono = "", identificacion = "") {
  try {
    const cred = await auth.createUserWithEmailAndPassword(email, password);
    
    // [PILAR MOO: HERENCIA DE USUARIO]
    // Estructura base que comparten todos los roles con especialización por 'rol'
    const nuevoUsuario = {
      uid: cred.user.uid,
      nombre: nombre.trim(),
      email: email.trim().toLowerCase(),
      telefono: telefono.trim(),
      identificacion: identificacion.trim(), // Cédula o RUC para facturación
      rol: "trabajador", // Rol por defecto: trabajador (toma pedidos, envía a cocina y visualiza)
      created_at: firebase.firestore.FieldValue.serverTimestamp(),
      activo: true
    };

    await db.collection("usuarios").doc(cred.user.uid).set(nuevoUsuario);
    mostrarToast("Cuenta creada exitosamente", "success");
    return nuevoUsuario;
  } catch (error) {
    console.error("Error al registrar usuario:", error);
    let msg = "Error al crear la cuenta.";
    if (error.code === "auth/email-already-in-use") {
      msg = "Este correo electrónico ya está registrado.";
    } else if (error.code === "auth/weak-password") {
      msg = "La contraseña debe tener al menos 6 caracteres.";
    }
    mostrarToast(msg, "error");
    throw error;
  }
}

/**
 * Cierra la sesión activa y redirige al inicio.
 */
async function cerrarSesion() {
  try {
    await auth.signOut();
    localStorage.removeItem("carrito_restaurante");
    mostrarToast("Sesión cerrada", "info");
    setTimeout(() => {
      navegarA("login.html");
    }, 500);
  } catch (error) {
    console.error("Error al cerrar sesión:", error);
  }
}

// ── 5. UTILIDADES DE INTERFAZ Y NOTIFICACIONES TOAST ────────────────────────
function mostrarToast(mensaje, tipo = "info") {
  let toastContainer = document.getElementById("toast-container");
  if (!toastContainer) {
    toastContainer = document.createElement("div");
    toastContainer.id = "toast-container";
    toastContainer.className = "toast-container position-fixed bottom-0 end-0 p-3";
    toastContainer.style.zIndex = "9999";
    document.body.appendChild(toastContainer);
  }

  const bgClasses = {
    success: "bg-success text-white",
    error: "bg-danger text-white",
    warning: "bg-warning text-dark",
    info: "bg-dark text-white"
  };

  const id = "toast_" + Date.now();
  const toastHtml = `
    <div id="${id}" class="toast align-items-center ${bgClasses[tipo] || bgClasses.info} border-0 shadow" role="alert" aria-live="assertive" aria-atomic="true">
      <div class="d-flex">
        <div class="toast-body fw-medium">${mensaje}</div>
        <button type="button" class="btn-close ${tipo === 'warning' ? '' : 'btn-close-white'} me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button>
      </div>
    </div>
  `;
  toastContainer.insertAdjacentHTML("beforeend", toastHtml);
  const element = document.getElementById(id);
  if (window.bootstrap && bootstrap.Toast) {
    const bsToast = new bootstrap.Toast(element, { delay: 3500 });
    bsToast.show();
    element.addEventListener("hidden.bs.toast", () => element.remove());
  } else {
    element.style.display = "block";
    setTimeout(() => element.remove(), 3500);
  }
}

function actualizarNavbarUsuario(user, datosUsuario) {
  const userSlot = document.getElementById("navbar-usuario-slot");
  if (!userSlot) return;

  const esAdmin = datosUsuario && datosUsuario.rol === "administrador";
  const esPersonal = datosUsuario && (datosUsuario.rol === "mesero" || datosUsuario.rol === "repartidor");
  const esTrabajador = datosUsuario && (datosUsuario.rol === "trabajador" || datosUsuario.rol === "cliente");
  const rolLabel = datosUsuario?.rol === "repartidor"
    ? "mesero"
    : (datosUsuario?.rol === "cliente" || !datosUsuario?.rol ? "trabajador" : datosUsuario.rol);

  const carrito = JSON.parse(localStorage.getItem("carrito_restaurante") || "[]");
  const totalItems = carrito.reduce((sum, i) => sum + i.cantidad, 0);

  // Actualizar enlace principal de pedidos a "Comandas & Cocina"
  document.querySelectorAll('a[href*="mis-pedidos.html"]').forEach(link => {
    if (link.classList.contains("nav-link")) {
      link.textContent = "Comandas & Cocina";
    }
  });

  userSlot.innerHTML = `
    <a href="${resolverRuta('carrito.html')}" class="btn btn-outline-light position-relative btn-sm">
      <i class="bi bi-cart3"></i>
      <span id="cart-counter" class="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger">${totalItems}</span>
    </a>
    <div class="dropdown">
      <button class="btn btn-outline-light dropdown-toggle d-flex align-items-center gap-2 btn-sm" type="button" data-bs-toggle="dropdown">
        <i class="bi bi-person-circle"></i>
        <span>${datosUsuario.nombre || user.email}</span>
        <span class="badge ${esAdmin ? 'bg-danger' : esPersonal ? 'bg-warning text-dark' : 'bg-primary'} text-capitalize">${rolLabel}</span>
      </button>
      <ul class="dropdown-menu dropdown-menu-end shadow">
        <li><a class="dropdown-item" href="${resolverRuta('mis-pedidos.html')}"><i class="bi bi-receipt me-2"></i>Ver Pedidos & Cocina</a></li>
        ${(esTrabajador || esPersonal || esAdmin) ? `<li><a class="dropdown-item text-warning fw-bold" href="${resolverRuta('repartidor/entregas.html')}"><i class="bi bi-fire me-2"></i>Panel Cocina / Salón</a></li>` : ''}
        ${esAdmin ? `<li><a class="dropdown-item text-danger fw-bold" href="${resolverRuta('admin/dashboard.html')}"><i class="bi bi-speedometer2 me-2"></i>Panel Administrador</a></li>` : ''}
        <li><hr class="dropdown-divider"></li>
        <li><button class="dropdown-item text-danger" onclick="cerrarSesion()"><i class="bi bi-box-arrow-right me-2"></i>Cerrar Sesión</button></li>
      </ul>
    </div>
  `;
}
