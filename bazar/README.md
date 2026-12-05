# Bazar Ita Kua

App de stock, pedidos de importación, ventas y caja de **Bazar Ita Kua** (Nicole y Tania). La planilla vieja decía «Itakua Hogar»: ese nombre ya no se usa.

Dirección canónica:

https://tg-apps-bbde7.firebaseapp.com/bazar/

En el iPhone o iPad: Safari → Compartir → **Agregar a inicio**. El ícono es la casa del logo. Si el ícono se ve chico, es a propósito: se recorta la casa, sin la franja «TIENDA ONLINE».

## Qué hace

- **Inicio:** ventas de hoy, alertas de stock, stock al costo y caja. Botones grandes: Vender, Pedido, Stock, Finanzas.
- **Vender:** buscar, tocar el producto (suma 1), Cobrar. Efectivo, transferencia o fiado. El fiado queda en cuentas por cobrar.
- **Stock:** costo, precio, margen, mínimo y lugar en el depósito. Vista por lugar. Foto opcional.
- **Pedidos:** borrador → pedido → en tránsito → recibido. Al recibir entra el stock y el costo queda en promedio. Cotización y transporte % por pedido. Precio sugerido = costo final × 1,8 (el 180 % de la planilla).
- **Reposición:** productos con stock en el mínimo o menos. «Armar pedido» abre un borrador. Si el mínimo es 0, no alerta.
- **Inventario:** conteo (solo ajusta lo que escribís) y movimientos con quién y cuándo. Nada se borra: se anula con motivo.
- **Finanzas:** el control de la Hoja1, con filtro acumulado o por mes, más gastos, aportes, retiros y préstamos.
- **Importar:** la planilla de arranque, o un .xlsx parecido después.

Sin conexión se guarda en el aparato y sube al volver la señal.

El margen de la casa arranca en 80 % sobre el costo (precio = costo × 1,8), como la planilla. También se puede calcular sobre la venta (precio = costo ÷ (1 − %); el % tiene que ser menor a 100). Los precios nuevos se redondean a Gs. 500. Los precios que ya están cargados no cambian hasta tocar «Aplicar margen» o «Aplicar a todos».

No hay local. El stock que ya estaba queda en Depósito. China Market es lo que se le entrega a Ali. La venta sale de Depósito, salvo que elijas China Market. «Entregar a China Market» pasa unidades de Depósito a China Market. Si un producto no tiene lugares guardados, todo su stock cuenta como Depósito.

## Acceso (lo que tiene que hacer Tomás)

No hay contraseñas en el código.

1. Tomás entra con Google. Si su documento `accesos/{uid}` tiene `rol: "admin"`, ya puede usar esta app y ve el botón **Accesos**.
2. Nicole y Tania abren la app y entran con Google. La primera vez no tienen permiso: la app deja un pedido en `solicitudesAcceso/{uid}`.
3. Tomás toca **Accesos → Habilitar**. Eso agrega `"bazar"` a `accesos/{uid}.apps` y no toca el rol ni las otras apps (finanzas, inventario, etc.).
4. En el ícono del iPhone o iPad, Google no entra. La pantalla dice «Abrí en Safari para ingresar», con el enlace para copiar o abrir Safari. La primera vez se entra en Safari (ahí Google redirige, no abre una ventanita). Si ya guardó una clave de respaldo en Accesos, puede usarla en el ícono. La app no crea esa clave.

`config.js` tiene la lista Nicole, Tania, Tomás con el correo vacío. Completar el correo **no da acceso**. Solo sirve de nota.

En `localhost` aparece un botón con los nombres para probar sin Google. En la dirección publicada no está.

## Datos

Colecciones propias, que las otras apps no leen:

`bazar_config`, `bazar_productos`, `bazar_pedidos`, `bazar_ventas`, `bazar_movimientos`, `bazar_gastos`, `bazar_capital`, `bazar_cobros`, `bazar_conteos`.

La app solo lee, además, `accesos/{el uid de quien entró}` para saber si puede pasar.

## Reglas de Firestore

El fragmento está en `firestore.rules`. **No se desplegó.** Hay que pegarlo dentro de las reglas que ya tiene el proyecto `tg-apps-bbde7`, sin borrar las de las otras apps, y desplegarlo aparte cuando Tomás lo revise.

## Planilla

Hoja Pedidos, mismas cuentas:

- unidades = cajas × unid./caja
- costo Gs./u = costo USD × cotización del pedido
- transporte Gs. = total Gs. × transporte (0,35 = 35 %)
- costo final/u = (total Gs. + transporte) / unidades
- precio de venta = costo final × 180 %
- saldo a favor = transferencia − costo total
- al recibir, costo del producto = promedio ponderado

En el Excel de diciembre el encabezado dice 5540, pero las fórmulas usan `$B$4` (5800, la de noviembre). La importación usa 5800 para que el costo coincida con lo que muestra la planilla, y lo deja anotado en el pedido. Un pedido nuevo usa la cotización que escriban en ese pedido.

El pedido del 8/9/2026 tiene 6200 en el encabezado de transferencia y 3.760.749 en el cuadro de saldo (igual al costo). Se guardó 3.760.749.

Los guaraníes van sin centavos (la planilla a veces deja ,5). Por ese redondeo el stock al costo puede diferir unos guaraníes de la suma con centavos.

Hoja1, con los movimientos reales:

- capital propio = capital inicial + aportes − retiros
- inversión acumulada = capital propio + préstamos recibidos
- caja = capital + aportes + préstamos + ventas de contado + cobros − retiros − pagos a proveedores − gastos − capital de préstamo pagado
- deuda proveedor = lo recibido que todavía no se pagó; si se pagó de más, es anticipo
- deuda financiera = préstamos − capital pagado
- límite = capital propio × el % (25 % de arranque)
- capacidad = el menor entre el cupo que falta y la caja libre (caja − reserva − pagos de los próximos 30 días)
- alerta: la misma fórmula de la celda E22 (completar datos / riesgo alto / precaución / dentro del límite)
- venta potencial = unidades recibidas × precio de venta; rentabilidad = ganancia potencial / costo de esas compras

El filtro de mes mueve facturación, costo, gastos y la venta potencial. Stock, caja y deudas quedan al cierre de ese mes.

## Logo

`logo-fuente.jpg` es el logo oficial. `generar-iconos.py` arma `logo.png` (entrada) y los íconos 180, 192, 512 y maskable, más el `.png.b64` de cada uno. Para cambiar el logo: reemplazá `logo-fuente.jpg` y corré `python3 generar-iconos.py`.

## Publicar

Igual que Reservas: `cd /workspace/firebase-hosting && ./sync.sh && firebase deploy --only hosting --project tg-apps-bbde7`.

`sync.sh` copia el repo, incluida `bazar/`. No hace falta listarla aparte. Las reglas de Firestore no van en ese comando.
