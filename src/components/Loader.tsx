// Tela de carregamento em tela cheia (vidro "thin"): primeira carga e troca de grupo.
// Só marcação; quem decide quando mostrar é o useDelayedLoader (troca de grupo)
// ou o Suspense do layout (primeira carga).

export function HexMark() {
  const d = "M12 2.5l8.23 4.75v9.5L12 21.5l-8.23-4.75v-9.5z";
  return (
    <svg className="nc-hex" viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <linearGradient id="nc-hex-grad" x1="4" y1="3" x2="20" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="var(--blue)" />
          <stop offset="1" stopColor="var(--navy)" />
        </linearGradient>
      </defs>
      <path className="trk" d={d} />
      <path className="run" stroke="url(#nc-hex-grad)" d={d} />
    </svg>
  );
}

export function FullLoader({
  title,
  text,
  leaving = false,
  delayed = false,
}: {
  title: string;
  text: string;
  /** fade de saída enquanto a tela nova aparece por baixo */
  leaving?: boolean;
  /** espera 150 ms no CSS antes de aparecer (primeira carga, sem JS para controlar) */
  delayed?: boolean;
}) {
  return (
    <div className={`nc-load full${leaving ? " leave" : ""}${delayed ? " delayed" : ""}`} role="status" aria-live="polite">
      <div className="nc-card">
        <HexMark />
        <b>{title}</b>
        <span>{text}</span>
      </div>
    </div>
  );
}

/** Primeira carga: os painéis do layout vazios por baixo do vidro. */
export function FirstLoad() {
  return (
    <>
      <div className="shell" aria-hidden="true">
        <aside className="sidebar" />
        <div className="main">
          <div className="panel topbar" />
          <div className="first-load-grid">
            <div className="panel" />
            <div className="panel" />
            <div className="panel" />
          </div>
        </div>
      </div>
      <FullLoader title="Nosso Caixa" text="Carregando…" delayed />
    </>
  );
}
