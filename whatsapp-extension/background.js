// background.js
// Service worker (Manifest V3).
//
// Responsabilidades:
//   1. INJECT_EXTRACTOR: ejecuta la función extractora en el mundo principal
//      de la pestaña de Vascuvital (via chrome.scripting con world: "MAIN")
//      para obtener el appointmentId de las fibras de React. Devuelve el id.
//   2. SEND_REMINDER: llama al endpoint /api/admin/appointments/[id]/reminder
//      y añade el recordatorio a la COLA (no abre WhatsApp Web).
//      En modo móvil, abre api.whatsapp.com/send directamente.
//   3. INJECT_MESSAGE: el popup pide inyectar un mensaje en la pestaña activa
//      de WhatsApp Web. El background reenvía el mensaje al content script
//      de esa pestaña.

const QUEUE_KEY = "vascuvitalReminderQueue";

// ── Listener principal ──────────────────────────────────────────────────
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "SEND_REMINDER") {
    handleSendReminder(message, sender)
      .then((result) => sendResponse(result))
      .catch((err) => {
        console.error("[Vascuvital Reminder] error en SEND_REMINDER:", err);
        sendResponse({ ok: false, message: String(err?.message || err) });
      });
    return true; // respuesta asíncrona
  }

  if (message.type === "INJECT_EXTRACTOR") {
    handleInjectExtractor(sender)
      .then((result) => sendResponse(result))
      .catch((err) => {
        console.error("[Vascuvital Reminder] error en INJECT_EXTRACTOR:", err);
        sendResponse({ error: String(err?.message || err) });
      });
    return true; // respuesta asíncrona
  }

  if (message.type === "INJECT_MESSAGE") {
    // El popup pide inyectar un mensaje en la pestaña activa de WhatsApp Web.
    handleInjectMessage(message)
      .then((result) => sendResponse(result))
      .catch((err) => {
        console.error("[Vascuvital Reminder] error en INJECT_MESSAGE:", err);
        sendResponse({ ok: false, message: String(err?.message || err) });
      });
    return true; // respuesta asíncrona
  }
});

// ── INJECT_EXTRACTOR: ejecuta la función en el mundo principal ──────────
async function handleInjectExtractor(sender) {
  const tabId = sender.tab?.id;
  if (!tabId) {
    return { error: "no tab id" };
  }

  const results = await chrome.scripting.executeScript({
    target: { tabId },
    world: "MAIN",
    func: extractAppointmentIdFromPage,
  });

  if (!results || results.length === 0) {
    return { error: "no result" };
  }
  return results[0].result;
}

// Esta función se ejecuta en el MUNDO PRINCIPAL de la página de Vascuvital.
// Tiene acceso a las fibras de React (__reactFiber).
function extractAppointmentIdFromPage() {
  const headings = document.querySelectorAll("h2");
  let detailHeading = null;
  for (const h of headings) {
    if (h.textContent.trim() === "Detalle de cita") {
      detailHeading = h;
      break;
    }
  }
  if (!detailHeading) return { error: "no modal" };

  let modalContainer = detailHeading;
  for (let i = 0; i < 10; i++) {
    modalContainer = modalContainer.parentElement;
    if (!modalContainer) return { error: "no container" };
    const editBtn = Array.from(modalContainer.querySelectorAll("button")).find(
      (b) => b.textContent.trim() === "Editar"
    );
    if (editBtn) break;
  }
  if (!modalContainer) return { error: "no container" };

  const reactKey = Object.keys(modalContainer).find(
    (k) => k.startsWith("__reactFiber") || k.startsWith("__reactInternalInstance")
  );
  if (!reactKey) return { error: "no fiber" };

  let fiber = modalContainer[reactKey];
  for (let i = 0; i < 60 && fiber; i++) {
    const props = fiber.memoizedProps;
    if (props && typeof props === "object") {
      if (
        props.event &&
        props.event.id &&
        typeof props.event.id === "string" &&
        props.event.id.length > 15
      ) {
        return { id: props.event.id, source: "props.event" };
      }
    }
    let state = fiber.memoizedState;
    let stateIdx = 0;
    while (state && stateIdx < 40) {
      const val = state.memoizedState;
      if (val && typeof val === "object" && val !== null) {
        if (
          typeof val.id === "string" &&
          val.id.length > 15 &&
          (val.extendedProps !== undefined || val.title !== undefined)
        ) {
          return { id: val.id, source: "state", level: i, stateIdx };
        }
      }
      state = state.next;
      stateIdx++;
    }
    fiber = fiber.return;
  }
  return { error: "no id found" };
}

// ── SEND_REMINDER: genera el recordatorio y lo añade a la cola ─────────
async function handleSendReminder(message, sender) {
  const { appointmentId, origin, mode, templateId } = message;

  if (!appointmentId) {
    return { ok: false, message: "Falta el ID de la cita." };
  }

  console.log("[Vascuvital Reminder] SEND_REMINDER - appointmentId:", appointmentId, "mode:", mode || "pc", "templateId:", templateId || "default");

  // Llamar al endpoint de recordatorio de la plataforma (con templateId si se especificó).
  let url = `${origin}/api/admin/appointments/${appointmentId}/reminder`;
  if (templateId) {
    url += `?templateId=${encodeURIComponent(templateId)}`;
  }
  const res = await fetch(url, {
    credentials: "include",
    headers: { Accept: "application/json" },
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    console.error("[Vascuvital Reminder] Error del endpoint /reminder:", res.status, text);
    return {
      ok: false,
      message: `Error ${res.status} al generar el recordatorio. ${text.slice(0, 200)}`,
    };
  }

  const data = await res.json();
  console.log("[Vascuvital Reminder] Respuesta del endpoint /reminder:", {
    phone: data.patient?.waId,
    messageLength: data.message?.length,
    selectedTemplateId: data.selectedTemplateId,
  });

  // En modo móvil: abrir api.whatsapp.com/send directamente (abre la app móvil).
  if (mode === "mobile") {
    const waUrl = `https://api.whatsapp.com/send?phone=${encodeURIComponent(
      data.patient.waId
    )}&text=${encodeURIComponent(data.message)}`;
    await chrome.tabs.create({ url: waUrl });
    return { ok: true, mode: "mobile" };
  }

  // Modo PC: añadir a la cola (no abrir WhatsApp Web).
  // Encontrar el nombre de la plantilla usada.
  const templateName = data.templates?.find((t) => t.id === data.selectedTemplateId)?.name || data.selectedTemplateId;

  const queueItem = {
    id: `rem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    phone: data.patient.waId,
    patientName: data.patient.fullName || data.patient.waId,
    message: data.message,
    templateId: data.selectedTemplateId,
    templateName,
    timestamp: Date.now(),
  };

  // Añadir a la cola en el storage.
  const queue = await getQueue();
  queue.push(queueItem);
  await saveQueue(queue);
  console.log("[Vascuvital Reminder] Recordatorio añadido a la cola. Total:", queue.length);

  // Actualizar el badge de la extensión con el número de items pendientes.
  await updateBadge(queue.length);

  return { ok: true, mode: "pc", queueLength: queue.length };
}

// ── INJECT_MESSAGE: reenvía el mensaje al content script de WhatsApp Web ─
async function handleInjectMessage(message) {
  const { message: msg, phone } = message;

  // Encontrar la pestaña de WhatsApp Web.
  const tabs = await chrome.tabs.query({ url: "https://web.whatsapp.com/*" });
  if (tabs.length === 0) {
    return { ok: false, message: "No hay pestaña de WhatsApp Web abierta." };
  }

  // Usar la pestaña activa de WhatsApp Web, o la primera.
  const tab = tabs.find((t) => t.active) || tabs[0];

  try {
    // Enfocar la pestaña de WhatsApp Web.
    await chrome.tabs.update(tab.id, { active: true });

    // Enviar el mensaje al content script de WhatsApp Web.
    const response = await chrome.tabs.sendMessage(tab.id, {
      type: "INJECT_MESSAGE",
      message: msg,
      phone,
    });
    return response || { ok: false, message: "Sin respuesta del content script." };
  } catch (e) {
    // Si el content script no está inyectado (pestaña cargada antes de instalar
    // la extensión), inyectarlo manualmente.
    console.log("[Vascuvital Reminder] Content script no responde, inyectando...", e);
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ["content-whatsapp.js"],
      });
      // Reintentar el mensaje.
      const response = await chrome.tabs.sendMessage(tab.id, {
        type: "INJECT_MESSAGE",
        message: msg,
        phone,
      });
      return response || { ok: false, message: "Sin respuesta tras inyección." };
    } catch (e2) {
      return { ok: false, message: `No se pudo inyectar: ${e2.message}` };
    }
  }
}

// ── Utilidades de la cola ────────────────────────────────────────────────
function getQueue() {
  return new Promise((resolve) => {
    chrome.storage.local.get([QUEUE_KEY], (data) => {
      resolve(data[QUEUE_KEY] || []);
    });
  });
}

function saveQueue(queue) {
  return new Promise((resolve) => {
    chrome.storage.local.set({ [QUEUE_KEY]: queue }, resolve);
  });
}

async function updateBadge(count) {
  if (count > 0) {
    await chrome.action.setBadgeText({ text: String(count) });
    await chrome.action.setBadgeBackgroundColor({ color: "#047857" });
  } else {
    await chrome.action.setBadgeText({ text: "" });
  }
}

// Actualizar el badge cuando cambia la cola.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes[QUEUE_KEY]) {
    const count = changes[QUEUE_KEY].newValue?.length || 0;
    updateBadge(count);
  }
});

// Al iniciar el service worker, actualizar el badge con la cola actual.
getQueue().then((queue) => updateBadge(queue.length));
