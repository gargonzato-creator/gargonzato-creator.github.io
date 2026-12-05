// Cuentas de Bazar Ita Kua. Misma lógica que la planilla Pedidos + Hoja1.
// Los guaraníes se guardan sin centavos (la planilla a veces deja ,5).

export const TZ = "America/Asuncion";
export const MARGEN_DEFAULT = 0.8;

export function redondearGs(n) {
  const x = Number(n);
  if (!Number.isFinite(x)) return 0;
  return Math.sign(x) * Math.round(Math.abs(x));
}

export function num(n) {
  if (typeof n === "number") return Number.isFinite(n) ? n : 0;
  if (n == null) return 0;
  const s = String(n).trim().replace(/\s/g, "").replace(/\./g, "").replace(",", ".");
  const x = Number(s);
  return Number.isFinite(x) ? x : 0;
}

export function fmtGs(n) {
  if (n == null || n === "" || !Number.isFinite(Number(n))) return "—";
  const v = redondearGs(n);
  const s = String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return "Gs. " + (v < 0 ? "−" : "") + s;
}

export function fmtUsd(n) {
  if (n == null || !Number.isFinite(Number(n))) return "—";
  const neg = Number(n) < 0;
  const x = Math.abs(Math.round(Number(n) * 100) / 100);
  const [e, d] = x.toFixed(2).split(".");
  const ent = e.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return (neg ? "−" : "") + "USD " + ent + "," + d;
}

export function fmtPct(x) {
  if (x == null || !Number.isFinite(Number(x))) return "—";
  const v = Math.round(Number(x) * 1000) / 10;
  return String(v).replace(".", ",") + "%";
}

export function fechaISO(d = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
  }).format(d);
}

export function mesISO(d = new Date()) {
  return fechaISO(d).slice(0, 7);
}

export function fmtCuando(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso).slice(0, 16);
  return new Intl.DateTimeFormat("es-PY", {
    timeZone: TZ, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
  }).format(d);
}

export function fmtFecha(iso) {
  if (!iso) return "";
  const [y, m, d] = String(iso).slice(0, 10).split("-");
  if (!y || !m || !d) return String(iso);
  return `${d}/${m}/${y}`;
}

export function norm(s) {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function slug(s) {
  return norm(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "x";
}

/** Transporte: 0,35 o 35 significan 35 %. */
export function ratioTransporte(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return n > 1 ? n / 100 : n;
}

/**
 * Una línea de pedido.
 * moneda "USD": costoUsd × cotización = costo Gs.
 * moneda "GS": costoGs ya está en guaraníes.
 * Transporte se prorratea sobre el costo en Gs. (igual que la planilla: Total Gs. × %).
 * Precio de venta = costo final × (1 + margen). 80 % → × 1,8, como PRECIO DE VTA = L×180 %.
 */
export function lineaPedido({
  cajas, unidCaja, costoUsd, costoGs, moneda = "USD", cotizacion = 0, transportePct = 0, margen = MARGEN_DEFAULT,
}) {
  const c = Number(cajas) || 0;
  const u = Number(unidCaja) || 0;
  const unidades = Math.round(c * u);
  const usd = String(moneda || "USD").toUpperCase().startsWith("USD");
  const cot = Number(cotizacion) || 0;
  const t = ratioTransporte(transportePct);
  const mg = Number.isFinite(Number(margen)) ? Number(margen) : MARGEN_DEFAULT;
  let totalUsd = null;
  let costoUnitExact = 0;
  if (usd) {
    const cu = Number(costoUsd) || 0;
    totalUsd = unidades * cu;
    costoUnitExact = cu * cot;
  } else {
    costoUnitExact = Number(costoGs) || 0;
  }
  const totalGsExact = costoUnitExact * unidades;
  const transporteExact = totalGsExact * t;
  const totalFinalExact = totalGsExact + transporteExact;
  const costoFinalExact = unidades ? totalFinalExact / unidades : 0;
  const costoFinalGs = redondearGs(costoFinalExact);
  return {
    unidades,
    totalUsd,
    costoGs: redondearGs(costoUnitExact),
    totalGs: redondearGs(totalGsExact),
    transporteGs: redondearGs(transporteExact),
    costoFinalGs,
    totalFinalGs: costoFinalGs * unidades,
    precioVenta: redondearGs(costoFinalExact * (1 + mg)),
  };
}

export function totalesPedido(lineas, transferencia) {
  const lineasV = lineas || [];
  const mercaderiaGs = lineasV.reduce((s, l) => s + (Number(l.totalGs) || 0), 0);
  const transporteGs = lineasV.reduce((s, l) => s + (Number(l.transporteGs) || 0), 0);
  const costoTotalGs = lineasV.reduce((s, l) => s + (Number(l.totalFinalGs) || 0), 0);
  const trans = redondearGs(transferencia);
  return {
    mercaderiaGs: redondearGs(mercaderiaGs),
    transporteGs: redondearGs(transporteGs),
    costoTotalGs: redondearGs(costoTotalGs),
    transferencia: trans,
    saldoFavorGs: trans - redondearGs(costoTotalGs),
  };
}

/** Costo promedio ponderado al recibir. */
export function promedioPonderado(stock, costo, qty, costoNuevo) {
  const s = Number(stock) || 0;
  const q = Number(qty) || 0;
  const cn = Number(costoNuevo) || 0;
  if (q <= 0) return redondearGs(costo);
  if (s <= 0) return redondearGs(cn);
  return redondearGs((s * (Number(costo) || 0) + q * cn) / (s + q));
}

/** Al revertir una recepción, saca esa capa del promedio. */
export function revertirCosto(stock, costo, qty, costoCapa) {
  const s = Number(stock) || 0;
  const q = Number(qty) || 0;
  const queda = s - q;
  if (queda <= 0) return redondearGs(costo);
  const numer = s * (Number(costo) || 0) - q * (Number(costoCapa) || 0);
  return redondearGs(Math.max(0, numer / queda));
}

export function adivinarCategoria(desc) {
  const d = norm(desc);
  const mapa = [
    ["cortina", "Cortinas"],
    ["zapater", "Zapateros"],
    ["ropero", "Roperos"],
    ["adhesiv", "Adhesivos"],
    ["percher", "Percheros"],
    ["estante", "Organización"],
    ["secar", "Organización"],
    ["cocedor", "Cocina"],
    ["olla", "Cocina"],
    ["cubiert", "Cocina"],
  ];
  for (const [k, v] of mapa) if (d.includes(k)) return v;
  return "General";
}

/** Mínimo 0 = todavía no definieron punto de pedido: no alerta. */
export function nivelStock(p) {
  const stock = stockDe(p);
  const min = Number(p?.minimo) || 0;
  if (stock < 0) return "sin";
  if (min > 0 && stock <= 0) return "sin";
  if (min > 0 && stock <= min) return "bajo";
  return "ok";
}

/** Cantidad para llegar al doble del mínimo (un poco de aire). */
export function sugeridoReposicion(p) {
  const stock = stockDe(p);
  const min = Number(p?.minimo) || 0;
  if (nivelStock(p) === "ok") return 0;
  const objetivo = Math.max(min * 2, min + 1, 1);
  return Math.max(objetivo - stock, 1);
}

export function margenDe(precio, costo) {
  return margenSobreCosto(precio, costo);
}

export const LUGAR_DEP = "Depósito";
export const LUGAR_CHINA = "China Market";

/** Precio a Gs. 500. El costo del pedido sigue al guaraní; el precio de venta nuevo, a 500. */
export function redondear500(n) {
  const x = redondearGs(n);
  if (!x) return 0;
  const sign = x < 0 ? -1 : 1;
  return sign * Math.round(Math.abs(x) / 500) * 500;
}

/**
 * sobre costo: precio = costo × (1 + p/100)
 * sobre venta: precio = costo / (1 − p/100). p ≥ 100 no se puede.
 */
export function precioDesdeMargen(costo, pct, modo) {
  const c = Number(costo) || 0;
  const p = Number(pct);
  if (!Number.isFinite(p) || c <= 0) return 0;
  if (modo === "venta") {
    if (p >= 100) return null;
    return redondear500(c / (1 - p / 100));
  }
  return redondear500(c * (1 + p / 100));
}

export function margenSobreCosto(precio, costo) {
  const c = Number(costo) || 0;
  if (c <= 0) return null;
  return ((Number(precio) || 0) - c) / c;
}

export function margenSobreVenta(precio, costo) {
  const pr = Number(precio) || 0;
  if (pr <= 0) return null;
  return (pr - (Number(costo) || 0)) / pr;
}

export function configMargen(cfg) {
  let pct = null;
  if (cfg && cfg.margenPct != null && cfg.margenPct !== "" && Number.isFinite(Number(cfg.margenPct))) pct = Number(cfg.margenPct);
  if (pct == null) {
    const m = Number(cfg?.margen);
    pct = Number.isFinite(m) ? Math.round(m * 1000) / 10 : 80;
  }
  const modo = cfg?.margenModo === "venta" ? "venta" : "costo";
  return { pct, modo };
}

export function listaLugares(cfg) {
  const crudo = Array.isArray(cfg?.lugares) ? cfg.lugares : [LUGAR_DEP, LUGAR_CHINA];
  const out = [];
  for (const n of crudo) {
    const s = String(n || "").trim();
    if (s && !out.includes(s)) out.push(s);
  }
  if (!out.length) out.push(LUGAR_DEP, LUGAR_CHINA);
  return out;
}

/** Sin mapa de lugares, todo el stock está en Depósito. */
export function lugaresProducto(p) {
  const raw = p && p.lugares;
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const o = {};
    let alguno = false;
    for (const [k, v] of Object.entries(raw)) {
      const nombre = String(k || "").trim();
      if (!nombre) continue;
      o[nombre] = Math.round(Number(v) || 0);
      alguno = true;
    }
    if (alguno) return o;
  }
  return { [LUGAR_DEP]: Math.round(Number(p?.stock) || 0) };
}

export function totalLugares(map) {
  return Object.values(map || {}).reduce((s, n) => s + (Number(n) || 0), 0);
}

export function stockDe(p, lugar) {
  const m = lugaresProducto(p);
  if (!lugar || lugar === "todos") return totalLugares(m);
  return m[lugar] || 0;
}

export function moverEnLugar(p, lugar, delta) {
  const nombre = lugar || LUGAR_DEP;
  const m = { ...lugaresProducto(p) };
  m[nombre] = Math.round((m[nombre] || 0) + (Number(delta) || 0));
  return { lugares: m, stock: totalLugares(m) };
}

/** Saca unidades del lugar elegido y, si no alcanza, del resto. */
export function sacarStock(p, lugarPreferido, qty) {
  const m = { ...lugaresProducto(p) };
  const preferido = lugarPreferido || LUGAR_DEP;
  let falta = Math.max(0, Math.round(Number(qty) || 0));
  const orden = [preferido, ...Object.keys(m).filter((k) => k !== preferido)];
  if (!orden.includes(LUGAR_DEP)) orden.push(LUGAR_DEP);
  const tomado = {};
  const avisos = [];
  for (const lugar of orden) {
    if (falta <= 0) break;
    const hay = Math.max(0, m[lugar] || 0);
    const usa = Math.min(hay, falta);
    if (!usa) continue;
    m[lugar] = hay - usa;
    falta -= usa;
    tomado[lugar] = (tomado[lugar] || 0) + usa;
    if (lugar !== preferido) avisos.push(`${usa} salieron de ${lugar}`);
  }
  if (falta > 0) {
    m[preferido] = (m[preferido] || 0) - falta;
    tomado[preferido] = (tomado[preferido] || 0) + falta;
    avisos.push(`Faltan ${falta} en ${preferido}`);
  }
  return { lugares: m, stock: totalLugares(m), tomado, avisos };
}

export function cortoLugar(nombre) {
  const n = norm(nombre);
  if (n.startsWith("depos")) return "Dep";
  if (n.includes("china")) return "China";
  return String(nombre || "");
}

export function textoLugares(p, nombres) {
  const m = lugaresProducto(p);
  const keys = [];
  for (const n of nombres || []) if (n && !keys.includes(n)) keys.push(n);
  for (const k of Object.keys(m)) if (!keys.includes(k)) keys.push(k);
  const partes = keys.filter((k) => (m[k] || 0) !== 0).map((k) => `${cortoLugar(k)} ${m[k]}`);
  return partes.length ? partes.join(" · ") : "Agotado";
}

/** Verde ok, ámbar bajo (≤ mínimo, o ≤ 3 si no hay mínimo), rojo en 0. */
export function nivelVisible(p, qty) {
  const q = qty == null ? stockDe(p) : qty;
  const min = Number(p?.minimo) || 0;
  if (q <= 0) return "sin";
  if (min > 0 ? q <= min : q <= 3) return "bajo";
  return "ok";
}

function dia(iso) {
  return String(iso || "").slice(0, 10);
}

function hastaOk(iso, hasta) {
  if (!hasta) return true;
  const d = dia(iso);
  return !!d && d <= hasta;
}

function flujoOk(iso, desde, hasta) {
  const d = dia(iso);
  if (!d) return false;
  if (desde && d < desde) return false;
  if (hasta && d > hasta) return false;
  return true;
}

function vivo(x) {
  return x && !x.anulado;
}

/** Rehace el promedio con las entradas (cada una trae el costo de esa camada). */
export function stockAlCostoDe(movimientos, hasta) {
  const lista = (movimientos || [])
    .filter((m) => hastaOk(m.fecha, hasta))
    .slice()
    .sort((a, b) => String(a.createdAt || a.fecha).localeCompare(String(b.createdAt || b.fecha)));
  const map = new Map();
  for (const m of lista) {
    const cur = map.get(m.productoId) || { qty: 0, costo: 0 };
    const q = Number(m.cantidad) || 0;
    if (m.tipo === "transferencia") continue;
    if (m.tipo === "entrada" && q > 0) {
      cur.costo = promedioPonderado(cur.qty, cur.costo, q, m.costoUnitario);
      cur.qty += q;
    } else {
      cur.qty += q;
      if (q > 0 && m.costoUnitario != null && cur.qty > 0 && m.tipo === "ajuste") {
        cur.costo = promedioPonderado(cur.qty - q, cur.costo, q, m.costoUnitario);
      }
    }
    map.set(m.productoId, cur);
  }
  let total = 0;
  for (const cur of map.values()) {
    if (cur.qty) total += redondearGs(cur.qty * cur.costo);
  }
  return total;
}

/**
 * Hoja1, calculada con los datos de la app.
 * rango.desde / rango.hasta (YYYY-MM-DD): el resultado es del período;
 * stock, caja y deudas quedan al cierre (hasta). Sin rango: acumulado.
 *
 * Capital propio = capital inicial + aportes − retiros.
 * Inversión acumulada = capital propio + préstamos recibidos.
 * Caja = capital + aportes + préstamos + cobros − retiros − pagos − gastos − capital de préstamo pagado.
 * Deuda proveedor = max(0, costo recibido − pagos). Anticipo = el saldo a favor.
 * Deuda financiera = max(0, préstamos − capital pagado).
 * Deuda total = deuda proveedor + deuda financiera.
 * Límite = capital propio × límite (25 % por defecto).
 * Capacidad = el menor entre el cupo que falta y la caja libre.
 * Alerta: la misma fórmula de la celda E22.
 */
export function calcularBalance(data, rango = {}) {
  const desde = rango.desde || null;
  const hasta = rango.hasta || null;
  const cfg = data.config || {};
  const capitalInicial = cfg.capitalInicial == null || cfg.capitalInicial === "" ? null : redondearGs(cfg.capitalInicial);
  const reserva = cfg.reservaMinima == null || cfg.reservaMinima === "" ? null : redondearGs(cfg.reservaMinima);
  const pagosProximos = cfg.pagosProximos == null || cfg.pagosProximos === "" ? null : redondearGs(cfg.pagosProximos);
  const limiteRatio = Number.isFinite(Number(cfg.limiteDeuda)) ? Number(cfg.limiteDeuda) : 0.25;

  let aportes = 0, retiros = 0, prestamos = 0, pagoPrestamo = 0, pagosExtra = 0;
  for (const m of data.capital || []) {
    if (!vivo(m) || !hastaOk(m.fecha, hasta)) continue;
    const v = redondearGs(m.monto);
    if (m.tipo === "aporte") aportes += v;
    else if (m.tipo === "retiro") retiros += v;
    else if (m.tipo === "prestamo") prestamos += v;
    else if (m.tipo === "pago_prestamo") pagoPrestamo += v;
    else if (m.tipo === "pago_proveedor") pagosExtra += v;
  }

  let pagosPedidos = 0;
  let costoRecibido = 0;
  let ventaPotencial = 0;
  let costoPotencial = 0;
  for (const p of data.pedidos || []) {
    if (!vivo(p) || p.estado === "borrador") continue;
    if (hastaOk(p.fecha, hasta)) pagosPedidos += redondearGs(p.transferencia);
    if (p.estado === "recibido" && hastaOk(p.fecha, hasta)) {
      costoRecibido += redondearGs(p.costoTotalGs);
    }
    if (p.estado === "recibido" && flujoOk(p.fecha, desde, hasta)) {
      costoPotencial += redondearGs(p.costoTotalGs);
      for (const l of p.lineas || []) {
        ventaPotencial += redondearGs(l.precioVenta) * (Number(l.unidades) || 0);
      }
    }
  }
  const pagosProveedores = pagosPedidos + pagosExtra;
  const netoProv = pagosProveedores - costoRecibido;
  const anticipoProveedor = Math.max(0, netoProv);
  const deudaProveedor = Math.max(0, -netoProv);

  let facturacion = 0, costoVendido = 0, ventasContado = 0;
  for (const v of data.ventas || []) {
    if (!vivo(v) || !flujoOk(v.fecha, desde, hasta)) continue;
    facturacion += redondearGs(v.total);
    costoVendido += redondearGs(v.costo);
  }
  for (const v of data.ventas || []) {
    if (!vivo(v) || !hastaOk(v.fecha, hasta)) continue;
    if (v.medio === "efectivo" || v.medio === "transferencia") ventasContado += redondearGs(v.total);
  }

  let cobros = 0, cxc = 0;
  const cobrosPorVenta = new Map();
  for (const c of data.cobros || []) {
    if (!vivo(c)) continue;
    if (hastaOk(c.fecha, hasta)) {
      cobros += redondearGs(c.monto);
      cobrosPorVenta.set(c.ventaId, (cobrosPorVenta.get(c.ventaId) || 0) + redondearGs(c.monto));
    }
  }
  for (const v of data.ventas || []) {
    if (!vivo(v) || v.medio !== "credito" || !hastaOk(v.fecha, hasta)) continue;
    const pagado = cobrosPorVenta.get(v.id) || 0;
    cxc += Math.max(0, redondearGs(v.total) - pagado);
  }

  let gastos = 0;
  for (const g of data.gastos || []) {
    if (!vivo(g) || !flujoOk(g.fecha, desde, hasta)) continue;
    gastos += redondearGs(g.monto);
  }
  let gastosCaja = 0;
  for (const g of data.gastos || []) {
    if (!vivo(g) || !hastaOk(g.fecha, hasta)) continue;
    gastosCaja += redondearGs(g.monto);
  }

  const hoy = fechaISO();
  let stockAlCosto = 0;
  if (!hasta || hasta >= hoy) {
    for (const p of data.productos || []) {
      stockAlCosto += redondearGs((Number(p.stock) || 0) * (Number(p.costo) || 0));
    }
  } else {
    stockAlCosto = stockAlCostoDe(data.movimientos || [], hasta);
  }

  const baseCapital = capitalInicial == null ? 0 : capitalInicial;
  const capitalPropio = capitalInicial == null ? null : baseCapital + aportes - retiros;
  const inversion = capitalPropio == null ? null : capitalPropio + prestamos;
  const deudaFinanciera = Math.max(0, prestamos - pagoPrestamo);
  const deudaTotal = deudaProveedor + deudaFinanciera;
  const caja = baseCapital + aportes + prestamos + ventasContado + cobros - retiros - pagosProveedores - gastosCaja - pagoPrestamo;
  const gananciaBruta = facturacion - costoVendido;
  const gananciaNeta = gananciaBruta - gastos;
  const gananciaPotencial = ventaPotencial - costoPotencial;
  const rentabilidad = costoPotencial > 0 ? gananciaPotencial / costoPotencial : null;
  const limite = capitalPropio == null ? null : Math.max(0, redondearGs(capitalPropio * limiteRatio));
  const uso = limite ? deudaTotal / limite : 0;
  let capacidad = null;
  if (reserva != null && pagosProximos != null) {
    const cupo = (limite || 0) - deudaTotal;
    const libre = caja - reserva - pagosProximos;
    capacidad = Math.max(0, Math.min(cupo, libre));
  }
  let alerta = "DENTRO DEL LIMITE";
  if (capitalInicial == null || reserva == null || pagosProximos == null) alerta = "COMPLETAR DATOS";
  else if (deudaTotal > (limite || 0) || caja < reserva + pagosProximos) alerta = "ALTO RIESGO";
  else if (uso >= 0.8 || capacidad === 0) alerta = "PRECAUCION";

  return {
    capitalInicial, aportes, retiros, capitalPropio, inversion,
    stockAlCosto, caja, cuentasPorCobrar: cxc,
    facturacion, costoVendido, gananciaBruta, gastos, gananciaNeta,
    ventaPotencial, gananciaPotencial, rentabilidad,
    pagosProveedores, deudaProveedor, anticipoProveedor,
    prestamos, pagoPrestamo, deudaFinanciera, deudaTotal,
    limiteRatio, limite, reserva, pagosProximos, capacidad, uso, alerta,
  };
}

export function textoAlerta(codigo) {
  if (codigo === "COMPLETAR DATOS") return "Falta completar";
  if (codigo === "ALTO RIESGO") return "Riesgo alto";
  if (codigo === "PRECAUCION") return "Precaución";
  return "Dentro del límite";
}
