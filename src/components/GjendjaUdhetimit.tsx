"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Njoftimet from "./Njoftimet";

type Kerkesa = {
  id: string;
  emri: string;
  statusi: string;
};

type Udhetim = {
  id: string;
  nisja: string;
  destinacioni: string;
  ora: string;
  vendtakimi: string;
  vende: number;
};

type Gjendja = Udhetim & {
  emri: string;
  roli: string;
  shoferi: string | null;
  kerkesat: Kerkesa[];
};

export default function GjendjaUdhetimit({
  fillimi
}: {
  fillimi: Udhetim;
}) {
  const [gjendja, setGjendja] = useState<Gjendja | null>(null);
  const [offline, setOffline] = useState(true);
  const [duhetHyrje, setDuhetHyrje] = useState(false);
  const [dukeRuajtur, setDukeRuajtur] = useState(false);
  const [mesazhi, setMesazhi] = useState("");

  const leximi = useRef<AbortController | null>(null);
  const veprimiAktiv = useRef(false);
  const aktiv = useRef(false);

  const api = `/api/udhetimet/${fillimi.id}/gjendja`;

  const lexo = useCallback(async () => {
    if (!aktiv.current || leximi.current || veprimiAktiv.current) return;

    const controller = new AbortController();
    leximi.current = controller;

    try {
      const response = await fetch(api, {
        cache: "no-store",
        signal: controller.signal
      });

      if (controller.signal.aborted) return;

      if (response.status === 401) {
        setDuhetHyrje(true);
        setGjendja(null);
        return;
      }

      if (!response.ok) throw new Error("Leximi deshtoi");

      const data = await response.json();

      if (!controller.signal.aborted && aktiv.current) {
        setGjendja(data);
        setDuhetHyrje(false);
        setOffline(false);
      }
    } catch {
      if (!controller.signal.aborted && aktiv.current) {
        setOffline(true);
      }
    } finally {
      if (leximi.current === controller) {
        leximi.current = null;
      }
    }
  }, [api]);

  useEffect(() => {
    aktiv.current = true;

    function nderprerja() {
      leximi.current?.abort();
      leximi.current = null;
      setOffline(true);
    }

    function rilidhja() {
      leximi.current?.abort();
      leximi.current = null;
      void lexo();
    }

    void lexo();

    const timer = setInterval(lexo, 5000);

    window.addEventListener("online", rilidhja);
    window.addEventListener("offline", nderprerja);

    return () => {
      aktiv.current = false;
      clearInterval(timer);
      leximi.current?.abort();
      leximi.current = null;
      window.removeEventListener("online", rilidhja);
      window.removeEventListener("offline", nderprerja);
    };
  }, [lexo]);

  async function dergo(veprimi: string, kerkesaId?: string) {
    if (offline || veprimiAktiv.current) return;

    veprimiAktiv.current = true;
    setDukeRuajtur(true);
    setMesazhi("");

    leximi.current?.abort();
    leximi.current = null;

    try {
      const response = await fetch(api, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ veprimi, kerkesaId })
      });

      const data = await response.json();

      if (!response.ok) {
        setMesazhi(data.error || "Veprimi deshtoi");
      } else {
        setMesazhi(
          veprimi === "kerko"
            ? "Kerkesa u dergua"
            : "Pranimi u ruajt"
        );
      }
    } catch {
      setOffline(true);
      setMesazhi("Nuk u konfirmua veprimi nga serveri.");
    } finally {
      veprimiAktiv.current = false;
      setDukeRuajtur(false);
      void lexo();
    }
  }

  const u = gjendja ?? fillimi;
  const bllokuar = offline || dukeRuajtur;
  const kerkesaIme = gjendja?.kerkesat[0];

  const statusi = (s: string) =>
    s === "e_pranuar" ? "U pranua" : "Ne pritje";

  return (
    <main>
      <Link href="/">Kthehu te udhetimet</Link>

      <h1>RideShare</h1>
<Njoftimet />

      {gjendja && (
        <p>{gjendja.emri} - {gjendja.roli}</p>
      )}

      <section className="trip-card">
        <h2>{u.nisja} - {u.destinacioni}</h2>
        <p>Udhetimi {u.id}</p>
        <p>Nisja: {u.ora}</p>
        <p>Vendtakimi: {u.vendtakimi}</p>
        <p>Shoferi: {gjendja?.shoferi ?? "-"}</p>
        <h2>Vende te lira: {u.vende}</h2>
        <p>Statusi: Aktiv</p>
      </section>

      {duhetHyrje ? (
        <p>
          <Link href="/panel">Hyr me GitHub</Link>
        </p>
      ) : gjendja?.roli === "shofer" ? (
        <section>
          <h2>Kerkesat e udhetareve</h2>

          {!gjendja.kerkesat.length && <p>Pa kerkesa</p>}

          {gjendja.kerkesat.map(k => (
            <section className="trip-card" key={k.id}>
              <h3>Kerkesa e {k.emri}</h3>
              <strong>{statusi(k.statusi)}</strong>
              <br />

              <button
                className="action"
                disabled={
                  bllokuar ||
                  k.statusi === "e_pranuar" ||
                  u.vende === 0
                }
                onClick={() => dergo("prano", k.id)}
              >
                {k.statusi === "e_pranuar"
                  ? "Pranimi u ruajt"
                  : "Prano kerkesen"}
              </button>
            </section>
          ))}
        </section>
      ) : gjendja?.roli === "udhetar" ? (
        <section className="trip-card">
          <h2>Kerkesa ime</h2>

          <p>
            {kerkesaIme
              ? statusi(kerkesaIme.statusi)
              : "Pa kerkese"}
          </p>

          <button
            className="action"
            disabled={
              bllokuar ||
              Boolean(kerkesaIme) ||
              u.vende === 0
            }
            onClick={() => dergo("kerko")}
          >
            {kerkesaIme?.statusi === "e_pranuar"
              ? "Vendi u konfirmua"
              : kerkesaIme
                ? "Kerkesa u dergua"
                : u.vende === 0
                  ? "Nuk ka vende"
                  : "Kerko nje vend"}
          </button>
        </section>
      ) : null}

      {dukeRuajtur && <p>Po ruhet...</p>}
      {mesazhi && <p>{mesazhi}</p>}

      {!duhetHyrje && (
        offline ? (
          <>
            <p style={{ color: "#fca5a5" }}>
              Po rilidhemi - te dhenat mund te jene te vjetra.
            </p>
            <p>Veprimet qe kerkojne rrjet jane te bllokuara.</p>
          </>
        ) : (
          <>
            <p style={{ color: "#6ee7b7" }}>
              Gjendja u lexua nga serveri
            </p>
            <p>Perditesim automatik cdo 5 sekonda</p>
          </>
        )
      )}
    </main>
  );
}

