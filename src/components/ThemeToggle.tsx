"use client";

import { useState } from "react";
import { Icon } from "./Icons";

type Theme = "light" | "dark";

/** Claro/escuro nas telas de fora do app (entrar, criar conta, convite). Grava o mesmo cookie da sidebar. */
export function ThemeToggle({ initial }: { initial: Theme }) {
  const [theme, setTheme] = useState<Theme>(initial);

  function apply(t: Theme) {
    setTheme(t);
    document.documentElement.dataset.theme = t;
    document.cookie = `nc_theme=${t}; path=/; max-age=31536000; samesite=lax`;
  }

  return (
    <div className="au-theme" role="group" aria-label="Tema">
      <button type="button" aria-pressed={theme === "light"} aria-label="Tema claro" title="Tema claro" onClick={() => apply("light")}>
        <Icon name="sun" />
      </button>
      <button type="button" aria-pressed={theme === "dark"} aria-label="Tema escuro" title="Tema escuro" onClick={() => apply("dark")}>
        <Icon name="moon" />
      </button>
    </div>
  );
}
