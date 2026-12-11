// src/utils/backup.js
// Exportación / importación de una copia de seguridad completa del
// portafolio como archivo JSON. Es la única función de "salida" de datos
// de la app y es enteramente local: nunca toca la red.
//
// En Electron usa los diálogos nativos del sistema operativo (a través del
// proceso principal). En navegador (npm run dev fuera de Electron) usa una
// descarga de Blob y un <input type="file"> como fallback, para poder
// seguir iterando la interfaz sin levantar la app de escritorio.

import { isElectron } from "./http.js";

const BACKUP_VERSION = 1;

const buildBackupPayload = (portfolioData) => ({
  version: BACKUP_VERSION,
  exportedAt: new Date().toISOString(),
  transactions: portfolioData.transactions,
  settings: portfolioData.settings,
});

// Valida que el contenido importado tenga, como mínimo, la forma esperada
// antes de reemplazar los datos actuales del usuario. No es una validación
// exhaustiva de cada transacción (eso ya lo hace isValidTransaction al
// reconstruir los activos) pero evita aceptar un archivo cualquiera.
export const isValidBackupPayload = (payload) => {
  return Boolean(
    payload &&
      typeof payload === "object" &&
      Array.isArray(payload.transactions) &&
      payload.settings &&
      typeof payload.settings === "object"
  );
};

export const exportBackup = async (portfolioData) => {
  const payload = buildBackupPayload(portfolioData);
  const jsonString = JSON.stringify(payload, null, 2);

  if (isElectron) {
    const result = await window.electronAPI.backupExport(jsonString);
    if (result.cancelled) return { ok: false, cancelled: true };
    if (!result.ok) throw new Error(result.error);
    return { ok: true };
  }

  const blob = new Blob([jsonString], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `portafolio-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return { ok: true };
};

// Devuelve { ok: true, payload } con el contenido ya parseado y validado,
// { ok: false, cancelled: true } si el usuario cancela el diálogo, o lanza
// un error si el archivo no es válido.
export const importBackup = async () => {
  if (isElectron) {
    const result = await window.electronAPI.backupImport();
    if (result.cancelled) return { ok: false, cancelled: true };
    if (!result.ok) throw new Error(result.error);

    let payload;
    try {
      payload = JSON.parse(result.data);
    } catch {
      throw new Error("El archivo no es un JSON válido");
    }
    if (!isValidBackupPayload(payload)) {
      throw new Error("El archivo no tiene el formato esperado");
    }
    return { ok: true, payload };
  }

  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/json";
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) {
        resolve({ ok: false, cancelled: true });
        return;
      }
      try {
        const text = await file.text();
        const payload = JSON.parse(text);
        if (!isValidBackupPayload(payload)) {
          reject(new Error("El archivo no tiene el formato esperado"));
          return;
        }
        resolve({ ok: true, payload });
      } catch {
        reject(new Error("El archivo no es un JSON válido"));
      }
    };
    // Sin esto, si el usuario cancela el picker, onchange nunca se dispara
    // y la promesa queda colgada para siempre.
    input.oncancel = () => resolve({ ok: false, cancelled: true });
    input.click();
  });
};
