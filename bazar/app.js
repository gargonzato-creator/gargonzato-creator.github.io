// Bazar Ita Kua. Una sola pantalla, sin recargar. Los datos viven en el aparato
// y, con permiso, se suben a las colecciones bazar_*.

import { APP_VERSION, EQUIPO, configInicial } from "./config.js";
import {
  state, onChange, iniciar, entrarGoogle, entrarClave, entrarLocal, salir,
  guardar, guardarVarios, syncUI, esLocalHost, nid, mensajeAuth,
} from "./db.js";
import { URL_ENTRADA, enIconoIOS } from "./plataforma.js";
import {
  MARGEN_DEFAULT, adivinarCategoria, calcularBalance, fechaISO, fmtCuando, fmtFecha,
  fmtGs, fmtPct, fmtUsd, lineaPedido, margenDe, mesISO, nivelStock, norm,
  promedioPonderado, redondearGs, revertirCosto, sugeridoReposicion, textoAlerta, totalesPedido,
} from "./formulas.js";
import { documentosDeBloques, idProducto, leerArrayBuffer } from "./importar.js";

const ui = {
  pantalla: "inicio",
  q: "",
  qStock: "",
  vistaStock: "lista",
  carrito: leerCarrito(),
  medio: "efectivo",
  cliente: "",
  borrador: null,
  qPed: "",
  productoId: null,
  mes: "",
  conteo: null,
  abierto: "",
  sheet: null,
  avisos: [],
  hist: false,
};

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function leerCarrito() {
  try { return JSON.parse(sessionStorage.getItem("bazar-carrito") || "[]"); } catch { return []; }
}
function guardarCarrito() {
  try { sessionStorage.setItem("bazar-carrito", JSON.stringify(ui.carrito)); } catch (e) {}
}

let toastT = 0;
function toast(msg) {
  const t = $("toast");
  if (!t) return;
  t.textContent = msg;
  t.classList.remove("hidden");
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.add("hidden"), 2200);
}

function ir(p) {
  ui.pantalla = p;
  ui.sheet = null;
  try { history.replaceState({ p }, "", "#" + p); } catch (e) {}
  pintar();
}

function productosVivos() {
  return state.productos.filter((p) => p.activo !== false);
}

function rango() {
  if (!ui.mes) return {};
  if (ui.mes === "este") {
    const hoy = fechaISO();
    return { desde: hoy.slice(0, 7) + "-01", hasta: hoy };
  }
  const [y, m] = ui.mes.split("-").map(Number);
  const ultimo = new Date(y, m, 0).getDate();
  return { desde: `${ui.mes}-01`, hasta: `${ui.mes}-${String(ultimo).padStart(2, "0")}` };
}

function balance() {
  return calcularBalance(state, rango());
}

function ventasHoy() {
  const hoy = fechaISO();
  return state.ventas.filter((v) => !v.anulado && v.fecha === hoy);
}

function porCobrar() {
  return state.ventas.filter((v) => !v.anulado && v.medio === "credito" && (Number(v.saldo) || 0) > 0);
}

function alertasStock() {
  return productosVivos().filter((p) => nivelStock(p) !== "ok");
}

function badgeStock(p) {
  const n = nivelStock(p);
  if (n === "sin") return '<span class="badge bad">Sin stock</span>';
  if (n === "bajo") return '<span class="badge mid">Reponer</span>';
  return '<span class="badge ok">Ok</span>';
}

function badgeEstado(e) {
  const mapa = { borrador: "Borrador", pedido: "Pedido", en_transito: "En tránsito", recibido: "Recibido", anulado: "Anulado" };
  const cls = e === "recibido" ? "ok" : e === "anulado" ? "bad" : e === "en_transito" ? "mid" : "navy";
  return `<span class="badge ${cls}">${mapa[e] || e}</span>`;
}

function foto(p) {
  if (p.foto && String(p.foto).startsWith("data:image/")) return `<img src="${p.foto}" alt="">`;
  const letra = esc((p.descripcion || p.codigo || "?").slice(0, 1).toUpperCase());
  return `<span class="ph">${letra}</span>`;
}

let pintado = false;
function pedirPintado() {
  if (pintado) return;
  pintado = true;
  requestAnimationFrame(() => { pintado = false; pintar(); });
}

function pintar() {
  const activo = document.activeElement;
  const id = activo && activo.id;
  const sel = id ? activo.selectionStart : null;
  const main = $("main");
  if (!main) return;
  document.body.classList.toggle("con-carrito", state.fase === "listo" && ui.pantalla === "vender" && ui.carrito.length > 0);
  document.body.classList.toggle("login", state.fase !== "listo");
  main.innerHTML = vista();
  const tabs = $("tabs");
  if (tabs) tabs.innerHTML = barra();
  pintarSync();
  if (id) {
    const el = document.getElementById(id);
    if (el) {
      el.focus();
      try { if (sel != null) el.setSelectionRange(sel, sel); } catch (e) {}
    }
  }
}

function pintarSync() {
  const s = syncUI();
  const el = $("sync");
  if (!el) return;
  el.className = "sync " + s.clase;
  el.textContent = state.fase === "cargando" ? "Abriendo…" : s.texto;
}

function barra() {
  if (state.fase !== "listo") return "";
  const items = [["inicio", "Inicio"], ["vender", "Vender"], ["stock", "Stock"], ["pedidos", "Pedidos"], ["mas", "Más"]];
  return items.map(([id, nom]) => {
    const on = ui.pantalla === id || (id === "pedidos" && ui.pantalla === "pedido") || (id === "stock" && ui.pantalla === "producto");
    return `<button type="button" data-act="ir" data-p="${id}" class="${on ? "on" : ""}">${nom}</button>`;
  }).join("");
}

function vista() {
  if (state.fase === "cargando") return `<p class="muted">Abriendo…</p>`;
  if (state.fase === "login" || state.fase === "sin-permiso") return vistaLogin();
  const mapa = {
    inicio: vistaInicio, vender: vistaVender, stock: vistaStock, pedidos: vistaPedidos,
    pedido: vistaPedido, producto: vistaProducto, reposicion: vistaRepo, inventario: vistaInventario,
    finanzas: vistaFinanzas, importar: vistaImportar, mas: vistaMas,
  };
  return (mapa[ui.pantalla] || vistaInicio)() + (ui.sheet ? vistaSheet() : "");
}

function vistaLogin() {
  const local = esLocalHost()
    ? `<div class="card"><p class="small muted">Prueba en esta computadora, sin cuenta de Google.</p>
        <div class="chips">${EQUIPO.map((p) => `<button type="button" data-act="entrar-local" data-nombre="${esc(p.nombre)}">${esc(p.nombre)}</button>`).join("")}</div></div>`
    : "";
  const aviso = state.fase === "sin-permiso"
    ? `<div class="nota">${esc(state.usuario || state.email)} entró, pero esta app todavía no está habilitada. Tomás toca <b>Accesos</b> y elige Habilitar. Eso solo abre Bazar Ita Kua.</div>`
    : "";
  const error = state.errorIngreso ? `<p class="nota" role="alert">${esc(state.errorIngreso)}</p>` : "";
  const icono = enIconoIOS();
  const google = icono
    ? `<h2>Abrí en Safari para ingresar</h2>
       <p class="muted">Google no entra desde el ícono. Abrí Safari, entrá ahí, y después volvé a este ícono.</p>
       <div class="url-box">${esc(URL_ENTRADA)}</div>
       <a class="btn" href="x-safari-${esc(URL_ENTRADA)}">Abrir en Safari</a>
       <button type="button" class="btn-ghost" data-act="copiar-url">Copiar enlace</button>`
    : `<p class="muted">Entrá con tu cuenta de Google. La primera vez, Tomás te habilita.</p>
       <button class="btn" type="button" data-act="entrar-google">Entrar con Google</button>`;
  const claveTxt = icono
    ? "Si ya guardaste una clave de respaldo, podés entrar desde acá."
    : "Si Google falla, usá el correo y la clave de respaldo que guardaste.";
  return `<section class="login">
    <img class="logo" src="logo.png?v=2" alt="Bazar Ita Kua">
    <h1>Bazar Ita Kua</h1>
    ${aviso}
    ${error}
    ${google}
    <form id="formClave" class="card" style="text-align:left;margin-top:14px">
      <p class="small muted">${claveTxt}</p>
      <label class="f">Correo<input id="email" type="email" autocomplete="username" inputmode="email"></label>
      <label class="f">Clave<input id="clave" type="password" autocomplete="current-password"></label>
      <button class="btn-ghost" type="submit">Entrar con correo</button>
    </form>
    ${local}
    ${icono ? "" : `<p class="small muted">En el iPhone: Safari → Compartir → Agregar a inicio. La primera vez entrá en Safari, no desde el ícono.</p>`}
  </section>`;
}

function vistaInicio() {
  const hoy = ventasHoy();
  const totalHoy = hoy.reduce((s, v) => s + (Number(v.total) || 0), 0);
  const alerts = alertasStock();
  const cxc = porCobrar();
  const cxcTotal = cxc.reduce((s, v) => s + (Number(v.saldo) || 0), 0);
  const bal = balance();
  const falta = !state.config.importado && !state.productos.length;
  return `<h1>Hola, ${esc(state.usuario.split(" ")[0] || "")}</h1>
    <div class="hoy"><span>Ventas de hoy</span><b>${fmtGs(totalHoy)}</b><span>${hoy.length} ${hoy.length === 1 ? "venta" : "ventas"}</span></div>
    <div class="kpi">
      <button class="card" type="button" data-act="ir" data-p="reposicion" style="text-align:left"><b>${alerts.length}</b><span>Para reponer</span></button>
      <button class="card" type="button" data-act="ir" data-p="finanzas" style="text-align:left"><b>${fmtGs(cxcTotal)}</b><span>Por cobrar</span></button>
      <div class="card"><b>${fmtGs(bal.stockAlCosto)}</b><span>Stock al costo</span></div>
      <div class="card"><b>${fmtGs(bal.caja)}</b><span>Caja estimada</span></div>
    </div>
    ${falta ? `<div class="nota" style="margin-top:10px">Todavía no está la planilla. <button type="button" class="btn" data-act="ir" data-p="importar">Importar</button></div>` : ""}
    <div class="acciones" style="margin-top:12px">
      <button type="button" class="principal" data-act="ir" data-p="vender"><strong>Vender</strong><span>Cobrar en 2 toques</span></button>
      <button type="button" data-act="pedido-nuevo"><strong>Pedido</strong><span>Compra al proveedor</span></button>
      <button type="button" data-act="ir" data-p="stock"><strong>Stock</strong><span>${productosVivos().length} productos</span></button>
      <button type="button" data-act="ir" data-p="finanzas"><strong>Finanzas</strong><span>${esc(textoAlerta(bal.alerta))}</span></button>
    </div>`;
}

function buscarProductos(q) {
  const n = norm(q);
  const base = productosVivos();
  if (!n) return base.filter((p) => (p.stock || 0) > 0).slice(0, 30);
  return base.filter((p) => norm(p.codigo).includes(n) || norm(p.descripcion).includes(n) || norm(p.categoria).includes(n)).slice(0, 40);
}

function htmlResultados(q, act) {
  const lista = buscarProductos(q);
  if (!lista.length) {
    return `<p class="muted">No está «${esc(q)}». <button type="button" class="btn-ghost btn-mini" data-act="producto-nuevo" data-nombre="${esc(q)}">Crear producto</button></p>`;
  }
  return lista.map((p) => `<button type="button" class="item" data-act="${act}" data-id="${esc(p.id)}">
    ${foto(p)}<span class="txt"><strong>${esc(p.descripcion)}</strong><small>${esc(p.codigo)} · ${fmtGs(p.precio)} · stock ${p.stock || 0}</small></span>${badgeStock(p)}
  </button>`).join("");
}

function vistaVender() {
  const total = ui.carrito.reduce((s, it) => s + redondearGs(it.precio) * it.cant, 0);
  const lineas = ui.carrito.map((it) => {
    const p = state.productos.find((x) => x.id === it.productoId);
    if (!p) return "";
    return `<div class="row" style="margin-bottom:8px">
      <div class="grow"><strong>${esc(p.descripcion)}</strong><small class="muted">${esc(p.codigo)} · queda ${p.stock || 0}</small>
        <label class="f">Precio<input data-precio="${esc(p.id)}" inputmode="numeric" value="${redondearGs(it.precio)}"></label>
      </div>
      <div class="step">
        <button type="button" data-act="menos" data-id="${esc(p.id)}">−</button>
        <input data-cant="${esc(p.id)}" inputmode="numeric" value="${it.cant}">
        <button type="button" data-act="mas" data-id="${esc(p.id)}">+</button>
      </div>
    </div>`;
  }).join("");
  const hoy = ventasHoy();
  return `<div class="venta">
    <div>
      <h1>Vender</h1>
      <div class="buscar"><input id="q" placeholder="Buscar código o nombre" value="${esc(ui.q)}" autocomplete="off" enterkeyhint="search"></div>
      <div id="resultados">${htmlResultados(ui.q, "sumar")}</div>
      <button type="button" class="btn-ghost" data-act="toggle-hist">${ui.hist ? "Ocultar ventas" : "Ventas de hoy · " + hoy.length}</button>
      ${ui.hist ? htmlVentas(hoy) : ""}
    </div>
    <div class="carrito-panel" id="carrito">
      <strong>Ticket · ${fmtGs(total)}</strong>
      ${lineas || `<p class="small muted">Tocá un producto para sumarlo.</p>`}
      <div class="chips">
        ${["efectivo", "transferencia", "credito"].map((m) => `<button type="button" data-act="medio" data-m="${m}" class="${ui.medio === m ? "on" : ""}">${m === "efectivo" ? "Efectivo" : m === "transferencia" ? "Transferencia" : "Fiado"}</button>`).join("")}
      </div>
      ${ui.medio === "credito" ? `<label class="f">A nombre de<input id="cliente" value="${esc(ui.cliente)}" placeholder="Cliente"></label>` : ""}
      <button class="btn" type="button" data-act="cobrar" ${ui.carrito.length ? "" : "disabled"}>Cobrar ${fmtGs(total)}</button>
    </div>
  </div>`;
}

function htmlVentas(lista) {
  if (!lista.length) return `<p class="muted">Sin ventas.</p>`;
  return lista.slice().reverse().map((v) => `<div class="card">
    <div class="row"><div class="grow"><strong>${fmtGs(v.total)}</strong><small class="muted">${esc(v.medio)}${v.cliente ? " · " + esc(v.cliente) : ""} · ${esc(fmtCuando(v.createdAt))} · ${esc(v.por || "")}</small></div>
    ${v.anulado ? `<span class="badge bad">Anulada</span>` : `<button type="button" class="btn-ghost btn-mini" data-act="pedir-anular" data-tipo="venta" data-id="${esc(v.id)}">Anular</button>`}
    </div>
    <div class="small">${(v.items || []).map((it) => `${esc(it.cant)} × ${esc(it.descripcion)}`).join("<br>")}</div>
  </div>`).join("");
}

function vistaStock() {
  const n = norm(ui.qStock);
  let lista = productosVivos().filter((p) => !n || norm(p.codigo).includes(n) || norm(p.descripcion).includes(n) || norm(p.ubicacion).includes(n));
  lista = lista.slice().sort((a, b) => (a.descripcion || "").localeCompare(b.descripcion || "", "es"));
  let cuerpo = "";
  if (ui.vistaStock === "deposito") {
    const grupos = new Map();
    for (const p of lista) {
      const u = p.ubicacion || "Sin lugar";
      if (!grupos.has(u)) grupos.set(u, []);
      grupos.get(u).push(p);
    }
    for (const [lugar, items] of grupos) {
      const costo = items.reduce((s, p) => s + (p.stock || 0) * (p.costo || 0), 0);
      cuerpo += `<div class="lugar">${esc(lugar)} · ${fmtGs(costo)}</div>` + items.map(filaProducto).join("");
    }
  } else {
    cuerpo = lista.map(filaProducto).join("") || `<p class="muted">No hay productos.</p>`;
  }
  return `<div class="row"><h1 class="grow">Stock</h1><button type="button" class="btn btn-mini" data-act="producto-nuevo">+ Nuevo</button></div>
    <div class="buscar"><input id="qStock" placeholder="Buscar" value="${esc(ui.qStock)}" autocomplete="off"></div>
    <div class="chips">
      <button type="button" data-act="vista-stock" data-v="lista" class="${ui.vistaStock === "lista" ? "on" : ""}">Lista</button>
      <button type="button" data-act="vista-stock" data-v="deposito" class="${ui.vistaStock === "deposito" ? "on" : ""}">Depósito</button>
    </div>
    ${cuerpo}`;
}

function filaProducto(p) {
  const abierto = ui.abierto === p.id;
  const mg = margenDe(p.precio, p.costo);
  return `<div class="card">
    <button type="button" class="item" style="border:0;padding:0;margin:0" data-act="abrir" data-id="${esc(p.id)}">
      ${foto(p)}<span class="txt"><strong>${esc(p.descripcion)}</strong><small>${esc(p.codigo)} · ${esc(p.categoria || "General")} · ${esc(p.ubicacion || "Sin lugar")}<br>Costo ${fmtGs(p.costo)} · Venta ${fmtGs(p.precio)} · Margen ${fmtPct(mg)} · Stock ${p.stock || 0}</small></span>${badgeStock(p)}
    </button>
    ${abierto ? `<div class="grid-2" style="margin-top:8px">
      <label class="f">Precio de venta<input data-campo="precio" data-id="${esc(p.id)}" inputmode="numeric" value="${p.precio || 0}"></label>
      <label class="f">Mínimo<input data-campo="minimo" data-id="${esc(p.id)}" inputmode="numeric" value="${p.minimo || 0}"></label>
      <label class="f">Lugar<input data-campo="ubicacion" data-id="${esc(p.id)}" value="${esc(p.ubicacion || "")}"></label>
      <label class="f">Categoría<input data-campo="categoria" data-id="${esc(p.id)}" value="${esc(p.categoria || "")}"></label>
    </div>
    <label class="f">Foto<input type="file" accept="image/*" data-foto="${esc(p.id)}"></label>
    <div class="row">
      <button type="button" class="btn-ghost btn-mini" data-act="ir-producto" data-id="${esc(p.id)}">Editar</button>
      <button type="button" class="btn-ghost btn-mini" data-act="pedir-anular" data-tipo="producto" data-id="${esc(p.id)}">Dar de baja</button>
    </div>` : ""}
  </div>`;
}

function vistaProducto() {
  const nuevo = !ui.productoId;
  const p = nuevo ? (ui.form || {}) : (state.productos.find((x) => x.id === ui.productoId) || {});
  const f = ui.form || p;
  return `<h1>${nuevo ? "Nuevo producto" : "Producto"}</h1>
    <label class="f">Código<input id="pcod" value="${esc(f.codigo || "")}" autocapitalize="characters"></label>
    <label class="f">Descripción<input id="pdesc" value="${esc(f.descripcion || "")}"></label>
    <div class="grid-2">
      <label class="f">Categoría<input id="pcat" value="${esc(f.categoria || "")}"></label>
      <label class="f">Lugar<input id="plugar" value="${esc(f.ubicacion || state.config.ubicacion || "Depósito")}"></label>
      <label class="f">Costo Gs.<input id="pcosto" inputmode="numeric" value="${f.costo || ""}"></label>
      <label class="f">Precio de venta<input id="pprecio" inputmode="numeric" value="${f.precio || ""}"></label>
      <label class="f">Stock<input id="pstock" inputmode="numeric" value="${nuevo ? (f.stock || "") : (p.stock || 0)}" ${nuevo ? "" : "readonly"}></label>
      <label class="f">Mínimo<input id="pmin" inputmode="numeric" value="${f.minimo || 0}"></label>
    </div>
    <p class="small muted">${nuevo ? "Si cargás stock, queda como entrada." : "El stock se cambia con un conteo o un ajuste."}</p>
    <label class="f">Foto<input id="pfoto" type="file" accept="image/*"></label>
    ${f.foto ? `<img src="${f.foto}" alt="" style="width:96px;height:96px;object-fit:cover;border-radius:12px">` : ""}
    <button class="btn" type="button" data-act="guardar-producto">Guardar</button>
    ${nuevo ? "" : `<button class="btn-ghost" type="button" data-act="ajuste-abrir" data-id="${esc(p.id)}">Ajustar stock</button>`}`;
}

function vistaPedidos() {
  const lista = state.pedidos.slice().sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
  return `<div class="row"><h1 class="grow">Pedidos</h1><button type="button" class="btn btn-mini" data-act="pedido-nuevo">+ Nuevo</button></div>
    ${lista.map((p) => `<button type="button" class="card" style="width:100%;text-align:left" data-act="abrir-pedido" data-id="${esc(p.id)}">
      <div class="row"><strong class="grow">${esc(p.titulo || p.proveedor || "Pedido")}</strong>${badgeEstado(p.anulado ? "anulado" : p.estado)}</div>
      <small class="muted">${esc(fmtFecha(p.fecha))} · ${esc(p.proveedor || "")} · ${p.moneda || "USD"} ${p.cotizacion || ""} · ${fmtGs(p.costoTotalGs)} · ${(p.lineas || []).length} líneas</small>
    </button>`).join("") || `<p class="muted">Todavía no hay pedidos.</p>`}`;
}

function vistaPedido() {
  const b = ui.borrador;
  if (!b) return `<p class="muted">Elegí un pedido.</p><button class="btn" type="button" data-act="pedido-nuevo">Nuevo pedido</button>`;
  const cerrado = b.estado === "recibido" || b.anulado;
  const tot = totalesPedido(b.lineas || [], b.transferencia);
  const lineaHTML = (l, i) => `<div class="card">
    ${l.codigo || l.descripcion ? `<strong>${esc(l.descripcion || "Línea")}</strong> <small class="muted">${esc(l.codigo)}</small>` : `<div class="grid-2">
      <label class="f">Código<input data-linea="codigo" data-i="${i}" value="${esc(l.codigo || "")}" ${cerrado ? "readonly" : ""}></label>
      <label class="f">Descripción<input data-linea="descripcion" data-i="${i}" value="${esc(l.descripcion || "")}" ${cerrado ? "readonly" : ""}></label>
    </div>`}
    <div class="grid-3">
      <label class="f">Cajas<input data-linea="cajas" data-i="${i}" inputmode="numeric" value="${l.cajas ?? ""}" ${cerrado ? "readonly" : ""}></label>
      <label class="f">Unid./caja<input data-linea="unidCaja" data-i="${i}" inputmode="numeric" value="${l.unidCaja ?? ""}" ${cerrado ? "readonly" : ""}></label>
      <label class="f">${b.moneda === "GS" ? "Costo Gs./u" : "Costo USD/u"}<input data-linea="${b.moneda === "GS" ? "costoGs" : "costoUsd"}" data-i="${i}" inputmode="decimal" value="${b.moneda === "GS" ? (l.costoGs ?? "") : (l.costoUsd ?? "")}" ${cerrado ? "readonly" : ""}></label>
    </div>
    <p class="small">${l.unidades || 0} u · final ${fmtGs(l.costoFinalGs)}/u · venta ${fmtGs(l.precioVenta)} · línea ${fmtGs(l.totalFinalGs)}</p>
    ${cerrado ? "" : `<button type="button" class="btn-ghost btn-mini" data-act="quitar-linea" data-i="${i}">Quitar</button>`}
  </div>`;
  const busca = cerrado ? "" : `<div class="buscar"><input id="qPed" placeholder="Sumar producto" value="${esc(ui.qPed)}" autocomplete="off"></div>
    <div id="resPed">${ui.qPed ? htmlResultados(ui.qPed, "sumar-pedido") : ""}</div>
    <button type="button" class="btn-ghost" data-act="linea-vacia">+ Línea sin catálogo</button>`;
  const notas = (b.notas || []).map((n) => `<p class="nota">${esc(n)}</p>`).join("");
  return `<button type="button" class="btn-ghost btn-mini" data-act="ir" data-p="pedidos">← Pedidos</button>
    <div class="row"><h1 class="grow">${esc(b.titulo || "Pedido")}</h1>${badgeEstado(b.anulado ? "anulado" : b.estado)}</div>
    ${notas}
    <div class="grid-2">
      <label class="f">Proveedor<input id="pedProv" value="${esc(b.proveedor || "")}" ${cerrado ? "readonly" : ""}></label>
      <label class="f">Fecha<input id="pedFecha" type="date" value="${esc(b.fecha || "")}" ${cerrado ? "readonly" : ""}></label>
      <label class="f">N° pedido<input id="pedNum" value="${esc(b.numero || "")}" ${cerrado ? "readonly" : ""}></label>
      <label class="f">Título<input id="pedTitulo" value="${esc(b.titulo || "")}" placeholder="Ej.: Noviembre" ${cerrado ? "readonly" : ""}></label>
    </div>
    <div class="chips">
      <button type="button" data-act="moneda" data-m="USD" class="${b.moneda === "USD" ? "on" : ""}" ${cerrado ? "disabled" : ""}>USD</button>
      <button type="button" data-act="moneda" data-m="GS" class="${b.moneda === "GS" ? "on" : ""}" ${cerrado ? "disabled" : ""}>Gs.</button>
    </div>
    <div class="grid-3">
      ${b.moneda === "USD" ? `<label class="f">Cotización<input id="pedCot" inputmode="numeric" value="${b.cotizacion || ""}" ${cerrado ? "readonly" : ""}></label>` : ""}
      <label class="f">Transporte %<input id="pedTrans" inputmode="decimal" value="${Math.round((Number(b.transportePct) || 0) * 1000) / 10}" ${cerrado ? "readonly" : ""}></label>
      <label class="f">Margen %<input id="pedMargen" inputmode="decimal" value="${Math.round((Number(b.margen) || 0) * 1000) / 10}" ${cerrado ? "readonly" : ""}></label>
      <label class="f">Transferencia Gs.<input id="pedPago" inputmode="numeric" value="${b.transferencia || ""}" ${cerrado ? "readonly" : ""}></label>
    </div>
    ${(b.lineas || []).map(lineaHTML).join("")}
    ${busca}
    <div class="card">
      <div class="row"><span class="grow">Mercadería</span><b>${fmtGs(tot.mercaderiaGs)}</b></div>
      <div class="row"><span class="grow">Transporte</span><b>${fmtGs(tot.transporteGs)}</b></div>
      <div class="row"><span class="grow">Costo total</span><b>${fmtGs(tot.costoTotalGs)}</b></div>
      <div class="row"><span class="grow">${tot.saldoFavorGs >= 0 ? "Saldo a favor" : "Falta pagar"}</span><b>${fmtGs(Math.abs(tot.saldoFavorGs))}</b></div>
    </div>
    ${cerrado ? "" : `<button class="btn" type="button" data-act="guardar-pedido">Guardar</button>
      <div class="chips" style="margin-top:8px">
        <button type="button" data-act="estado" data-e="borrador">Borrador</button>
        <button type="button" data-act="estado" data-e="pedido">Pedido</button>
        <button type="button" data-act="estado" data-e="en_transito">En tránsito</button>
        <button type="button" data-act="recibir">Recibir</button>
      </div>`}
    ${b.anulado ? "" : `<button class="btn-bad" type="button" data-act="pedir-anular" data-tipo="pedido" data-id="${esc(b.id)}">Anular</button>`}`;
}

function vistaRepo() {
  const lista = productosVivos().filter((p) => sugeridoReposicion(p) > 0)
    .sort((a, b) => (a.stock || 0) - (b.stock || 0));
  return `<h1>Reposición</h1>
    <p class="muted">Productos en el mínimo o por debajo. El mínimo 0 no alerta: todavía no definiste el punto de pedido.</p>
    ${lista.length ? `<button class="btn" type="button" data-act="armar-repo">Armar pedido (${lista.length})</button>` : `<p class="muted">Nada para reponer.</p>`}
    ${lista.map((p) => `<div class="card row">
      <div class="grow"><strong>${esc(p.descripcion)}</strong><small class="muted">${esc(p.codigo)} · stock ${p.stock || 0} · mínimo ${p.minimo || 0}</small></div>
      <div><span class="badge mid">Pedir ${sugeridoReposicion(p)}</span></div>
    </div>`).join("")}`;
}

function vistaInventario() {
  const movs = state.movimientos.slice().sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || ""))).slice(0, 40);
  const conteo = ui.conteo;
  let cuerpo = "";
  if (!conteo) {
    cuerpo = `<button class="btn" type="button" data-act="conteo-nuevo">Empezar conteo</button>`;
  } else {
    const lista = productosVivos().slice().sort((a, b) => (a.descripcion || "").localeCompare(b.descripcion || "", "es"));
    cuerpo = `<p class="small muted">Dejá en blanco lo que no contaste. Solo se ajusta lo que escribas.</p>` +
      lista.map((p) => `<label class="f">${esc(p.descripcion)} <span class="muted">sistema ${p.stock || 0}</span>
        <input data-conteo="${esc(p.id)}" inputmode="numeric" placeholder="Contado" value="${esc(conteo.items[p.id] ?? "")}"></label>`).join("") +
      `<button class="btn" type="button" data-act="conteo-cerrar">Cerrar conteo y ajustar</button>
       <button class="btn-ghost" type="button" data-act="conteo-cancelar">Cancelar</button>`;
  }
  return `<h1>Inventario</h1>${cuerpo}
    <h2>Movimientos</h2>
    ${movs.map((m) => `<div class="card">
      <strong>${esc(m.descripcion || m.codigo)}</strong> ${m.cantidad > 0 ? "+" : ""}${m.cantidad}
      <span class="badge ${m.tipo === "entrada" ? "ok" : m.tipo === "salida" ? "bad" : "mid"}">${esc(m.tipo)}</span>
      <div class="small muted">${esc(fmtCuando(m.createdAt))} · ${esc(m.por || "")} · ${esc(m.nota || "")}</div>
    </div>`).join("") || `<p class="muted">Sin movimientos.</p>`}`;
}

function vistaFinanzas() {
  const bal = balance();
  const cls = bal.alerta === "ALTO RIESGO" ? "bad" : bal.alerta === "DENTRO DEL LIMITE" ? "ok" : "mid";
  const cxc = porCobrar();
  const gastos = state.gastos.filter((g) => !g.anulado).slice().reverse().slice(0, 12);
  const caps = state.capital.filter((c) => !c.anulado).slice().reverse().slice(0, 12);
  const fila = (nom, val) => `<div class="row"><span class="grow">${nom}</span><b class="num">${typeof val === "number" || val === 0 ? fmtGs(val) : val}</b></div>`;
  return `<h1>Finanzas</h1>
    <div class="chips">
      <button type="button" data-act="mes" data-m="" class="${ui.mes === "" ? "on" : ""}">Acumulado</button>
      <button type="button" data-act="mes" data-m="este" class="${ui.mes === "este" ? "on" : ""}">Este mes</button>
    </div>
    <label class="f">Mes<input id="mes" type="month" value="${ui.mes && ui.mes !== "este" ? ui.mes : ""}"></label>
    <div class="nota ${cls === "ok" ? "" : ""}"><b class="badge ${cls}">${esc(textoAlerta(bal.alerta))}</b>
      <span class="small"> El 25 % es un tope interno. La caja supone que arrancaron sin otra plata ni deudas: completen el capital y concilien.</span></div>
    <h2>Capital y liquidez</h2>
    <div class="card">
      ${fila("Capital inicial", bal.capitalInicial == null ? "—" : bal.capitalInicial)}
      ${fila("Aportes", bal.aportes)}
      ${fila("Retiros", bal.retiros)}
      ${fila("Capital propio", bal.capitalPropio == null ? "—" : bal.capitalPropio)}
      ${fila("Inversión acumulada", bal.inversion == null ? "—" : bal.inversion)}
      ${fila("Stock al costo", bal.stockAlCosto)}
      ${fila("Caja y bancos", bal.caja)}
      ${fila("Cuentas por cobrar", bal.cuentasPorCobrar)}
    </div>
    <h2>Ventas y resultado ${ui.mes ? "del período" : ""}</h2>
    <div class="card">
      ${fila("Facturación real", bal.facturacion)}
      ${fila("Costo vendido", bal.costoVendido)}
      ${fila("Ganancia bruta", bal.gananciaBruta)}
      ${fila("Gastos", bal.gastos)}
      ${fila("Ganancia neta", bal.gananciaNeta)}
      ${fila("Venta potencial de compras", bal.ventaPotencial)}
      ${fila("Ganancia potencial", bal.gananciaPotencial)}
      <div class="row"><span class="grow">Rentabilidad potencial</span><b>${fmtPct(bal.rentabilidad)}</b></div>
    </div>
    <h2>Proveedores y deudas</h2>
    <div class="card">
      ${fila("Pagos a proveedores", bal.pagosProveedores)}
      ${fila("Deuda proveedor", bal.deudaProveedor)}
      ${fila("Anticipo proveedor", bal.anticipoProveedor)}
      ${fila("Préstamos recibidos", bal.prestamos)}
      ${fila("Capital de préstamo pagado", bal.pagoPrestamo)}
      ${fila("Deuda financiera", bal.deudaFinanciera)}
      ${fila("Deuda total", bal.deudaTotal)}
      ${fila("Límite por capital", bal.limite == null ? "—" : bal.limite)}
      ${fila("Capacidad adicional", bal.capacidad == null ? "—" : bal.capacidad)}
      <div class="row"><span class="grow">Uso del límite</span><b>${fmtPct(bal.uso)}</b></div>
    </div>
    <h2>Completar</h2>
    <div class="card">
      <label class="f">Capital inicial<input id="capIni" inputmode="numeric" value="${state.config.capitalInicial ?? ""}" placeholder="Gs."></label>
      <label class="f">Reserva mínima de caja<input id="capRes" inputmode="numeric" value="${state.config.reservaMinima ?? ""}"></label>
      <label class="f">Pagos próximos 30 días<input id="capProx" inputmode="numeric" value="${state.config.pagosProximos ?? ""}"></label>
      <label class="f">Límite deuda / capital %<input id="capLim" inputmode="decimal" value="${Math.round((Number(state.config.limiteDeuda) || 0.25) * 100)}"></label>
      <button class="btn" type="button" data-act="guardar-config">Guardar</button>
    </div>
    <h2>Gasto</h2>
    <div class="card">
      <div class="grid-2">
        <label class="f">Monto<input id="gasMonto" inputmode="numeric" placeholder="Gs."></label>
        <label class="f">Categoría<select id="gasCat">
          ${["Alquiler", "Flete", "Servicios", "Sueldos", "Intereses", "Embalaje", "Otro"].map((c) => `<option>${c}</option>`).join("")}
        </select></label>
      </div>
      <label class="f">Nota<input id="gasNota" placeholder="Opcional"></label>
      <button class="btn" type="button" data-act="guardar-gasto">Cargar gasto</button>
    </div>
    ${gastos.map((g) => `<div class="card row"><div class="grow"><strong>${fmtGs(g.monto)}</strong><small class="muted">${esc(g.categoria)} · ${esc(fmtFecha(g.fecha))} · ${esc(g.nota || "")} · ${esc(g.por || "")}</small></div>
      <button type="button" class="btn-ghost btn-mini" data-act="pedir-anular" data-tipo="gasto" data-id="${esc(g.id)}">Anular</button></div>`).join("")}
    <h2>Aporte, retiro o préstamo</h2>
    <div class="card">
      <label class="f">Tipo<select id="movTipo">
        <option value="aporte">Aporte</option>
        <option value="retiro">Retiro</option>
        <option value="prestamo">Préstamo recibido</option>
        <option value="pago_prestamo">Pago de capital del préstamo</option>
        <option value="pago_proveedor">Pago extra a proveedor</option>
      </select></label>
      <label class="f">Monto<input id="movMonto" inputmode="numeric"></label>
      <label class="f">Nota<input id="movNota"></label>
      <button class="btn" type="button" data-act="guardar-capital">Guardar</button>
    </div>
    ${caps.map((c) => `<div class="card row"><div class="grow"><strong>${fmtGs(c.monto)}</strong><small class="muted">${esc(c.tipo)} · ${esc(fmtFecha(c.fecha))} · ${esc(c.nota || "")}</small></div>
      <button type="button" class="btn-ghost btn-mini" data-act="pedir-anular" data-tipo="capital" data-id="${esc(c.id)}">Anular</button></div>`).join("")}
    <h2>Por cobrar</h2>
    ${cxc.map((v) => `<div class="card">
      <strong>${esc(v.cliente || "Sin nombre")}</strong> · ${fmtGs(v.saldo)}
      <div class="small muted">Venta ${fmtGs(v.total)} · ${esc(fmtFecha(v.fecha))}</div>
      <button type="button" class="btn" data-act="cobro-abrir" data-id="${esc(v.id)}">Cobrar</button>
    </div>`).join("") || `<p class="muted">No hay fiados pendientes.</p>`}
    <p class="small muted">Los intereses del préstamo van en Gastos. Acá el pago del préstamo es solo capital.</p>`;
}

function vistaImportar() {
  const u = state.config.ultimoImport;
  return `<h1>Importar</h1>
    <p>La planilla de arranque carga los pedidos de la hoja Pedidos (noviembre, diciembre y el del 8/9) como recibidos, y arma el stock.</p>
    <button class="btn" type="button" data-act="importar-arranque">Importar planilla de arranque</button>
    <h2>Otra planilla parecida</h2>
    <input id="archivo" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet">
    ${u ? `<div class="card"><strong>Última importación</strong><p>${esc(u.origen || "")}<br>${u.productos} productos en el catálogo<br>Stock al costo ${fmtGs(u.stockAlCosto)}<br>${u.pedidos} pedidos nuevos</p></div>` : ""}
    ${(ui.avisos || []).map((a) => `<p class="nota">${esc(a)}</p>`).join("")}`;
}

function vistaMas() {
  const links = [
    ["reposicion", "Reposición"],
    ["inventario", "Inventario y movimientos"],
    ["finanzas", "Finanzas"],
    ["importar", "Importar Excel"],
  ];
  return `<h1>Más</h1>
    ${links.map(([p, n]) => `<button type="button" class="card" style="width:100%;text-align:left" data-act="ir" data-p="${p}"><strong>${n}</strong></button>`).join("")}
    <div class="card"><strong>${esc(state.usuario)}</strong><p class="small muted">${esc(state.email || (state.modo === "local" ? "Sesión de prueba en esta computadora" : ""))}</p>
      <button type="button" class="btn-ghost" data-act="salir">Salir</button></div>
    <p class="small muted">Para el ícono del iPhone: Safari → Compartir → Agregar a inicio.<br>App ${esc(APP_VERSION)}</p>`;
}

function vistaSheet() {
  const s = ui.sheet;
  if (!s) return "";
  if (s.tipo === "motivo") {
    return `<div class="velo"><div class="caja"><h2>${esc(s.titulo || "Anular")}</h2>
      <label class="f">Motivo<input id="motivo" placeholder="¿Por qué?"></label>
      <button class="btn-bad" type="button" data-act="confirmar-anulacion">Anular</button>
      <button class="btn-ghost" type="button" data-act="cerrar-sheet">Volver</button></div></div>`;
  }
  if (s.tipo === "cobro") {
    const v = state.ventas.find((x) => x.id === s.id);
    return `<div class="velo"><div class="caja"><h2>Cobrar ${esc(v?.cliente || "")}</h2>
      <p>Saldo ${fmtGs(v?.saldo || 0)}</p>
      <label class="f">Monto<input id="cobroMonto" inputmode="numeric" value="${v?.saldo || 0}"></label>
      <div class="chips">
        <button type="button" data-act="medio-cobro" data-m="efectivo" class="${s.medio !== "transferencia" ? "on" : ""}">Efectivo</button>
        <button type="button" data-act="medio-cobro" data-m="transferencia" class="${s.medio === "transferencia" ? "on" : ""}">Transferencia</button>
      </div>
      <button class="btn" type="button" data-act="cobro-guardar">Guardar cobro</button>
      <button class="btn-ghost" type="button" data-act="cerrar-sheet">Volver</button></div></div>`;
  }
  if (s.tipo === "ajuste") {
    const p = state.productos.find((x) => x.id === s.id);
    return `<div class="velo"><div class="caja"><h2>Ajustar ${esc(p?.descripcion || "")}</h2>
      <p class="muted">Sistema: ${p?.stock || 0}</p>
      <label class="f">Cantidad contada<input id="ajusteCant" inputmode="numeric"></label>
      <label class="f">Motivo<input id="ajusteMotivo" placeholder="Rotura, conteo…"></label>
      <button class="btn" type="button" data-act="ajuste-guardar">Ajustar</button>
      <button class="btn-ghost" type="button" data-act="cerrar-sheet">Volver</button></div></div>`;
  }
  return "";
}

function leerPedidoForm() {
  const b = ui.borrador;
  if (!b || b.estado === "recibido" || b.anulado) return;
  const prov = $("pedProv"); if (prov) b.proveedor = prov.value.trim();
  const fecha = $("pedFecha"); if (fecha) b.fecha = fecha.value;
  const num = $("pedNum"); if (num) b.numero = num.value.trim();
  const tit = $("pedTitulo"); if (tit) b.titulo = tit.value.trim();
  const cot = $("pedCot"); if (cot) b.cotizacion = redondearGs(cot.value);
  const tr = $("pedTrans"); if (tr) b.transportePct = (Number(String(tr.value).replace(",", ".")) || 0) / 100;
  const mg = $("pedMargen"); if (mg) b.margen = (Number(String(mg.value).replace(",", ".")) || 0) / 100;
  const pago = $("pedPago"); if (pago) b.transferencia = redondearGs(pago.value);
  recalcularPedido();
}

function recalcularPedido() {
  const b = ui.borrador;
  if (!b) return;
  b.lineas = (b.lineas || []).map((l) => {
    const calc = lineaPedido({
      cajas: l.cajas, unidCaja: l.unidCaja, costoUsd: l.costoUsd, costoGs: l.costoGs,
      moneda: b.moneda, cotizacion: b.cotizacion, transportePct: b.transportePct, margen: b.margen,
    });
    return { ...l, ...calc, precioVenta: l.precioManual ? redondearGs(l.precioVenta) : calc.precioVenta };
  });
  Object.assign(b, totalesPedido(b.lineas, b.transferencia));
}

async function persistirPedido() {
  leerPedidoForm();
  const b = ui.borrador;
  b.por = b.por || state.usuario;
  b.createdAt = b.createdAt || new Date().toISOString();
  if (!b.titulo) b.titulo = b.proveedor || "Pedido";
  await guardar("pedidos", { ...b });
  const cfg = state.config;
  await guardar("config", { ...cfg, id: "app", cotizacion: b.cotizacion || cfg.cotizacion, transporte: b.transportePct || cfg.transporte, proveedor: b.proveedor || cfg.proveedor, margen: b.margen, moneda: b.moneda });
}

async function recibir() {
  leerPedidoForm();
  const b = ui.borrador;
  if (!b.lineas.length) { toast("Sumá productos"); return; }
  if (b.stockAplicado) { toast("Ya se recibió"); return; }
  const pares = [];
  const ahora = new Date().toISOString();
  for (const l of b.lineas) {
    if (!l.codigo && !l.descripcion) continue;
    if (!(l.unidades > 0)) { toast("Hay una línea sin unidades"); return; }
    let p = l.productoId ? state.productos.find((x) => x.id === l.productoId) : null;
    if (!p && l.codigo) p = state.productos.find((x) => norm(x.codigo) === norm(l.codigo));
    const antes = p ? (p.stock || 0) : 0;
    const costo = promedioPonderado(antes, p ? p.costo : 0, l.unidades, l.costoFinalGs);
    const id = p ? p.id : idProducto(l.codigo || l.descripcion);
    const doc = {
      ...(p || {}),
      id,
      codigo: l.codigo || (p && p.codigo) || id,
      descripcion: l.descripcion || (p && p.descripcion) || l.codigo,
      categoria: (p && p.categoria) || l.categoria || adivinarCategoria(l.descripcion),
      costo,
      precio: p && p.precioManual ? p.precio : (l.precioVenta || (p && p.precio) || 0),
      precioManual: !!(p && p.precioManual),
      stock: antes + l.unidades,
      minimo: p ? p.minimo || 0 : 0,
      ubicacion: (p && p.ubicacion) || state.config.ubicacion || "Depósito",
      unidCaja: l.unidCaja || (p && p.unidCaja) || 1,
      costoUsd: l.costoUsd || (p && p.costoUsd) || null,
      foto: (p && p.foto) || "",
      activo: true,
      por: state.usuario,
      createdAt: (p && p.createdAt) || ahora,
    };
    l.productoId = id;
    pares.push({ col: "productos", doc });
    pares.push({ col: "movimientos", doc: {
      id: nid("m"), fecha: b.fecha || fechaISO(), tipo: "entrada", productoId: id,
      codigo: doc.codigo, descripcion: doc.descripcion, cantidad: l.unidades,
      costoUnitario: l.costoFinalGs, refTipo: "pedido", refId: b.id,
      nota: "Recepción " + (b.titulo || ""), por: state.usuario, createdAt: ahora,
    }});
    const enMem = state.productos.find((x) => x.id === id);
    if (enMem) Object.assign(enMem, doc);
    else state.productos.push(doc);
  }
  b.estado = "recibido";
  b.stockAplicado = true;
  b.recibidoEl = ahora;
  b.recibidoPor = state.usuario;
  pares.push({ col: "pedidos", doc: { ...b } });
  await guardarVarios(pares);
  toast("Recibido. El stock ya subió.");
  pintar();
}

async function anular(tipo, id, motivo) {
  const ahora = new Date().toISOString();
  const marca = { anulado: true, motivo, anuladoPor: state.usuario, anuladoEl: ahora };
  if (tipo === "venta") {
    const v = state.ventas.find((x) => x.id === id);
    if (!v || v.anulado) return;
    const pares = [];
    for (const it of v.items || []) {
      const p = state.productos.find((x) => x.id === it.productoId);
      if (!p) continue;
      const stock = (p.stock || 0) + it.cant;
      pares.push({ col: "productos", doc: { ...p, stock } });
      pares.push({ col: "movimientos", doc: {
        id: nid("m"), fecha: fechaISO(), tipo: "ajuste", productoId: p.id, codigo: p.codigo,
        descripcion: p.descripcion, cantidad: it.cant, costoUnitario: null, refTipo: "anulacion",
        refId: v.id, nota: "Anulación de venta: " + motivo, por: state.usuario, createdAt: ahora,
      }});
    }
    for (const c of state.cobros) {
      if (c.ventaId === v.id && !c.anulado) pares.push({ col: "cobros", doc: { ...c, ...marca } });
    }
    pares.push({ col: "ventas", doc: { ...v, ...marca, saldo: 0 } });
    await guardarVarios(pares);
    toast("Venta anulada");
  } else if (tipo === "pedido") {
    const p = state.pedidos.find((x) => x.id === id) || ui.borrador;
    if (!p || p.anulado) return;
    const pares = [];
    if (p.stockAplicado) {
      for (const l of p.lineas || []) {
        const prod = state.productos.find((x) => x.id === l.productoId);
        if (!prod) continue;
        const stock = (prod.stock || 0) - (l.unidades || 0);
        const costo = revertirCosto(prod.stock || 0, prod.costo || 0, l.unidades || 0, l.costoFinalGs || 0);
        pares.push({ col: "productos", doc: { ...prod, stock, costo } });
        pares.push({ col: "movimientos", doc: {
          id: nid("m"), fecha: fechaISO(), tipo: "salida", productoId: prod.id, codigo: prod.codigo,
          descripcion: prod.descripcion, cantidad: -(l.unidades || 0), costoUnitario: l.costoFinalGs,
          refTipo: "anulacion", refId: p.id, nota: "Anulación de recepción: " + motivo,
          por: state.usuario, createdAt: ahora,
        }});
      }
    }
    const doc = { ...p, ...marca, estado: "anulado", stockAplicado: false };
    pares.push({ col: "pedidos", doc });
    ui.borrador = doc;
    await guardarVarios(pares);
    toast("Pedido anulado");
  } else if (tipo === "gasto") {
    const g = state.gastos.find((x) => x.id === id);
    if (g) await guardar("gastos", { ...g, ...marca });
  } else if (tipo === "capital") {
    const c = state.capital.find((x) => x.id === id);
    if (c) await guardar("capital", { ...c, ...marca });
  } else if (tipo === "producto") {
    const p = state.productos.find((x) => x.id === id);
    if (p) await guardar("productos", { ...p, activo: false, ...marca });
    toast("Producto dado de baja");
  }
}

async function aplicarBloques(bloques, origen) {
  const pack = documentosDeBloques(bloques, {
    por: state.usuario,
    pedidosYa: state.pedidos.map((p) => p.id),
    productosYa: state.productos,
  });
  ui.avisos = pack.avisos;
  if (!pack.pedidos.length) {
    toast("Esos pedidos ya estaban");
    pintar();
    return;
  }
  const mapa = new Map(state.productos.map((p) => [p.id, p]));
  for (const p of pack.productos) mapa.set(p.id, p);
  const stockAlCosto = [...mapa.values()].reduce((s, p) => s + (Number(p.stock) || 0) * (Number(p.costo) || 0), 0);
  const pares = [
    ...pack.productos.map((doc) => ({ col: "productos", doc })),
    ...pack.pedidos.map((doc) => ({ col: "pedidos", doc })),
    ...pack.movimientos.map((doc) => ({ col: "movimientos", doc })),
    { col: "config", doc: { ...state.config, id: "app", importado: true, ultimoImport: {
      origen, cuando: new Date().toISOString(), productos: mapa.size, pedidos: pack.pedidos.length, stockAlCosto,
    } } },
  ];
  await guardarVarios(pares);
  toast(`${pack.productos.length} productos · stock ${fmtGs(stockAlCosto)}`);
  pintar();
}

async function importarArranque() {
  toast("Leyendo la planilla…");
  const res = await fetch("./Pedidos_ItaKua.xlsx", { cache: "no-store" });
  if (!res.ok) throw new Error("No se encontró la planilla");
  const buf = await res.arrayBuffer();
  const { bloques } = leerArrayBuffer(buf);
  await aplicarBloques(bloques, "Pedidos_ItaKua.xlsx");
}

async function cobrar() {
  if (!ui.carrito.length) return;
  if (ui.medio === "credito" && !ui.cliente.trim()) { toast("¿A nombre de quién?"); return; }
  const ahora = new Date().toISOString();
  const ventaId = nid("v");
  const items = [];
  const pares = [];
  let total = 0;
  let costo = 0;
  const bajos = [];
  for (const it of ui.carrito) {
    const p = state.productos.find((x) => x.id === it.productoId);
    if (!p) continue;
    const cant = Math.max(1, Math.round(Number(it.cant) || 1));
    const precio = redondearGs(it.precio);
    items.push({ productoId: p.id, codigo: p.codigo, descripcion: p.descripcion, cant, precio, costo: p.costo || 0 });
    total += precio * cant;
    costo += (p.costo || 0) * cant;
    const stock = (p.stock || 0) - cant;
    if (stock < 0) bajos.push(p.descripcion);
    pares.push({ col: "productos", doc: { ...p, stock } });
    pares.push({ col: "movimientos", doc: {
      id: nid("m"), fecha: fechaISO(), tipo: "salida", productoId: p.id, codigo: p.codigo,
      descripcion: p.descripcion, cantidad: -cant, costoUnitario: p.costo || 0,
      refTipo: "venta", refId: ventaId, nota: "Venta", por: state.usuario, createdAt: ahora,
    }});
  }
  if (!items.length) return;
  if (total <= 0) { toast("El total es 0"); return; }
  pares.push({ col: "ventas", doc: {
    id: ventaId, fecha: fechaISO(), items, total: redondearGs(total), costo: redondearGs(costo),
    medio: ui.medio, cliente: ui.medio === "credito" ? ui.cliente.trim() : "",
    saldo: ui.medio === "credito" ? redondearGs(total) : 0,
    anulado: false, por: state.usuario, createdAt: ahora,
  }});
  ui.carrito = [];
  ui.cliente = "";
  guardarCarrito();
  await guardarVarios(pares);
  toast(bajos.length ? "Vendido. Quedó en negativo: " + bajos[0] : "Venta guardada · " + fmtGs(total));
}

function sumar(id) {
  const p = state.productos.find((x) => x.id === id);
  if (!p || p.activo === false) return;
  const ya = ui.carrito.find((x) => x.productoId === id);
  if (ya) ya.cant += 1;
  else ui.carrito.push({ productoId: id, cant: 1, precio: p.precio || 0 });
  ui.q = "";
  guardarCarrito();
  pintar();
}

function cambiarCant(id, cant) {
  const it = ui.carrito.find((x) => x.productoId === id);
  if (!it) return;
  it.cant = cant;
  if (it.cant <= 0) ui.carrito = ui.carrito.filter((x) => x.productoId !== id);
  guardarCarrito();
  const box = $("carrito");
  if (!box) pintar();
  else pedirPintado();
}

async function guardarProducto() {
  const codigo = ($("pcod")?.value || "").trim();
  const descripcion = ($("pdesc")?.value || "").trim();
  if (!descripcion) { toast("Falta la descripción"); return; }
  const cod = codigo || descripcion.slice(0, 12).toUpperCase();
  const id = ui.productoId || idProducto(cod);
  const previo = state.productos.find((x) => x.id === id);
  const costo = redondearGs($("pcosto")?.value || 0);
  let precio = redondearGs($("pprecio")?.value || 0);
  if (!precio && costo) precio = redondearGs(costo * (1 + (state.config.margen ?? MARGEN_DEFAULT)));
  const stockNuevo = Math.round(Number($("pstock")?.value || 0));
  const ahora = new Date().toISOString();
  const doc = {
    ...(previo || {}),
    id,
    codigo: cod,
    descripcion,
    categoria: ($("pcat")?.value || "").trim() || adivinarCategoria(descripcion),
    ubicacion: ($("plugar")?.value || "").trim() || "Depósito",
    costo,
    precio,
    precioManual: true,
    minimo: Math.max(0, Math.round(Number($("pmin")?.value || 0))),
    stock: previo ? previo.stock || 0 : stockNuevo,
    foto: (ui.form && ui.form.foto) || (previo && previo.foto) || "",
    activo: previo ? previo.activo !== false : true,
    unidCaja: (previo && previo.unidCaja) || 1,
    por: state.usuario,
    createdAt: (previo && previo.createdAt) || ahora,
  };
  const pares = [{ col: "productos", doc }];
  if (!previo && stockNuevo) {
    pares.push({ col: "movimientos", doc: {
      id: nid("m"), fecha: fechaISO(), tipo: "entrada", productoId: id, codigo: cod,
      descripcion, cantidad: stockNuevo, costoUnitario: costo, refTipo: "alta", refId: id,
      nota: "Stock inicial", por: state.usuario, createdAt: ahora,
    }});
  }
  await guardarVarios(pares);
  ui.productoId = id;
  ui.form = null;
  toast("Guardado");
  ir("stock");
}

function leerFoto(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const max = 480;
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.width * k));
      c.height = Math.max(1, Math.round(img.height * k));
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.72));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("foto")); };
    img.src = url;
  });
}

function pedidoNuevo(lineas) {
  const cfg = state.config || configInicial();
  ui.borrador = {
    id: nid("ped"),
    titulo: "",
    fecha: fechaISO(),
    numero: "",
    proveedor: cfg.proveedor || "Genesis",
    moneda: cfg.moneda || "USD",
    cotizacion: cfg.cotizacion || 5800,
    transportePct: cfg.transporte ?? 0.35,
    transferencia: 0,
    margen: cfg.margen ?? MARGEN_DEFAULT,
    estado: "borrador",
    lineas: lineas || [],
    stockAplicado: false,
    anulado: false,
    notas: [],
    por: state.usuario,
    createdAt: new Date().toISOString(),
  };
  recalcularPedido();
  ui.pantalla = "pedido";
  ui.qPed = "";
  pintar();
}

function sumarPedido(id) {
  const p = state.productos.find((x) => x.id === id);
  const b = ui.borrador;
  if (!p || !b) return;
  b.lineas.push({
    productoId: p.id, codigo: p.codigo, descripcion: p.descripcion, categoria: p.categoria,
    cajas: 1, unidCaja: p.unidCaja || 1, costoUsd: p.costoUsd || "", costoGs: p.costo || "",
  });
  ui.qPed = "";
  recalcularPedido();
  pintar();
}

document.body.addEventListener("click", async (ev) => {
  const b = ev.target.closest("[data-act]");
  if (!b) return;
  const act = b.dataset.act;
  try {
    if (act === "ir") return ir(b.dataset.p);
    if (act === "entrar-google") {
      state.errorIngreso = "";
      pintar();
      try { await entrarGoogle(); }
      catch (e) {
        if (!state.errorIngreso) state.errorIngreso = mensajeAuth(e);
        pintar();
      }
      return;
    }
    if (act === "copiar-url") { await copiarEnlace(b); return; }
    if (act === "entrar-local") { await entrarLocal(b.dataset.nombre); return; }
    if (act === "salir") { await salir(); return; }
    if (act === "sumar") return sumar(b.dataset.id);
    if (act === "mas") return cambiarCant(b.dataset.id, (ui.carrito.find((x) => x.productoId === b.dataset.id)?.cant || 0) + 1);
    if (act === "menos") return cambiarCant(b.dataset.id, (ui.carrito.find((x) => x.productoId === b.dataset.id)?.cant || 1) - 1);
    if (act === "medio") { ui.medio = b.dataset.m; pintar(); return; }
    if (act === "cobrar") return cobrar();
    if (act === "toggle-hist") { ui.hist = !ui.hist; pintar(); return; }
    if (act === "vista-stock") { ui.vistaStock = b.dataset.v; pintar(); return; }
    if (act === "abrir") { ui.abierto = ui.abierto === b.dataset.id ? "" : b.dataset.id; pintar(); return; }
    if (act === "producto-nuevo") {
      ui.productoId = null;
      ui.form = { descripcion: b.dataset.nombre || "", categoria: adivinarCategoria(b.dataset.nombre || "") };
      return ir("producto");
    }
    if (act === "ir-producto") { ui.productoId = b.dataset.id; ui.form = null; return ir("producto"); }
    if (act === "guardar-producto") return guardarProducto();
    if (act === "pedido-nuevo") return pedidoNuevo();
    if (act === "abrir-pedido") {
      const p = state.pedidos.find((x) => x.id === b.dataset.id);
      ui.borrador = p ? JSON.parse(JSON.stringify(p)) : null;
      ui.pantalla = "pedido";
      pintar();
      return;
    }
    if (act === "moneda") { leerPedidoForm(); ui.borrador.moneda = b.dataset.m; recalcularPedido(); pintar(); return; }
    if (act === "sumar-pedido") return sumarPedido(b.dataset.id);
    if (act === "linea-vacia") {
      ui.borrador.lineas.push({ productoId: "", codigo: "", descripcion: "", cajas: 1, unidCaja: 1, costoUsd: "", costoGs: "" });
      recalcularPedido(); pintar(); return;
    }
    if (act === "quitar-linea") {
      ui.borrador.lineas.splice(Number(b.dataset.i), 1);
      recalcularPedido(); pintar(); return;
    }
    if (act === "guardar-pedido") { await persistirPedido(); toast("Pedido guardado"); return; }
    if (act === "estado") {
      leerPedidoForm();
      ui.borrador.estado = b.dataset.e;
      await persistirPedido();
      toast("Quedó en " + (b.dataset.e === "en_transito" ? "tránsito" : b.dataset.e));
      return;
    }
    if (act === "recibir") return recibir();
    if (act === "armar-repo") {
      const lineas = productosVivos().filter((p) => sugeridoReposicion(p) > 0).map((p) => {
        const sug = sugeridoReposicion(p);
        const unid = p.unidCaja || 1;
        return {
          productoId: p.id, codigo: p.codigo, descripcion: p.descripcion, categoria: p.categoria,
          cajas: Math.max(1, Math.ceil(sug / unid)), unidCaja: unid, costoUsd: p.costoUsd || "", costoGs: p.costo || "",
        };
      });
      if (!lineas.length) return toast("Nada para reponer");
      return pedidoNuevo(lineas);
    }
    if (act === "conteo-nuevo") {
      ui.conteo = { items: {} };
      pintar();
      return;
    }
    if (act === "conteo-cancelar") { ui.conteo = null; pintar(); return; }
    if (act === "conteo-cerrar") return cerrarConteo();
    if (act === "importar-arranque") return importarArranque();
    if (act === "mes") { ui.mes = b.dataset.m; pintar(); return; }
    if (act === "guardar-config") return guardarConfig();
    if (act === "guardar-gasto") return guardarGasto();
    if (act === "guardar-capital") return guardarCapital();
    if (act === "pedir-anular") {
      ui.sheet = { tipo: "motivo", que: b.dataset.tipo, id: b.dataset.id, titulo: "Anular" };
      pintar();
      return;
    }
    if (act === "confirmar-anulacion") {
      const motivo = ($("motivo")?.value || "").trim();
      if (motivo.length < 3) { toast("Escribí el motivo"); return; }
      const s = ui.sheet;
      ui.sheet = null;
      await anular(s.que, s.id, motivo);
      pintar();
      return;
    }
    if (act === "cobro-abrir") { ui.sheet = { tipo: "cobro", id: b.dataset.id, medio: "efectivo" }; pintar(); return; }
    if (act === "medio-cobro") { ui.sheet.medio = b.dataset.m; pintar(); return; }
    if (act === "cobro-guardar") return guardarCobro();
    if (act === "ajuste-abrir") { ui.sheet = { tipo: "ajuste", id: b.dataset.id }; pintar(); return; }
    if (act === "ajuste-guardar") return guardarAjuste();
    if (act === "cerrar-sheet") { ui.sheet = null; pintar(); return; }
  } catch (e) {
    console.error(e);
    toast(e.message || "No se pudo");
  }
});

document.body.addEventListener("input", (ev) => {
  const t = ev.target;
  if (t.id === "q") {
    ui.q = t.value;
    const box = $("resultados");
    if (box) box.innerHTML = htmlResultados(ui.q, "sumar");
    return;
  }
  if (t.id === "qStock") { ui.qStock = t.value; pedirPintado(); return; }
  if (t.id === "qPed") {
    ui.qPed = t.value;
    const box = $("resPed");
    if (box) box.innerHTML = ui.qPed ? htmlResultados(ui.qPed, "sumar-pedido") : "";
    return;
  }
  if (t.id === "cliente") { ui.cliente = t.value; return; }
  if (t.dataset.precio) {
    const it = ui.carrito.find((x) => x.productoId === t.dataset.precio);
    if (it) it.precio = redondearGs(t.value);
    guardarCarrito();
    const total = ui.carrito.reduce((s, it2) => s + redondearGs(it2.precio) * it2.cant, 0);
    const btn = document.querySelector('[data-act="cobrar"]');
    if (btn) btn.textContent = "Cobrar " + fmtGs(total);
    const tit = document.querySelector("#carrito strong");
    if (tit) tit.textContent = "Ticket · " + fmtGs(total);
    return;
  }
  if (t.dataset.conteo && ui.conteo) {
    ui.conteo.items[t.dataset.conteo] = t.value;
  }
});

document.body.addEventListener("change", async (ev) => {
  const t = ev.target;
  if (t.dataset.campo) {
    const p = state.productos.find((x) => x.id === t.dataset.id);
    if (!p) return;
    const doc = { ...p };
    if (t.dataset.campo === "precio") { doc.precio = redondearGs(t.value); doc.precioManual = true; }
    else if (t.dataset.campo === "minimo") doc.minimo = Math.max(0, Math.round(Number(t.value) || 0));
    else doc[t.dataset.campo] = t.value;
    guardar("productos", doc);
    return;
  }
  if (t.dataset.cant) {
    const it = ui.carrito.find((x) => x.productoId === t.dataset.cant);
    if (it) it.cant = Math.max(1, Math.round(Number(t.value) || 1));
    guardarCarrito();
    return;
  }
  if (t.dataset.linea != null && ui.borrador) {
    const l = ui.borrador.lineas[Number(t.dataset.i)];
    if (l) {
      const campo = t.dataset.linea;
      l[campo] = campo === "costoUsd" || campo === "codigo" || campo === "descripcion"
        ? t.value
        : Number(String(t.value).replace(",", ".")) || 0;
      recalcularPedido();
    }
    return;
  }
  if (t.id === "mes") { ui.mes = t.value || ""; pintar(); return; }
  if (t.id === "archivo" && t.files && t.files[0]) {
    try {
      const buf = await t.files[0].arrayBuffer();
      const { bloques } = leerArrayBuffer(buf);
      await aplicarBloques(bloques, t.files[0].name);
    } catch (e) {
      toast(e.message || "No se pudo leer el archivo");
    }
    t.value = "";
    return;
  }
  if (t.dataset.foto) {
    try {
      const data = await leerFoto(t.files[0]);
      const p = state.productos.find((x) => x.id === t.dataset.foto);
      if (p) await guardar("productos", { ...p, foto: data });
    } catch (e) { toast("No se pudo la foto"); }
    return;
  }
  if (t.id === "pfoto" && t.files && t.files[0]) {
    try {
      const data = await leerFoto(t.files[0]);
      ui.form = { ...(ui.form || {}), foto: data };
      pintar();
    } catch (e) { toast("No se pudo la foto"); }
  }
  if (t.id === "pcosto") {
    const costo = redondearGs(t.value);
    const precio = $("pprecio");
    const margen = state.config.margen ?? MARGEN_DEFAULT;
    if (precio && !precio.value.trim() && costo) precio.placeholder = String(redondearGs(costo * (1 + margen)));
  }
});

document.body.addEventListener("submit", async (ev) => {
  if (ev.target.id !== "formClave") return;
  ev.preventDefault();
  state.errorIngreso = "";
  pintar();
  try {
    await entrarClave($("email").value, $("clave").value);
  } catch (e) {
    state.errorIngreso = mensajeAuth(e);
    pintar();
  }
});

async function guardarConfig() {
  const doc = {
    ...state.config,
    id: "app",
    capitalInicial: $("capIni").value === "" ? null : redondearGs($("capIni").value),
    reservaMinima: $("capRes").value === "" ? null : redondearGs($("capRes").value),
    pagosProximos: $("capProx").value === "" ? null : redondearGs($("capProx").value),
    limiteDeuda: (Number(String($("capLim").value).replace(",", ".")) || 25) / 100,
  };
  await guardar("config", doc);
  toast("Guardado");
}

async function guardarGasto() {
  const monto = redondearGs($("gasMonto").value);
  if (monto <= 0) { toast("Falta el monto"); return; }
  await guardar("gastos", {
    id: nid("g"), fecha: fechaISO(), monto, categoria: $("gasCat").value, nota: $("gasNota").value.trim(),
    anulado: false, por: state.usuario, createdAt: new Date().toISOString(),
  });
  toast("Gasto cargado");
}

async function guardarCapital() {
  const monto = redondearGs($("movMonto").value);
  if (monto <= 0) { toast("Falta el monto"); return; }
  await guardar("capital", {
    id: nid("c"), fecha: fechaISO(), tipo: $("movTipo").value, monto, nota: $("movNota").value.trim(),
    anulado: false, por: state.usuario, createdAt: new Date().toISOString(),
  });
  toast("Guardado");
}

async function guardarCobro() {
  const s = ui.sheet;
  const v = state.ventas.find((x) => x.id === s.id);
  if (!v) return;
  let monto = redondearGs($("cobroMonto").value);
  if (monto <= 0) { toast("Falta el monto"); return; }
  if (monto > (v.saldo || 0)) monto = v.saldo;
  const ahora = new Date().toISOString();
  await guardarVarios([
    { col: "cobros", doc: { id: nid("k"), ventaId: v.id, monto, medio: s.medio || "efectivo", fecha: fechaISO(), anulado: false, por: state.usuario, createdAt: ahora } },
    { col: "ventas", doc: { ...v, saldo: Math.max(0, (v.saldo || 0) - monto) } },
  ]);
  ui.sheet = null;
  toast("Cobro guardado");
}

async function cerrarConteo() {
  const items = ui.conteo?.items || {};
  const pares = [];
  const ahora = new Date().toISOString();
  const id = nid("conteo");
  const detalle = [];
  for (const p of productosVivos()) {
    const raw = items[p.id];
    if (raw == null || String(raw).trim() === "") continue;
    const contado = Math.round(Number(raw));
    if (!Number.isFinite(contado)) continue;
    const delta = contado - (p.stock || 0);
    detalle.push({ productoId: p.id, sistema: p.stock || 0, contado });
    if (!delta) continue;
    pares.push({ col: "productos", doc: { ...p, stock: contado } });
    pares.push({ col: "movimientos", doc: {
      id: nid("m"), fecha: fechaISO(), tipo: "ajuste", productoId: p.id, codigo: p.codigo,
      descripcion: p.descripcion, cantidad: delta, costoUnitario: delta > 0 ? p.costo || 0 : null,
      refTipo: "conteo", refId: id, nota: "Conteo", por: state.usuario, createdAt: ahora,
    }});
  }
  if (!detalle.length) { toast("No escribiste ninguna cantidad"); return; }
  pares.push({ col: "conteos", doc: { id, fecha: fechaISO(), estado: "cerrado", items: detalle, por: state.usuario, createdAt: ahora, anulado: false } });
  ui.conteo = null;
  await guardarVarios(pares);
  toast("Conteo cerrado");
}

async function guardarAjuste() {
  const s = ui.sheet;
  const p = state.productos.find((x) => x.id === s.id);
  const contado = Math.round(Number($("ajusteCant").value));
  const motivo = ($("ajusteMotivo").value || "").trim();
  if (!p || !Number.isFinite(contado)) { toast("Falta la cantidad"); return; }
  if (motivo.length < 3) { toast("Escribí el motivo"); return; }
  const delta = contado - (p.stock || 0);
  const ahora = new Date().toISOString();
  if (!delta) { ui.sheet = null; toast("Igual al sistema"); pintar(); return; }
  await guardarVarios([
    { col: "productos", doc: { ...p, stock: contado } },
    { col: "movimientos", doc: {
      id: nid("m"), fecha: fechaISO(), tipo: "ajuste", productoId: p.id, codigo: p.codigo,
      descripcion: p.descripcion, cantidad: delta, costoUnitario: delta > 0 ? p.costo || 0 : null,
      refTipo: "ajuste", refId: p.id, nota: motivo, por: state.usuario, createdAt: ahora,
    } },
  ]);
  ui.sheet = null;
  toast("Stock ajustado");
}

async function copiarEnlace(btn) {
  const txt = URL_ENTRADA;
  const etiqueta = "Copiar enlace";
  const ok = () => {
    btn.textContent = "Copiado ✓";
    setTimeout(() => { btn.textContent = etiqueta; }, 2500);
  };
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(txt);
      ok();
      return;
    }
  } catch (e) {}
  try {
    const t = document.createElement("textarea");
    t.value = txt;
    t.setAttribute("readonly", "");
    t.style.position = "fixed";
    t.style.opacity = "0";
    document.body.appendChild(t);
    t.select();
    const bien = document.execCommand("copy");
    t.remove();
    if (bien) ok();
    else prompt("Copiá:", txt);
  } catch (e) {
    prompt("Copiá:", txt);
  }
}

onChange(() => pedirPintado());

async function boot() {
  const hash = (location.hash || "").replace("#", "");
  if (hash) ui.pantalla = hash;
  await iniciar();
  pintar();
  if ("serviceWorker" in navigator) {
    let recargado = false;
    const habia = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!habia || recargado) return;
      recargado = true;
      location.reload();
    });
    navigator.serviceWorker.register("sw.js", { scope: "./", updateViaCache: "none" }).then((reg) => {
      reg.update().catch(() => {});
    }).catch(() => {});
  }
}
boot().catch((e) => {
  console.error(e);
  const main = $("main");
  if (main) main.innerHTML = `<p>No se pudo abrir. ${esc(e.message || e)}</p>`;
});
