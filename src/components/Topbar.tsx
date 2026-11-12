"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { MONTHS, MONTHS_SHORT, monthYear, toMonth } from "@/lib/month";
import { brl } from "@/lib/money";
import { alertDueLabel } from "@/lib/alerts";
import { api } from "@/lib/client";
import { Icon } from "./Icons";
import { useApp } from "./AppProvider";
import { Avatar } from "./ui";
import { SettingsModal } from "./MobileAdd";

interface Notice {
  key: string;
  kind: "BILL" | "INVOICE";
  refId: string;
  title: string;
  amount: number;
  days: number;
  month: number;
}

interface AlertNotice {
  id: string;
  message: string;
  amount: number;
  dueDate: string | null;
  days: number | null;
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

function MonthNav({ className }: { className: string }) {
  const { month, startMonth, firstMonth, setMonth } = useApp();
  const atFirst = firstMonth != null && month <= firstMonth;
  const [picker, setPicker] = useState(false);
  const [pickYear, setPickYear] = useState(monthYear(month));
  const pickRef = useOutside(picker, () => setPicker(false));
  return (
      <div className={`month-nav ${className}`} ref={pickRef} style={{ position: "relative" }}>
        <button className="icon-btn" onClick={() => setMonth(month - 1)} disabled={atFirst} aria-label="Mês anterior" title={atFirst ? "Antes disso não há fatura importada" : undefined}>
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
                const before = firstMonth != null && m < firstMonth;
                return (
                  <button
                    key={label}
                    disabled={before}
                    onClick={() => {
                      setMonth(m);
                      setPicker(false);
                    }}
                    style={{
                      justifyContent: "center",
                      background: on ? "var(--blue)" : undefined,
                      color: on ? "#fff" : m === startMonth ? "var(--blue)" : undefined,
                      fontWeight: on || m === startMonth ? 700 : 500,
                      opacity: before ? 0.35 : undefined,
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            {month !== startMonth && (
              <button
                style={{ justifyContent: "center", marginTop: 6, color: "var(--blue)", fontWeight: 600 }}
                onClick={() => {
                  setMonth(startMonth);
                  setPicker(false);
                }}
              >
                Voltar para a fatura atual
              </button>
            )}
          </div>
        )}
      </div>

  );
}

export function Topbar({ user, group }: { user: { id: string; name: string; email: string }; group: { id: string; name: string } }) {
  const { month, setMonth, openForm, mutate, rev, people, viewerId, setMenuOpen } = useApp();
  const pathname = usePathname();
  const router = useRouter();
  const [add, setAdd] = useState(false);
  const [userMenu, setUserMenu] = useState(false);
  const [settings, setSettings] = useState(false);
  const userRef = useOutside(userMenu, () => setUserMenu(false));
  const [bell, setBell] = useState(false);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [alerts, setAlerts] = useState<AlertNotice[]>([]);
  const addRef = useOutside(add, () => setAdd(false));
  const bellRef = useOutside(bell, () => setBell(false));

  useEffect(() => {
    api<{ items: Notice[]; alerts: AlertNotice[] }>("GET", `/api/notifications`)
      .then((r) => {
        setNotices(r.items);
        setAlerts(r.alerts ?? []);
      })
      .catch(() => {
        setNotices([]);
        setAlerts([]);
      });
  }, [pathname, month, rev]);
  const total = notices.length + alerts.length;
  const me = people.find((p) => p.userId === viewerId);
  const subtitle = people.length === 1 ? "Finanças pessoais" : people.length === 2 ? "Finanças em casal" : "Finanças em grupo";

  async function logout() {
    await api("POST", "/api/auth/logout");
    router.push("/login");
    router.refresh();
  }

  const items: { label: string; type: "bill" | "purchase" | "income" | "card" | "alert" }[] = [
    { label: "Conta", type: "bill" },
    { label: "Compra no cartão", type: "purchase" },
    { label: "Renda", type: "income" },
    { label: "Cartão", type: "card" },
    { label: "Alerta de gasto", type: "alert" },
  ];

  return (
    <>
    <header className="panel topbar">
      <button className="icon-btn m-only m-menu" onClick={() => setMenuOpen(true)} aria-label="Abrir menu">
        <Icon name="menu" />
      </button>
      <div className="m-only m-brand-wrap" ref={userRef}>
        <button className="m-brand" onClick={() => setUserMenu((o) => !o)} aria-expanded={userMenu} aria-haspopup="menu">
          <span className="avatars">
            {people.slice(0, 3).map((p) => (
              <Avatar key={p.userId} name={p.name} color={p.color} size="lg" />
            ))}
          </span>
          <span style={{ minWidth: 0 }}>
            <span className="brand-name">{group.name}</span>
            <span className="brand-sub">{subtitle}</span>
          </span>
        </button>
        {userMenu && (
          <div className="menu m-user-menu" role="menu">
            <div className="m-user-head">
              <Avatar name={user.name} color={me?.color ?? "#2563eb"} size="lg" />
              <span style={{ minWidth: 0 }}>
                <b>{user.name}</b>
                <small>{user.email}</small>
              </span>
            </div>
            <div className="sep" />
            <button role="menuitem" onClick={() => { setUserMenu(false); setSettings(true); }}>
              <Icon name="settings" width={16} height={16} /> Configurações
            </button>
            <Link role="menuitem" href="/casa#convidar" onClick={() => setUserMenu(false)}>
              <Icon name="link" width={16} height={16} /> Convidar pessoa
            </Link>
            <div className="sep" />
            <button role="menuitem" onClick={logout}>
              <Icon name="logout" width={16} height={16} /> Sair
            </button>
          </div>
        )}
      </div>
      <MonthNav className="desk-only" />
      <div className="top-actions">
        <div ref={bellRef} style={{ position: "relative" }}>
          <button className="bell" onClick={() => setBell((b) => !b)} aria-label={`${total} avisos`}>
            <Icon name="bell" />
            {total > 0 && <span className="badge">{total > 99 ? "99+" : total}</span>}
          </button>
          {bell && (
            <div className="menu down bell-menu">
              <div className="menu-label menu-label-row">
                Alertas
                <button
                  className="menu-label-btn"
                  onClick={() => {
                    setBell(false);
                    openForm({ type: "alert" });
                  }}
                >
                  <Icon name="plus" width={12} height={12} /> Novo
                </button>
              </div>
              {alerts.length === 0 && <div className="empty" style={{ padding: "10px 0 12px" }}>Nenhum alerta pendente.</div>}
              {alerts.map((a) => (
                <div key={a.id} className="notice-row">
                  <button
                    onClick={() => {
                      setBell(false);
                      openForm({ type: "alert", initial: { id: a.id, message: a.message, amount: a.amount, dueDate: a.dueDate, resolved: false } });
                    }}
                    title="Editar alerta"
                  >
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span className="alert-msg">{a.message}</span>
                      <span className="label" style={{ color: a.days != null && a.days < 0 ? "var(--red)" : undefined }}>
                        {alertDueLabel(a.days)}
                      </span>
                    </span>
                    {a.amount > 0 && <span className="money">{brl(a.amount)}</span>}
                  </button>
                  <button
                    className="notice-pay"
                    aria-label={`Marcar ${a.message} como resolvido`}
                    title="Marcar como resolvido"
                    onClick={async () => {
                      const ok = await mutate("PATCH", `/api/alerts/${a.id}`, { resolved: true }, "Alerta resolvido");
                      if (ok) setAlerts((list) => list.filter((x) => x.id !== a.id));
                    }}
                  >
                    <Icon name="check" width={14} height={14} /> Resolvido
                  </button>
                </div>
              ))}
              <div className="sep" />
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

        <div ref={addRef} className="desk-only" style={{ position: "relative" }}>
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
      <MonthNav className="m-only m-month" />
    </header>
    {settings && <SettingsModal onClose={() => setSettings(false)} />}
    </>
  );
}
