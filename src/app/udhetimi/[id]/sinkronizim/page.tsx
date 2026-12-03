import { notFound } from "next/navigation";
import { gjejUdhetimin } from "@/lib/udhetimet";
import { profiliIm } from "@/lib/lejet";
import GjendjaUdhetimit from "../../../../components/GjendjaUdhetimit";

export const dynamic = "force-dynamic";

export default async function Sinkronizimi({
  params
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params;
  const udhetim = await gjejUdhetimin(id);

  if (!udhetim) notFound();

  const p = await profiliIm();

  if (!p) {
    return (
      <main>
        <h1>RideShare - Java 10</h1>
        <a className="action" href="/api/auth/signin">
          Hyr me GitHub
        </a>
      </main>
    );
  }

  return <GjendjaUdhetimit fillimi={udhetim} />;
}
