# Vascuvital Reminder — Extensión de Chrome/Brave/Edge

Extensión Manifest V3 que envía recordatorios de citas de Vascuvital por WhatsApp, con cola de mensajes y plantillas configurables.

## Requisitos

- La plataforma Vascuvital corriendo en `http://localhost:3000`
- Sesión de admin activa en la plataforma
- WhatsApp Web con la cuenta del consultorio iniciada (`web.whatsapp.com`)
- Navegador basado en Chromium: Chrome, Brave o Edge

## Instalación (carga manual)

1. Abre `chrome://extensions` (o `brave://extensions`, `edge://extensions`)
2. Activa el **"Modo desarrollador"** (interruptor arriba a la derecha)
3. Click en **"Cargar descomprimida"**
4. Selecciona la carpeta `whatsapp-extension/` (la que contiene `manifest.json`)
5. Fija la extensión en la barra de herramientas para verla fácilmente.

## Uso

### 1. Generar recordatorios desde la plataforma

1. Abre `http://localhost:3000/calendar`
2. Inicia sesión como admin
3. Click en una cita del calendario → abre el modal de detalle
4. Click en el botón verde **"Enviar recordatorio"**
5. Se abre un mini-menú:
   - **Plantilla**: selecciona la plantilla (Plantilla general, Dra. Cindy, etc.)
   - **Modo de envío**: selecciona **"WhatsApp Web (PC)"**
   - Click en **"Enviar"**
6. El recordatorio se **añade a la cola** (verás un toast verde)
7. Repite para todas las citas que quieras

### 2. Enviar recordatorios desde WhatsApp Web

1. Abre `https://web.whatsapp.com` (mantén esta pestaña abierta)
2. Click en el **icono de la extensión** (Vascuvital Reminder) en la barra de herramientas
3. Se abre el **popup con la cola de recordatorios pendientes**
4. Para cada recordatorio, tienes dos botones:
   - **"Buscar + Copiar"**: busca el número del paciente en el buscador de WhatsApp Web y copia el mensaje al portapapeles
   - **"Copiar"**: solo copia el mensaje al portapapeles
5. Flujo con **"Buscar + Copiar"**:
   - La extensión escribe el número en el buscador de WhatsApp Web (sin recargar)
   - La extensión copia el mensaje al portapapeles
   - **Tú abres el chat**: haz click en el resultado de búsqueda correcto
   - **Pega el mensaje**: Ctrl+V en el compose box
   - Revisa y pulsa **Enviar**
6. El item se elimina de la cola automáticamente

El **badge de la extensión** muestra el número de recordatorios pendientes.

## Configurar plantillas

Las plantillas se editan en **`/settings` → "Plantillas de recordatorio"**:
- Múltiples plantillas (una por doctor o tipo de mensaje)
- Variables disponibles:
  - `{{patient_name}}` — Nombre del paciente
  - `{{doctor_name}}` — Nombre del doctor
  - `{{doctor_specialty}}` — Especialidad del doctor
  - `{{doctor_cmp}}` — CMP del doctor
  - `{{doctor_rne}}` — RNE del doctor
  - `{{appointment_date}}` — Fecha de la cita (formato corto: 11/12/2026)
  - `{{appointment_time}}` — Hora de la cita (HH:mm)
  - `{{appointment_datetime}}` — Fecha y hora combinadas
- Crear, editar, eliminar plantillas
- Botón "Restaurar defaults"

## Estructura

```
whatsapp-extension/
├── manifest.json              # Configuración Manifest V3
├── background.js              # Service worker: cola, extractor
├── content-vascuvital.js      # Botón "Enviar recordatorio" en /calendar
├── content-vascuvital.css     # Estilos del botón
├── content-whatsapp.js        # Busca número + copia mensaje en WhatsApp Web
├── popup.html                 # Popup con la cola
├── popup.css                  # Estilos del popup
├── popup.js                   # Lógica del popup
├── icons/ (16/48/128 png + svg)
└── README.md
```

## Solución de problemas

**El botón "Enviar recordatorio" no aparece**
- Verifica que la extensión esté activa en `chrome://extensions`
- Recarga la página `/calendar` (Ctrl+R)

**"No se encontró el buscador" en WhatsApp Web**
- Asegúrate de tener WhatsApp Web abierto con sesión iniciada
- Recarga la pestaña de WhatsApp Web (Ctrl+R)

**El mensaje no se copia al portapapeles**
- Usa el botón "Copiar" como alternativa
- Verifica que el navegador permita el acceso al portapapeles
