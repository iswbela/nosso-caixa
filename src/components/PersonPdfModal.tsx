"use client";

import { useState } from "react";
import { Icon } from "@/components/Icons";
import { Field, Modal, MoneyInput } from "@/components/ui";
import { brl } from "@/lib/money";
import { remaining } from "@/lib/person-invoice";

/** Antes de exportar o PDF de uma pessoa: quanto ela já pagou, para abater do que ela deve. */
export function PersonPdfModal({
  name,
  owed,
  busy,
  onClose,
  onExport,
}: {
  name: string;
  owed: number;
  busy: boolean;
  onClose: () => void;
  onExport: (paid: number) => void;
}) {
  const [paid, setPaid] = useState(0);
  const left = remaining(owed, paid);
  return (
    <Modal
      title={`Exportar PDF de ${name}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" form="person-pdf-form" className="btn primary" disabled={busy}>
            <Icon name="download" /> {busy ? "Gerando…" : "Exportar PDF"}
          </button>
        </>
      }
    >
      <form
        id="person-pdf-form"
        className="modal-body"
        onSubmit={(e) => {
          e.preventDefault();
          onExport(paid);
        }}
      >
        <Field label={`Quanto ${name} já pagou?`} hint="Se ainda não pagou nada, deixe em zero.">
          <MoneyInput value={paid} onChange={setPaid} autoFocus />
        </Field>
        <div aria-live="polite">
          <div className="sum-row">
            <span className="t">{name} deve</span>
            <b className="money">{brl(owed)}</b>
          </div>
          {paid > 0 && (
            <>
              <div className="sum-row">
                <span className="t">Já pago</span>
                <b className="money pos">-{brl(paid)}</b>
              </div>
              <div className="sum-row">
                <span className="t">{left.label}</span>
                <b className="money">{brl(left.amount)}</b>
              </div>
            </>
          )}
        </div>
      </form>
    </Modal>
  );
}
