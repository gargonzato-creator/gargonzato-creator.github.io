// Datos en el aparato primero (IndexedDB). Si hay sesión con permiso, se replican
// solo a las colecciones bazar_*. No se lee ninguna otra app.

import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import {
  initializeAuth, indexedDBLocalPersistence, browserLocalPersistence,
  signInWithPopup, signInWithRedirect, getRedirectResult, GoogleAuthProvider,
  signInWithEmailAndPassword, signOut, onAuthStateChanged, browserPopupRedirectResolver,
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, memoryLocalCache,
  collection, doc, setDoc, onSnapshot, getDoc,
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { APP_ID, firebaseConfig, configInicial } from "./config.js";
import { enIconoIOS, esIOS, mensajeAuth } from "./plataforma.js";

const COLECCIONES = ["productos", "pedidos", "ventas", "movimientos", "gastos", "capital", "cobros", "conteos"];
const DB_NAME = "bazar-ita-kua";

export const state = {
  fase: "cargando",
  modo: "",
  uid: "",
  usuario: "",
  email: "",
  admin: false,
  config: configInicial(),
  productos: [],
  pedidos: [],
  ventas: [],
  movimientos: [],
  gastos: [],
  capital: [],
  cobros: [],
  conteos: [],
  outbox: 0,
  subiendo: false,
  online: navigator.onLine,
  errorNube: "",
  aviso: "",
  errorIngreso: "",
};

const oyen = new Set();
export function onChange(fn) {
  oyen.add(fn);
  return () => oyen.delete(fn);
}
function emitir() {
  for (const fn of oyen) {
    try { fn(state); } catch (e) { console.error(e); }
  }
}

function idb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const n of ["config", ...COLECCIONES, "outbox"]) {
        if (!db.objectStoreNames.contains(n)) db.createObjectStore(n, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txGetAll(db, nombre) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(nombre, "readonly");
    const rq = tx.objectStore(nombre).getAll();
    rq.onsuccess = () => resolve(rq.result || []);
    rq.onerror = () => reject(rq.error);
  });
}

function txPut(db, nombre, doc) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(nombre, "readwrite");
    tx.objectStore(nombre).put(doc);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function txDel(db, nombre, id) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(nombre, "readwrite");
    tx.objectStore(nombre).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

let base;
async function baseLista() {
  if (!base) base = await idb();
  return base;
}

function upsertMem(col, doc) {
  if (col === "config") {
    state.config = { ...configInicial(), ...doc };
    return;
  }
  const arr = state[col];
  const i = arr.findIndex((x) => x.id === doc.id);
  if (i >= 0) arr[i] = doc;
  else arr.push(doc);
}

export function nid(prefijo) {
  return prefijo + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function limpio(obj) {
  if (Array.isArray(obj)) return obj.map(limpio);
  if (obj && typeof obj === "object") {
    const o = {};
    for (const [k, v] of Object.entries(obj)) {
      if (v === undefined) continue;
      o[k] = limpio(v);
    }
    return o;
  }
  return obj;
}

export async function guardarVarios(pares) {
  const ahora = new Date().toISOString();
  const preparados = pares.map(({ col, doc }) => ({ col, doc: limpio({ ...doc, updatedAt: ahora }) }));
  for (const { col, doc } of preparados) upsertMem(col, doc);
  state.outbox += preparados.length;
  emitir();
  const db = await baseLista();
  const tx = db.transaction(["config", ...COLECCIONES, "outbox"], "readwrite");
  for (const { col, doc } of preparados) {
    const store = col === "config" ? "config" : col;
    tx.objectStore(store).put(doc);
    tx.objectStore("outbox").put({ id: col + "/" + doc.id, col, docId: doc.id });
  }
  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  state.outbox = (await txGetAll(db, "outbox")).length;
  flush();
}

export function guardar(col, doc) {
  return guardarVarios([{ col, doc }]);
}

async function cargarLocal() {
  const db = await baseLista();
  const cfg = await txGetAll(db, "config");
  state.config = { ...configInicial(), ...(cfg.find((x) => x.id === "app") || {}) };
  for (const col of COLECCIONES) state[col] = await txGetAll(db, col);
  state.outbox = (await txGetAll(db, "outbox")).length;
}

function esLocalHost() {
  return location.hostname === "localhost" || location.hostname === "127.0.0.1";
}

function marcarRedirect() {
  try { sessionStorage.setItem("bazar-redirect", "1"); } catch (e) {}
}
function veniaDeRedirect() {
  try { return sessionStorage.getItem("bazar-redirect") === "1"; } catch (e) { return false; }
}
function olvidarRedirect() {
  try { sessionStorage.removeItem("bazar-redirect"); } catch (e) {}
}

const app = initializeApp(firebaseConfig, "bazar");
const auth = initializeAuth(app, {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence],
  popupRedirectResolver: browserPopupRedirectResolver,
});
let fs;
try {
  fs = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
} catch (e) {
  try { fs = initializeFirestore(app, { localCache: memoryLocalCache() }); }
  catch { fs = null; }
}

const COL_NUBE = {
  config: "bazar_config",
  productos: "bazar_productos",
  pedidos: "bazar_pedidos",
  ventas: "bazar_ventas",
  movimientos: "bazar_movimientos",
  gastos: "bazar_gastos",
  capital: "bazar_capital",
  cobros: "bazar_cobros",
  conteos: "bazar_conteos",
};

let escuchas = [];
function cortarEscuchas() {
  escuchas.forEach((u) => { try { u(); } catch (e) {} });
  escuchas = [];
}

function aplicarRemoto(col, doc) {
  const local = col === "config" ? state.config : state[col].find((x) => x.id === doc.id);
  const localAt = local && local.updatedAt || "";
  if (String(doc.updatedAt || "") < String(localAt)) return;
  upsertMem(col, doc);
  baseLista().then((db) => txPut(db, col === "config" ? "config" : col, doc)).catch(() => {});
}

function escucharNube() {
  if (!fs || !state.uid) return;
  cortarEscuchas();
  const unCfg = onSnapshot(doc(fs, COL_NUBE.config, "app"), (snap) => {
    if (!snap.exists()) return;
    if (state.outbox && true) {
      // si el doc está en la cola, gana lo local hasta que suba
    }
    aplicarRemoto("config", { id: "app", ...snap.data() });
    emitir();
  }, (e) => falloNube(e));
  escuchas.push(unCfg);
  for (const col of COLECCIONES) {
    const un = onSnapshot(collection(fs, COL_NUBE[col]), (snap) => {
      let cambio = false;
      snap.docChanges().forEach((ch) => {
        if (ch.type === "removed") return;
        aplicarRemoto(col, { id: ch.doc.id, ...ch.doc.data() });
        cambio = true;
      });
      if (cambio) emitir();
    }, (e) => falloNube(e));
    escuchas.push(un);
  }
}

function falloNube(e) {
  const code = e && (e.code || e.message) || "";
  if (String(code).includes("permission-denied")) {
    state.errorNube = "sin permiso en la nube";
  } else if (!navigator.onLine) {
    state.errorNube = "";
  } else {
    state.errorNube = "sin nube";
  }
  emitir();
}

let flushing = false;
async function flush() {
  if (flushing || !fs || !state.uid || state.modo !== "nube" || !navigator.onLine) return;
  flushing = true;
  state.subiendo = true;
  try {
    const db = await baseLista();
    const cola = await txGetAll(db, "outbox");
    state.outbox = cola.length;
    for (const item of cola) {
      const col = item.col;
      const lista = col === "config" ? [state.config] : state[col];
      const docu = (lista || []).find((x) => x.id === item.docId);
      if (!docu) {
        await txDel(db, "outbox", item.id);
        continue;
      }
      const ref = doc(fs, COL_NUBE[col], docu.id);
      await setDoc(ref, limpio(docu), { merge: true });
      await txDel(db, "outbox", item.id);
    }
    state.outbox = (await txGetAll(db, "outbox")).length;
    state.errorNube = "";
  } catch (e) {
    falloNube(e);
  } finally {
    flushing = false;
    state.subiendo = false;
    emitir();
  }
}

addEventListener("online", () => { state.online = true; emitir(); flush(); });
addEventListener("offline", () => { state.online = false; emitir(); });

function cacheAcceso(uid, valor) {
  try { localStorage.setItem("bazar-acceso-" + uid, valor); } catch (e) {}
}
function leerCache(uid) {
  try { return localStorage.getItem("bazar-acceso-" + uid); } catch (e) { return null; }
}

async function revisarAcceso(user) {
  if (!fs) return { ok: false, admin: false, error: "sin nube" };
  try {
    const snap = await getDoc(doc(fs, "accesos", user.uid));
    const d = snap.exists() ? snap.data() || {} : {};
    const admin = d.rol === "admin";
    const ok = admin || (Array.isArray(d.apps) && d.apps.indexOf(APP_ID) >= 0);
    cacheAcceso(user.uid, ok ? (admin ? "admin" : "1") : "0");
    return { ok, admin };
  } catch (e) {
    const cache = leerCache(user.uid);
    if (e && e.code === "permission-denied") return { ok: false, admin: false };
    if (cache === "admin") return { ok: true, admin: true };
    if (cache === "1") return { ok: true, admin: false };
    if (!navigator.onLine) return { ok: false, admin: false, error: "sin señal para confirmar el permiso" };
    return { ok: false, admin: false, error: "no se pudo confirmar el permiso" };
  }
}

function entrarSesion(user, acceso) {
  state.modo = "nube";
  state.uid = user.uid;
  state.email = user.email || "";
  state.usuario = user.displayName || user.email || "Usuario";
  state.admin = !!acceso.admin;
  state.fase = "listo";
  state.aviso = "";
  escucharNube();
  flush();
  emitir();
}

export async function entrarGoogle() {
  if (enIconoIOS()) {
    state.errorIngreso = "Abrí en Safari para ingresar. Google no entra desde el ícono.";
    emitir();
    throw new Error(state.errorIngreso);
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  state.errorIngreso = "";
  if (esIOS()) {
    marcarRedirect();
    await signInWithRedirect(auth, provider, browserPopupRedirectResolver);
    return;
  }
  try {
    await signInWithPopup(auth, provider, browserPopupRedirectResolver);
  } catch (e) {
    const c = e && e.code || "";
    if (c === "auth/popup-blocked" || c === "auth/popup-closed-by-user" || c === "auth/cancelled-popup-request") {
      try {
        marcarRedirect();
        await signInWithRedirect(auth, provider, browserPopupRedirectResolver);
        return;
      } catch (e2) {
        olvidarRedirect();
        state.errorIngreso = mensajeAuth(e2);
        emitir();
        throw e2;
      }
    }
    state.errorIngreso = mensajeAuth(e);
    emitir();
    throw e;
  }
}

export async function entrarClave(email, clave) {
  await signInWithEmailAndPassword(auth, String(email || "").trim(), clave);
}

export async function entrarLocal(nombre) {
  if (!esLocalHost()) throw new Error("Solo en esta computadora de prueba");
  state.modo = "local";
  state.uid = "";
  state.email = "";
  state.admin = false;
  state.usuario = nombre || "Prueba";
  state.fase = "listo";
  try { localStorage.setItem("bazar-local", state.usuario); } catch (e) {}
  emitir();
}

export async function salir() {
  cortarEscuchas();
  state.modo = "";
  state.uid = "";
  state.usuario = "";
  state.email = "";
  state.admin = false;
  state.fase = "login";
  try { localStorage.removeItem("bazar-local"); } catch (e) {}
  if (auth.currentUser) await signOut(auth).catch(() => {});
  emitir();
}

export function syncUI() {
  if (!state.online) return { clase: "off", texto: "Sin conexión · queda en el aparato" };
  if (state.modo === "local") return { clase: "pend", texto: "Solo en este aparato" };
  if (state.fase !== "listo") return { clase: "off", texto: "Sin entrar" };
  if (state.subiendo || state.outbox > 0) return { clase: "pend", texto: state.outbox ? `Subiendo ${state.outbox}…` : "Subiendo…" };
  if (state.errorNube) return { clase: "off", texto: "Guardado aquí · " + state.errorNube };
  return { clase: "ok", texto: "Sincronizado" };
}

async function leerRedirect() {
  const volvia = veniaDeRedirect();
  try {
    if (navigator.onLine === false && !volvia) return null;
    return await getRedirectResult(auth, browserPopupRedirectResolver);
  } finally {
    olvidarRedirect();
  }
}

function esperarAuthInicial() {
  if (auth.currentUser) return Promise.resolve(auth.currentUser);
  return new Promise((resolve) => {
    const unsub = onAuthStateChanged(auth, (user) => {
      unsub();
      resolve(user || null);
    });
  });
}

async function aplicarUsuario(user) {
  if (!user || user.isAnonymous) return false;
  if (state.modo === "nube" && state.uid === user.uid && state.fase === "listo") return true;
  const acceso = await revisarAcceso(user);
  if (!acceso.ok) {
    state.fase = "sin-permiso";
    state.email = user.email || "";
    state.usuario = user.displayName || "";
    state.aviso = acceso.error || "Todavía no tenés permiso. Tomás te habilita en Accesos.";
    if (acceso.error) state.errorIngreso = acceso.error;
    emitir();
    return true;
  }
  state.errorIngreso = "";
  entrarSesion(user, acceso);
  return true;
}

export async function iniciar() {
  await cargarLocal();
  try {
    const redir = await leerRedirect();
    if (redir && redir.user) await aplicarUsuario(redir.user);
  } catch (e) {
    state.errorIngreso = mensajeAuth(e);
  }
  if (state.fase === "cargando") {
    let user = null;
    try { user = await esperarAuthInicial(); } catch (e) { state.errorIngreso = state.errorIngreso || mensajeAuth(e); }
    if (!(await aplicarUsuario(user))) {
      if (esLocalHost()) {
        let nombre = "";
        try { nombre = localStorage.getItem("bazar-local") || ""; } catch (e) {}
        if (nombre) { await entrarLocal(nombre); }
        else state.fase = "login";
      } else {
        state.fase = "login";
      }
      emitir();
    }
  }
  onAuthStateChanged(auth, (user) => {
    if (state.modo === "local") return;
    if (!user || user.isAnonymous) {
      if (state.fase === "listo" || state.fase === "sin-permiso") {
        state.fase = "login";
        state.uid = "";
        state.modo = "";
        emitir();
      }
      return;
    }
    aplicarUsuario(user).catch((e) => {
      state.errorIngreso = mensajeAuth(e);
      state.fase = "login";
      emitir();
    });
  });
}

export { esLocalHost, mensajeAuth };
