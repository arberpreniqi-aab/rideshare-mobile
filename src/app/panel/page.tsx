import Link from "next/link";
import Hyrja from "@/components/Hyrja";
import { profiliIm } from "@/lib/lejet";
import { ruajOren } from "./actions";
import { pranoKerkesen } from "./pranoKerkesen";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

const mesazhet: Record<string, string> = {
  hyr: "Hyr në llogari para se të ndryshosh udhëtimin.",
  ndaluar: "Nuk ke leje për këtë udhëtim. Ora nuk ndryshoi.",
  fushe: "Shkruaj një orë të vlefshme.",
  ruajtur: "Ora u ruajt me sukses.",
  databaza: "Nuk u lidhëm me databazën. Provo përsëri.",
  "kerkesa-id": "ID-ja e kërkesës është e pavlefshme.",
  "kerkesa-hyr": "Hyr në llogari për të pranuar kërkesën.",
  "kerkesa-ndaluar": "Kërkesa nuk mund të pranohet.",
  pranuar: "Kërkesa u pranua.",
};

type Kerkese = { id: string; udhetimi_id: string; udhetari: string };

async function kerkesatNePritje(shoferId: string): Promise<Kerkese[]> {
  const rows = await sql`
    SELECT k.id::text AS id, u.id AS udhetimi_id, p.emri AS udhetari
    FROM public.kerkesat k
    JOIN public.udhetimet u ON u.id = k.udhetimi_id
    JOIN public.profilet p ON p.github_id = k.udhetari_id
    WHERE u.shofer_id = ${shoferId} AND k.statusi = 'ne_pritje'
    ORDER BY k.krijuar_me, k.id
  `;
  return rows as Kerkese[];
}

export default async function Panel({
  searchParams,
}: {
  searchParams: Promise<{ m?: string }>;
}) {
  const { m } = await searchParams;

  let p;
  try {
    p = await profiliIm();
  } catch {
    return (
      <main>
        <h1>Paneli im</h1>
        <p role="alert">{mesazhet.databaza}</p>
        <Link href="/panel">Provo përsëri</Link>
      </main>
    );
  }

  let kerkesat: Kerkese[] | null = null;
  if (p?.roli === "shofer") {
    kerkesat = await kerkesatNePritje(p.id).catch(() => null);
  }

  return (
    <main>
      <h1>Paneli im</h1>

      {m && mesazhet[m] && <p role="status">{mesazhet[m]}</p>}

      {p ? (
        <>
          <p>Përshëndetje, {p.emri}.</p>
          <p>Roli: <strong>{p.roli}</strong></p>
          <p>ID ime GitHub: <code>{p.id}</code></p>
        </>
      ) : (
        <p>Hyr me GitHub për të vazhduar.</p>
      )}

      <Hyrja brenda={Boolean(p)} />

      {p?.roli === "shofer" ? (
        <form action={ruajOren}>
          <h2>Ndrysho orën e udhëtimit tim</h2>
          <input type="hidden" name="id" value="2" />
          <label htmlFor="ora">Ora e re</label>
          <input
            id="ora"
            name="ora"
            type="time"
            defaultValue="08:15"
            required
          />
          <button type="submit">Ruaj orën</button>
        </form>
      ) : p ? (
        <p>Si udhëtar nuk mund të ndryshosh orën.</p>
      ) : null}

      {p?.roli === "shofer" && (
        <section>
          <h2>Kërkesat në pritje</h2>
          {kerkesat === null && <p role="alert">Kërkesat nuk u ngarkuan. Provo përsëri.</p>}
          {kerkesat?.length === 0 && <p>Nuk ka kërkesa në pritje.</p>}
          {kerkesat?.map((kerkesa) => (
            <form key={kerkesa.id} action={pranoKerkesen}>
              <p>{kerkesa.udhetari} · <Link href={`/udhetimi/${encodeURIComponent(kerkesa.udhetimi_id)}`}>Udhëtimi {kerkesa.udhetimi_id}</Link></p>
              <input type="hidden" name="kerkesa_id" value={kerkesa.id} />
              <button type="submit">Prano kërkesën</button>
            </form>
          ))}
        </section>
      )}

      <p><Link href="/">Kthehu te udhëtimet</Link></p>
    </main>
  );
}
