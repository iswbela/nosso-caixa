"use client";

import { useState } from "react";
import { useApp } from "@/components/AppProvider";
import type { PurchaseData } from "@/components/Forms";
import { Modal } from "@/components/ui";
import { brl } from "@/lib/money";
import { SplitEditor, splitLabel, splitPayload, splitPerson, splitValueOf, type SplitValue } from "./SplitEditor";
import { MiniStack } from "./SplitKit";

type SplitPurchase = Pick<PurchaseData, "id" | "cardId" | "description" | "amount" | "shared" | "splitMode" | "ownerWeight" | "splits">;

/** Gaveta "Dividir compra": a mesma divisão do formulário da compra, salva sozinha. */
export function SplitSheet({ purchase, onClose }: { purchase: SplitPurchase; onClose: () => void }) {
  const { cards, viewerId, mutate } = useApp();
  const [value, setValue] = useState<SplitValue>(() => splitValueOf(purchase));
  const [busy, setBusy] = useState(false);
  const ownerId = cards.find((c) => c.id === purchase.cardId)?.ownerId ?? viewerId;

  async function save() {
    setBusy(true);
    const ok = await mutate("PATCH", `/api/purchases/${purchase.id}`, splitPayload(value), "Divisão atualizada");
    setBusy(false);
    if (ok) onClose();
  }

  return (
    <Modal
      title="Dividir compra"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn primary" disabled={busy} onClick={save}>
            {busy ? "Salvando…" : "Salvar"}
          </button>
        </>
      }
    >
      <div className="modal-body">
        <div className="label">
          {purchase.description} · {brl(purchase.amount)}
        </div>
        <SplitEditor value={value} onChange={setValue} amount={purchase.amount} ownerId={ownerId} onNavigate={onClose} />
      </div>
    </Modal>
  );
}

/** Botão das tabelas: as bolinhas de quem divide a compra e um resumo; abre a gaveta "Dividir compra". */
export function SplitButton({ purchase }: { purchase: SplitPurchase }) {
  const { people, contacts } = useApp();
  const [open, setOpen] = useState(false);
  const v = splitValueOf(purchase);
  const label = splitLabel(v, people, contacts);
  const pile = v.shared ? people.map((p) => ({ id: p.userId, name: p.name, color: p.color })) : v.splits.map((s) => splitPerson(s, people, contacts));
  return (
    <>
      <button type="button" className={`sp-btn${pile.length ? " on" : ""}`} onClick={() => setOpen(true)} aria-label={`Divisão de ${purchase.description}: ${label}. Alterar`}>
        {pile.length > 0 && <MiniStack people={pile} />}
        <span>{label}</span>
      </button>
      {open && <SplitSheet purchase={purchase} onClose={() => setOpen(false)} />}
    </>
  );
}
