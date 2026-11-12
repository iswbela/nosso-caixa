"use client";

import { useEffect, useRef, useState } from "react";

const SHOW_DELAY = 150; // carga mais rápida que isso não mostra nada
const MIN_VISIBLE = 300; // quando aparece, fica pelo menos isso
const EXIT = 150; // duração do fade de saída (igual ao CSS)

/** Diz se a tela de carregamento deve estar escondida, visível ou saindo, sem piscar em cargas rápidas. */
export function useDelayedLoader(active: boolean): "hidden" | "shown" | "leaving" {
  const [phase, setPhase] = useState<"hidden" | "shown" | "leaving">("hidden");
  const shownAt = useRef(0);

  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    if (active) {
      if (phase === "hidden") {
        t = setTimeout(() => {
          shownAt.current = Date.now();
          setPhase("shown");
        }, SHOW_DELAY);
      } else if (phase === "leaving") {
        setPhase("shown");
      }
    } else if (phase === "shown") {
      t = setTimeout(() => setPhase("leaving"), Math.max(0, MIN_VISIBLE - (Date.now() - shownAt.current)));
    } else if (phase === "leaving") {
      t = setTimeout(() => setPhase("hidden"), EXIT);
    }
    return () => clearTimeout(t);
  }, [active, phase]);

  return phase;
}
