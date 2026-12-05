import assert from "node:assert/strict";
import { enIconoIOS, esIOS, esStandalone, mensajeAuth } from "./plataforma.js";

const iphone = { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1", platform: "iPhone", maxTouchPoints: 5, standalone: false, matchMedia: () => ({ matches: false }) };
const ipadMac = { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15", platform: "MacIntel", maxTouchPoints: 5, standalone: false, matchMedia: () => ({ matches: false }) };
const mac = { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15", platform: "MacIntel", maxTouchPoints: 0, standalone: false, matchMedia: () => ({ matches: false }) };
const android = { userAgent: "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36", platform: "Linux armv8l", maxTouchPoints: 5, standalone: false, matchMedia: () => ({ matches: false }) };

assert.equal(esIOS(iphone), true);
assert.equal(esIOS(ipadMac), true);
assert.equal(esIOS(mac), false);
assert.equal(esIOS(android), false);
assert.equal(enIconoIOS(iphone), false);
assert.equal(enIconoIOS({ ...iphone, standalone: true }), true);
assert.equal(enIconoIOS({ ...ipadMac, matchMedia: () => ({ matches: true }) }), true);
assert.equal(esStandalone({ ...android, matchMedia: () => ({ matches: true }) }), true);
assert.equal(enIconoIOS({ ...android, matchMedia: () => ({ matches: true }) }), false);
assert.equal(enIconoIOS({ ...mac, standalone: true }), false);

const largo = mensajeAuth({ code: "auth/popup-blocked", message: "blocked" });
assert.ok(largo.includes("auth/popup-blocked"));
assert.ok(mensajeAuth({ code: "auth/network-request-failed", message: "x" }).includes("Sin conexión"));
assert.ok(mensajeAuth({ message: "firebase down" }).includes("firebase down"));
console.log("plataforma ok");
