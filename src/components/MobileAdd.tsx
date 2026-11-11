"use client";

import { useState } from "react";
import type { FormRequest } from "./Forms";
import { Icon } from "./Icons";
import { Modal, Switch } from "./ui";
import { useApp } from "./AppProvider";
import { ALL_SCREENS, DEFAULT_TABS, MAX_TABS } from "@/lib/nav";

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
  const { chatbot, setChatbot, tabs, setTabs, toast } = useApp();

  function toggleTab(href: string) {
    if (tabs.includes(href)) {
      if (tabs.length === 1) return toast("Deixe pelo menos uma tela na barra");
      setTabs(tabs.filter((h) => h !== href));
    } else {
      if (tabs.length >= MAX_TABS) return toast(`Cabem ${MAX_TABS} telas na barra. Tire uma para colocar outra.`);
      setTabs([...tabs, href]);
    }
  }
  const isDefault = tabs.join() === DEFAULT_TABS.join();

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
        <div className="settings-row">
          <div className="settings-head">
            <span>
              Telas na barra de baixo
              <small>
                No celular, escolha até {MAX_TABS} telas, na ordem em que tocar. As outras continuam no menu.
              </small>
            </span>
            {!isDefault && (
              <button className="btn ghost sm" onClick={() => setTabs(DEFAULT_TABS)}>
                Padrão
              </button>
            )}
          </div>
          <div className="tab-picker">
            {ALL_SCREENS.map((i) => {
              const pos = tabs.indexOf(i.href);
              return (
                <button key={i.href} className={pos >= 0 ? "on" : ""} aria-pressed={pos >= 0} onClick={() => toggleTab(i.href)}>
                  <Icon name={i.tabIcon ?? i.icon} />
                  <span>{i.short}</span>
                  <b>{pos >= 0 ? pos + 1 : ""}</b>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </Modal>
  );
}
