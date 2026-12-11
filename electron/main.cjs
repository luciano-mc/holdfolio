const { app, BrowserWindow, ipcMain, Menu, session, dialog } = require("electron");
const path = require("path");
const fs = require("fs/promises");
const { autoUpdater } = require("electron-updater");

const isDev = process.env.NODE_ENV === "development";

let mainWindow = null;

// ─────────────────────────────────────────────
// Content-Security-Policy
// Defensa en profundidad además de contextIsolation/sandbox: aunque el
// renderer nunca debería poder iniciar conexiones de red arbitrarias,
// esta CSP asegura que ni siquiera una inyección de HTML/script conseguida
// por otra vía pueda cargar recursos de orígenes no esperados. connect-src
// se restringe a los mismos hosts de la whitelist de red (ALLOWED_HOSTS),
// más 'self' para el propio bundle.
//
// Se aplica SOLO en producción (ver app.whenReady más abajo): en
// desarrollo, el servidor de Vite necesita ejecutar un script inline para
// el cliente de HMR / React Refresh, que esta CSP bloquearía.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self' https://open.er-api.com https://api.coingecko.com https://stooq.com https://query1.finance.yahoo.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join("; ");

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: "#F8F9FA",
    autoHideMenuBar: true,
    // En Windows/Linux esto define el ícono de la ventana y la barra de
    // tareas en modo desarrollo (electron .). En la app empaquetada,
    // electron-builder ya inyecta el ícono correcto por plataforma
    // (build-resources/icon.{ico,icns,png}), pero declararlo acá también
    // evita el ícono genérico de Electron mientras se desarrolla.
    icon: path.join(__dirname, "..", "build-resources", "icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  Menu.setApplicationMenu(null);

  // Endurecimiento: esta app no necesita abrir ventanas nuevas ni navegar
  // fuera de su propio contenido. Bloqueamos ambas cosas explícitamente
  // para reducir la superficie de ataque ante una eventual inyección.
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  mainWindow.webContents.on("will-navigate", (event, url) => {
    const isOwnContent =
      url.startsWith("http://localhost:5173") || url.startsWith("file://");
    if (!isOwnContent) event.preventDefault();
  });

  if (isDev) {
    mainWindow.loadURL("http://localhost:5173");
    mainWindow.webContents.openDevTools({ mode: "detach" });
  } else {
    mainWindow.loadFile(path.join(__dirname, "..", "dist", "index.html"));
  }

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  // La CSP estricta solo tiene sentido para la app empaquetada (carga
  // desde file://, bundle final). El servidor de desarrollo de Vite
  // necesita inyectar un script inline para el cliente de HMR y el
  // preámbulo de React Refresh (@vitejs/plugin-react); una CSP con
  // script-src 'self' bloquea ese script inline y la app queda en blanco
  // sin más aviso que un error de CSP en devtools. En dev ya estamos en
  // localhost, así que no aplicamos esta capa extra ahí.
  if (!isDev) {
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      callback({
        responseHeaders: {
          ...details.responseHeaders,
          "Content-Security-Policy": [CSP],
        },
      });
    });
  }

  createWindow();
  checkForUpdatesOnStartup();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

// ─────────────────────────────────────────────
// Auto-actualización (electron-updater + GitHub Releases)
// ─────────────────────────────────────────────
// No hay backend propio acá tampoco: electron-updater simplemente consulta
// la API pública de GitHub (ver "publish" en package.json) para saber si
// hay una release más nueva, y si la hay, descarga el instalador desde los
// assets de esa release. GitHub aloja los archivos; nosotros no operamos
// ningún servidor.
//
// Filosofía igual que el resto de la conexión a internet de la app: se
// busca una sola vez por sesión (al abrir la app), nunca en loop, y de
// forma silenciosa — si falla (sin conexión, repo aún no configurado,
// etc.) no se le muestra ningún error al usuario, porque no buscar
// actualizaciones no le impide usar la app con los datos que ya tiene.
//
// `autoInstallOnAppQuit` queda en false a propósito: la instalación de la
// actualización SIEMPRE la dispara una acción explícita del usuario
// (botón "Reiniciar y actualizar" en el banner), nunca algo automático que
// pueda sorprenderlo mientras está cargando una transacción.
autoUpdater.autoDownload = true;
autoUpdater.autoInstallOnAppQuit = false;

autoUpdater.on("update-downloaded", (info) => {
  // `releaseNotes` normalmente es un string (el cuerpo de la GitHub
  // Release, convertido de Markdown a HTML por electron-builder), pero la
  // propia definición de tipos de electron-updater contempla que sea un
  // array de { version, note } cuando se saltearon varias versiones entre
  // una actualización y la siguiente (ej. el usuario no abrió la app
  // por un tiempo largo) — se contemplan ambos casos acá para no perder
  // ese detalle.
  const releaseNotes = Array.isArray(info.releaseNotes)
    ? info.releaseNotes
        .map((entry) => `${entry.version ? `v${entry.version}\n` : ""}${entry.note || ""}`)
        .join("\n\n")
    : info.releaseNotes || "";

  mainWindow?.webContents.send("update-downloaded", {
    version: info.version,
    releaseNotes,
  });
});

autoUpdater.on("error", (error) => {
  console.warn("Error buscando actualizaciones:", error?.message || error);
});

const checkForUpdatesOnStartup = () => {
  // En desarrollo (electron .) no hay app-update.yml generado por
  // electron-builder, así que autoUpdater tira un error esperable si se
  // intenta usar acá. Y en un checkout recién clonado, sin la sección
  // "publish" apuntando a un repo real, esto simplemente va a fallar
  // silenciosamente (capturado arriba en el listener de "error"), sin
  // romper el arranque de la app.
  if (!app.isPackaged) return;

  // Pequeña demora para no competir con la carga inicial de datos/precios
  // de la propia app por ancho de banda o por percepción de lentitud.
  setTimeout(() => {
    autoUpdater.checkForUpdates().catch((error) => {
      console.warn("No se pudo comprobar si hay actualizaciones:", error?.message);
    });
  }, 10_000);
};

ipcMain.handle("check-for-updates", async () => {
  if (!app.isPackaged) {
    return { ok: false, error: "Solo disponible en la app instalada, no en modo desarrollo." };
  }
  try {
    const result = await autoUpdater.checkForUpdates();
    return { ok: true, updateInfo: result?.updateInfo ?? null };
  } catch (error) {
    return { ok: false, error: error.message };
  }
});

ipcMain.handle("quit-and-install", () => {
  // (isSilent, isForceRunAfter): el instalador está configurado con
  // oneClick:false (asistente), y sin estos flags una actualización mostraría
  // el asistente de instalación y la app no se reabriría sola. Con ambos en
  // true se actualiza sin pantallas intermedias y la app vuelve a abrirse.
  autoUpdater.quitAndInstall(true, true);
});

ipcMain.handle("get-app-version", () => app.getVersion());

// ─────────────────────────────────────────────
// Puente de red: el renderer nunca hace fetch directo a internet.
// Todas las llamadas de precios/tasas de cambio pasan por aquí, por el
// proceso principal, evitando restricciones de CORS de forma segura
// (el renderer sigue sin acceso a Node ni al sistema de archivos).
// ─────────────────────────────────────────────
const ALLOWED_HOSTS = [
  "open.er-api.com",
  "api.coingecko.com",
  "stooq.com",
  // Proveedor de respaldo para precios de acciones: se usa solo cuando
  // Stooq (proveedor principal) no puede resolver un símbolo o falla por
  // completo. Ver `fetchStockPricesFromYahoo` en src/api/api.js.
  "query1.finance.yahoo.com",
];

const isAllowedUrl = (url) => {
  try {
    const { hostname, protocol } = new URL(url);
    return protocol === "https:" && ALLOWED_HOSTS.includes(hostname);
  } catch {
    return false;
  }
};

ipcMain.handle("http-get-json", async (_event, url) => {
  if (!isAllowedUrl(url)) return { ok: false, error: "Host no permitido" };
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "Portafolio-Desktop-App" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle("http-get-text", async (_event, url) => {
  if (!isAllowedUrl(url)) return { ok: false, error: "Host no permitido" };
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "Portafolio-Desktop-App" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.text();
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

// ─────────────────────────────────────────────
// Backup: exportar / importar el portafolio como archivo JSON local.
// Es la única forma de "salida" de datos de la app, y es 100% local: usa
// los diálogos nativos del sistema operativo para elegir dónde guardar o
// desde dónde leer, sin tocar la red.
// ─────────────────────────────────────────────
const backupFileName = () => {
  const date = new Date().toISOString().slice(0, 10);
  return `portafolio-backup-${date}.json`;
};

ipcMain.handle("backup-export", async (_event, jsonString) => {
  if (!mainWindow) return { ok: false, error: "Ventana no disponible" };

  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
    title: "Exportar copia de seguridad",
    defaultPath: backupFileName(),
    filters: [{ name: "Portafolio (JSON)", extensions: ["json"] }],
  });

  if (canceled || !filePath) return { ok: false, cancelled: true };

  try {
    await fs.writeFile(filePath, jsonString, "utf-8");
    return { ok: true, filePath };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle("backup-import", async () => {
  if (!mainWindow) return { ok: false, error: "Ventana no disponible" };

  const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
    title: "Importar copia de seguridad",
    properties: ["openFile"],
    filters: [{ name: "Portafolio (JSON)", extensions: ["json"] }],
  });

  if (canceled || filePaths.length === 0) return { ok: false, cancelled: true };

  try {
    const raw = await fs.readFile(filePaths[0], "utf-8");
    return { ok: true, data: raw };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});
