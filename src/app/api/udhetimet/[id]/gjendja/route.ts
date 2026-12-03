import { sql } from "@/lib/db";
import { profiliIm } from "@/lib/lejet";
import { pranoKerkesenEPrones, validoIdKerkese } from "../../../../../lib/kerkesat";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

function pergjigje(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" }
  });
}

export async function GET(request: Request, { params }: Context) {
  try {
    const p = await profiliIm();
    if (!p) return pergjigje({ error: "Hyr ne llogari" }, 401);

    const { id } = await params;

    const rows = await sql`
      SELECT
        u.id,
        u.nisja,
        u.destinacioni,
        u.ora,
        u.vendtakimi,
        u.vende,
        s.emri AS shoferi,
        CASE
          WHEN u.shofer_id = ${p.id} AND ${p.roli} = 'shofer'
          THEN 'shofer'
          WHEN ${p.roli} = 'udhetar' THEN 'udhetar'
          ELSE 'tjeter'
        END AS roli,
        COALESCE((
          SELECT json_agg(json_build_object(
            'id', k.id::text,
            'emri', a.emri,
            'statusi', k.statusi
          ) ORDER BY k.id)
          FROM kerkesat k
          JOIN profilet a ON a.github_id = k.udhetari_id
          WHERE k.udhetimi_id = u.id
          AND (
            (u.shofer_id = ${p.id} AND ${p.roli} = 'shofer')
            OR
            (k.udhetari_id = ${p.id} AND ${p.roli} = 'udhetar')
          )
        ), '[]'::json) AS kerkesat
      FROM udhetimet u
      LEFT JOIN profilet s ON s.github_id = u.shofer_id
      WHERE u.id = ${id}
    `;

    if (!rows.length) {
      return pergjigje({ error: "Udhetimi nuk u gjet" }, 404);
    }

    return pergjigje({ ...rows[0], emri: p.emri });
  } catch {
    return pergjigje({ error: "Gabim ne server" }, 503);
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const p = await profiliIm();
    if (!p) return pergjigje({ error: "Hyr ne llogari" }, 401);

    const { id } = await params;
    const body = await request.json();

    if (body.veprimi === "kerko" && p.roli === "udhetar") {
      const rows = await sql`
        INSERT INTO kerkesat
          (udhetimi_id, udhetari_id, statusi)
        SELECT u.id, ${p.id}, 'ne_pritje'
        FROM udhetimet u
        WHERE u.id = ${id}
          AND u.vende > 0
          AND u.shofer_id IS NOT NULL
          AND u.shofer_id <> ${p.id}
          AND NOT EXISTS (
            SELECT 1 FROM kerkesat
            WHERE udhetimi_id = u.id
            AND udhetari_id = ${p.id}
          )
        ON CONFLICT DO NOTHING
        RETURNING id
      `;

      if (!rows.length) {
        return pergjigje({
          error: "Kerkesa ekziston ose nuk ka vende te lira"
        }, 409);
      }

      return pergjigje({ sukses: true });
    }

    if (body.veprimi === "prano" && p.roli === "shofer") {
      const kerkesaId = validoIdKerkese(body.kerkesaId);

      if (kerkesaId === null) {
        return pergjigje({ error: "ID e pavlefshme" }, 400);
      }

      const udhetimiId = await pranoKerkesenEPrones(kerkesaId, p.id, id);
      if (udhetimiId === null) {
        return pergjigje({
          error: "Pranimi nuk lejohet ose eshte kryer me pare"
        }, 409);
      }

      return pergjigje({ sukses: true });
    }

    return pergjigje({ error: "Nuk ke leje" }, 403);
  } catch {
    return pergjigje({ error: "Gabim ne server" }, 503);
  }
}



