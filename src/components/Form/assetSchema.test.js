import { describe, it, expect } from "vitest";
import assetSchema from "./assetSchema.js";

const validBuy = () => ({
  date: "2026-01-01",
  symbol: "aapl",
  name: "Apple Inc.",
  amount: "10",
  price: "180.5",
  assetType: "stock",
  type: "buy",
});

describe("assetSchema — casos válidos", () => {
  it("acepta una compra bien formada", () => {
    const result = assetSchema.safeParse(validBuy());
    expect(result.success).toBe(true);
  });

  it("acepta 'sell' y 'dividend' como tipos de operación válidos", () => {
    expect(assetSchema.safeParse({ ...validBuy(), type: "sell" }).success).toBe(true);
    expect(
      assetSchema.safeParse({ ...validBuy(), type: "dividend", price: "1" }).success
    ).toBe(true);
  });

  it("convierte el símbolo a mayúsculas y le saca espacios", () => {
    const result = assetSchema.safeParse({ ...validBuy(), symbol: "  aapl  " });
    expect(result.success).toBe(true);
    expect(result.data.symbol).toBe("AAPL");
  });

  it("convierte amount/price de string a number", () => {
    const result = assetSchema.safeParse(validBuy());
    expect(result.success).toBe(true);
    expect(result.data.amount).toBe(10);
    expect(result.data.price).toBe(180.5);
  });

  it("acepta una fecha exactamente de hoy", () => {
    const today = new Date().toISOString().slice(0, 10);
    const result = assetSchema.safeParse({ ...validBuy(), date: today });
    expect(result.success).toBe(true);
  });

  it("acepta el formato real que manda el input datetime-local del formulario ('YYYY-MM-DDTHH:mm', hora local)", () => {
    // A diferencia de un string de solo fecha ("YYYY-MM-DD", que Date
    // interpreta como medianoche UTC), un datetime-local SIN sufijo de
    // zona horaria se interpreta en hora LOCAL — así es como realmente
    // llega el valor desde el input del formulario. Verificamos que "el
    // presente exacto, ahora mismo" pase la validación sin problemas de
    // huso horario.
    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const localDateTime = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(
      now.getDate()
    )}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
    const result = assetSchema.safeParse({ ...validBuy(), date: localDateTime });
    expect(result.success).toBe(true);
  });
});

describe("assetSchema — casos inválidos", () => {
  it("rechaza una fecha futura", () => {
    const future = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30)
      .toISOString()
      .slice(0, 10);
    const result = assetSchema.safeParse({ ...validBuy(), date: future });
    expect(result.success).toBe(false);
  });

  it("rechaza una fecha con formato inválido", () => {
    const result = assetSchema.safeParse({ ...validBuy(), date: "no-es-una-fecha" });
    expect(result.success).toBe(false);
  });

  it("rechaza un símbolo vacío", () => {
    const result = assetSchema.safeParse({ ...validBuy(), symbol: "" });
    expect(result.success).toBe(false);
  });

  it("rechaza un símbolo con más de 10 caracteres", () => {
    const result = assetSchema.safeParse({ ...validBuy(), symbol: "ABCDEFGHIJK" });
    expect(result.success).toBe(false);
  });

  it("rechaza un símbolo con caracteres no alfanuméricos", () => {
    const result = assetSchema.safeParse({ ...validBuy(), symbol: "AAPL!" });
    expect(result.success).toBe(false);
  });

  it("rechaza un nombre vacío", () => {
    const result = assetSchema.safeParse({ ...validBuy(), name: "" });
    expect(result.success).toBe(false);
  });

  it("rechaza cantidad cero o negativa", () => {
    expect(assetSchema.safeParse({ ...validBuy(), amount: "0" }).success).toBe(false);
    expect(assetSchema.safeParse({ ...validBuy(), amount: "-5" }).success).toBe(false);
  });

  it("rechaza cantidad no numérica", () => {
    const result = assetSchema.safeParse({ ...validBuy(), amount: "diez" });
    expect(result.success).toBe(false);
  });

  it("rechaza precio cero o negativo", () => {
    expect(assetSchema.safeParse({ ...validBuy(), price: "0" }).success).toBe(false);
    expect(assetSchema.safeParse({ ...validBuy(), price: "-1" }).success).toBe(false);
  });

  it("acepta precios menores a un centavo (ej. shitcoins)", () => {
    const result = assetSchema.safeParse({ ...validBuy(), price: "0.00000001" });
    expect(result.success).toBe(true);
  });

  it("rechaza un assetType desconocido", () => {
    const result = assetSchema.safeParse({ ...validBuy(), assetType: "bond" });
    expect(result.success).toBe(false);
  });

  it("rechaza un type de operación desconocido", () => {
    const result = assetSchema.safeParse({ ...validBuy(), type: "transfer" });
    expect(result.success).toBe(false);
  });
});
