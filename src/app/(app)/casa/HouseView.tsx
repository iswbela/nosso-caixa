"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/AppProvider";
import { Icon } from "@/components/Icons";
import { Avatar } from "@/components/ui";
import { api } from "@/lib/client";
import { brl, pct } from "@/lib/money";
import { monthLabel } from "@/lib/month";
import { HouseBills, type HouseBill } from "./HouseBills";

const COLORS = ["#2563eb", "#f43f5e", "#16a34a", "#f59e0b", "#8b5cf6", "#0891b2", "#db2777", "#65a30d"];

interface Member {
  userId: string;
  name: string;
  email: string;
  color: string;
  role: "OWNER" | "MEMBER";
}

export function HouseView({
  month,
  group,
  members,
  division,
  bills,
  splitMode,
}: {
  month: number;
  bills: HouseBill[];
  splitMode: "INCOME" | "EQUAL" | "CUSTOM";
  group: { name: string; housingTarget: number };
  members: Member[];
  division: {
    total: number;
    perMember: { userId: string; amount: number; paid: number; pct: number }[];
    items: { key: string; title: string; amount: number; payerId: string }[];
    transfers: { fromId: string; toId: string; amount: number; done: boolean }[];
  };
}) {
  const router = useRouter();
  const { viewerId, isOwner, mutate, person, toast } = useApp();
  const [name, setName] = useState(group.name);
  const [target, setTarget] = useState(group.housingTarget);
  const [invite, setInvite] = useState<string | null>(null);
  const [colorFor, setColorFor] = useState<string | null>(null);

  async function createInvite() {
    try {
      const r = await api<{ url: string }>("POST", "/api/invites");
      setInvite(r.url);
    } catch (e) {
      toast((e as Error).message);
    }
  }
  async function leave() {
    if (!confirm("Sair deste grupo? Você perde acesso às contas dele.")) return;
    if (await mutate("POST", "/api/groups/current/leave")) router.push("/");
  }
  async function remove() {
    if (!confirm(`Excluir o grupo "${group.name}" e TODOS os dados dele? Isso não pode ser desfeito.`)) return;
    if (await mutate("DELETE", "/api/groups/current")) router.push("/");
  }

  return (
    <>
      <HouseBills month={month} bills={bills} splitMode={splitMode} members={members.length} />
      <section className="panel page-head desk-only">
        <div>
          <h1>Nossa casa</h1>
          <p>Pessoas do grupo, convites e o acerto de contas de {monthLabel(month).toLowerCase()}.</p>
        </div>
      </section>

      <div className="grid-2">
        <section className="panel" style={{ padding: 20 }}>
          <div className="card-title">Pessoas</div>
          {members.map((m) => (
            <div className="row" key={m.userId} style={{ position: "relative" }}>
              <button
                style={{ border: 0, background: "none", padding: 0 }}
                onClick={() => (m.userId === viewerId || isOwner) && setColorFor(colorFor === m.userId ? null : m.userId)}
                aria-label="Trocar cor"
              >
                <Avatar name={m.name} color={m.color} size="lg" />
              </button>
              <span className="t">
                <b>{m.name}</b>
                {m.userId === viewerId && <span className="label"> (você)</span>}
                <span className="label" style={{ display: "block" }}>
                  {m.email}
                </span>
              </span>
              <span className={`pill ${m.role === "OWNER" ? "blue" : "gray"}`}>{m.role === "OWNER" ? "Dono" : "Membro"}</span>
              {isOwner && m.userId !== viewerId && (
                <>
                  <button
                    className="btn sm"
                    onClick={() => mutate("PATCH", `/api/members/${m.userId}`, { role: m.role === "OWNER" ? "MEMBER" : "OWNER" }, "Permissão alterada")}
                  >
                    {m.role === "OWNER" ? "Tirar dono" : "Tornar dono"}
                  </button>
                  <button
                    className="icon-btn"
                    aria-label="Remover pessoa"
                    onClick={() => confirm(`Remover ${m.name} do grupo?`) && mutate("DELETE", `/api/members/${m.userId}`, undefined, "Pessoa removida")}
                  >
                    <Icon name="trash" />
                  </button>
                </>
              )}
              {colorFor === m.userId && (
                <div className="menu" style={{ top: "100%", left: 0, minWidth: 0 }}>
                  <div className="colors" style={{ padding: 6 }}>
                    {COLORS.map((c) => (
                      <button
                        key={c}
                        className={m.color === c ? "on" : ""}
                        style={{ background: c, width: 24, height: 24, padding: 0 }}
                        onClick={() => {
                          setColorFor(null);
                          mutate("PATCH", `/api/members/${m.userId}`, { color: c });
                        }}
                        aria-label={`Cor ${c}`}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}

          <div id="convidar" className="list-title">
            Convidar pessoa
          </div>
          <p className="label" style={{ marginBottom: 10 }}>
            Gere um link e envie para quem vai dividir as contas com você. O link vale por 7 dias e pode ser usado uma vez.
          </p>
          {invite ? (
            <div className="invite-box">
              <span style={{ flex: 1 }}>{invite}</span>
              <button
                className="btn sm"
                onClick={() => {
                  navigator.clipboard.writeText(invite);
                  toast("Link copiado");
                }}
              >
                <Icon name="copy" /> Copiar
              </button>
            </div>
          ) : (
            <button className="btn primary" onClick={createInvite}>
              <Icon name="link" /> Gerar link de convite
            </button>
          )}
        </section>

        <section className="panel" style={{ padding: 20 }}>
          <div className="card-title">Acerto do mês</div>
          <div className="label" style={{ marginTop: 4 }}>
            Total das contas da casa: <b style={{ color: "var(--text)" }}>{brl(division.total)}</b>
          </div>
          <table className="table" style={{ marginTop: 10 }}>
            <thead>
              <tr>
                <th>Pessoa</th>
                <th className="num">Parte</th>
                <th className="num">Deve pagar</th>
                <th className="num">Já paga</th>
              </tr>
            </thead>
            <tbody>
              {division.perMember.map((m) => {
                const p = person(m.userId);
                return (
                  <tr key={m.userId}>
                    <td>{p && <span className="person"><Avatar name={p.name} color={p.color} />{p.name}</span>}</td>
                    <td className="num">{pct(m.pct, 1)}</td>
                    <td className="num money">{brl(m.amount)}</td>
                    <td className="num">{brl(m.paid)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="list-title">Transferências</div>
          {division.transfers.length === 0 && <div className="empty">Tudo certo — ninguém deve ninguém.</div>}
          {division.transfers.map((t) => (
            <div className="row" key={`${t.fromId}-${t.toId}`}>
              <span className="person">
                <Avatar name={person(t.fromId)?.name ?? "?"} color={person(t.fromId)?.color ?? "#999"} />→
                <Avatar name={person(t.toId)?.name ?? "?"} color={person(t.toId)?.color ?? "#999"} />
              </span>
              <span className="t" style={{ textDecoration: t.done ? "line-through" : undefined }}>
                {person(t.fromId)?.name} paga {person(t.toId)?.name}
              </span>
              <span className="money">{brl(t.amount)}</span>
              <button
                className="btn sm"
                onClick={() => mutate("POST", "/api/settlements", { month, fromId: t.fromId, toId: t.toId, amount: t.amount, done: !t.done })}
              >
                {t.done ? "Desfazer" : "Marcar feito"}
              </button>
            </div>
          ))}
        </section>
      </div>

      <section className="panel" style={{ padding: 20 }}>
        <div className="card-title" style={{ marginBottom: 12 }}>
          Configurações do grupo
        </div>
        <div className="grid-3" style={{ alignItems: "end" }}>
          <label className="field">
            <span>Nome do grupo</span>
            <input className="input" value={name} disabled={!isOwner} onChange={(e) => setName(e.target.value)} maxLength={60} />
          </label>
          <label className="field">
            <span>Referência de moradia (% do salário)</span>
            <input className="input" type="number" min={1} max={100} value={target} disabled={!isOwner} onChange={(e) => setTarget(Number(e.target.value))} />
          </label>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn primary" style={{ height: 38 }} disabled={!isOwner} onClick={() => mutate("PATCH", "/api/groups/current", { name, housingTarget: target }, "Grupo atualizado")}>
              Salvar
            </button>
            <button className="btn" style={{ height: 38 }} onClick={leave}>
              Sair do grupo
            </button>
            {isOwner && (
              <button className="btn danger" style={{ height: 38 }} onClick={remove}>
                Excluir grupo
              </button>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
