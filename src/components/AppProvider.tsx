"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { monthKey, parseMonthKey } from "@/lib/month";
import { api } from "@/lib/client";
import { TABS_COOKIE } from "@/lib/nav";
import { FormHost, type FormRequest } from "./Forms";

export interface PersonLite {
  userId: string;
  name: string;
  color: string;
  role: "OWNER" | "MEMBER";
}
export interface CardLite {
  id: string;
  label: string;
  ownerId: string;
  closingDay: number;
  dueDay: number;
}

/** Pessoa de fora do grupo com quem se divide gastos. */
export interface ContactLite {
  id: string;
  name: string;
  defaultPercent: number;
  /** foto pequena em data URL; sem foto, o avatar mostra a inicial */
  photo: string | null;
}

/** Subcategoria criada pelo grupo dentro de uma categoria das compras (ex.: Carro e gasolina › Estacionamento). */
export interface SubcategoryOpt {
  id: string;
  category: string;
  name: string;
}

interface Ctx {
  viewerId: string;
  isOwner: boolean;
  people: PersonLite[];
  cards: CardLite[];
  contacts: ContactLite[];
  subcategories: SubcategoryOpt[];
  month: number;
  /** Mês em que as telas abrem: o da fatura aberta hoje. */
  startMonth: number;
  /** Mês mais antigo que as telas mostram: o da primeira fatura importada (null = sem limite). */
  firstMonth: number | null;
  setMonth: (m: number) => void;
  person: (id: string) => PersonLite | undefined;
  openForm: (f: FormRequest) => void;
  toast: (msg: string) => void;
  /** Chama a API, mostra erro em toast e atualiza os dados da página. */
  mutate: (method: string, url: string, data?: unknown, okMsg?: string) => Promise<boolean>;
  /** Muda a cada alteração feita pelo app (formulário fechado ou mutate): dados buscados no cliente recarregam. */
  rev: number;
  /** Celular: menu lateral ("Mais") aberto pelo botão do topo. */
  menuOpen: boolean;
  setMenuOpen: (v: boolean) => void;
  /** Celular: troca o botão + pelo chat de lançamento rápido. */
  chatbot: boolean;
  setChatbot: (v: boolean) => void;
  /** Celular: telas escolhidas para a barra de abas, na ordem. */
  tabs: string[];
  setTabs: (v: string[]) => void;
}

const AppCtx = createContext<Ctx | null>(null);

export function useApp() {
  const c = useContext(AppCtx);
  if (!c) throw new Error("useApp fora do AppProvider");
  return c;
}

export function AppProvider({
  viewerId,
  isOwner,
  people,
  cards,
  contacts,
  subcategories,
  startMonth,
  firstMonth,
  initialChatbot,
  initialTabs,
  children,
}: {
  viewerId: string;
  isOwner: boolean;
  people: PersonLite[];
  cards: CardLite[];
  contacts: ContactLite[];
  subcategories: SubcategoryOpt[];
  startMonth: number;
  firstMonth: number | null;
  initialChatbot: boolean;
  initialTabs: string[];
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const floor = (m: number) => (firstMonth == null ? m : Math.max(m, firstMonth));
  const month = floor(parseMonthKey(params.get("m")) ?? startMonth);
  const [form, setForm] = useState<FormRequest | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [rev, setRev] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [chatbot, setChatbotState] = useState(initialChatbot);

  const setChatbot = useCallback((v: boolean) => {
    setChatbotState(v);
    document.cookie = `nc_chatbot=${v ? "1" : "0"}; path=/; max-age=31536000; samesite=lax`;
  }, []);

  const [tabs, setTabsState] = useState(initialTabs);
  const setTabs = useCallback((v: string[]) => {
    setTabsState(v);
    document.cookie = `${TABS_COOKIE}=${encodeURIComponent(v.join(","))}; path=/; max-age=31536000; samesite=lax`;
  }, []);

  const toast = useCallback((m: string) => {
    setMsg(m);
    window.setTimeout(() => setMsg((cur) => (cur === m ? null : cur)), 3200);
  }, []);

  const setMonth = useCallback(
    (target: number) => {
      const m = firstMonth == null ? target : Math.max(target, firstMonth);
      const q = new URLSearchParams(params.toString());
      if (m === startMonth) q.delete("m");
      else q.set("m", monthKey(m));
      const s = q.toString();
      router.push(s ? `${pathname}?${s}` : pathname);
    },
    [params, pathname, router, startMonth, firstMonth],
  );

  const mutate = useCallback(
    async (method: string, url: string, data?: unknown, okMsg?: string) => {
      try {
        await api(method, url, data);
        router.refresh();
        setRev((r) => r + 1);
        if (okMsg) toast(okMsg);
        return true;
      } catch (e) {
        toast((e as Error).message);
        return false;
      }
    },
    [router, toast],
  );

  const value = useMemo<Ctx>(
    () => ({
      viewerId,
      isOwner,
      people,
      cards,
      contacts,
      subcategories,
      month,
      startMonth,
      firstMonth,
      setMonth,
      person: (id) => people.find((p) => p.userId === id),
      openForm: setForm,
      toast,
      mutate,
      rev,
      menuOpen,
      setMenuOpen,
      chatbot,
      setChatbot,
      tabs,
      setTabs,
    }),
    [viewerId, isOwner, people, cards, contacts, subcategories, month, startMonth, firstMonth, setMonth, toast, mutate, rev, menuOpen, chatbot, setChatbot, tabs, setTabs],
  );

  return (
    <AppCtx.Provider value={value}>
      {children}
      {form && (
        <FormHost
          req={form}
          onClose={() => {
            setForm(null);
            setRev((r) => r + 1);
          }}
        />
      )}
      {msg && (
        <div className="toast" role="status">
          {msg}
        </div>
      )}
    </AppCtx.Provider>
  );
}
