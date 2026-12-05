// Lee una planilla como Pedidos_ItaKua.xlsx y la convierte en pedidos y productos.
// Las fórmulas de cada bloque usan SU cotización y SU transporte.
// Si la celda apunta a $B$4 o $B$5 (como diciembre en la planilla original), se usa ese valor:
// así el costo coincide con lo que muestra Excel.

import {
  MARGEN_DEFAULT, adivinarCategoria, fechaISO, lineaPedido, norm, ratioTransporte,
  redondearGs, slug, totalesPedido,
} from "./formulas.js";

function esFecha(v) {
  return Object.prototype.toString.call(v) === "[object Date]" && !Number.isNaN(v.getTime());
}

function txt(cell) {
  if (cell == null) return "";
  const v = cell.v != null ? cell.v : cell;
  if (v == null) return "";
  if (esFecha(v)) return fechaDeDate(v);
  return String(v).trim();
}

function valor(cell) {
  if (cell == null) return null;
  const v = cell.v != null ? cell.v : cell;
  if (v == null || v === "") return null;
  if (esFecha(v)) return v;
  if (typeof v === "number") return v;
  const s = String(v).trim();
  if (!s) return null;
  const n = Number(s.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) && /^-?[\d.,]+$/.test(s) ? n : s;
}

function numCelda(cell) {
  const v = valor(cell);
  if (typeof v === "number") return v;
  return null;
}

function formula(cell) {
  if (!cell || cell.f == null) return "";
  return String(cell.f);
}

function fechaDeDate(d) {
  // SheetJS entrega la fecha de Excel en UTC (medianoche). En Paraguay eso no es el día anterior.
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const da = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${da}`;
}

function fechaCelda(cell) {
  const v = valor(cell);
  if (esFecha(v)) return fechaDeDate(v);
  if (typeof v === "number" && v > 20000 && v < 80000) {
    // Serie de Excel (días desde 1899-12-30).
    const ms = Math.round((v - 25569) * 86400 * 1000);
    return fechaDeDate(new Date(ms));
  }
  const s = txt(cell);
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  const m2 = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m2) return `${m2[3]}-${m2[2].padStart(2, "0")}-${m2[1].padStart(2, "0")}`;
  return "";
}

function comentario(cell) {
  if (!cell) return "";
  const crudo = cell.c || cell.comments;
  if (!crudo) return "";
  const lista = Array.isArray(crudo) ? crudo : [crudo];
  return lista.map((c) => String(c.t || c.h || c || ""))
    .join(" ")
    .replace(/<[^>]+>/g, " ")
    .replace(/HP:\s*/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function esCotizacion(s) {
  return norm(s).startsWith("cotizacion");
}

function margenDeFormula(f) {
  if (!f) return null;
  const p = String(f).match(/\*\s*(\d+(?:[.,]\d+)?)\s*%/);
  if (p) return Number(p[1].replace(",", ".")) / 100 - 1;
  const m = String(f).match(/\*\s*(\d+(?:[.,]\d+)?)(?!\d)/);
  if (m) {
    const k = Number(m[1].replace(",", "."));
    if (k >= 1.05 && k <= 5) return k - 1;
  }
  return null;
}

function fechaDesdeTitulo(titulo, anio) {
  const n = norm(titulo);
  const meses = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const i = meses.findIndex((m) => n.includes(m));
  if (i < 0) return "";
  return `${anio}-${String(i + 1).padStart(2, "0")}-01`;
}

function estadoDe(s) {
  const n = norm(s);
  if (!n) return "borrador";
  if (n.startsWith("recib")) return "recibido";
  if (n.includes("transit")) return "en_transito";
  if (n.startsWith("pedid")) return "pedido";
  if (n.startsWith("anul")) return "anulado";
  if (n.startsWith("borr")) return "borrador";
  return "borrador";
}

function celda(rows, r, c) {
  const row = rows[r];
  if (!row) return null;
  return row[c] || null;
}

/**
 * rows: matriz (fila 0 = Excel 1) de celdas {v, f, c}.
 * Devuelve bloques listos para armar pedidos.
 */
export function bloquesDesdeFilas(rows) {
  const avisos = [];
  const cotIdx = [];
  for (let r = 0; r < rows.length; r++) {
    if (esCotizacion(txt(celda(rows, r, 0)))) cotIdx.push(r);
  }
  const anioArchivo = (() => {
    for (let r = 0; r < rows.length; r++) {
      const f = fechaCelda(celda(rows, r, 4));
      if (f) return Number(f.slice(0, 4));
    }
    return Number(fechaISO().slice(0, 4));
  })();
  const b4 = numCelda(celda(rows, 3, 1));
  const b5 = numCelda(celda(rows, 4, 1));

  const bloques = cotIdx.map((r, index) => {
    const cotN = numCelda(celda(rows, r, 1));
    const transN = numCelda(celda(rows, r + 1, 1));
    const transHeader = numCelda(celda(rows, r + 2, 1));
    const transFormula = formula(celda(rows, r + 2, 1));
    const proveedor = txt(celda(rows, r + 3, 1)) || "Genesis";
    const fechaCabeza = fechaCelda(celda(rows, r, 4));
    const numero = valor(celda(rows, r + 1, 4));
    const estadoTxt = txt(celda(rows, r + 2, 4));
    const monedaTxt = txt(celda(rows, r + 3, 4)) || "USD";
    const moneda = norm(monedaTxt).startsWith("gs") ? "GS" : "USD";
    let titulo = "";
    for (let i = r - 1; i >= Math.max(0, r - 5); i--) {
      const a = txt(celda(rows, i, 0));
      if (!a) continue;
      if (/control de pedidos/i.test(a)) continue;
      titulo = a;
      break;
    }
    let header = r + 5;
    for (let i = r + 1; i < Math.min(rows.length, r + 10); i++) {
      const a = norm(txt(celda(rows, i, 0)));
      const b = norm(txt(celda(rows, i, 1)));
      if (a.startsWith("codigo") || b.startsWith("descripcion")) { header = i; break; }
    }
    const colCosto = norm(txt(celda(rows, header, 5)));
    const costoEsGs = colCosto.includes("gs") && !colCosto.includes("usd");

    const lineas = [];
    const vistos = {};
    let margen = null;
    let formulaCosto = "";
    let formulaTrans = "";
    for (let i = header + 1; i < Math.min(rows.length, header + 20); i++) {
      const codRaw = txt(celda(rows, i, 0));
      const descRaw = txt(celda(rows, i, 1));
      if (norm(descRaw) === "totales" || norm(codRaw) === "totales") break;
      if (esCotizacion(codRaw)) break;
      const cajas = numCelda(celda(rows, i, 2));
      const unid = numCelda(celda(rows, i, 3));
      const costo = numCelda(celda(rows, i, 5));
      if (!descRaw && !codRaw) continue;
      if (!(cajas > 0) && !(unid > 0) && !(costo > 0)) continue;
      if (!formulaCosto) formulaCosto = formula(celda(rows, i, 7));
      if (!formulaTrans) formulaTrans = formula(celda(rows, i, 9));
      if (margen == null) margen = margenDeFormula(formula(celda(rows, i, 12)));
      const nota = comentario(celda(rows, i, 1));
      let codigo = codRaw || slug(descRaw).toUpperCase();
      vistos[codigo] = (vistos[codigo] || 0) + 1;
      if (vistos[codigo] > 1) codigo = `${codigo}-${vistos[codigo]}`;
      const descripcion = nota ? `${descRaw} — ${nota.charAt(0).toUpperCase()}${nota.slice(1).toLowerCase()}` : descRaw;
      lineas.push({
        codigo,
        descripcion: descripcion || codigo,
        nota,
        cajas: cajas || 0,
        unidCaja: unid || 1,
        costoUsd: !costoEsGs && moneda === "USD" ? costo : null,
        costoGs: costoEsGs || moneda === "GS" ? costo : null,
      });
    }

    let cotizacion = cotN || 0;
    const notas = [];
    const dirCot = `B${r + 1}`;
    if (formulaCosto && /\$B\$4\b/.test(formulaCosto) && dirCot !== "B4" && b4 && cotN && Math.abs(b4 - cotN) > 0.5) {
      cotizacion = b4;
      notas.push(`En la planilla el encabezado decía ${cotN} Gs./USD, pero las fórmulas usan la cotización de B4 (${b4}). Se usó ${b4} para que el costo coincida.`);
    }
    let transporte = transN == null ? 0 : transN;
    const dirTrans = `B${r + 2}`;
    if (formulaTrans && /\$B\$5\b/.test(formulaTrans) && dirTrans !== "B5" && b5 != null && transN != null && Math.abs(ratioTransporte(b5) - ratioTransporte(transN)) > 0.001) {
      transporte = b5;
      notas.push(`El transporte de las fórmulas es el de B5 (${b5}), no el de este encabezado (${transN}).`);
    }

    if (transFormula) notas.push("La transferencia de este pedido sale de una fórmula de la planilla (descuenta el saldo anterior).");
    let transferencia = transHeader;
    for (let i = header + 1; i < Math.min(rows.length, header + 25); i++) {
      const h = norm(txt(celda(rows, i, 7)));
      if (h.startsWith("transferencia")) {
        const k = numCelda(celda(rows, i, 10));
        if (k != null && (transferencia == null || Math.abs(k - transferencia) > 1)) {
          if (transferencia != null) {
            notas.push(`El encabezado de transferencia decía ${redondearGs(transferencia)} y el cuadro de saldo usaba ${redondearGs(k)}. Se usó el del saldo.`);
          }
          transferencia = k;
        }
        break;
      }
    }

    let fecha = fechaCabeza || fechaDesdeTitulo(titulo, anioArchivo);
    if (!fechaCabeza && fecha) notas.push(`La planilla no trae fecha. Se usó ${fecha} por el título «${titulo}».`);

    return {
      index,
      titulo: titulo || "Pedido",
      fecha,
      numero: numero == null ? "" : numero,
      estado: estadoDe(estadoTxt),
      proveedor,
      moneda,
      cotizacion,
      transporte,
      transferencia: transferencia || 0,
      margen: margen == null ? MARGEN_DEFAULT : margen,
      lineas,
      notas,
    };
  }).filter((b) => b.lineas.length);

  return { bloques, avisos };
}

export function idPedido(b) {
  const t = slug(b.titulo || "pedido");
  const n = b.numero !== "" && b.numero != null ? "n" + slug(String(b.numero)) : "s" + (Number(b.index) + 1);
  const f = b.fecha ? String(b.fecha).slice(0, 10) : "sinf";
  return `imp-${t}-${n}-${f}`.slice(0, 90);
}

export function idProducto(codigo) {
  return "prod-" + slug(codigo);
}

/** Arma documentos nuevos. No toca los pedidos que ya existen. */
export function documentosDeBloques(bloques, { por = "", ahora = new Date().toISOString(), pedidosYa = [], productosYa = [] } = {}) {
  const ya = new Set(pedidosYa);
  const productos = new Map(productosYa.map((p) => [p.id, { ...p }]));
  const tocados = new Set();
  const pedidos = [];
  const movimientos = [];
  const avisos = [];
  for (const b of bloques) {
    const id = idPedido(b);
    if (ya.has(id)) {
      avisos.push(`El pedido «${b.titulo}» ya estaba cargado.`);
      continue;
    }
    const lineas = b.lineas.map((l) => {
      const calc = lineaPedido({
        cajas: l.cajas,
        unidCaja: l.unidCaja,
        costoUsd: l.costoUsd,
        costoGs: l.costoGs,
        moneda: b.moneda,
        cotizacion: b.cotizacion,
        transportePct: b.transporte,
        margen: b.margen,
      });
      const pid = idProducto(l.codigo);
      const previo = productos.get(pid);
      const costoFinal = calc.costoFinalGs;
      const unidades = calc.unidades;
      let stock = unidades;
      let costo = costoFinal;
      if (previo && b.estado === "recibido") {
        const antes = previo.stock;
        costo = promedioDesde(antes, previo.costo, unidades, costoFinal);
        stock = antes + unidades;
      } else if (previo) {
        stock = previo.stock;
        costo = previo.costo || costoFinal;
      }
      const prod = {
        id: pid,
        codigo: l.codigo,
        descripcion: l.descripcion,
        categoria: (previo && previo.categoria) || adivinarCategoria(l.descripcion),
        costo: b.estado === "recibido" ? costo : (previo ? previo.costo : costoFinal),
        precio: previo && previo.precioManual ? previo.precio : (calc.precioVenta || (previo && previo.precio) || 0),
        precioManual: !!(previo && previo.precioManual),
        stock: b.estado === "recibido" ? stock : (previo ? previo.stock : 0),
        minimo: previo ? previo.minimo : 0,
        ubicacion: (previo && previo.ubicacion) || "Depósito",
        unidCaja: l.unidCaja || 1,
        costoUsd: l.costoUsd || (previo && previo.costoUsd) || null,
        foto: "",
        activo: true,
        nota: l.nota || "",
        por,
        createdAt: previo ? previo.createdAt : ahora,
        updatedAt: ahora,
      };
      productos.set(pid, prod);
      tocados.add(pid);
      if (b.estado === "recibido") {
        movimientos.push({
          id: `imp-${id}-${slug(l.codigo)}`,
          fecha: b.fecha || fechaISO(),
          tipo: "entrada",
          productoId: pid,
          codigo: l.codigo,
          descripcion: l.descripcion,
          cantidad: unidades,
          costoUnitario: costoFinal,
          refTipo: "pedido",
          refId: id,
          nota: `Recepción ${b.titulo}`,
          por,
          createdAt: ahora,
        });
      }
      return {
        productoId: pid,
        codigo: l.codigo,
        descripcion: l.descripcion,
        categoria: prod.categoria,
        cajas: l.cajas,
        unidCaja: l.unidCaja,
        ...calc,
      };
    });
    const tot = totalesPedido(lineas, b.transferencia);
    pedidos.push({
      id,
      titulo: b.titulo,
      fecha: b.fecha || fechaISO(),
      numero: b.numero === "" || b.numero == null ? "" : String(b.numero),
      proveedor: b.proveedor,
      moneda: b.moneda,
      cotizacion: b.cotizacion,
      transportePct: ratioTransporte(b.transporte),
      transferencia: tot.transferencia,
      margen: b.margen,
      estado: b.estado,
      lineas,
      ...tot,
      stockAplicado: b.estado === "recibido",
      notas: b.notas || [],
      por,
      createdAt: ahora,
      updatedAt: ahora,
      recibidoEl: b.estado === "recibido" ? ahora : "",
    });
    for (const n of b.notas || []) avisos.push(`${b.titulo}: ${n}`);
  }
  return {
    productos: [...productos.values()].filter((p) => tocados.has(p.id)),
    pedidos,
    movimientos,
    avisos,
  };
}

function promedioDesde(stock, costo, qty, costoNuevo) {
  const s = Number(stock) || 0;
  const q = Number(qty) || 0;
  if (s <= 0) return costoNuevo;
  return redondearGs((s * (Number(costo) || 0) + q * (Number(costoNuevo) || 0)) / (s + q));
}

export function filasDesdeWorkbook(wb, nombreHoja) {
  const XLSX = globalThis.XLSX;
  if (!XLSX) throw new Error("Falta la librería para leer Excel");
  const nombre = nombreHoja || wb.SheetNames.find((n) => norm(n) === "pedidos") || wb.SheetNames[0];
  const ws = wb.Sheets[nombre];
  if (!ws || !ws["!ref"]) throw new Error("La planilla no tiene la hoja de pedidos");
  const rango = XLSX.utils.decode_range(ws["!ref"]);
  const rows = [];
  for (let r = rango.s.r; r <= rango.e.r; r++) {
    const row = [];
    for (let c = rango.s.c; c <= Math.max(rango.e.c, 13); c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      const cell = ws[addr];
      if (!cell) { row.push(null); continue; }
      row.push({ v: cell.v, f: cell.f, c: cell.c, t: cell.t });
    }
    rows.push(row);
  }
  return rows;
}

export function leerArrayBuffer(buf) {
  const XLSX = globalThis.XLSX;
  if (!XLSX) throw new Error("Falta la librería para leer Excel");
  const wb = XLSX.read(buf, { type: "array", cellDates: true, cellComments: true, cellFormula: true });
  const rows = filasDesdeWorkbook(wb);
  return bloquesDesdeFilas(rows);
}
