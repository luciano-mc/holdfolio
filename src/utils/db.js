// src/utils/db.js
// Persistencia local (IndexedDB). Maneja DOS niveles de versionado
// distintos, a propósito, porque resuelven problemas distintos:
//
// 1) DB_VERSION (versionado de IndexedDB): para cambios ESTRUCTURALES de
//    la base — agregar/eliminar object stores o índices. Se resuelve en
//    `onupgradeneeded`, que es el único lugar donde IndexedDB permite tocar
//    esa estructura.
// 2) SCHEMA_VERSION (versionado de datos, a nivel aplicación): para
//    cambios en la FORMA del documento que guardamos dentro del store
//    (por ejemplo, renombrar un campo de `settings`, cambiar cómo se
//    guardan las transacciones, etc.). Esto no requiere tocar la
//    estructura de IndexedDB, así que se resuelve con una cadena de
//    funciones de migración de datos, ejecutada en `getPortfolioData`.
//
// Sin este mecanismo, cualquier cambio futuro en la forma de los datos
// (algo inevitable a medida que la app crece) obligaría a un reset manual
// de la base local del usuario, con pérdida de su historial de
// transacciones. Con esto, alcanza con sumar una función de migración.

const DB_NAME = "portfolioDB";
const STORE_NAME = "portfolio";
const DB_VERSION = 1;

export const openDatabase = () => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;

      // event.oldVersion == 0 → base nueva, sin datos previos.
      // Cambios estructurales futuros van acá, condicionados a
      // event.oldVersion, para no romper bases que ya vienen de versiones
      // anteriores. Ejemplo del día que haga falta:
      //
      //   if (event.oldVersion < 2) {
      //     const store = event.target.transaction.objectStore(STORE_NAME);
      //     store.createIndex('bySymbol', 'symbol');
      //   }
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

// ─────────────────────────────────────────────
// Migraciones de datos (SCHEMA_VERSION)
// ─────────────────────────────────────────────
// Versión actual de la forma del documento. Subir este número cada vez que
// cambie la forma de `data` (además de agregar la migración correspondiente
// más abajo).
export const CURRENT_SCHEMA_VERSION = 1;

// Cada migración recibe los datos en la versión N-1 y devuelve la versión N.
// Deben ser puras y no asumir nada más que "la forma de la versión
// anterior". Se ejecutan en orden, una por una, nunca se saltean pasos.
//
// Ejemplo de cómo se vería la próxima (documentado para que quede claro el
// patrón a seguir, no se ejecuta: MIGRATIONS[1] todavía no existe):
//
//   const migrateV1toV2 = (data) => ({
//     ...data,
//     settings: { ...data.settings, someRenamedField: data.settings.oldFieldName },
//   });
const MIGRATIONS = {
  // 0 → 1: los datos guardados antes de introducir este mecanismo no
  // tenían `schemaVersion`. No requieren transformación de forma, solo
  // adoptar el número de versión explícito.
  1: (data) => data,
};

// Aplica, en orden, todas las migraciones pendientes hasta llegar a
// CURRENT_SCHEMA_VERSION.
export const migrateToCurrentSchema = (data) => {
  if (!data) return data;

  let migrated = data;
  let version = data.schemaVersion ?? 0;

  while (version < CURRENT_SCHEMA_VERSION) {
    const nextVersion = version + 1;
    const migrate = MIGRATIONS[nextVersion];
    if (!migrate) {
      console.warn(
        `No hay migración definida de la versión ${version} a ${nextVersion}. Se detiene la migración.`
      );
      break;
    }
    migrated = migrate(migrated);
    version = nextVersion;
  }

  return { ...migrated, schemaVersion: version };
};

export const savePortfolioData = async (data) => {
  const db = await openDatabase();
  const tx = db.transaction(STORE_NAME, "readwrite");
  const store = tx.objectStore(STORE_NAME);
  store.put({ id: "main", ...data, schemaVersion: CURRENT_SCHEMA_VERSION });

  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
};

export const getPortfolioData = async () => {
  const db = await openDatabase();
  const tx = db.transaction(STORE_NAME, "readonly");
  const store = tx.objectStore(STORE_NAME);
  const rawData = await new Promise((resolve, reject) => {
    const request = store.get("main");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

  return migrateToCurrentSchema(rawData);
};

// ─────────────────────────────────────────────
// Caché de resolución símbolo → id de CoinGecko
// ─────────────────────────────────────────────
// Se guarda como un documento aparte, con su propio id fijo, dentro del
// mismo object store que el portfolio. No es dato de usuario (no pasa por
// las migraciones de SCHEMA_VERSION de arriba: es puramente un caché
// derivable, se puede tirar y reconstruir sin pérdida real), así que no
// necesita su propio object store ni versión de esquema — simplemente
// convive con el documento "main" bajo una key distinta.
//
// Antes vivía en localStorage, que en Electron con contextIsolation queda
// aislado por proceso/partición y no se puede inspeccionar ni respaldar
// junto con el resto de los datos de la app. Guardarlo acá lo deja sujeto
// a las mismas garantías (y al mismo backup/restore) que el resto de los
// datos locales.
const COIN_ID_CACHE_DOC_ID = "coinIdCache";

export const getCoinIdCache = async () => {
  const db = await openDatabase();
  const tx = db.transaction(STORE_NAME, "readonly");
  const store = tx.objectStore(STORE_NAME);
  const rawData = await new Promise((resolve, reject) => {
    const request = store.get(COIN_ID_CACHE_DOC_ID);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

  return rawData?.entries ?? {};
};

export const saveCoinIdCache = async (entries) => {
  const db = await openDatabase();
  const tx = db.transaction(STORE_NAME, "readwrite");
  const store = tx.objectStore(STORE_NAME);
  store.put({ id: COIN_ID_CACHE_DOC_ID, entries });

  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
};

// ─────────────────────────────────────────────
// Caché de símbolos de acciones sin cotización confirmada
// ─────────────────────────────────────────────
// Mismo patrón que el caché de ids de CoinGecko de arriba, pero al revés:
// acá se guarda qué símbolos YA sabemos que ningún proveedor (Stooq ni
// Yahoo Finance) pudo resolver, para no volver a pedirlos en cada ciclo
// de refresh mientras ese resultado siga vigente (ver `STOCK_NOT_FOUND_TTL_MS`
// en api.js). Es software, no esperanza: si el símbolo nunca va a existir,
// no tiene sentido seguir gastando requests en preguntarlo cada 5 minutos.
const STOCK_RESOLUTION_CACHE_DOC_ID = "stockResolutionCache";

export const getStockResolutionCache = async () => {
  const db = await openDatabase();
  const tx = db.transaction(STORE_NAME, "readonly");
  const store = tx.objectStore(STORE_NAME);
  const rawData = await new Promise((resolve, reject) => {
    const request = store.get(STOCK_RESOLUTION_CACHE_DOC_ID);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

  return rawData?.entries ?? {};
};

export const saveStockResolutionCache = async (entries) => {
  const db = await openDatabase();
  const tx = db.transaction(STORE_NAME, "readwrite");
  const store = tx.objectStore(STORE_NAME);
  store.put({ id: STOCK_RESOLUTION_CACHE_DOC_ID, entries });

  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
};
