"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Njoftim = {
  id: string;
  kerkesa_id: string;
  udhetimi_id: string;
  lloji: string;
  shoferi: string;
  created_at: string;
  read_at: string | null;
};

type Detajet = {
  id: string;
  kerkesa_id: string;
  udhetimi_id: string;
  nisja: string;
  destinacioni: string;
  ora: string;
  vende: number;
  statusi: string;
  read_at: string;
};

export default function Njoftimet() {
  const [lista, setLista] = useState<Njoftim[]>([]);
  const [detajet, setDetajet] = useState<Detajet | null>(null);
  const [offline, setOffline] = useState(true);
  const [dukeRuajtur, setDukeRuajtur] = useState(false);
  const [gabimi, setGabimi] = useState("");
  const [toast, setToast] = useState<Njoftim | null>(null);

  const pare = useRef(new Set<string>());
  const filluar = useRef(false);
  const aktiv = useRef(false);
  const ruajtja = useRef(false);
  const leximi = useRef<AbortController | null>(null);

  const lexo = useCallback(async () => {
    if (!aktiv.current || leximi.current || ruajtja.current) return;

    const controller = new AbortController();
    leximi.current = controller;

    try {
      const response = await fetch("/api/njoftimet", {
        cache: "no-store",
        signal: controller.signal
      });

      if (!response.ok) throw new Error("Leximi deshtoi");

      const data = await response.json();
      const njoftimet: Njoftim[] = data.njoftimet;

      if (controller.signal.aborted || !aktiv.current) return;

      const teReja = njoftimet.filter(
        n => !pare.current.has(n.id) && !n.read_at
      );

      if (filluar.current && teReja.length) {
        setToast(teReja[0]);
      }

      njoftimet.forEach(n => pare.current.add(n.id));
      filluar.current = true;

      setLista(njoftimet);
      setOffline(false);
    } catch {
      if (!controller.signal.aborted && aktiv.current) {
        setOffline(true);
      }
    } finally {
      if (leximi.current === controller) {
        leximi.current = null;
      }
    }
  }, []);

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

  useEffect(() => {
    if (!toast) return;

    const timer = setTimeout(() => setToast(null), 5000);

    return () => clearTimeout(timer);
  }, [toast]);

  async function hap(id: string) {
    if (offline || ruajtja.current) return;

    ruajtja.current = true;
    setDukeRuajtur(true);
    setGabimi("");

    leximi.current?.abort();
    leximi.current = null;

    try {
      const response = await fetch("/api/njoftimet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error);
      }

      setDetajet(data);
      setLista(prev => prev.map(n =>
        n.id === id ? { ...n, read_at: data.read_at } : n
      ));

    } catch {
      setGabimi("Njoftimi nuk u shenua si i lexuar. Provo perseri.");
    } finally {
      ruajtja.current = false;
      setDukeRuajtur(false);
      void lexo();
    }
  }

  const palexuar = lista.filter(n => !n.read_at).length;

  return (
    <section className="trip-card" style={{ margin: "16px 0" }}>
      <h2 style={{ fontWeight: "bold" }}>
        🔔 Njoftimet ({palexuar})
      </h2>

      {toast && (
        <p role="status" style={{ color: "#6ee7b7" }}>
          Njoftim i ri: {toast.shoferi} e pranoi kerkesen!
        </p>
      )}

      {offline && (
        <p style={{ color: "#fca5a5" }}>
          Pa lidhje - pamja e fundit
        </p>
      )}

      {gabimi && <p role="alert">{gabimi}</p>}
      {dukeRuajtur && <p>Po ruhet...</p>}

      {detajet ? (
        <div>
          <h3>Detajet e kerkeses K-{detajet.kerkesa_id}</h3>
          <p>Udhetimi {detajet.udhetimi_id}</p>
          <p>{detajet.nisja} - {detajet.destinacioni}</p>
          <p>Ora: {detajet.ora}</p>
          <p>Statusi: {detajet.statusi === "e_pranuar" ? "U pranua" : "Ne pritje"}</p>
          <p>Vende te lira: {detajet.vende}</p>
          <p>Njoftimi N-{detajet.id} u shenua si i lexuar.</p>

          <button className="action" onClick={() => setDetajet(null)}>
            Kthehu te njoftimet
          </button>
        </div>
      ) : (
        <>
          {lista.length === 0 && <p>Ende pa njoftime</p>}

          {lista.map(n => (
            <article key={n.id} className="trip-card">
              <strong>
                N-{n.id} - {n.read_at ? "I lexuar" : "I palexuar"}
              </strong>
              <p>{n.shoferi} e pranoi kerkesen.</p>
              <p>Kerkesa K-{n.kerkesa_id} - Udhetimi {n.udhetimi_id}</p>

              <button
                className="action"
                disabled={offline || dukeRuajtur}
                onClick={() => hap(n.id)}
              >
                Hap kerkesen K-{n.kerkesa_id}
              </button>
            </article>
          ))}
        </>
      )}
    </section>
  );
}
