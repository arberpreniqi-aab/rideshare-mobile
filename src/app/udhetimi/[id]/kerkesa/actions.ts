"use server";

import { revalidatePath } from "next/cache";
import { profiliIm } from "@/lib/lejet";
import { sql } from "@/lib/db";

export async function dergoKerkesen(formData: FormData) {
  const profili = await profiliIm();
  if (!profili || profili.roli !== "udhetar") return;

  const id = String(formData.get("udhetimi_id") ?? "");
  if (!/^\d+$/.test(id)) return;

  const udhetimet = await sql`
    SELECT id FROM udhetimet
    WHERE id = ${id} AND vende > 0
  `;

  if (udhetimet.length === 0) return;

  await sql`
    INSERT INTO kerkesat (udhetimi_id, udhetari_id, statusi)
    VALUES (${id}, ${profili.id}, 'ne_pritje')
    ON CONFLICT (udhetimi_id, udhetari_id) DO NOTHING
  `;

  revalidatePath(`/udhetimi/${id}/kerkesa`);
  revalidatePath("/panel");
}