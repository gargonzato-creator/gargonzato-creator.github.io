# Reservas AC (Almacén de Carnes)

App PWA de reservas y mapa de mesas. Dirección canónica:

https://tg-apps-bbde7.firebaseapp.com/reservas/

- Misma clave del equipo que Inventario TG. No hay datos financieros.
- Google Calendar: desde la v3.5 las reservas llegan solas desde el calendario de almacendecarnespy@gmail.com con un script del box (ver `README-sync.md` en `/workspace/reservas-ac-puente/`). El pie de la app muestra el estado real («Calendar: sincronizado hace X min» o «error»). Bims: no conectado.
- Firestore: `reservas_carnes/config`, `reservas_carnes/config/mesas/{id}`, `reservas_carnes/config/reservas/{id}`.
- Las reservas no se borran; solo cambian de estado (pendiente, confirmada, llegó, no se presentó, cancelada).
- El mapa de mesas (v3) sigue el POS de Bims: Salón Mayoría, Patio, Granero y Tienda. Mesa Especial no está (Tomás no la pidió). La capacidad no viene de Bims: 2 por defecto, 4 las alargadas y 6 las barras, y se edita en la app. El turno «Sábado noche» se puede cambiar en Editar salón.
- v3.5: el mapa de iPad/tablet escala con un solo factor (mismo plano 1920×1200 de Bims, sin deformar; mesas de al menos 48 px; si la altura no alcanza se desplaza la página). En iPhone sigue el ajuste compacto de la v3.1.
- v3.5: «Unir mesas» (botón debajo del mapa): se tocan mesas del mismo sector y se unen para la fecha y el turno elegidos (`reservas_carnes/config/uniones/{id}`: fecha, turnoId, mesaIds, capacidad, estado ocupada/reservada, activa). No cambia la capacidad base de cada mesa ni toca reservas. Se separa desde la hoja de la unión (`activa:false`, no se borra nada).
- Estado del sync de Calendar: `reservas_carnes/config/sync/calendar` (estado, ultimo_ok_ms, ultimo_intento_ms, mensaje, contadores).
- En la pestaña Lista, el botón «Imprimir» (v3.4) abre la hoja del sábado y el turno elegidos para AirPrint o guardar como PDF.

Publicación: `cd /workspace/firebase-hosting && ./sync.sh && firebase deploy --only hosting --project tg-apps-bbde7`.
`sync.sh` copia todo el repo (incluida esta carpeta `reservas/`); no hace falta listarla aparte.
