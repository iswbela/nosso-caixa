"use client";

import { useState } from "react";
import type { FormRequest } from "./Forms";
import { Icon } from "./Icons";
import { Modal, Switch } from "./ui";
import { useApp } from "./AppProvider";

const OPTIONS: { type: FormRequest["type"]; label: string; hint: string; icon: string }[] = [
  { type: "purchase", label: "Compra no cartão", hint: "Entra na fatura do cartão", icon: "cart" },
  { type: "bill", label: "Conta", hint: "Conta da casa ou pessoal", icon: "receipt" },
  { type: "income", label: "Renda", hint: "Salário ou outra entrada", icon: "wallet" },
  { type: "card", label: "Cartão", hint: "Novo cartão de crédito", icon: "card" },
  { type: "alert", label: "Alerta de gasto", hint: "Lembrete com valor e data", icon: "bell" },
];

/** Celular: botão + ao lado da barra de abas. Com o chatbot ligado, o botão do chat ocupa o lugar. */
export function MobileAdd() {
  const { openForm, chatbot } = useApp();
  const [open, setOpen] = useState(false);
  if (chatbot) return null;

  return (
    <>
      <button className="add-fab" onClick={() => setOpen(true)} aria-label="Adicionar" aria-haspopup="dialog">
        <Icon name="plus" />
      </button>
      {open && (
        <Modal title="Adicionar" onClose={() => setOpen(false)}>
          <div className="add-options">
            {OPTIONS.map((o) => (
              <button
                key={o.type}
                onClick={() => {
                  setOpen(false);
                  openForm({ type: o.type } as FormRequest);
                }}
              >
                <span className="add-ico">
                  <Icon name={o.icon} />
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <b>{o.label}</b>
                  <small>{o.hint}</small>
                </span>
                <Icon name="right" className="add-go" />
              </button>
            ))}
          </div>
        </Modal>
      )}
    </>
  );
}

export function SettingsModal({ onClose }: { onClose: () => void }) {
  const { chatbot, setChatbot } = useApp();
  return (
    <Modal title="Configurações" onClose={onClose}>
      <div className="modal-body" style={{ paddingBottom: 22 }}>
        <div className="settings-row">
          <Switch
            checked={chatbot}
            onChange={setChatbot}
            label="Chatbot"
            hint="No celular, troca o botão + pelo chat de lançamento rápido de gastos."
          />
        </div>
      </div>
    </Modal>
  );
}
