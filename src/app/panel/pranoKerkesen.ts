"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { profiliIm } from "@/lib/lejet";
import { pranoKerkesenEPrones, validoIdKerkese } from "../../lib/kerkesat";

export async function pranoKerkesen(formData: FormData) {
  const id = validoIdKerkese(formData.get("kerkesa_id"));
  if (id === null) redirect("/panel?m=kerkesa-id");

  let rezultati = "kerkesa-ndaluar";
  let udhetimiId: string | null = null;

  try {
    const profili = await profiliIm();
    if (!profili) {
      rezultati = "kerkesa-hyr";
    } else if (profili.roli === "shofer") {
      udhetimiId = await pranoKerkesenEPrones(id, profili.id);
    }
  } catch {
    rezultati = "databaza";
  }

  if (udhetimiId !== null) {
    rezultati = "pranuar";
    const shtegu = `/udhetimi/${encodeURIComponent(udhetimiId)}`;
    revalidatePath("/");
    revalidatePath("/panel");
    revalidatePath(shtegu);
    revalidatePath(`${shtegu}/kerkesa`);
    revalidatePath(`${shtegu}/sinkronizim`);
  }

  redirect("/panel?m=" + rezultati);
}
