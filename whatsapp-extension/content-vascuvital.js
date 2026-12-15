// content-vascuvital.js
// Content script inyectado en la plataforma Vascuvital (http://localhost:3000).
// Inyecta un botón "Enviar recordatorio" en el modal de detalle de cita.
// Al hacer click, muestra un mini-menú para elegir:
//   - Plantilla (cargada desde el endpoint /reminder)
//   - Modo: WhatsApp Web (PC) o WhatsApp Móvil (api.whatsapp.com)
//
// Arquitectura:
//   - El content script corre en un "mundo aislado" sin acceso a las fibras
//     de React (__reactFiber), y chrome.scripting.executeScript solo está
//     disponible en el background.
//   - Cuando el usuario hace click en "Enviar recordatorio", el content
//     script le pide al background que ejecute la función extractora en el
//     MUNDO PRINCIPAL de la pestaña (via chrome.scripting.executeScript con
//     world: "MAIN"). El background devuelve el appointmentId.
//   - Con el id, el content script muestra un mini-menú con plantillas y modo.
//   - Al confirmar, el content script le pide al background que genere el
//     recordatorio (con la plantilla seleccionada) y abra WhatsApp.

(function () {
  "use strict";

  if (window.__vascuvitalReminderInjected) return;
  window.__vascuvitalReminderInjected = true;

  const LOG_PREFIX = "[Vascuvital Reminder]";
  function log(...args) {
    console.log(LOG_PREFIX, ...args);
  }

  log("Content script cargado.");

  // ── Toast de estado ────────────────────────────────────────────────────
  let toastEl = null;
  function showToast(message, type = "loading", durationMs = 0) {
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.id = "vascuvital-reminder-status";
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = message;
    toastEl.className = "visible " + type;
    if (durationMs > 0) {
      setTimeout(() => {
        toastEl.className = "";
      }, durationMs);
    }
  }

  // ── Pedir al background que extraiga el appointmentId ───────────────────
  async function requestAppointmentId() {
    try {
      const result = await chrome.runtime.sendMessage({ type: "INJECT_EXTRACTOR" });
      log("Resultado de extracción (desde background):", result);
      return result;
    } catch (e) {
      log("Error al pedir el ID al background:", e);
      return { error: String(e?.message || e) };
    }
  }

  // ── Cargar plantillas disponibles desde el endpoint ────────────────────
  async function loadTemplates(appointmentId) {
    try {
      const res = await fetch(
        `${window.location.origin}/api/admin/appointments/${appointmentId}/reminder`,
        { credentials: "include" }
      );
      if (!res.ok) return { templates: [], defaultTemplateId: null, data: null };
      const data = await res.json();
      return {
        templates: data.templates || [],
        defaultTemplateId: data.selectedTemplateId || (data.templates?.[0]?.id ?? null),
        data,
      };
    } catch (e) {
      log("Error al cargar plantillas:", e);
      return { templates: [], defaultTemplateId: null, data: null };
    }
  }

  // ── Icono SVG (papel avión) ─────────────────────────────────────────────
  function createIcon() {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.classList.add("vr-icon");
    svg.innerHTML =
      '<line x1="22" y1="2" x2="11" y2="13"></line>' +
      '<polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>';
    return svg;
  }

  // ── Botón "Enviar recordatorio" ─────────────────────────────────────────
  function createReminderButton() {
    const btn = document.createElement("button");
    btn.id = "vascuvital-reminder-btn";
    btn.type = "button";
    btn.appendChild(createIcon());
    const label = document.createElement("span");
    label.textContent = " Enviar recordatorio";
    btn.appendChild(label);
    btn.addEventListener("click", onReminderClick);
    return btn;
  }

  // ── Mini-menú de opciones ─────────────────────────────────────────────
  let menuEl = null;

  function closeMenu() {
    if (menuEl) {
      menuEl.remove();
      menuEl = null;
    }
  }

  function showMenu(anchorBtn, appointmentId, templatesInfo) {
    closeMenu();
    menuEl = document.createElement("div");
    menuEl.id = "vascuvital-reminder-menu";
    menuEl.style.cssText =
      "position:absolute;z-index:100001;background:#fff;border:1px solid #e5e7eb;" +
      "border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,0.18);padding:16px;" +
      "min-width:280px;font-family:inherit;font-size:13px;";

    // Título
    const title = document.createElement("div");
    title.textContent = "Enviar recordatorio";
    title.style.cssText = "font-weight:600;font-size:14px;margin-bottom:12px;color:#0f172a;";
    menuEl.appendChild(title);

    // Selector de plantilla
    const tplLabel = document.createElement("div");
    tplLabel.textContent = "Plantilla";
    tplLabel.style.cssText = "font-size:12px;color:#64748b;margin-bottom:4px;";
    menuEl.appendChild(tplLabel);

    const tplSelect = document.createElement("select");
    tplSelect.style.cssText =
      "width:100%;padding:8px 10px;border:1px solid #d1d5db;border-radius:8px;font-size:13px;margin-bottom:12px;";
    const templates = templatesInfo.templates;
    const selectedTplId = templatesInfo.defaultTemplateId;
    if (templates.length === 0) {
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = "Plantilla por defecto";
      tplSelect.appendChild(opt);
    } else {
      templates.forEach((t) => {
        const opt = document.createElement("option");
        opt.value = t.id;
        opt.textContent = t.name;
        if (t.id === selectedTplId) opt.selected = true;
        tplSelect.appendChild(opt);
      });
    }
    menuEl.appendChild(tplSelect);

    // Selector de modo
    const modeLabel = document.createElement("div");
    modeLabel.textContent = "Modo de envío";
    modeLabel.style.cssText = "font-size:12px;color:#64748b;margin-bottom:4px;";
    menuEl.appendChild(modeLabel);

    const modeSelect = document.createElement("select");
    modeSelect.style.cssText =
      "width:100%;padding:8px 10px;border:1px solid #d1d5db;border-radius:8px;font-size:13px;margin-bottom:16px;";
    const pcOpt = document.createElement("option");
    pcOpt.value = "pc";
    pcOpt.textContent = "WhatsApp Web (PC)";
    modeSelect.appendChild(pcOpt);
    const mobileOpt = document.createElement("option");
    mobileOpt.value = "mobile";
    mobileOpt.textContent = "WhatsApp Móvil (app)";
    modeSelect.appendChild(mobileOpt);
    menuEl.appendChild(modeSelect);

    // Botones
    const btnRow = document.createElement("div");
    btnRow.style.cssText = "display:flex;gap:8px;justify-content:flex-end;";

    const cancelBtn = document.createElement("button");
    cancelBtn.textContent = "Cancelar";
    cancelBtn.style.cssText =
      "padding:8px 14px;border:1px solid #d1d5db;border-radius:8px;background:#fff;cursor:pointer;font-size:13px;";
    cancelBtn.addEventListener("click", closeMenu);
    btnRow.appendChild(cancelBtn);

    const sendBtn = document.createElement("button");
    sendBtn.textContent = "Enviar";
    sendBtn.style.cssText =
      "padding:8px 18px;border:none;border-radius:8px;background:#047857;color:#fff;cursor:pointer;font-size:13px;font-weight:500;";
    sendBtn.addEventListener("click", async () => {
      const templateId = tplSelect.value;
      const mode = modeSelect.value;
      closeMenu();
      await sendReminder(appointmentId, templateId, mode);
    });
    btnRow.appendChild(sendBtn);

    menuEl.appendChild(btnRow);

    // Posicionar el menú cerca del botón.
    document.body.appendChild(menuEl);
    const rect = anchorBtn.getBoundingClientRect();
    menuEl.style.top = `${rect.bottom + window.scrollY + 6}px`;
    menuEl.style.left = `${rect.left + window.scrollX}px`;

    // Cerrar al hacer click fuera.
    setTimeout(() => {
      document.addEventListener("click", function onDocClick(e) {
        if (menuEl && !menuEl.contains(e.target) && e.target !== anchorBtn) {
          closeMenu();
          document.removeEventListener("click", onDocClick);
        }
      });
    }, 0);
  }

  // ── Enviar recordatorio ───────────────────────────────────────────────
  async function sendReminder(appointmentId, templateId, mode) {
    showToast("Generando recordatorio…", "loading");
    try {
      const response = await chrome.runtime.sendMessage({
        type: "SEND_REMINDER",
        appointmentId,
        origin: window.location.origin,
        templateId: templateId || undefined,
        mode,
      });

      if (response?.ok) {
        if (response.mode === "mobile") {
          showToast("Recordatorio listo. Abriendo WhatsApp…", "success", 4000);
        } else {
          showToast(
            `Recordatorio añadido a la cola (${response.queueLength} pendiente${response.queueLength !== 1 ? "s" : ""}). Abre el popup de la extensión en WhatsApp Web.`,
            "success",
            5000
          );
        }
      } else {
        showToast(
          response?.message || "Error al generar el recordatorio.",
          "error",
          5000
        );
      }
    } catch (e) {
      log("Error de comunicación:", e);
      showToast("Error de comunicación con la extensión.", "error", 5000);
    }
  }

  // ── Click en "Enviar recordatorio" ─────────────────────────────────────
  async function onReminderClick(event) {
    event.preventDefault();
    const btn = event.currentTarget;
    btn.disabled = true;

    // 1. Pedir al background que extraiga el appointmentId (mundo principal).
    const extractResult = await requestAppointmentId();
    const appointmentId = extractResult && extractResult.id;

    if (!appointmentId) {
      log("ERROR: No se pudo obtener el ID. Resultado:", extractResult);
      showToast(
        "No se pudo identificar la cita. Revisa la consola (F12) para más detalle.",
        "error",
        6000
      );
      btn.disabled = false;
      return;
    }

    log("ID obtenido:", appointmentId);

    // 2. Cargar las plantillas disponibles desde el endpoint.
    showToast("Cargando plantillas…", "loading");
    const templatesInfo = await loadTemplates(appointmentId);

    // 3. Mostrar el mini-menú con las opciones.
    btn.disabled = false;
    showMenu(btn, appointmentId, templatesInfo);
  }

  // ── Encontrar el footer del modal de detalle ──────────────────────────
  function findDetailModalFooter() {
    const headings = document.querySelectorAll("h2");
    for (const h of headings) {
      if (h.textContent.trim() !== "Detalle de cita") continue;
      let modalContainer = h;
      for (let i = 0; i < 10; i++) {
        modalContainer = modalContainer.parentElement;
        if (!modalContainer) break;
        const editBtn = Array.from(
          modalContainer.querySelectorAll("button")
        ).find((b) => b.textContent.trim() === "Editar");
        if (editBtn) return editBtn.parentElement;
      }
    }
    return null;
  }

  // ── Inyectar el botón en el modal de detalle ──────────────────────────
  function injectButtonIntoModal() {
    if (document.getElementById("vascuvital-reminder-btn")) return;
    const footer = findDetailModalFooter();
    if (!footer) return;
    const btn = createReminderButton();
    footer.insertBefore(btn, footer.firstChild);
    log("Botón inyectado en el modal de detalle.");
  }

  // ── Observar el DOM para inyectar el botón cuando se abra el modal ────
  const observer = new MutationObserver(() => {
    injectButtonIntoModal();
  });
  observer.observe(document.body, { childList: true, subtree: true });

  injectButtonIntoModal();
})();
