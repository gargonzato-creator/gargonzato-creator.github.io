import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
import { calcularBalance, lineaPedido, lugaresProducto, precioDesdeMargen, promedioPonderado, redondear500, redondearGs, sacarStock, stockAlCostoDe, stockDe, textoLugares } from "./formulas.js";
import { bloquesDesdeFilas, documentosDeBloques } from "./importar.js";

const codigo = fs.readFileSync(new URL("./vendor/xlsx.full.min.js", import.meta.url), "utf8");
const sandbox = { exports: {}, module: { exports: {} }, console, Buffer };
vm.createContext(sandbox);
vm.runInContext(codigo, sandbox);
const XLSX = sandbox.exports;
assert.ok(XLSX.read, "SheetJS no cargó");

const buf = fs.readFileSync(new URL("./Pedidos_ItaKua.xlsx", import.meta.url));
const wb = XLSX.read(buf, { type: "buffer", cellDates: true, cellComments: true, cellFormula: true });
const ws = wb.Sheets.Pedidos;
const rango = XLSX.utils.decode_range(ws["!ref"]);
const rows = [];
for (let r = rango.s.r; r <= rango.e.r; r++) {
  const row = [];
  for (let c = 0; c <= 13; c++) {
    const cell = ws[XLSX.utils.encode_cell({ r, c })];
    row.push(cell ? { v: cell.v, f: cell.f, c: cell.c, t: cell.t } : null);
  }
  rows.push(row);
}
const { bloques } = bloquesDesdeFilas(rows);
assert.equal(bloques.length, 3, "tres pedidos");
assert.equal(bloques[0].lineas.length, 5);
assert.equal(bloques[1].lineas.length, 5);
assert.equal(bloques[2].lineas.length, 5);
assert.equal(bloques[1].cotizacion, 5800, "diciembre usa B4");
assert.ok(bloques[1].notas.some((n) => n.includes("5540")));
assert.equal(bloques[0].estado, "recibido");
assert.equal(bloques[2].fecha, "2026-09-08");
assert.equal(redondearGs(bloques[2].transferencia), 3760749);
assert.ok(String(bloques[1].lineas[0].descripcion).toLowerCase().includes("blanco"));
assert.notEqual(bloques[1].lineas[2].codigo, bloques[1].lineas[4].codigo);

const cortina = lineaPedido({ cajas: 1, unidCaja: 25, costoUsd: 7.25, moneda: "USD", cotizacion: 5800, transportePct: 0.35, margen: 0.8 });
assert.equal(cortina.unidades, 25);
assert.equal(cortina.costoGs, 42050);
assert.equal(cortina.costoFinalGs, 56768);
assert.equal(cortina.precioVenta, 102182);
assert.equal(cortina.totalFinalGs, 56768 * 25);

const adhesivo = lineaPedido({ cajas: 1, unidCaja: 12, costoUsd: 6.2, moneda: "USD", cotizacion: 5800, transportePct: 0.35, margen: 0.8 });
assert.equal(adhesivo.costoFinalGs, 48546);

const docs = documentosDeBloques(bloques, { por: "test", ahora: "2026-12-05T12:00:00.000Z" });
assert.equal(docs.productos.length, 15);
assert.equal(docs.pedidos.length, 3);
assert.equal(docs.movimientos.length, 15);
const stock = docs.productos.reduce((s, p) => s + p.stock * p.costo, 0);
const stockMov = stockAlCostoDe(docs.movimientos, null);
assert.equal(stockMov, stock, "el stock al costo sale de los movimientos");
console.log("PRODUCTOS", docs.productos.length);
console.log("STOCK_AL_COSTO", stock);
console.log("PEDIDOS", docs.pedidos.map((p) => `${p.titulo} ${p.fecha} n=${p.numero} costo=${p.costoTotalGs} trans=${p.transferencia} saldo=${p.saldoFavorGs} cot=${p.cotizacion}`).join("\n"));
for (const p of docs.productos) console.log(p.codigo, p.stock, p.costo, p.precio, p.descripcion);

const otra = documentosDeBloques(bloques, { pedidosYa: docs.pedidos.map((p) => p.id), productosYa: docs.productos });
assert.equal(otra.pedidos.length, 0, "no duplica");

assert.equal(promedioPonderado(10, 1000, 10, 3000), 2000);

const data = {
  config: { capitalInicial: 20000000, reservaMinima: 1000000, pagosProximos: 0, limiteDeuda: 0.25 },
  productos: docs.productos,
  pedidos: docs.pedidos,
  ventas: [],
  movimientos: docs.movimientos,
  gastos: [],
  capital: [],
  cobros: [],
};
const bal = calcularBalance(data, {});
assert.equal(bal.stockAlCosto, stock);
assert.equal(bal.alerta, "DENTRO DEL LIMITE");
assert.ok(bal.capitalPropio === 20000000);
assert.equal(bal.facturacion, 0);
const venta = {
  id: "v1", fecha: "2026-12-05", total: 100000, costo: 50000, medio: "efectivo", anulado: false,
};
const movSalida = { productoId: docs.productos[0].id, fecha: "2026-12-05", tipo: "salida", cantidad: -1, createdAt: "2026-12-05T15:00:00.000Z" };
const bal2 = calcularBalance({
  ...data,
  ventas: [venta],
  movimientos: [...docs.movimientos, movSalida],
  gastos: [{ id: "g", fecha: "2026-12-05", monto: 10000, anulado: false }],
}, { desde: "2026-12-01", hasta: "2026-12-31" });
assert.equal(bal2.facturacion, 100000);
assert.equal(bal2.costoVendido, 50000);
assert.equal(bal2.gananciaBruta, 50000);
assert.equal(bal2.gananciaNeta, 40000);
assert.equal(bal2.gastos, 10000);
const sinCapital = calcularBalance({ ...data, config: {} }, {});
assert.equal(sinCapital.alerta, "COMPLETAR DATOS");
console.log("BALANCE_OK", bal.caja, bal.pagosProveedores, bal.deudaProveedor, bal.anticipoProveedor);
assert.equal(precioDesdeMargen(10000, 80, "costo"), 18000);
assert.equal(precioDesdeMargen(10000, 80, "venta"), 50000);
assert.equal(precioDesdeMargen(10000, 100, "venta"), null);
assert.equal(redondear500(102182), 102000);
const viejo = { stock: 25, costo: 1000, precio: 18000 };
assert.deepEqual(lugaresProducto(viejo), { "Depósito": 25 });
assert.equal(stockDe(viejo), 25);
assert.equal(textoLugares(viejo, ["Depósito", "China Market"]), "Dep 25");
const sacado = sacarStock(viejo, "Depósito", 3);
assert.equal(sacado.stock, 22);
assert.equal(sacado.lugares["Depósito"], 22);
assert.equal(sacado.avisos.length, 0);
const corto = sacarStock({ stock: 2 }, "China Market", 5);
assert.ok(corto.avisos.length > 0);
assert.equal(corto.stock, -3);
console.log("ok");
