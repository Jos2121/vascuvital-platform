// popup.js — Lógica del popup de la cola de recordatorios.
// Cada item tiene dos botones:
//   1. "Buscar + Copiar": busca el número en WhatsApp Web y copia el mensaje al portapapeles.
//   2. "Copiar": solo copia el mensaje al portapapeles.
// El admin abre el chat manualmente y pega con Ctrl+V.

const QUEUE_KEY = "vascuvitalReminderQueue";

// ── Iconos SVG ──────────────────────────────────────────────────────────
const ICON_USER = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="patient-icon"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>';
const ICON_SEARCH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>';
const ICON_COPY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>';

// ── Utilidades ──────────────────────────────────────────────────────────
function log(...args) {
  console.log("[Vascuvital Popup]", ...args);
}

function showStatus(msg, type = "success", durationMs = 3000) {
  const el = document.getElementById("status-msg");
  el.textContent = msg;
  el.className = "status-msg " + type;
  if (durationMs > 0) {
    setTimeout(() => {
      el.className = "status-msg";
    }, durationMs);
  }
}

// ── Cargar/guardar la cola ────────────────────────────────────────────────
async function loadQueue() {
  return new Promise((resolve) => {
    chrome.storage.local.get([QUEUE_KEY], (data) => {
      resolve(data[QUEUE_KEY] || []);
    });
  });
}

async function saveQueue(queue) {
  return new Promise((resolve) => {
    chrome.storage.local.set({ [QUEUE_KEY]: queue }, resolve);
  });
}

// ── Renderizar la cola ───────────────────────────────────────────────────
async function renderQueue() {
  const queue = await loadQueue();
  const listEl = document.getElementById("queue-list");
  const emptyEl = document.getElementById("empty-state");
  const countEl = document.getElementById("queue-count");

  countEl.textContent = `${queue.length} pendiente${queue.length !== 1 ? "s" : ""}`;

  if (queue.length === 0) {
    listEl.innerHTML = "";
    emptyEl.style.display = "block";
    return;
  }

  emptyEl.style.display = "none";
  listEl.innerHTML = "";

  queue.forEach((item, index) => {
    const itemEl = document.createElement("div");
    itemEl.className = "queue-item";
    itemEl.dataset.index = index;

    // Header: paciente + teléfono
    const header = document.createElement("div");
    header.className = "item-header";

    const patient = document.createElement("div");
    patient.className = "item-patient";
    patient.innerHTML = ICON_USER;
    const nameSpan = document.createElement("span");
    nameSpan.textContent = item.patientName || item.phone;
    patient.appendChild(nameSpan);

    const phone = document.createElement("span");
    phone.className = "item-phone";
    phone.textContent = item.phone;

    header.appendChild(patient);
    header.appendChild(phone);
    itemEl.appendChild(header);

    // Preview del mensaje
    const preview = document.createElement("div");
    preview.className = "item-preview";
    preview.textContent = item.message.slice(0, 150) + (item.message.length > 150 ? "…" : "");
    itemEl.appendChild(preview);

    // Meta: plantilla + fecha
    const meta = document.createElement("div");
    meta.className = "item-meta";
    if (item.templateName) {
      const badge = document.createElement("span");
      badge.className = "template-badge";
      badge.textContent = item.templateName;
      meta.appendChild(badge);
    }
    const time = document.createElement("span");
    time.textContent = new Date(item.timestamp).toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit" });
    meta.appendChild(time);
    itemEl.appendChild(meta);

    // Acciones
    const actions = document.createElement("div");
    actions.className = "item-actions";

    // Botón 1: Buscar + Copiar
    const searchCopyBtn = document.createElement("button");
    searchCopyBtn.className = "btn-send";
    searchCopyBtn.innerHTML = ICON_SEARCH + "<span>Buscar + Copiar</span>";
    searchCopyBtn.title = "Busca el número en WhatsApp Web y copia el mensaje al portapapeles";
    searchCopyBtn.addEventListener("click", () => searchAndCopy(index, itemEl, searchCopyBtn));
    actions.appendChild(searchCopyBtn);

    // Botón 2: Solo copiar
    const copyBtn = document.createElement("button");
    copyBtn.className = "btn-copy";
    copyBtn.innerHTML = ICON_COPY + "<span>Copiar</span>";
    copyBtn.title = "Solo copia el mensaje al portapapeles";
    copyBtn.addEventListener("click", () => copyOnly(index, itemEl, copyBtn));
    actions.appendChild(copyBtn);

    // Botón 3: Eliminar
    const removeBtn = document.createElement("button");
    removeBtn.className = "btn-remove";
    removeBtn.textContent = "✕";
    removeBtn.title = "Eliminar de la cola";
    removeBtn.addEventListener("click", () => removeFromQueue(index));
    actions.appendChild(removeBtn);

    itemEl.appendChild(actions);
    listEl.appendChild(itemEl);
  });
}

// ── Buscar + Copiar ───────────────────────────────────────────────────────
async function searchAndCopy(index, itemEl, btn) {
  const queue = await loadQueue();
  const item = queue[index];
  if (!item) return;

  btn.disabled = true;
  itemEl.classList.add("sending");
  btn.querySelector("span").textContent = "Buscando…";

  try {
    // 1. Copiar el mensaje al portapapeles DESDE EL POPUP (no desde el
    //    content script de WhatsApp Web, que tiene CSP estricto y bloquea
    //    el acceso al portapapeles).
    try {
      await navigator.clipboard.writeText(item.message);
      log("Mensaje copiado al portapapeles desde el popup.");
    } catch (e) {
      log("Error al copiar desde el popup:", e);
      // Si el popup no puede copiar, intentar desde el content script.
    }

    // 2. Encontrar la pestaña de WhatsApp Web.
    const tabs = await chrome.tabs.query({ url: "https://web.whatsapp.com/*" });
    if (tabs.length === 0) {
      showStatus("Abre WhatsApp Web (web.whatsapp.com) primero.", "error", 5000);
      btn.disabled = false;
      itemEl.classList.remove("sending");
      btn.querySelector("span").textContent = "Buscar + Copiar";
      return;
    }

    const tab = tabs.find((t) => t.active) || tabs[0];
    await chrome.tabs.update(tab.id, { active: true });

    // 3. Asegurar que el content script esté inyectado.
    let scriptReady = false;
    try {
      const testResponse = await chrome.tabs.sendMessage(tab.id, { type: "PING" });
      scriptReady = testResponse?.ok === true;
    } catch (e) {
      console.log("[Vascuvital Popup] Content script no responde, inyectando...");
    }

    if (!scriptReady) {
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ["content-whatsapp.js"],
        });
        await new Promise((r) => setTimeout(r, 500));
      } catch (e) {
        console.log("[Vascuvital Popup] Error al inyectar:", e.message);
      }
    }

    // 4. Enviar SEARCH_ONLY al content script (solo buscar el número).
    btn.querySelector("span").textContent = "Buscando…";
    const response = await chrome.tabs.sendMessage(tab.id, {
      type: "SEARCH_ONLY",
      phone: item.phone,
    });

    if (response?.ok) {
      itemEl.classList.remove("sending");
      itemEl.classList.add("sent");
      btn.innerHTML = "✓ Buscado";
      showStatus(
        "Paciente buscado y mensaje copiado. Abre el chat y pega con Ctrl+V.",
        "success",
        8000
      );
      // Eliminar de la cola DESPUÉS de confirmar que todo funcionó.
      await removeFromQueue(index, true);
      setTimeout(renderQueue, 1500);
    } else {
      throw new Error(response?.message || "Error al buscar");
    }
  } catch (e) {
    log("Error:", e);
    itemEl.classList.remove("sending");
    itemEl.classList.add("error");
    btn.disabled = false;
    btn.querySelector("span").textContent = "Reintentar";
    showStatus(`Error: ${e.message}`, "error", 6000);
  }
}

// ── Solo copiar ──────────────────────────────────────────────────────────
async function copyOnly(index, itemEl, btn) {
  const queue = await loadQueue();
  const item = queue[index];
  if (!item) return;

  btn.disabled = true;
  btn.querySelector("span").textContent = "Copiando…";

  try {
    // Copiar al portapapeles directamente desde el popup.
    await navigator.clipboard.writeText(item.message);
    btn.querySelector("span").textContent = "✓ Copiado";
    showStatus("Mensaje copiado. Pégalo con Ctrl+V en WhatsApp Web.", "success", 5000);
    setTimeout(() => {
      btn.disabled = false;
      btn.querySelector("span").textContent = "Copiar";
    }, 2000);
  } catch (e) {
    log("Error al copiar:", e);
    btn.disabled = false;
    btn.querySelector("span").textContent = "Copiar";
    showStatus("No se pudo copiar. Intenta de nuevo.", "error", 5000);
  }
}

// ── Eliminar item ────────────────────────────────────────────────────────
async function removeFromQueue(index, skipRender = false) {
  const queue = await loadQueue();
  queue.splice(index, 1);
  await saveQueue(queue);
  if (!skipRender) {
    renderQueue();
  }
}

// ── Limpiar cola ─────────────────────────────────────────────────────────
async function clearQueue() {
  const queue = await loadQueue();
  if (queue.length === 0) return;
  if (!confirm(`¿Eliminar ${queue.length} recordatorio(s) de la cola?`)) return;
  await saveQueue([]);
  renderQueue();
  showStatus("Cola limpiada.", "success", 2000);
}

// ── Inicializar ──────────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", () => {
  renderQueue();
  document.getElementById("clear-btn").addEventListener("click", clearQueue);
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes[QUEUE_KEY]) {
    renderQueue();
  }
});
