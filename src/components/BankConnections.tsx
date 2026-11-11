"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import { useApp } from "./AppProvider";
import { Icon } from "./Icons";
import { Field } from "./ui";

// Painel do Open Finance (Pluggy): conexões do grupo e quais cartões do app estão ligados a quais cartões do banco.

export interface ConnectionItem {
  id: string;
  label: string;
  createdById: string;
  lastSyncLabel: string | null;
  lastError: string | null;
}
export interface LinkedCard {
  id: string;
  connectionId: string | null;
  accountId: string | null;
  syncFromLabel: string | null;
}
type Account = { id: string; name: string; number: string | null; brand: string | null };

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

export function BankConnections({ enabled, connections, linked }: { enabled: boolean; connections: ConnectionItem[]; linked: LinkedCard[] }) {
  const { cards, mutate, toast, viewerId, isOwner } = useApp();
  const router = useRouter();
  const [itemId, setItemId] = useState("");
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [linking, setLinking] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [form, setForm] = useState({ cardId: "", accountId: "", syncFrom: today() });

  async function add() {
    setBusy("add");
    if (await mutate("POST", "/api/bank/connections", { itemId, label }, "Conexão adicionada. Agora vincule seus cartões.")) {
      setItemId("");
      setLabel("");
    }
    setBusy(null);
  }

  async function sync(c: ConnectionItem) {
    setBusy(c.id);
    try {
      const r = await api<{ created: number; linked: number; removed: number; error: string | null }>("POST", `/api/bank/connections/${c.id}/sync`);
      router.refresh();
      if (r.error) toast(r.error);
      else toast(r.created === 0 ? "Nenhuma compra nova no banco." : `${r.created} ${r.created === 1 ? "compra nova trazida" : "compras novas trazidas"} do banco.`);
    } catch (e) {
      toast((e as Error).message);
    }
    setBusy(null);
  }

  async function openLink(c: ConnectionItem) {
    setLinking(c.id);
    setAccounts([]);
    setForm({ cardId: cards.find((k) => !linked.find((l) => l.id === k.id)?.accountId)?.id ?? cards[0]?.id ?? "", accountId: "", syncFrom: today() });
    try {
      const list = await api<Account[]>("GET", `/api/bank/connections/${c.id}/accounts`);
      setAccounts(list);
      setForm((f) => ({ ...f, accountId: list.find((a) => !linked.some((l) => l.accountId === a.id))?.id ?? list[0]?.id ?? "" }));
    } catch (e) {
      toast((e as Error).message);
      setLinking(null);
    }
  }

  async function link(c: ConnectionItem) {
    setBusy("link");
    if (await mutate("POST", "/api/bank/link", { cardId: form.cardId, connectionId: c.id, accountId: form.accountId, syncFrom: form.syncFrom }, "Cartão ligado ao banco")) setLinking(null);
    setBusy(null);
  }

  const accountLabel = (a: Account) => [a.name, a.number ? `final ${a.number.slice(-4)}` : null].filter(Boolean).join(" · ");

  return (
    <section className="panel" style={{ padding: 16 }}>
      <div className="card-title" style={{ padding: "4px 6px 4px" }}>
        Sincronização automática (Open Finance)
      </div>
      <p className="label" style={{ padding: "0 6px 10px" }}>
        As compras dos cartões ligados ao banco chegam sozinhas uma vez por dia, como <b>provisórias</b>. Quando você importa a fatura, cada uma é conferida com a linha real. O acesso é só de leitura e a senha do banco nunca passa pelo Nosso Caixa.
      </p>

      {!enabled ? (
        <div className="imp-note" style={{ borderRadius: 10 }}>
          O Open Finance ainda não está configurado neste servidor. Defina <code>PLUGGY_CLIENT_ID</code> e <code>PLUGGY_CLIENT_SECRET</code> (do dashboard da Pluggy) e reinicie o app.
        </div>
      ) : (
        <div className="imp-list">
          {connections.map((c) => {
            const cardsHere = linked.filter((l) => l.connectionId === c.id);
            return (
              <div key={c.id} className="imp">
                <div className="imp-head">
                  <div className="tile-ic">
                    <Icon name="link" width={18} height={18} />
                  </div>
                  <div className="imp-info">
                    <div className="imp-title">
                      <b>{c.label}</b>
                      <span className={`pill ${c.lastError ? "red" : "green"}`}>{c.lastError ? "Precisa de atenção" : "Conectado"}</span>
                    </div>
                    <div className="label">{c.lastSyncLabel ? `Última sincronização: ${c.lastSyncLabel}` : "Ainda não sincronizado"}</div>
                    {c.lastError && <div className="label" style={{ color: "var(--red)" }}>{c.lastError}</div>}
                    {cardsHere.map((l) => {
                      const card = cards.find((k) => k.id === l.id);
                      return (
                        <div key={l.id} className="label">
                          <Icon name="card" width={12} height={12} /> {card?.label ?? "Cartão arquivado"}
                          {l.syncFromLabel ? ` · compras desde ${l.syncFromLabel}` : ""}{" "}
                          <button className="btn sm" style={{ height: 22 }} onClick={() => mutate("POST", "/api/bank/link", { cardId: l.id, connectionId: null }, "Cartão desligado do banco")}>
                            Desligar
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  <div className="imp-actions">
                    <button className="btn sm primary" disabled={busy === c.id || cardsHere.length === 0} onClick={() => sync(c)}>
                      {busy === c.id ? "Sincronizando…" : "Sincronizar agora"}
                    </button>
                    <button className="btn sm" onClick={() => (linking === c.id ? setLinking(null) : openLink(c))}>
                      Ligar cartão
                    </button>
                    {(c.createdById === viewerId || isOwner) && (
                      <button
                        className="btn sm"
                        onClick={() => confirm(`Remover a conexão "${c.label}"? As compras já trazidas continuam no app.`) && mutate("DELETE", `/api/bank/connections/${c.id}`, undefined, "Conexão removida")}
                      >
                        Remover
                      </button>
                    )}
                  </div>
                </div>

                {linking === c.id && (
                  <div style={{ padding: "0 14px 14px", display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", alignItems: "end" }}>
                    <Field label="Cartão no Nosso Caixa">
                      <select className="input" value={form.cardId} onChange={(e) => setForm({ ...form, cardId: e.target.value })}>
                        {cards.map((k) => (
                          <option key={k.id} value={k.id}>
                            {k.label}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Cartão no banco">
                      <select className="input" value={form.accountId} disabled={accounts.length === 0} onChange={(e) => setForm({ ...form, accountId: e.target.value })}>
                        {accounts.length === 0 && <option>Carregando…</option>}
                        {accounts.map((a) => (
                          <option key={a.id} value={a.id}>
                            {accountLabel(a)}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Trazer compras a partir de" hint="As anteriores entram pela fatura importada.">
                      <input className="input" type="date" value={form.syncFrom} max={today()} onChange={(e) => setForm({ ...form, syncFrom: e.target.value })} />
                    </Field>
                    <button className="btn primary" disabled={busy === "link" || !form.cardId || !form.accountId} onClick={() => link(c)}>
                      Ligar
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          <div className="imp" style={{ padding: "12px 14px" }}>
            <div className="label" style={{ marginBottom: 8 }}>
              Nova conexão: conecte seus bancos em <b>meu.pluggy.ai</b>, crie o item no dashboard da Pluggy (conector MeuPluggy) e cole aqui o id do item.
            </div>
            <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", alignItems: "end" }}>
              <Field label="Id do item na Pluggy">
                <input className="input" value={itemId} placeholder="00000000-0000-0000-0000-000000000000" onChange={(e) => setItemId(e.target.value)} />
              </Field>
              <Field label="Nome (opcional)">
                <input className="input" value={label} maxLength={60} placeholder="Ex.: Meus cartões" onChange={(e) => setLabel(e.target.value)} />
              </Field>
              <button className="btn primary" disabled={busy === "add" || itemId.trim().length < 30} onClick={add}>
                {busy === "add" ? "Conferindo…" : "Adicionar conexão"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
