const moneyFormatter = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Formats an amount (number or API decimal string) as Argentine pesos: "$ 24.200,00". */
export function formatMoney(value: string | number | null | undefined) {
  const amount = typeof value === "number" ? value : Number(value ?? 0);
  return moneyFormatter.format(Number.isFinite(amount) ? amount : 0);
}

/** Display label for a product unit code ("UNIT" -> "u."). */
export function unitLabel(unit: string | null | undefined) {
  const code = (unit ?? "").trim().toUpperCase();
  switch (code) {
    case "":
    case "UNIT":
    case "UN":
    case "UNIDAD":
      return "u.";
    case "KG":
      return "kg";
    case "G":
    case "GR":
      return "g";
    case "L":
    case "LT":
      return "l";
    case "ML":
      return "ml";
    case "M":
      return "m";
    case "BOX":
    case "CAJA":
      return "caja";
    case "PACK":
      return "pack";
    default:
      return code.toLowerCase();
  }
}

/** Quantity plus unit label: "20 u.", "1,5 kg". */
export function formatQuantity(
  quantity: string | number | null | undefined,
  unit?: string | null,
) {
  const amount = typeof quantity === "number" ? quantity : Number(quantity ?? 0);
  const text = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 3 }).format(
    Number.isFinite(amount) ? amount : 0,
  );
  return `${text} ${unitLabel(unit)}`;
}
