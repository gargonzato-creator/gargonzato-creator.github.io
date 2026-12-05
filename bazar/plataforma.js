// Dónde está abierta la app. En el ícono de inicio del iPhone/iPad Google no termina.

export const URL_ENTRADA = "https://tg-apps-bbde7.firebaseapp.com/bazar/";

function entornoReal() {
  return {
    userAgent: typeof navigator !== "undefined" ? navigator.userAgent : "",
    platform: typeof navigator !== "undefined" ? navigator.platform : "",
    maxTouchPoints: typeof navigator !== "undefined" ? navigator.maxTouchPoints : 0,
    standalone: typeof navigator !== "undefined" && navigator.standalone === true,
    matchMedia: (q) => {
      try { return typeof matchMedia === "function" ? matchMedia(q) : { matches: false }; }
      catch (e) { return { matches: false }; }
    },
  };
}

export function esIOS(env = entornoReal()) {
  const ua = String((env && env.userAgent) || "");
  const iPadComoMac = env && env.platform === "MacIntel" && (env.maxTouchPoints || 0) > 1;
  return /iPhone|iPad|iPod/i.test(ua) || !!iPadComoMac;
}

export function esStandalone(env = entornoReal()) {
  try { if (env && env.standalone === true) return true; } catch (e) {}
  try { return !!(env && env.matchMedia && env.matchMedia("(display-mode: standalone)").matches); }
  catch (e) { return false; }
}

export function enIconoIOS(env = entornoReal()) {
  return esIOS(env) && esStandalone(env);
}

export function mensajeAuth(e) {
  const c = (e && e.code) || "";
  const m = (e && e.message) || (e ? String(e) : "");
  if (c === "auth/popup-closed-by-user" || c === "auth/cancelled-popup-request") return "Se cerró Google antes de terminar. " + (c ? "(" + c + ")" : "");
  if (c === "auth/popup-blocked") return "El navegador bloqueó la ventana de Google. (" + c + ")";
  if (c === "auth/network-request-failed") return "Sin conexión para entrar. (" + c + ")";
  if (c === "auth/unauthorized-domain") return "Este dominio no está habilitado para entrar. (" + c + ")";
  if (c === "auth/too-many-requests") return "Demasiados intentos. Esperá un momento. (" + c + ")";
  if (c === "auth/wrong-password" || c === "auth/invalid-credential" || c === "auth/user-not-found" || c === "auth/invalid-login-credentials") {
    return "Correo o clave incorrectos. Si todavía no guardaste una clave de respaldo, entrá con Google en Safari.";
  }
  if (c === "auth/web-storage-unsupported") return "Este ícono no puede guardar la sesión de Google. Abrí Safari. (" + c + ")";
  if (c && m) return m + " (" + c + ")";
  return m || "No se pudo entrar.";
}
