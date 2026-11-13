// Troca de tela: o esqueleto aparece na hora, dentro do layout (topo e dock continuam),
// enquanto o servidor monta a tela nova. Também é o que o Link pré-carrega.

function Lines({ rows }: { rows: number }) {
  return (
    <div className="skel-rows">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skel-row">
          <i className="skel dot" />
          <span>
            <i className="skel" style={{ width: `${62 - ((i * 17) % 30)}%` }} />
            <i className="skel sm" style={{ width: `${34 - ((i * 11) % 14)}%` }} />
          </span>
          <i className="skel val" />
        </div>
      ))}
    </div>
  );
}

export default function Loading() {
  return (
    <div className="page-skel" role="status" aria-label="Carregando">
      <div className="panel card">
        <i className="skel title" />
        <i className="skel big" />
        <div className="skel-chips">
          <i className="skel chip" />
          <i className="skel chip" />
        </div>
      </div>
      <div className="panel card">
        <i className="skel title" />
        <Lines rows={3} />
      </div>
      <div className="panel card span">
        <i className="skel title" />
        <Lines rows={4} />
      </div>
    </div>
  );
}
