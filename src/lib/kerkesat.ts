import "server-only";
import { sql } from "./db";

export function validoIdKerkese(vlera: unknown): string | null {
  const id = typeof vlera === "number" && Number.isSafeInteger(vlera)
    ? String(vlera)
    : vlera;

  if (typeof id !== "string" || /[^0-9]/.test(id)) return null;

  const normalizuar = id.replace(/^0+/, "");
  const maksimumi = "9223372036854775807";
  if (!normalizuar || normalizuar.length > maksimumi.length ||
    (normalizuar.length === maksimumi.length && normalizuar > maksimumi)) {
    return null;
  }

  return normalizuar;
}

export async function pranoKerkesenEPrones(
  kerkesaId: string,
  shoferId: string,
  udhetimiId: string | null = null,
): Promise<string | null> {
  const rows = await sql`
    SELECT u.id AS udhetimi_id, public.prano_kerkesen(k.id, ${shoferId}) AS pranuar
    FROM public.kerkesat k
    JOIN public.udhetimet u ON u.id = k.udhetimi_id
    WHERE k.id = ${kerkesaId}::bigint
      AND u.shofer_id = ${shoferId}
      AND (${udhetimiId}::text IS NULL OR u.id = ${udhetimiId})
  `;

  return rows[0]?.pranuar === true ? String(rows[0].udhetimi_id) : null;
}
