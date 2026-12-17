(function () {
  "use strict";

  var cfg = window.TIENDA;
  if (!cfg || !cfg.nombre || !cfg.whatsapp || !cfg.storageKey) return;
  cfg.whatsapp = String(cfg.whatsapp).replace(/\D/g, "");

  var RE_REG = /\s+(REG\b(?:\s+\d+)?(?:\s+(?:SENAVE|SENACSA)\s+\d+)?)\s*$/i;
  var MINUSCULAS = { y: 1, e: 1, o: 1, u: 1, de: 1, del: 1, la: 1, las: 1, los: 1, el: 1, al: 1 };
  var NOMBRE_CAT = {
    "SANIDAD ANIMAL": "Sanidad Animal",
    "MANEJO ANIMAL": "Manejo Animal",
    "AGRICULTURA": "Agricultura",
    "NUTRICION ANIMAL": "Nutrición Animal",
    "ARREOS": "Arreos",
    "VESTIMENTA": "Vestimenta",
    "CASA Y JARDIN": "Casa y Jardín",
    "VARIOS": "Varios",
    "LECHERIA": "Lechería",
    "LINEA PASTURAS": "Línea Pasturas",
    "GENETICA": "Genética"
  };
  var ORDEN_CAT = [
    "SANIDAD ANIMAL",
    "MANEJO ANIMAL",
    "AGRICULTURA",
    "NUTRICION ANIMAL",
    "ARREOS",
    "VESTIMENTA",
    "CASA Y JARDIN",
    "VARIOS",
    "LECHERIA",
    "LINEA PASTURAS",
    "GENETICA"
  ];
  var ICONO = {
    "SANIDAD ANIMAL": "ico-sanidad",
    "MANEJO ANIMAL": "ico-manejo",
    "AGRICULTURA": "ico-agricultura",
    "NUTRICION ANIMAL": "ico-nutricion",
    "ARREOS": "ico-arreos",
    "VESTIMENTA": "ico-vestimenta",
    "CASA Y JARDIN": "ico-casa",
    "VARIOS": "ico-varios",
    "LECHERIA": "ico-lecheria",
    "LINEA PASTURAS": "ico-pasturas",
    "GENETICA": "ico-genetica"
  };
  var FOTO = {
    "1257": 1, "1976": 1, "1222": 1, "1605": 1, "1324": 1, "1253": 1, "2093": 1,
    "1591": 1, "1099": 1, "1942": 1, "1104": 1, "2212": 1, "1788": 1, "1787": 1,
    "1792": 1, "1801": 1, "1800": 1, "720": 1, "1382": 1, "1381": 1, "1780": 1,
    "1607": 1, "1121": 1, "1135": 1, "814": 1, "1681": 1, "831": 1, "1112": 1,
    "1129": 1, "812": 1, "1678": 1, "824": 1, "1125": 1, "1027": 1, "2168": 1,
    "1113": 1, "1597": 1, "1960": 1
  };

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
  var elDestacados = document.getElementById("lista-destacados");
  var elOfertas = document.getElementById("lista-ofertas");
  var elRubros = document.getElementById("rubros-grid");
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
    if (NOMBRE_CAT[s]) return NOMBRE_CAT[s];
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

  function htmlGlyph(cat) {
    var id = ICONO[cat] || "ico-varios";
    return '<svg class="ico" viewBox="0 0 48 48" aria-hidden="true" focusable="false"><use href="#' + id + '"></use></svg>';
  }

  function htmlVisual(p, eager) {
    if (FOTO[p.id]) {
      return '<div class="card-visual"><img src="img/productos/' + esc(p.id) + '.jpg" alt="" width="600" height="600" loading="' + (eager ? "eager" : "lazy") + '" decoding="async"></div>';
    }
    return '<div class="card-visual card-visual-fallback"><span class="card-glyph">' + htmlGlyph(p.categoria) + '</span><span class="card-kicker">' + esc(tituloCat(p.categoria)) + "</span></div>";
  }

  function htmlCard(p, opts) {
    var o = opts || {};
    var nid = (o.prefix || "nombre-") + p.id;
    var partes = partirNombre(p.nombre);
    var meta = [tituloCat(p.categoria), p.codigo].filter(Boolean).join(" · ");
    var reg = partes.registro ? '<p class="card-reg">' + esc(partes.registro) + "</p>" : "";
    var marca = "";
    if (!o.feature) {
      if (p.seccion === "oferta") marca = '<p class="badge-seccion">Selección especial</p>';
      else if (p.seccion === "destacado") marca = '<p class="badge-seccion">Destacado</p>';
    }
    var badge = p.disponible ? "" : '<p class="badge">Consultar disponibilidad</p>';
    var clase = "card" + (p.disponible ? "" : " is-consulta") + (o.feature ? " card-feature" : "");
    return '<article class="' + clase + '" data-id="' + esc(p.id) + '" data-categoria="' + esc(p.categoria) + '" aria-labelledby="' + esc(nid) + '">' +
      htmlVisual(p, !!o.eager) +
      '<div class="card-body">' +
      '<p class="card-name" id="' + esc(nid) + '">' + esc(partes.visible) + "</p>" +
      '<p class="card-meta">' + esc(meta) + "</p>" +
      reg + marca + badge +
      '<div class="card-buy"><p class="price">' + formatoGs(p.precio) + " <span>" + esc(textoPrecio(p.unidad)) + "</span></p>" +
      '<div class="card-action">' + htmlAccion(p) + "</div></div></div></article>";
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
    var p = porId.get(id);
    if (!p) return;
    var cards = document.querySelectorAll('.card[data-id="' + CSS.escape(id) + '"]');
    for (var i = 0; i < cards.length; i++) {
      var slot = cards[i].querySelector(".card-action");
      if (!slot) continue;
      var q = carrito[id];
      var stepper = slot.querySelector(".stepper");
      if (!q || !stepper) slot.innerHTML = htmlAccion(p);
      else slot.querySelector(".qty").textContent = formatoCantidad(q, p.unidad);
    }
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
    var botones = document.querySelectorAll("#categorias [data-cat], #rubros-grid [data-cat]");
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
      html += '<button type="button" class="sec" data-seccion="destacado" aria-pressed="false">Destacados <span class="sec-n">' + destacados + "</span></button>";
    }
    if (ofertas) {
      html += '<button type="button" class="sec" data-seccion="oferta" aria-pressed="false">Ofertas <span class="sec-n">' + ofertas + "</span></button>";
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
    renderRubros();
    marcarCategoria();
  }

  function etiquetaCuenta(n) {
    return n === 1 ? "1 producto" : n + " productos";
  }

  function pintarTira(el, seccion, prefix) {
    if (!el) return;
    var con = [];
    var sin = [];
    for (var i = 0; i < productos.length; i++) {
      var p = productos[i];
      if (p.seccion !== seccion) continue;
      if (FOTO[p.id]) con.push(p);
      else sin.push(p);
    }
    var lista = con.concat(sin);
    var html = "";
    for (var n = 0; n < lista.length; n++) {
      html += htmlCard(lista[n], {
        feature: true,
        prefix: prefix,
        eager: true
      });
    }
    el.innerHTML = html;
  }

  function renderVitrina() {
    pintarTira(elDestacados, "destacado", "nombre-d-");
    pintarTira(elOfertas, "oferta", "nombre-o-");
    var nd = document.getElementById("destacados-count");
    var no = document.getElementById("ofertas-count");
    if (nd) nd.textContent = etiquetaCuenta(contarSeccion("destacado"));
    if (no) no.textContent = etiquetaCuenta(contarSeccion("oferta"));
  }

  function renderRubros() {
    if (!elRubros) return;
    var counts = {};
    for (var i = 0; i < productos.length; i++) {
      var c = productos[i].categoria;
      counts[c] = (counts[c] || 0) + 1;
    }
    var order = [];
    var seen = {};
    for (var k = 0; k < ORDEN_CAT.length; k++) {
      if (counts[ORDEN_CAT[k]]) {
        order.push(ORDEN_CAT[k]);
        seen[ORDEN_CAT[k]] = 1;
      }
    }
    Object.keys(counts).sort().forEach(function (cat) {
      if (!seen[cat]) order.push(cat);
    });
    var html = "";
    for (var n = 0; n < order.length; n++) {
      var cat = order[n];
      var nro = counts[cat];
      html += '<button type="button" class="rubro" data-cat="' + esc(cat) + '" aria-pressed="false">' +
        '<span class="rubro-ico" aria-hidden="true">' + htmlGlyph(cat) + "</span>" +
        '<span class="rubro-name">' + esc(tituloCat(cat)) + "</span>" +
        '<span class="rubro-count">' + nro + (nro === 1 ? " producto" : " productos") + "</span></button>";
    }
    elRubros.innerHTML = html;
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
    renderVitrina();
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
  if (elDestacados) elDestacados.addEventListener("click", onAccion);
  if (elOfertas) elOfertas.addEventListener("click", onAccion);
  if (elRubros) {
    elRubros.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-cat]");
      if (!btn) return;
      categoriaActiva = btn.getAttribute("data-cat") || "";
      seccionActiva = "";
      marcarCategoria();
      marcarSeccion();
      renderLista();
      var destino = document.getElementById("catalogo");
      if (destino) {
        var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        destino.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
      }
    });
  }
  document.addEventListener("error", function (e) {
    var t = e.target;
    if (!t || t.tagName !== "IMG" || !t.closest) return;
    var visual = t.closest(".card-visual");
    if (!visual || visual.getAttribute("data-fallback")) return;
    var card = visual.closest(".card");
    var cat = card ? card.getAttribute("data-categoria") || "" : "";
    visual.setAttribute("data-fallback", "1");
    visual.className = "card-visual card-visual-fallback";
    visual.innerHTML = '<span class="card-glyph">' + htmlGlyph(cat) + '</span><span class="card-kicker">' + esc(tituloCat(cat || "Varios")) + "</span>";
  }, true);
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
