// content-whatsapp.js
// Content script inyectado en https://web.whatsapp.com.
// Escucha mensajes del popup y:
//   1. Busca el número del paciente en el buscador de WhatsApp Web (sin recargar)
//   2. Copia el mensaje al portapapeles para que el admin lo pegue con Ctrl+V
//
// El admin abre el chat manualmente (click en el resultado) y pega el mensaje.

(function () {
  "use strict";

  if (window.__vascuvitalWaInjected) return;
  window.__vascuvitalWaInjected = true;

  const LOG_PREFIX = "[Vascuvital Reminder WA]";
  function log(...args) {
    console.log(LOG_PREFIX, ...args);
  }

  log("Content script cargado.");

  // ── Notificación visual ────────────────────────────────────────────────
  function notify(message, type = "loading", durationMs = 0) {
    let banner = document.getElementById("vascuvital-wa-banner");
    if (!banner) {
      banner = document.createElement("div");
      banner.id = "vascuvital-wa-banner";
      banner.style.cssText =
        "position:fixed;top:16px;left:50%;transform:translateX(-50%);z-index:99999;" +
        "padding:12px 20px;border-radius:8px;font-size:14px;font-family:inherit;" +
        "box-shadow:0 8px 24px rgba(0,0,0,0.2);max-width:480px;text-align:center;";
      document.body.appendChild(banner);
    }
    banner.textContent = message;
    banner.style.background =
      type === "success" ? "#dcfce7" : type === "error" ? "#fee2e2" : "#dbeafe";
    banner.style.color =
      type === "success" ? "#166534" : type === "error" ? "#991b1b" : "#1e40af";
    banner.style.display = "block";
    if (durationMs > 0) {
      setTimeout(() => {
        banner.style.display = "none";
      }, durationMs);
    }
  }

  // ── Encontrar el input del buscador ────────────────────────────────────
  function findSearchInput() {
    const selectors = [
      'input[type="text"][aria-label="Buscar un chat o iniciar uno nuevo"]',
      'input[type="text"][aria-label="Search for a chat or start a new one"]',
      '[data-testid="chat-list-search-container"] input[type="text"]',
      '[data-testid="chat-list-search-container"] input',
      'input[type="text"][aria-label*="buscar" i]',
      'input[type="text"][aria-label*="search" i]',
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el) {
        log("Buscador encontrado con selector:", sel);
        return el;
      }
    }
    return null;
  }

  // ── Buscar el número en el buscador ────────────────────────────────────
  async function searchPhone(phone) {
    log("Buscando teléfono:", phone);

    const searchInput = findSearchInput();
    if (!searchInput) {
      log("No se encontró el buscador.");
      return false;
    }

    // Limpiar y escribir el número.
    searchInput.focus();
    searchInput.value = "";
    searchInput.dispatchEvent(new Event("input", { bubbles: true }));

    const nativeInputSetter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      "value"
    ).set;
    nativeInputSetter.call(searchInput, phone);
    searchInput.dispatchEvent(new Event("input", { bubbles: true }));
    searchInput.dispatchEvent(new Event("change", { bubbles: true }));

    log("Número escrito en el buscador:", phone);

    // Esperar a que aparezcan resultados.
    await new Promise((r) => setTimeout(r, 2500));

    // Verificar que hay resultados.
    const gridcells = Array.from(document.querySelectorAll('div[role="gridcell"]'));
    log("Resultados encontrados:", gridcells.length);

    return true;
  }

  // ── Listener de mensajes ───────────────────────────────────────────────
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === "PING") {
      sendResponse({ ok: true });
      return false;
    }

    if (message.type === "SEARCH_AND_COPY") {
      handleSearchAndCopy(message)
        .then((result) => sendResponse(result))
        .catch((err) => {
          log("Error:", err);
          sendResponse({ ok: false, message: String(err?.message || err) });
        });
      return true;
    }

    if (message.type === "SEARCH_ONLY") {
      handleSearchOnly(message)
        .then((result) => sendResponse(result))
        .catch((err) => {
          log("Error:", err);
          sendResponse({ ok: false, message: String(err?.message || err) });
        });
      return true;
    }

    if (message.type === "COPY_MESSAGE") {
      handleCopyMessage(message)
        .then((result) => sendResponse(result))
        .catch((err) => {
          log("Error:", err);
          sendResponse({ ok: false, message: String(err?.message || err) });
        });
      return true;
    }
  });

  // ── Buscar número + copiar mensaje ──────────────────────────────────────
  async function handleSearchAndCopy(message) {
    const { phone, msg } = message;
    log("Buscar y copiar:", { phone, messageLength: msg?.length });

    notify("Buscando paciente…", "loading");

    // 1. Buscar el número.
    const searched = await searchPhone(phone);
    if (!searched) {
      notify("No se encontró el buscador de WhatsApp Web.", "error", 6000);
      return { ok: false, message: "No se encontró el buscador." };
    }

    // 2. Copiar el mensaje al portapapeles.
    let copied = false;
    try {
      await navigator.clipboard.writeText(msg);
      copied = true;
    } catch (e) {
      log("Error al copiar al portapapeles:", e);
    }

    // 3. Notificar al usuario.
    if (copied) {
      notify(
        "✅ Paciente buscado. Abre el chat del paciente y pega el mensaje con Ctrl+V.",
        "success",
        8000
      );
      return { ok: true, copied: true };
    } else {
      notify(
        "Paciente buscado. No se pudo copiar el mensaje al portapapeles. Cópialo manualmente.",
        "loading",
        8000
      );
      return { ok: true, copied: false };
    }
  }

  // ── Solo buscar número ──────────────────────────────────────────────────
  async function handleSearchOnly(message) {
    const { phone } = message;
    log("Solo buscar:", { phone });

    notify("Buscando paciente…", "loading");
    const searched = await searchPhone(phone);
    if (!searched) {
      notify("No se encontró el buscador de WhatsApp Web.", "error", 6000);
      return { ok: false, message: "No se encontró el buscador." };
    }

    notify("✅ Paciente buscado. Abre el chat del resultado.", "success", 6000);
    return { ok: true };
  }

  // ── Solo copiar mensaje ─────────────────────────────────────────────────
  async function handleCopyMessage(message) {
    const { msg } = message;
    log("Copiar mensaje, length:", msg?.length);

    try {
      await navigator.clipboard.writeText(msg);
      notify("✅ Mensaje copiado. Pégalo con Ctrl+V.", "success", 6000);
      return { ok: true, copied: true };
    } catch (e) {
      log("Error al copiar:", e);
      notify("No se pudo copiar. Cópialo manualmente.", "error", 6000);
      return { ok: false, copied: false };
    }
  }
})();
