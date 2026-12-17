(function () {
  "use strict";

  var cfg = window.TIENDA;
  if (!cfg || !cfg.nombre || !cfg.whatsapp || !cfg.storageKey) return;
  cfg.whatsapp = String(cfg.whatsapp).replace(/\D/g, "");

  var RE_REG = /\s+(REG\b(?:\s+\d+)?(?:\s+(?:SENAVE|SENACSA)\s+\d+)?)\s*$/i;
  var MINUSCULAS = { y: 1, e: 1, o: 1, u: 1, de: 1, del: 1, la: 1, las: 1, los: 1, el: 1, al: 1 };

  var productos = [];
  var porId = new Map();
  var carrito = {};
  var categoriaActiva = "";
  var seccionActiva = "";
  var volverA = null;

  var elBusqueda = document.getElementById("busqueda");
  var elCategorias = document.getElementById("categorias");
  var elSecciones = document.getElementById("secciones");
  var elResultado = document.getElementById("resultado");
  var elEstado = document.getElementById("estado");
  var elVacio = document.getElementById("vacio");
  var elLista = document.getElementById("lista");
  var elLineas = document.getElementById("cart-lines");
  var elVacioCart = document.getElementById("cart-empty");
  var elTotal = document.getElementById("cart-total");
  var elCount = document.getElementById("cart-count");
  var elNombre = document.getElementById("cliente-nombre");
  var elDireccion = document.getElementById("direccion");
  var elNotas = document.getElementById("notas");
  var elCampoDireccion = document.getElementById("campo-direccion");
  var elError = document.getElementById("form-error");
  var elEnviar = document.getElementById("enviar");
  var elPreview = document.getElementById("vista-previa");
  var elPreviewVacio = document.getElementById("preview-vacio");
  var elLargo = document.getElementById("aviso-largo");
  var elDock = document.getElementById("dock");
  var elDockResumen = document.getElementById("dock-resumen");
  var elPanel = document.getElementById("pedido");
  var elCerrar = document.getElementById("cerrar-pedido");
  var elCartLink = document.querySelector(".cart-link");
  var mqDesktop = window.matchMedia("(min-width: 900px)");

  function esc(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fold(s) {
    return String(s).normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("es");
  }

  function unaLinea(s) {
    return String(s || "").replace(/\s+/g, " ").trim();
  }

  function tituloCat(s) {
    var lower = String(s).toLocaleLowerCase("es");
    return lower.replace(/\p{L}+/gu, function (word, i) {
      if (i > 0 && MINUSCULAS[word]) return word;
      return word.charAt(0).toLocaleUpperCase("es") + word.slice(1);
    });
  }

  function partirNombre(nombre) {
    var m = String(nombre).match(RE_REG);
    if (!m) return { visible: nombre, registro: "" };
    var visible = nombre.slice(0, m.index).trim();
    return { visible: visible || nombre, registro: m[1].trim() };
  }

  function formatoGs(n) {
    var v = Math.round(Number(n));
    var neg = v < 0;
    var digits = String(Math.abs(v));
    var grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return "Gs " + (neg ? "-" : "") + grouped;
  }

  function formatoNumero(q) {
    var n = Math.round(q * 1000) / 1000;
    if (Math.abs(n - Math.round(n)) < 1e-9) return String(Math.round(n));
    return n.toFixed(1).replace(".", ",");
  }

  function formatoCantidad(q, unidad) {
    if (unidad === "kg") return formatoNumero(q) + " kg";
    if (unidad === "litro") return formatoNumero(q) + " L";
    if (unidad === "gramo") return Math.round(q) + " g";
    var n = Math.round(q);
    return n + (n === 1 ? " unidad" : " unidades");
  }

  function sufijoPrecio(unidad) {
    if (unidad === "kg") return "/kg";
    if (unidad === "litro") return "/L";
    if (unidad === "gramo") return "/g";
    return "/unidad";
  }

  function textoPrecio(unidad) {
    if (unidad === "kg") return "/ kg";
    if (unidad === "litro") return "/ L";
    if (unidad === "gramo") return "/ g";
    return "/ unidad";
  }

  function pasoDe(unidad) {
    if (unidad === "kg" || unidad === "litro") return 0.5;
    if (unidad === "gramo") return 100;
    return 1;
  }

  function inicialDe(unidad) {
    return unidad === "gramo" ? 100 : 1;
  }

  function maxDe(unidad) {
    return unidad === "gramo" ? 10000 : 999;
  }

  function textoEntrega(value) {
    var input = document.querySelector('input[name="entrega"][value="' + value + '"]');
    if (!input) return "";
    var span = input.parentElement.querySelector("span");
    return span ? span.textContent.replace(/\s+/g, " ").trim() : "";
  }

  function entregaElegida() {
    return document.querySelector('input[name="entrega"]:checked');
  }

  function armarMensaje() {
    var items = [];
    var total = 0;
    for (var i = 0; i < productos.length; i++) {
      var p = productos[i];
      var q = carrito[p.id];
      if (!q) continue;
      var sub = Math.round(p.precio * q);
      total += sub;
      var codigo = p.codigo ? p.codigo + " — " : "";
      var linea = "• " + codigo + p.nombre + " — " + formatoCantidad(q, p.unidad) + " — " + formatoGs(p.precio) + sufijoPrecio(p.unidad) + " — " + formatoGs(sub);
      if (!p.disponible) linea += " — Consultar disponibilidad";
      items.push(linea);
    }
    var nombre = unaLinea(elNombre.value);
    var elegida = entregaElegida();
    var entrega = elegida ? textoEntrega(elegida.value) : "";
    var direccion = unaLinea(elDireccion.value);
    var notas = unaLinea(elNotas.value);
    var bloques = ["Pedido — " + cfg.nombre, "", "Nombre: " + nombre, "Entrega: " + entrega];
    if (elegida && elegida.value === "delivery" && direccion) bloques.push("Dirección: " + direccion);
    if (notas) bloques.push("Notas: " + notas);
    bloques.push("");
    for (var j = 0; j < items.length; j++) bloques.push(items[j]);
    bloques.push("");
    bloques.push("Total estimado: " + formatoGs(total));
    bloques.push("IVA incluido. Precios sujetos a confirmación.");
    var error = "";
    if (!items.length) error = "Agregá al menos un producto.";
    else if (!nombre) error = "Decinos tu nombre para el pedido.";
    else if (!elegida) error = "Elegí si es retiro o delivery.";
    var texto = bloques.join("\n");
    var url = error ? "" : "https://wa.me/" + cfg.whatsapp + "?text=" + encodeURIComponent(texto);
    return { error: error, texto: texto, url: url, total: total, cantidad: items.length };
  }

  function guardar() {
    var elegida = entregaElegida();
    var data = {
      qty: carrito,
      nombre: elNombre.value,
      entrega: elegida ? elegida.value : "",
      direccion: elDireccion.value,
      notas: elNotas.value
    };
    try { localStorage.setItem(cfg.storageKey, JSON.stringify(data)); } catch (e) {}
  }

  function leerGuardado() {
    try {
      var raw = localStorage.getItem(cfg.storageKey);
      if (!raw) return null;
      var data = JSON.parse(raw);
      return data && typeof data === "object" ? data : null;
    } catch (e) {
      return null;
    }
  }

  function htmlAccion(p) {
    var q = carrito[p.id];
    var visible = partirNombre(p.nombre).visible;
    if (!q) {
      return '<button type="button" class="btn btn-primary" data-action="add" data-id="' + esc(p.id) + '">Agregar</button>';
    }
    return '<div class="stepper">' +
      '<button type="button" data-action="dec" data-id="' + esc(p.id) + '" aria-label="Bajar cantidad de ' + esc(visible) + '">−</button>' +
      '<span class="qty">' + esc(formatoCantidad(q, p.unidad)) + "</span>" +
      '<button type="button" data-action="inc" data-id="' + esc(p.id) + '" aria-label="Subir cantidad de ' + esc(visible) + '">+</button>' +
      "</div>";
  }

  function htmlCard(p) {
    var partes = partirNombre(p.nombre);
    var meta = [tituloCat(p.categoria), p.codigo].filter(Boolean).join(" · ");
    var reg = partes.registro ? '<p class="card-reg">' + esc(partes.registro) + "</p>" : "";
    var marca = "";
    if (p.seccion === "oferta") marca = '<p class="badge-seccion">Selección especial</p>';
    else if (p.seccion === "destacado") marca = '<p class="badge-seccion">Destacado</p>';
    var badge = p.disponible ? "" : '<p class="badge">Consultar disponibilidad</p>';
    return '<article class="card' + (p.disponible ? "" : " is-consulta") + '" data-id="' + esc(p.id) + '" aria-labelledby="nombre-' + esc(p.id) + '">' +
      '<p class="card-name" id="nombre-' + esc(p.id) + '">' + esc(partes.visible) + "</p>" +
      '<p class="card-meta">' + esc(meta) + "</p>" +
      reg + marca + badge +
      '<div class="card-buy"><p class="price">' + formatoGs(p.precio) + " <span>" + esc(textoPrecio(p.unidad)) + "</span></p>" +
      '<div class="card-action">' + htmlAccion(p) + "</div></div></article>";
  }

  function htmlLinea(p) {
    var q = carrito[p.id];
    var partes = partirNombre(p.nombre);
    var sub = Math.round(p.precio * q);
    var badge = p.disponible ? "" : '<p class="badge">Consultar disponibilidad</p>';
    return '<article class="line" data-id="' + esc(p.id) + '">' +
      '<div class="line-copy"><p class="line-name">' + esc(partes.visible) + "</p>" +
      '<p class="line-calc">' + esc(formatoCantidad(q, p.unidad) + " · " + formatoGs(p.precio) + sufijoPrecio(p.unidad)) + "</p>" +
      badge + "</div>" +
      '<p class="line-sub">' + formatoGs(sub) + "</p>" +
      '<div class="line-actions">' + htmlAccion(p) +
      '<button type="button" class="btn-quiet" data-action="quitar" data-id="' + esc(p.id) + '">Quitar</button></div></article>';
  }

  function patchCard(id) {
    var card = document.querySelector('.card[data-id="' + CSS.escape(id) + '"]');
    if (!card) return;
    var p = porId.get(id);
    var slot = card.querySelector(".card-action");
    if (!slot || !p) return;
    var q = carrito[id];
    var stepper = slot.querySelector(".stepper");
    if (!q || !stepper) slot.innerHTML = htmlAccion(p);
    else slot.querySelector(".qty").textContent = formatoCantidad(q, p.unidad);
  }

  function renderCarrito() {
    var ids = [];
    for (var i = 0; i < productos.length; i++) {
      if (carrito[productos[i].id]) ids.push(productos[i].id);
    }
    var actuales = elLineas.querySelectorAll(".line");
    var misma = actuales.length === ids.length;
    if (misma) {
      for (var k = 0; k < ids.length; k++) {
        if (actuales[k].getAttribute("data-id") !== ids[k]) { misma = false; break; }
      }
    }
    if (!misma) {
      var html = "";
      for (var n = 0; n < ids.length; n++) html += htmlLinea(porId.get(ids[n]));
      elLineas.innerHTML = html;
    } else {
      for (var m = 0; m < ids.length; m++) {
        var p = porId.get(ids[m]);
        var q = carrito[ids[m]];
        var line = actuales[m];
        line.querySelector(".line-calc").textContent = formatoCantidad(q, p.unidad) + " · " + formatoGs(p.precio) + sufijoPrecio(p.unidad);
        line.querySelector(".line-sub").textContent = formatoGs(Math.round(p.precio * q));
        var qty = line.querySelector(".qty");
        if (qty) qty.textContent = formatoCantidad(q, p.unidad);
      }
    }
    elVacioCart.hidden = ids.length !== 0;
    elLineas.hidden = ids.length === 0;
  }

  function pintarPedido(mostrarError) {
    var m = armarMensaje();
    elCount.textContent = String(m.cantidad);
    elTotal.textContent = formatoGs(m.total);
    var abierto = elPanel.classList.contains("is-open");
    elDock.hidden = !( !mqDesktop.matches && m.cantidad > 0 && !abierto);
    document.body.classList.toggle("is-dock", !elDock.hidden);
    elDockResumen.textContent = (m.cantidad === 1 ? "1 producto" : m.cantidad + " productos") + " · " + formatoGs(m.total);
    if (!m.cantidad) {
      elPreview.hidden = true;
      elPreviewVacio.hidden = false;
    } else {
      elPreview.hidden = false;
      elPreviewVacio.hidden = true;
      elPreview.textContent = m.texto;
    }
    if (m.url) {
      elEnviar.href = m.url;
      elEnviar.target = "_blank";
      elEnviar.setAttribute("aria-disabled", "false");
    } else {
      elEnviar.href = "#pedido";
      elEnviar.removeAttribute("target");
      elEnviar.setAttribute("aria-disabled", "true");
    }
    elLargo.hidden = !(m.url && m.url.length > 1800);
    if (mostrarError && m.error) {
      elError.hidden = false;
      elError.textContent = m.error;
    } else if (!mostrarError) {
      elError.hidden = true;
    }
    return m;
  }

  function actualizar(id) {
    patchCard(id);
    renderCarrito();
    pintarPedido(false);
    guardar();
  }

  function fijarCantidad(id, cantidad) {
    var p = porId.get(id);
    if (!p) return;
    var step = pasoDe(p.unidad);
    var steps = Math.round(cantidad / step);
    if (steps < 1) delete carrito[id];
    else {
      var maxSteps = Math.floor(maxDe(p.unidad) / step);
      steps = Math.min(steps, maxSteps);
      carrito[id] = Math.round(steps * step * 1000) / 1000;
    }
    actualizar(id);
  }

  function agregar(id) {
    var p = porId.get(id);
    if (!p) return;
    if (!carrito[id]) fijarCantidad(id, inicialDe(p.unidad));
    else fijarCantidad(id, carrito[id] + pasoDe(p.unidad));
  }

  function mover(id, dir) {
    var p = porId.get(id);
    if (!p) return;
    fijarCantidad(id, (carrito[id] || 0) + dir * pasoDe(p.unidad));
  }

  function onAccion(e) {
    var btn = e.target.closest("[data-action]");
    if (!btn) return;
    var id = btn.getAttribute("data-id");
    var action = btn.getAttribute("data-action");
    if (action === "add") agregar(id);
    else if (action === "inc") mover(id, 1);
    else if (action === "dec") mover(id, -1);
    else if (action === "quitar") fijarCantidad(id, 0);
  }

  function listaFiltrada() {
    var q = fold(elBusqueda.value.trim());
    var out = [];
    for (var i = 0; i < productos.length; i++) {
      var p = productos[i];
      if (seccionActiva && p.seccion !== seccionActiva) continue;
      if (categoriaActiva && p.categoria !== categoriaActiva) continue;
      if (q) {
        var partes = partirNombre(p.nombre);
        var blob = fold([p.nombre, partes.visible, partes.registro, p.codigo, p.categoria].join(" "));
        if (blob.indexOf(q) === -1) continue;
      }
      out.push(p);
    }
    return out;
  }

  function renderLista() {
    var lista = listaFiltrada();
    elResultado.textContent = lista.length === 1 ? "1 producto" : lista.length + " productos";
    if (!lista.length) {
      elLista.innerHTML = "";
      elVacio.hidden = false;
      elVacio.textContent = "Ningún producto coincide con esa búsqueda.";
      return;
    }
    elVacio.hidden = true;
    var varias = false;
    var primera = lista[0].categoria;
    for (var i = 1; i < lista.length; i++) {
      if (lista[i].categoria !== primera) { varias = true; break; }
    }
    var html = "";
    var last = "";
    for (var n = 0; n < lista.length; n++) {
      var p = lista[n];
      if (varias && p.categoria !== last) {
        html += '<h3 class="group">' + esc(tituloCat(p.categoria)) + "</h3>";
        last = p.categoria;
      }
      html += htmlCard(p);
    }
    elLista.innerHTML = html;
  }

  function marcarCategoria() {
    var botones = elCategorias.querySelectorAll("[data-cat]");
    for (var i = 0; i < botones.length; i++) {
      var cat = botones[i].getAttribute("data-cat") || "";
      var on = cat === categoriaActiva && !(seccionActiva && cat === "");
      botones[i].classList.toggle("is-on", on);
      botones[i].setAttribute("aria-pressed", on ? "true" : "false");
    }
  }

  function contarSeccion(valor) {
    var n = 0;
    for (var i = 0; i < productos.length; i++) {
      if (productos[i].seccion === valor) n++;
    }
    return n;
  }

  function renderSecciones() {
    if (!elSecciones) return;
    var destacados = contarSeccion("destacado");
    var ofertas = contarSeccion("oferta");
    if (!destacados && !ofertas) {
      elSecciones.hidden = true;
      elSecciones.innerHTML = "";
      return;
    }
    elSecciones.hidden = false;
    var html = "";
    if (destacados) {
      html += '<button type="button" class="sec" data-seccion="destacado" aria-pressed="false">Destacados</button>';
    }
    if (ofertas) {
      html += '<button type="button" class="sec" data-seccion="oferta" aria-pressed="false">Ofertas</button>';
    }
    elSecciones.innerHTML = html;
    marcarSeccion();
  }

  function marcarSeccion() {
    if (!elSecciones) return;
    var botones = elSecciones.querySelectorAll("[data-seccion]");
    for (var i = 0; i < botones.length; i++) {
      var on = botones[i].getAttribute("data-seccion") === seccionActiva;
      botones[i].classList.toggle("is-on", on);
      botones[i].setAttribute("aria-pressed", on ? "true" : "false");
    }
  }

  function renderCategorias() {
    var vistas = {};
    var html = '<button type="button" class="cat" data-cat="" aria-pressed="false">Todas</button>';
    for (var i = 0; i < productos.length; i++) {
      var c = productos[i].categoria;
      if (vistas[c]) continue;
      vistas[c] = 1;
      html += '<button type="button" class="cat" data-cat="' + esc(c) + '" aria-pressed="false">' + esc(tituloCat(c)) + "</button>";
    }
    elCategorias.innerHTML = html;
    marcarCategoria();
  }

  function syncDireccion() {
    var delivery = document.querySelector('input[name="entrega"][value="delivery"]');
    elCampoDireccion.hidden = !(delivery && delivery.checked);
  }

  function abrirPedido() {
    if (mqDesktop.matches) {
      elPanel.scrollIntoView({ behavior: "smooth", block: "nearest" });
      return;
    }
    volverA = document.activeElement;
    elPanel.classList.add("is-open");
    elPanel.setAttribute("role", "dialog");
    elPanel.setAttribute("aria-modal", "true");
    document.body.classList.add("sheet-open");
    elCartLink.setAttribute("aria-expanded", "true");
    pintarPedido(false);
    elCerrar.focus();
  }

  function cerrarPedido() {
    if (!elPanel.classList.contains("is-open")) return;
    elPanel.classList.remove("is-open");
    elPanel.removeAttribute("role");
    elPanel.removeAttribute("aria-modal");
    document.body.classList.remove("sheet-open");
    elCartLink.setAttribute("aria-expanded", "false");
    pintarPedido(false);
    if (volverA && volverA.focus) volverA.focus();
  }

  function normalizarProducto(raw) {
    if (!raw || typeof raw !== "object") return null;
    if (["kg", "unidad", "litro", "gramo"].indexOf(raw.unidad) === -1) return null;
    if (typeof raw.precio !== "number" || !Number.isInteger(raw.precio) || raw.precio <= 0) return null;
    if (raw.id == null || raw.id === "" || !raw.nombre) return null;
    var item = {
      id: String(raw.id),
      codigo: raw.codigo == null ? "" : String(raw.codigo),
      nombre: String(raw.nombre),
      categoria: String(raw.categoria || "Varios"),
      unidad: raw.unidad,
      precio: raw.precio,
      disponible: raw.disponible !== false
    };
    if (raw.seccion === "destacado" || raw.seccion === "oferta") item.seccion = raw.seccion;
    return item;
  }

  function rangoCat(cat) {
    var pref = cfg.primero || [];
    var i = pref.indexOf(cat);
    return i === -1 ? pref.length : i;
  }

  function ordenar() {
    productos.sort(function (a, b) {
      var ra = rangoCat(a.categoria);
      var rb = rangoCat(b.categoria);
      if (ra !== rb) return ra - rb;
      var ca = fold(a.categoria);
      var cb = fold(b.categoria);
      if (ca < cb) return -1;
      if (ca > cb) return 1;
      if (a.disponible !== b.disponible) return a.disponible ? -1 : 1;
      var na = fold(a.nombre);
      var nb = fold(b.nombre);
      if (na < nb) return -1;
      if (na > nb) return 1;
      return 0;
    });
  }

  function restaurar(data) {
    if (!data) return;
    if (typeof data.nombre === "string") elNombre.value = data.nombre;
    if (typeof data.direccion === "string") elDireccion.value = data.direccion;
    if (typeof data.notas === "string") elNotas.value = data.notas;
    if (data.entrega === "retiro" || data.entrega === "delivery") {
      var input = document.querySelector('input[name="entrega"][value="' + data.entrega + '"]');
      if (input) input.checked = true;
    }
    syncDireccion();
    var qty = data.qty && typeof data.qty === "object" ? data.qty : {};
    Object.keys(qty).forEach(function (id) {
      if (!porId.has(id)) return;
      var n = typeof qty[id] === "number" ? qty[id] : Number(qty[id]);
      if (!Number.isFinite(n)) return;
      var p = porId.get(id);
      var step = pasoDe(p.unidad);
      var steps = Math.round(n / step);
      if (steps < 1) return;
      var maxSteps = Math.floor(maxDe(p.unidad) / step);
      carrito[id] = Math.round(Math.min(steps, maxSteps) * step * 1000) / 1000;
    });
  }

  function mostrarErrorCarga() {
    elEstado.hidden = false;
    elEstado.textContent = "No se pudo cargar el catálogo. Recargá la página o escribinos por WhatsApp.";
    elResultado.textContent = "";
  }

  function arrancar(data) {
    var vistos = {};
    productos = [];
    if (!Array.isArray(data)) {
      mostrarErrorCarga();
      return;
    }
    for (var i = 0; i < data.length; i++) {
      var p = normalizarProducto(data[i]);
      if (!p || vistos[p.id]) continue;
      vistos[p.id] = 1;
      productos.push(p);
    }
    if (!productos.length) {
      mostrarErrorCarga();
      return;
    }
    ordenar();
    porId = new Map();
    for (var n = 0; n < productos.length; n++) porId.set(productos[n].id, productos[n]);
    elEstado.hidden = true;
    restaurar(leerGuardado());
    renderSecciones();
    renderCategorias();
    renderLista();
    renderCarrito();
    pintarPedido(false);
  }

  document.getElementById("buscador").addEventListener("submit", function (e) { e.preventDefault(); });
  elBusqueda.addEventListener("input", renderLista);
  elCategorias.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-cat]");
    if (!btn) return;
    categoriaActiva = btn.getAttribute("data-cat") || "";
    seccionActiva = "";
    marcarCategoria();
    marcarSeccion();
    renderLista();
  });
  if (elSecciones) {
    elSecciones.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-seccion]");
      if (!btn) return;
      var valor = btn.getAttribute("data-seccion") || "";
      seccionActiva = seccionActiva === valor ? "" : valor;
      if (seccionActiva) categoriaActiva = "";
      marcarCategoria();
      marcarSeccion();
      renderLista();
    });
  }
  elLista.addEventListener("click", onAccion);
  elLineas.addEventListener("click", onAccion);
  elNombre.addEventListener("input", function () { pintarPedido(false); guardar(); });
  elDireccion.addEventListener("input", function () { pintarPedido(false); guardar(); });
  elNotas.addEventListener("input", function () { pintarPedido(false); guardar(); });
  document.getElementById("form-pedido").addEventListener("change", function () {
    syncDireccion();
    pintarPedido(false);
    guardar();
  });
  document.getElementById("form-pedido").addEventListener("submit", function (e) { e.preventDefault(); });
  elEnviar.addEventListener("click", function (e) {
    var m = pintarPedido(true);
    if (!m.url) {
      e.preventDefault();
      if (!unaLinea(elNombre.value)) elNombre.focus();
      else if (!entregaElegida()) document.querySelector('input[name="entrega"]').focus();
    }
  });
  elCartLink.addEventListener("click", function (e) {
    if (!mqDesktop.matches) {
      e.preventDefault();
      abrirPedido();
    }
  });
  document.getElementById("abrir-pedido").addEventListener("click", abrirPedido);
  elCerrar.addEventListener("click", cerrarPedido);
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") cerrarPedido();
  });
  mqDesktop.addEventListener("change", function (e) {
    if (e.matches) cerrarPedido();
    else pintarPedido(false);
  });

  elResultado.textContent = "Cargando el catálogo…";
  fetch(new URL("productos.json", window.location.href), { cache: "no-cache" })
    .then(function (r) {
      if (!r.ok) throw new Error("http");
      return r.json();
    })
    .then(arrancar)
    .catch(mostrarErrorCarga);
})();
