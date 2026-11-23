"use client";

// Peças da divisão: pilha de avatares com o botão +, painel de vidro que nasce do botão,
// seletor com fundo deslizante, linhas que entram e saem e números que rolam até o novo valor.

import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Icon } from "@/components/Icons";
import { initial } from "@/components/ui";
import { money } from "@/lib/money";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Duração do voo do avatar da lista até a pilha. */
const FLIGHT_MS = 560;

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// ------------------------------------------------------------------ presença (entrar e sair com animação)

export type Phase = "in" | "enter" | "leave";
interface Entry<T> {
  key: string;
  item: T;
  phase: Phase;
}

/**
 * Mantém na lista, por `ms`, os itens que saíram (fase "leave") e marca os que chegaram (fase "enter"),
 * para o CSS animar a entrada e a saída. Os itens da primeira renderização não animam.
 */
export function usePresence<T>(items: T[], keyOf: (t: T) => string, ms = 420): Entry<T>[] {
  const [list, setList] = useState<Entry<T>[]>(() => items.map((item) => ({ key: keyOf(item), item, phase: "in" })));
  const sig = items.map(keyOf).join("\n");

  useIsoLayoutEffect(() => {
    setList((prev) => {
      const now = new Set(items.map(keyOf));
      const before = new Map(prev.map((e) => [e.key, e]));
      const next: Entry<T>[] = items.map((item) => {
        const key = keyOf(item);
        const was = before.get(key);
        return { key, item, phase: was && was.phase !== "leave" ? was.phase : "enter" };
      });
      // quem saiu continua no lugar em que estava, logo depois do vizinho anterior que ficou
      prev.forEach((e, i) => {
        if (now.has(e.key)) return;
        let at = 0;
        for (let j = i - 1; j >= 0; j--) {
          const k = next.findIndex((n) => n.key === prev[j].key);
          if (k >= 0) {
            at = k + 1;
            break;
          }
        }
        next.splice(at, 0, { ...e, phase: "leave" });
      });
      const same = next.length === prev.length && next.every((n, i) => n.key === prev[i].key && n.phase === prev[i].phase);
      return same ? prev : next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  const leaving = list.some((e) => e.phase === "leave");
  useEffect(() => {
    if (!leaving) return;
    const t = window.setTimeout(() => setList((l) => l.filter((e) => e.phase !== "leave")), ms);
    return () => window.clearTimeout(t);
  }, [leaving, sig, ms]);

  // quem está na lista mostra sempre o dado mais novo
  const fresh = new Map(items.map((i) => [keyOf(i), i]));
  return list.map((e) => (fresh.has(e.key) ? { ...e, item: fresh.get(e.key)! } : e));
}

// ------------------------------------------------------------------ números que rolam

/**
 * Texto em que cada algarismo rola até o novo valor. As posições contam da direita,
 * então os centavos ficam parados no lugar quando o número ganha ou perde casas.
 */
export function Roll({ text, className }: { text: string; className?: string }) {
  const chars = [...text];
  const n = chars.length;
  return (
    <span className={`sp-roll${className ? ` ${className}` : ""}`}>
      <span className="sp-sr">{text}</span>
      {chars.map((ch, i) => {
        const pos = n - 1 - i;
        return /\d/.test(ch) ? (
          <span key={`d${pos}`} className="sp-digit" aria-hidden="true" style={{ "--d": Number(ch), "--k": pos } as CSSProperties}>
            <span>{"0\n1\n2\n3\n4\n5\n6\n7\n8\n9"}</span>
          </span>
        ) : (
          <span key={`s${pos}`} aria-hidden="true">
            {ch}
          </span>
        );
      })}
    </span>
  );
}

/** Valor em reais com os algarismos rolando: "R$" discreto e o número em destaque. */
export function MoneyRoll({ cents, className }: { cents: number; className?: string }) {
  return (
    <span className={`sp-money${className ? ` ${className}` : ""}`}>
      <span className="cur">R$</span>
      <Roll text={money(cents)} />
    </span>
  );
}

// ------------------------------------------------------------------ avatar

export interface StackPerson {
  id: string;
  name: string;
  color: string;
  photo?: string | null;
}

/** Bolinha da pessoa: a foto quando houver, senão a inicial sobre a cor dela. */
export function SplitAvatar({ name, color, photo, size }: { name: string; color: string; photo?: string | null; size?: "sm" | "xs" }) {
  const cls = `sp-av${size ? ` ${size}` : ""}${photo ? " photo" : ""}`;
  if (photo) return <span className={cls} style={{ backgroundImage: `url("${photo}")` }} title={name} role="img" aria-label={name} />;
  return (
    <span className={cls} style={{ "--c": color } as CSSProperties} title={name}>
      {initial(name)}
    </span>
  );
}

/** Pilha pequena de avatares, para listas e tabelas. */
export function MiniStack({ people, max = 3 }: { people: StackPerson[]; max?: number }) {
  const shown = people.slice(0, max);
  const more = people.length - shown.length;
  return (
    <span className="sp-mini" aria-hidden="true">
      {shown.map((p) => (
        <SplitAvatar key={p.id} name={p.name} color={p.color} photo={p.photo} size="xs" />
      ))}
      {more > 0 && <span className="sp-av xs more">+{more}</span>}
    </span>
  );
}

// ------------------------------------------------------------------ pilha de avatares + painel de vidro

export interface SplitStackHandle {
  /** O avatar `from` (na lista do painel) voa até o lugar de `id` na pilha, assim que ele aparecer nela. */
  fly: (id: string, from: Element | null) => void;
}

/**
 * A pilha de avatares numa cápsula com o botão + na ponta.
 * O + gira até virar × e o painel de vidro cresce a partir dele.
 */
export const SplitStack = forwardRef<
  SplitStackHandle,
  {
    people: StackPerson[];
    open: boolean;
    onOpen: (v: boolean) => void;
    /** rótulo do botão + fechado */
    addLabel: string;
    /** título do painel de vidro */
    popTitle: string;
    children: ReactNode;
  }
>(function SplitStack({ people, open, onOpen, addLabel, popTitle, children }, ref) {
  const anchor = useRef<HTMLDivElement>(null);
  const plus = useRef<HTMLButtonElement>(null);
  const pending = useRef<{ id: string; ghost: HTMLElement; from: DOMRect; timer: number } | null>(null);
  /** voo em andamento: termina na hora se outro começar ou se a pilha sair da tela */
  const flight = useRef<(() => void) | null>(null);
  const stack = usePresence(people, (p) => p.id, 380);
  const pop = usePresence(open ? ["pop"] : [], (k) => k, 260);
  const [origin, setOrigin] = useState<CSSProperties>({});

  // o painel nasce do centro do botão +
  useIsoLayoutEffect(() => {
    if (!open || !anchor.current || !plus.current) return;
    const a = anchor.current.getBoundingClientRect();
    const b = plus.current.getBoundingClientRect();
    setOrigin({ "--ox": `${b.left + b.width / 2 - a.left}px`, "--oy": `${b.top + b.height / 2 - a.bottom - 8}px` } as CSSProperties);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent | TouchEvent) => {
      if (anchor.current && !anchor.current.contains(e.target as Node)) onOpen(false);
    };
    // Esc fecha só o painel, não o formulário em volta
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      onOpen(false);
      plus.current?.focus();
    };
    document.addEventListener("mousedown", down);
    document.addEventListener("touchstart", down);
    window.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("touchstart", down);
      window.removeEventListener("keydown", key, true);
    };
  }, [open, onOpen]);

  useImperativeHandle(ref, () => ({
    fly(personId, from) {
      if (!from || reducedMotion()) return;
      const rect = from.getBoundingClientRect();
      const ghost = from.cloneNode(true) as HTMLElement;
      ghost.classList.add("sp-ghost");
      Object.assign(ghost.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
      document.body.appendChild(ghost);
      if (pending.current) {
        window.clearTimeout(pending.current.timer);
        pending.current.ghost.remove();
      }
      flight.current?.();
      // se a pessoa não chegar à pilha, o avatar some sozinho
      const timer = window.setTimeout(() => {
        ghost.remove();
        if (pending.current?.ghost === ghost) pending.current = null;
      }, 1200);
      pending.current = { id: personId, ghost, from: rect, timer };
    },
  }));

  // A pessoa esperada entrou na pilha: o avatar voa em arco até o lugar dela. O destino é medido
  // de novo a cada quadro, porque durante o voo a gaveta cresce (entram a linha da pessoa e a regra)
  // e a pilha muda de lugar na tela; o avatar acompanha e pousa exatamente onde ela está.
  useIsoLayoutEffect(() => {
    const p = pending.current;
    if (!p || !anchor.current) return;
    const slot = anchor.current.querySelector<HTMLElement>(`[data-slot="${CSS.escape(p.id)}"]`);
    if (!slot || !plus.current) return;
    pending.current = null;
    window.clearTimeout(p.timer);
    slot.dataset.landing = "1";
    const fx = p.from.left + p.from.width / 2;
    const fy = p.from.top + p.from.height / 2;
    const start = performance.now();
    let raf = 0;
    const done = () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(guard);
      delete slot.dataset.landing;
      p.ghost.remove();
      if (flight.current === done) flight.current = null;
    };
    const step = (now: number) => {
      if (!slot.isConnected || !plus.current) return done();
      const t = Math.min(1, (now - start) / FLIGHT_MS);
      const e = 1 - Math.pow(1 - t, 3);
      // o lugar ainda está abrindo: o destino é o tamanho final dele (o do botão +), a partir da borda esquerda
      const av = plus.current.getBoundingClientRect().width;
      const r = slot.getBoundingClientRect();
      const dx = r.left + av / 2 - fx;
      const dy = r.top + r.height / 2 - fy;
      const arc = Math.sin(Math.PI * e);
      const scale = 1 + (av / p.from.width - 1) * e + 0.18 * arc;
      p.ghost.style.transform = `translate(${dx * e}px, ${dy * e - 16 * arc}px) scale(${scale})`;
      if (t < 1) raf = window.requestAnimationFrame(step);
      else done();
    };
    // aba em segundo plano não anima: o avatar não pode ficar parado no meio do caminho
    const guard = window.setTimeout(done, FLIGHT_MS + 400);
    flight.current = done;
    raf = window.requestAnimationFrame(step);
  });

  useEffect(
    () => () => {
      if (pending.current) {
        window.clearTimeout(pending.current.timer);
        pending.current.ghost.remove();
      }
      flight.current?.();
    },
    [],
  );

  return (
    <div className="sp-anchor" ref={anchor}>
      <div className="sp-pill">
        {stack.map((e) => (
          <span key={e.key} className={`sp-slot ${e.phase}`} data-slot={e.key}>
            <SplitAvatar name={e.item.name} color={e.item.color} photo={e.item.photo} />
          </span>
        ))}
        <button
          ref={plus}
          type="button"
          className={`sp-plus${open ? " open" : ""}`}
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-label={open ? "Fechar" : addLabel}
          onClick={() => onOpen(!open)}
        >
          <Icon name="plus" strokeWidth={2.2} />
        </button>
      </div>
      {pop.map((e) => (
        <div key={e.key} className={`sp-pop ${e.phase}`} role="dialog" aria-label={popTitle} style={origin}>
          <div className="sp-pop-body">
            <div className="sp-pop-title">{popTitle}</div>
            {children}
          </div>
        </div>
      ))}
    </div>
  );
});

// ------------------------------------------------------------------ seletor com fundo deslizante

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  disabled,
  label,
}: {
  value: T;
  options: { k: T; label: string }[];
  onChange: (k: T) => void;
  disabled?: boolean;
  label: string;
}) {
  const i = Math.max(0, options.findIndex((o) => o.k === value));
  return (
    <div className={`sp-seg${disabled ? " off" : ""}`} role="radiogroup" aria-label={label} style={{ "--n": options.length, "--i": i } as CSSProperties}>
      <span className="sp-seg-thumb" aria-hidden="true" />
      {options.map((o) => (
        <button key={String(o.k)} type="button" role="radio" aria-checked={o.k === value} disabled={disabled} className={o.k === value ? "on" : ""} onClick={() => o.k !== value && onChange(o.k)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ linhas que entram e saem

/** Lista em que cada linha abre e fecha com altura, desfoque e transparência. */
export function SplitRows<T>({ items, keyOf, children }: { items: T[]; keyOf: (t: T) => string; children: (item: T) => ReactNode }) {
  const rows = usePresence(items, keyOf, 400);
  return (
    <div className="sp-rows">
      {rows.map((e) => (
        <div key={e.key} className={`sp-rw ${e.phase}`} aria-hidden={e.phase === "leave" || undefined}>
          <div>{children(e.item)}</div>
        </div>
      ))}
    </div>
  );
}
