// Bazar Ita Kua. Misma nube que el resto de las apps de Tomás.
// Los correos de EQUIPO son una nota: NO dan permiso. El permiso está en Firestore,
// documento accesos/{uid} (rol "admin", o apps incluye "bazar"). Ver README.

export const APP_ID = "bazar";
export const APP_VERSION = "v1.2 (5/12)";
export const ASSET_V = "3";

export const firebaseConfig = {
  apiKey: "AIzaSyAOFcpSMEp2hsP9FWcc7f_zhyiH4Sm6G2Y",
  authDomain: "tg-apps-bbde7.firebaseapp.com",
  projectId: "tg-apps-bbde7",
  storageBucket: "tg-apps-bbde7.firebasestorage.app",
  messagingSenderId: "1058376237664",
  appId: "1:1058376237664:web:b3d63e5d6de5c759b57905",
};

export const EQUIPO = [
  { nombre: "Nicole", correo: "" },
  { nombre: "Tania", correo: "" },
  { nombre: "Tomás", correo: "" },
];

export function configInicial() {
  return {
    id: "app",
    capitalInicial: null,
    reservaMinima: null,
    pagosProximos: null,
    limiteDeuda: 0.25,
    margen: 0.8,
    margenPct: 80,
    margenModo: "costo",
    cotizacion: 5800,
    transporte: 0.35,
    proveedor: "Genesis",
    moneda: "USD",
    ubicacion: "Depósito",
    lugares: ["Depósito", "China Market"],
    lugarCompra: "Depósito",
    lugarVenta: "Depósito",
    importado: false,
    ultimoImport: null,
  };
}
