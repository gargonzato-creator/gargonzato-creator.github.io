/* El número no va acá. Está en config.js (WHATSAPP_NUMBER). */
(function () {
  var respaldo = typeof LINKTREE_URL === "string" ? LINKTREE_URL : "https://linktr.ee/tomasgongar";
  var mensajeCta = "Hola, Tomás. Quiero pedir un diagnóstico.";

  function digitos() {
    var crudo = typeof WHATSAPP_NUMBER === "string" ? WHATSAPP_NUMBER : "";
    return crudo.replace(/\D/g, "");
  }

  function hayWhatsapp() {
    return digitos().length >= 8;
  }

  function urlContacto(mensaje) {
    if (!hayWhatsapp()) return respaldo;
    var texto = mensaje ? "?text=" + encodeURIComponent(mensaje) : "";
    return "https://wa.me/" + digitos() + texto;
  }

  function limpio(valor) {
    return String(valor || "").replace(/\s+/g, " ").trim();
  }

  document.querySelectorAll("[data-contact]").forEach(function (enlace) {
    var mensaje = enlace.getAttribute("data-mensaje") || mensajeCta;
    enlace.href = urlContacto(mensaje);
  });

  document.querySelectorAll(".nav-movil a").forEach(function (enlace) {
    enlace.addEventListener("click", function () {
      var menu = enlace.closest("details");
      if (menu) menu.removeAttribute("open");
    });
  });

  document.addEventListener("keydown", function (evento) {
    if (evento.key !== "Escape") return;
    var abierto = document.querySelector(".nav-movil[open]");
    if (abierto) abierto.removeAttribute("open");
  });

  var formulario = document.getElementById("formulario-contacto");
  if (!formulario) return;

  var aviso = document.getElementById("aviso-contacto");
  var boton = formulario.querySelector("[type=submit]");

  formulario.addEventListener("submit", function (evento) {
    evento.preventDefault();
    var datos = new FormData(formulario);
    var nombre = limpio(datos.get("nombre"));
    var zona = limpio(datos.get("zona"));
    var motivo = limpio(datos.get("motivo"));
    var mensaje = limpio(datos.get("mensaje"));

    if (!nombre || !zona || !mensaje) {
      if (aviso) aviso.textContent = "Completá nombre, zona y el mensaje para enviar la consulta.";
      return;
    }
    if (mensaje.length > 1000) mensaje = mensaje.slice(0, 1000);

    var texto = [
      "Hola, Tomás. Soy " + nombre + ".",
      "Zona o establecimiento: " + zona + ".",
      "Consulta: " + motivo + ".",
      mensaje
    ].join("\n");

    var url = urlContacto(texto);
    // Con "noopener", algunos navegadores abren la ventana y aun así devuelven null.
    var ventana = window.open(url, "_blank");
    if (ventana) ventana.opener = null;

    if (boton) {
      boton.disabled = true;
      window.setTimeout(function () { boton.disabled = false; }, 1200);
    }

    if (!aviso) return;
    if (hayWhatsapp()) {
      aviso.textContent = "Se abrió WhatsApp con el texto de tu consulta.";
      return;
    }
    aviso.textContent = "Se abrió el Linktree de Tomás González.";
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(texto).then(function () {
        aviso.textContent = "Se abrió el Linktree. El texto de tu consulta quedó copiado para pegarlo ahí.";
      }).catch(function () {});
    }
  });
})();
