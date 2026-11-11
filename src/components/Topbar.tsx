"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { MONTHS, MONTHS_SHORT, currentMonth, monthYear, toMonth } from "@/lib/month";
import { brl } from "@/lib/money";
import { api } from "@/lib/client";
import { Icon } from "./Icons";
import { useApp } from "./AppProvider";

interface Notice {
  key: string;
  kind: "BILL" | "INVOICE";
  refId: string;
  title: string;
  amount: number;
  days: number;
  month: number;
}

function useOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && close();
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open, close]);
  return ref;
}

export function Topbar() {
  const { month, setMonth, openForm, mutate } = useApp();
  const pathname = usePathname();
  const [picker, setPicker] = useState(false);
  const [pickYear, setPickYear] = useState(monthYear(month));
  const [add, setAdd] = useState(false);
  const [bell, setBell] = useState(false);
  const [notices, setNotices] = useState<Notice[]>([]);
  const pickRef = useOutside(picker, () => setPicker(false));
  const addRef = useOutside(add, () => setAdd(false));
  const bellRef = useOutside(bell, () => setBell(false));

  useEffect(() => {
    api<{ items: Notice[] }>("GET", `/api/notifications`)
      .then((r) => setNotices(r.items))
      .catch(() => setNotices([]));
  }, [pathname, month]);

  const items: { label: string; type: "bill" | "purchase" | "income" | "card" }[] = [
    { label: "Conta", type: "bill" },
    { label: "Compra no cartão", type: "purchase" },
    { label: "Renda", type: "income" },
    { label: "Cartão", type: "card" },
  ];

  return (
    <header className="panel topbar">
      <div className="month-nav" ref={pickRef} style={{ position: "relative" }}>
        <button className="icon-btn" onClick={() => setMonth(month - 1)} aria-label="Mês anterior">
          <Icon name="left" />
        </button>
        <button className="icon-btn" onClick={() => setMonth(month + 1)} aria-label="Próximo mês">
          <Icon name="right" />
        </button>
        <button
          className="month-title"
          onClick={() => {
            setPickYear(monthYear(month));
            setPicker((p) => !p);
          }}
          aria-expanded={picker}
        >
          {MONTHS[month % 12]} <span className="yr">{monthYear(month)}</span>
          <Icon name="down" />
        </button>
        {picker && (
          <div className="menu" style={{ top: "calc(100% + 8px)", left: 60, width: 260, padding: 10 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
              <button className="icon-btn" onClick={() => setPickYear((y) => y - 1)} aria-label="Ano anterior">
                <Icon name="left" />
              </button>
              <b>{pickYear}</b>
              <button className="icon-btn" onClick={() => setPickYear((y) => y + 1)} aria-label="Próximo ano">
                <Icon name="right" />
              </button>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 4 }}>
              {MONTHS_SHORT.map((label, i) => {
                const m = toMonth(pickYear, i + 1);
                const on = m === month;
                return (
                  <button
                    key={label}
                    onClick={() => {
                      setMonth(m);
                      setPicker(false);
                    }}
                    style={{
                      justifyContent: "center",
                      background: on ? "var(--blue)" : undefined,
                      color: on ? "#fff" : m === currentMonth() ? "var(--blue)" : undefined,
                      fontWeight: on || m === currentMonth() ? 700 : 500,
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            {month !== currentMonth() && (
              <button
                style={{ justifyContent: "center", marginTop: 6, color: "var(--blue)", fontWeight: 600 }}
                onClick={() => {
                  setMonth(currentMonth());
                  setPicker(false);
                }}
              >
                Voltar para o mês atual
              </button>
            )}
          </div>
        )}
      </div>

      <div className="top-actions">
        <div ref={bellRef} style={{ position: "relative" }}>
          <button className="bell" onClick={() => setBell((b) => !b)} aria-label={`${notices.length} avisos`}>
            <Icon name="bell" />
            {notices.length > 0 && <span className="badge">{notices.length > 99 ? "99+" : notices.length}</span>}
          </button>
          {bell && (
            <div className="menu down" style={{ width: 300 }}>
              <div className="menu-label">Contas a vencer</div>
              {notices.length === 0 && <div className="empty">Nenhuma conta vencendo nos próximos dias.</div>}
              {notices.map((n) => (
                <div key={n.key} className="notice-row">
                  <button onClick={() => { setMonth(n.month); setBell(false); }}>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: "block", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{n.title}</span>
                      <span className="label" style={{ color: n.days < 0 ? "var(--red)" : undefined }}>
                        {n.days < 0 ? `Venceu há ${-n.days} dia(s)` : n.days === 0 ? "Vence hoje" : `Vence em ${n.days} dia(s)`}
                      </span>
                    </span>
                    <span className="money">{brl(n.amount)}</span>
                  </button>
                  <button
                    className="notice-pay"
                    aria-label={`Marcar ${n.title} como paga`}
                    title="Marcar como paga"
                    onClick={async () => {
                      const ok = await mutate(
                        "POST",
                        "/api/payments",
                        { kind: n.kind, refId: n.refId, month: n.month, paid: true },
                        n.kind === "INVOICE" ? "Fatura marcada como paga" : "Conta marcada como paga",
                      );
                      if (ok) setNotices((list) => list.filter((x) => x.key !== n.key));
                    }}
                  >
                    <Icon name="check" width={14} height={14} /> Paga
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div ref={addRef} style={{ position: "relative" }}>
          <div className="split-btn">
            <button onClick={() => openForm({ type: "bill" })} aria-label="Adicionar conta">
              +<span className="label-long"> Adicionar</span>
            </button>
            <button onClick={() => setAdd((a) => !a)} aria-label="Mais opções" aria-expanded={add}>
              <Icon name="down" />
            </button>
          </div>
          {add && (
            <div className="menu down">
              {items.map((i) => (
                <button
                  key={i.type}
                  onClick={() => {
                    setAdd(false);
                    openForm({ type: i.type });
                  }}
                >
                  <Icon name="plus" width={14} height={14} /> {i.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
