import { describe, it, expect } from "vitest";
import { migrateToCurrentSchema, CURRENT_SCHEMA_VERSION } from "./db.js";

describe("migrateToCurrentSchema", () => {
  it("devuelve null/undefined tal cual (no hay nada que migrar)", () => {
    expect(migrateToCurrentSchema(null)).toBe(null);
    expect(migrateToCurrentSchema(undefined)).toBe(undefined);
  });

  it("etiqueta datos sin schemaVersion (pre-migración) con la versión actual", () => {
    const legacyData = { id: "main", transactions: [], settings: {} };
    const result = migrateToCurrentSchema(legacyData);
    expect(result.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
  });

  it("no modifica datos que ya están en la versión actual", () => {
    const upToDateData = {
      id: "main",
      transactions: [],
      settings: {},
      schemaVersion: CURRENT_SCHEMA_VERSION,
    };
    const result = migrateToCurrentSchema(upToDateData);
    expect(result).toEqual(upToDateData);
  });

  it("preserva el resto de los campos del documento", () => {
    const data = { id: "main", transactions: [{ id: "1" }], settings: { currency: "EUR" } };
    const result = migrateToCurrentSchema(data);
    expect(result.transactions).toEqual([{ id: "1" }]);
    expect(result.settings).toEqual({ currency: "EUR" });
  });
});
