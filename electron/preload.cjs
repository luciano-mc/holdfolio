const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {
  httpGetJson: (url) => ipcRenderer.invoke("http-get-json", url),
  httpGetText: (url) => ipcRenderer.invoke("http-get-text", url),
  backupExport: (jsonString) => ipcRenderer.invoke("backup-export", jsonString),
  backupImport: () => ipcRenderer.invoke("backup-import"),
  // Auto-actualización: ver electron/main.cjs. `onUpdateDownloaded` devuelve
  // una función para des-suscribirse, siguiendo el mismo patrón que un
  // listener de evento del DOM, para que el componente de React que lo use
  // pueda limpiar el listener en su cleanup de useEffect.
  checkForUpdates: () => ipcRenderer.invoke("check-for-updates"),
  quitAndInstall: () => ipcRenderer.invoke("quit-and-install"),
  getAppVersion: () => ipcRenderer.invoke("get-app-version"),
  onUpdateDownloaded: (callback) => {
    const handler = (_event, info) => callback(info);
    ipcRenderer.on("update-downloaded", handler);
    return () => ipcRenderer.removeListener("update-downloaded", handler);
  },
});
