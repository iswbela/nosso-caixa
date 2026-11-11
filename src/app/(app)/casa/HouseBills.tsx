"use client";

import { useState } from "react";
import Link from "next/link";
import { useApp } from "@/components/AppProvider";
import { Icon } from "@/components/Icons";
import { Avatar, CheckCircle } from "@/components/ui";
import { brl } from "@/lib/money";

export interface HouseBill {
  key: string;
  kind: "BILL" | "INVOICE";
  refId: string;
  title: string;
  amount: number;
  payerId: string;
  estimated: boolean;
  dueDay: number;
  paid: boolean;
  /** parte de quem está vendo, pela regra de divisão do grupo */
  share: number;
}

type Tab = "all" | "pending" | "paid";

const SPLIT: Record<string, { short: (n: number) => string; info: string }> = {
  EQUAL: {
    short: (n) => (n === 2 ? "meio a meio" : "partes iguais"),
    info: "As contas da casa são divididas em partes iguais entre as pessoas do grupo.",
  },
  INCOME: {
    short: () => "pela renda",
    info: "As contas da casa são divididas proporcionalmente à renda de cada pessoa no mês.",
  },
  CUSTOM: {
    short: () => "percentual combinado",
    info: "As contas da casa são divididas pelos percentuais combinados no grupo.",
  },
};

/** Celular: lista das contas da casa do mês, com quem paga e a sua parte. */
export function HouseBills({ month, bills, splitMode, members }: { month: number; bills: HouseBill[]; splitMode: string; members: number }) {
  const { person, viewerId, mutate, toast } = useApp();
  const [tab, setTab] = useState<Tab>("all");
  const split = SPLIT[splitMode] ?? SPLIT.EQUAL;
  const pending = bills.filter((b) => !b.paid);
  const done = bills.filter((b) => b.paid);
  const list = tab === "pending" ? pending : tab === "paid" ? done : bills;
  const head = tab === "paid" ? done : pending;
  const headTotal = head.reduce((s, b) => s + b.amount, 0);

  return (
    <section className="panel card m-only house-bills">
      <div className="card-title">Contas da casa</div>
      <div className="label hb-sub">
        {bills.length} conta{bills.length === 1 ? "" : "s"} · {split.short(members)}
        <button className="hb-info" onClick={() => toast(split.info)} aria-label="Como as contas são divididas" title={split.info}>
          i
        </button>
      </div>
      <div className="hb-tabs" role="tablist">
        {(
          [
            ["all", "Todas"],
            ["pending", "Pendentes"],
            ["paid", "Pagas"],
          ] as [Tab, string][]
        ).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>
            {l}
          </button>
        ))}
      </div>
      <Link className="btn hb-edit" href="/contas">
        Editar lista
      </Link>
      <div className="hb-head">
        <span>{tab === "paid" ? "Pagas" : "A pagar"}</span>
        <span>
          {head.length} {tab === "paid" ? (head.length === 1 ? "paga" : "pagas") : head.length === 1 ? "pendente" : "pendentes"} · <b>{brl(headTotal)}</b>
        </span>
      </div>
      {list.length === 0 && <div className="empty">{tab === "paid" ? "Nenhuma conta paga ainda." : "Nenhuma conta por aqui."}</div>}
      {list.map((b) => {
        const p = person(b.payerId);
        return (
          <div key={b.key} className={`hb-row${b.paid ? " paid" : ""}`}>
            <CheckCircle
              on={b.paid}
              label={b.paid ? `Desmarcar ${b.title}` : `Marcar ${b.title} como paga`}
              onClick={() => mutate("POST", "/api/payments", { kind: b.kind, refId: b.refId, month, paid: !b.paid })}
            />
            <div className="hb-main">
              <div className="hb-line">
                <b className="hb-title">{b.title}</b>
                <span className={`hb-amount${b.estimated ? " est" : ""}`}>
                  <span className="cur">R$</span> {b.estimated ? "≈ " : ""}
                  {brl(b.amount).slice(3)}
                </span>
              </div>
              <div className="hb-line">
                <span className="hb-who">
                  {p && <Avatar name={p.name} color={p.color} />}
                  {p ? (p.userId === viewerId ? "Você" : p.name.split(" ")[0]) : ""}
                  <span className="hb-day"> · dia {String(b.dueDay).padStart(2, "0")}</span>
                </span>
                <span className="hb-share">
                  sua parte {b.estimated ? "≈ " : ""}
                  {brl(b.share)}
                </span>
              </div>
            </div>
          </div>
        );
      })}
    </section>
  );
}
