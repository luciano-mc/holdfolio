import { z } from "zod";

const assetSchema = z.object({
  date: z.preprocess((val) => {
    if (typeof val === "string") {
      const parsed = new Date(val);
      return isNaN(parsed.getTime()) ? undefined : parsed;
    }
    return val;
  },
  z.date()
    .refine((d) => d.getTime() <= Date.now(), {
      message: "La fecha no puede ser futura",
    })
    .refine((d) => !isNaN(d.getTime()), {
      message: "Fecha inválida",
    })),
  symbol: z.preprocess(
    (val) => (typeof val === "string" ? val.toUpperCase().trim() : val),
    z.string()
      .min(1, "El símbolo es requerido")
      .max(10, "Máximo 10 caracteres")
      .regex(/^[A-Z0-9]+$/, "Solo letras mayúsculas y números")
  ),
  name: z.string()
    .min(1, "El nombre es requerido")
    .max(30, "Máximo 30 caracteres"),
  amount: z.preprocess(
    (val) => {
      const num = parseFloat(val);
      return isNaN(num) ? val : num;
    },
    z.number({
      required_error: "La cantidad es requerida",
      invalid_type_error: "Debe ser un número válido",
    }).min(0.00000001, "Debe ser mayor que 0")
  ),
  price: z.preprocess(
    (val) => {
      const num = parseFloat(val);
      return isNaN(num) ? val : num;
    },
    // Mismo piso que `amount` (0.00000001): un mínimo de 0.01 rechazaba
    // activos legítimos con precio unitario menor a un centavo (shitcoins,
    // penny stocks de mercados no estadounidenses, etc.).
    z.number({
      required_error: "El precio es requerido",
      invalid_type_error: "Debe ser un número válido",
    }).min(0.00000001, "Debe ser mayor que 0")
  ),
   assetType: z.enum(["cryptocurrency", "stock"], {
    errorMap: () => ({ message: "Tipo inválido. Debe ser cryptocurrency o stock" }),
  }),
  type: z.enum(["buy", "sell", "dividend"], {
    errorMap: () => ({ message: "Debe ser compra, venta o dividendo" }),
  }),
});

export default assetSchema;