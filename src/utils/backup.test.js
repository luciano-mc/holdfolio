import { describe, it, expect } from "vitest";
import { isValidBackupPayload } from "./backup.js";

describe("isValidBackupPayload", () => {
  it("acepta un payload con transactions (array) y settings (objeto)", () => {
    expect(
      isValidBackupPayload({
        version: 1,
        exportedAt: "2024-01-01T00:00:00.000Z",
        transactions: [],
        settings: { currency: "USD" },
      })
    ).toBe(true);
  });

  it("rechaza si falta transactions o no es un array", () => {
    expect(isValidBackupPayload({ settings: {} })).toBe(false);
    expect(isValidBackupPayload({ transactions: {}, settings: {} })).toBe(false);
  });

  it("rechaza si falta settings o no es un objeto", () => {
    expect(isValidBackupPayload({ transactions: [] })).toBe(false);
    expect(isValidBackupPayload({ transactions: [], settings: null })).toBe(false);
  });

  it("rechaza valores no-objeto (null, string, número, array suelto)", () => {
    expect(isValidBackupPayload(null)).toBe(false);
    expect(isValidBackupPayload(undefined)).toBe(false);
    expect(isValidBackupPayload("no soy un backup")).toBe(false);
    expect(isValidBackupPayload([])).toBe(false);
  });
});
