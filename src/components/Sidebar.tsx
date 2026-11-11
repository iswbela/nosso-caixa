"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/client";
import { Icon } from "./Icons";
import { Avatar } from "./ui";
import { useApp } from "./AppProvider";
import { SettingsModal } from "./MobileAdd";

const MENU = [
  { href: "/", label: "Visão geral", icon: "grid" },
  { href: "/fluxo", label: "Fluxo de caixa", icon: "flow" },
  { href: "/cartoes", label: "Cartões", icon: "card" },
  { href: "/planejamento", label: "Planejamento", icon: "target" },
  { href: "/importar", label: "Importar fatura", icon: "upload" },
  { href: "/pessoas", label: "Pessoas", icon: "users" },
  { href: "/casa", label: "Nossa casa", icon: "building" },
  { href: "/reserva", label: "Nossa reserva", icon: "safe" },
];
const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? "";

const SETTINGS = [
  { href: "/renda", label: "Nossa renda", icon: "wallet" },
  { href: "/contas", label: "Contas da casa", icon: "home" },
];

export function Sidebar({
  user,
  group,
  groups,
}: {
  user: { id: string; name: string; email: string };
  group: { id: string; name: string };
  groups: { id: string; name: string; members: number }[];
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const { people, viewerId, toast, menuOpen: more, setMenuOpen: setMore } = useApp();
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
  }, []);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);

  function applyTheme(t: "light" | "dark") {
    setTheme(t);
    document.documentElement.dataset.theme = t;
    document.cookie = `nc_theme=${t}; path=/; max-age=31536000; samesite=lax`;
  }

  const q = params.get("m") ? `?m=${params.get("m")}` : "";
  const me = people.find((p) => p.userId === viewerId);
  const others = people.filter((p) => p.userId !== viewerId);
  const subtitle = people.length === 1 ? "Finanças pessoais" : people.length === 2 ? "Finanças em casal" : "Finanças em grupo";

  async function switchGroup(id: string) {
    setOpen(false);
    await api("POST", "/api/groups/switch", { groupId: id });
    router.refresh();
  }
  async function newGroup() {
    const name = prompt("Nome do novo grupo (ex.: Casa da praia, República)");
    if (!name?.trim()) return;
    try {
      await api("POST", "/api/groups", { name: name.trim() });
      setOpen(false);
      router.push("/");
      router.refresh();
    } catch (e) {
      toast((e as Error).message);
    }
  }
  async function logout() {
    await api("POST", "/api/auth/logout");
    router.push("/login");
    router.refresh();
  }

  const link = (i: { href: string; label: string; icon: string }) => {
    const active = i.href === "/" ? pathname === "/" : pathname.startsWith(i.href);
    return (
      <Link key={i.href} href={i.href + q} className={active ? "active" : ""}>
        <Icon name={i.icon} />
        {i.label}
      </Link>
    );
  };

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  // Celular: quatro abas fixas embaixo; o menu completo abre pelo botão do topo.
  const SHORT: Record<string, { label: string; icon?: string }> = {
    "/": { label: "Início", icon: "home" },
    "/fluxo": { label: "Fluxo" },
    "/casa": { label: "Casa" },
  };
  const TAB_HREFS = ["/", "/fluxo", "/cartoes", "/casa"];
  const TABS = MENU.filter((i) => TAB_HREFS.includes(i.href)).map((i) => ({ ...i, ...SHORT[i.href] }));
  const ALL = [...MENU, ...SETTINGS];

  return (
    <>
    <aside className="panel sidebar">
      <div className="brand">
        <div className="avatars">
          {people.slice(0, 3).map((p) => (
            <Avatar key={p.userId} name={p.name} color={p.color} />
          ))}
        </div>
        <div style={{ minWidth: 0 }}>
          <div className="brand-name" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {group.name}
          </div>
          <div className="brand-sub">{subtitle}</div>
        </div>
      </div>

      <div className="nav-label">Menu</div>
      <nav className="nav">{MENU.map(link)}</nav>
      <div className="nav-label">Ajustes</div>
      <nav className="nav">{SETTINGS.map(link)}</nav>

      <div className="sidebar-bottom">
        <div className="theme-row">
          <span>
            <Icon name="sun" />
            Tema
          </span>
          <div className="theme-toggle">
            <button className={theme === "light" ? "on" : ""} onClick={() => applyTheme("light")} aria-label="Tema claro">
              <Icon name="sun" />
            </button>
            <button className={theme === "dark" ? "on" : ""} onClick={() => applyTheme("dark")} aria-label="Tema escuro">
              <Icon name="moon" />
            </button>
          </div>
        </div>

        <div className="user-card" ref={ref}>
          <button className="user-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
            <Avatar name={user.name} color={me?.color ?? "#2563eb"} size="lg" />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="user-name">{user.name}</div>
              {others.length === 0 ? (
                <div className="user-status alone">Não compartilhado</div>
              ) : (
                <div className="user-status shared">
                  Com {others.length === 1 ? others[0].name.split(" ")[0] : `${others.length} pessoas`}
                </div>
              )}
            </div>
            <Icon name="up" width={14} height={14} style={{ color: "var(--muted)" }} />
          </button>
          {open && (
            <div className="menu up">
              <div className="menu-label">Grupos</div>
              {groups.map((g) => (
                <button key={g.id} onClick={() => g.id !== group.id && switchGroup(g.id)}>
                  <Icon name="users" width={14} height={14} />
                  <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>{g.name}</span>
                  {g.id === group.id && <Icon name="check" className="check" width={14} height={14} />}
                </button>
              ))}
              <button onClick={newGroup}>
                <Icon name="plus" width={14} height={14} /> Novo grupo
              </button>
              <div className="sep" />
              <Link href="/casa#convidar" onClick={() => setOpen(false)}>
                <Icon name="link" width={14} height={14} /> Convidar pessoa
              </Link>
              <div className="sep" />
              <div className="menu-label" style={{ textTransform: "none", letterSpacing: 0 }}>
                {user.email}
              </div>
              <button onClick={logout}>
                <Icon name="logout" width={14} height={14} /> Sair
              </button>
            </div>
          )}
        </div>
        <div className="version">Nosso Caixa v{APP_VERSION}</div>
      </div>
    </aside>

    {/* Celular: barra de abas + gaveta "Mais" */}
    <nav className="tabbar" aria-label="Navegação">
      {TABS.map((t) => (
        <Link key={t.href} href={t.href + q} className={isActive(t.href) ? "active" : ""} aria-current={isActive(t.href) ? "page" : undefined}>
          <Icon name={t.icon} />
          {t.label}
        </Link>
      ))}
    </nav>
    {more && (
      <div className="sheet-bg" onClick={(e) => e.target === e.currentTarget && setMore(false)}>
        <div className="sheet" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="sheet-grip" />
          <div className="brand">
            <Avatar name={user.name} color={me?.color ?? "#2563eb"} size="lg" />
            <div style={{ minWidth: 0 }}>
              <div className="brand-name">{user.name}</div>
              <div className="brand-sub">
                {group.name} · {subtitle}
              </div>
            </div>
          </div>
          <nav className="nav" onClick={() => setMore(false)}>
            {ALL.map((i) => (
              <Link key={i.href} href={i.href + q} className={isActive(i.href) ? "active" : ""}>
                <Icon name={i.icon} />
                {i.label}
              </Link>
            ))}
            <Link href="/casa#convidar">
              <Icon name="link" /> Convidar pessoa
            </Link>
          </nav>
          <div className="sep" />
          <div className="theme-row">
            <span>
              <Icon name="sun" />
              Tema
            </span>
            <div className="theme-toggle">
              <button className={theme === "light" ? "on" : ""} onClick={() => applyTheme("light")} aria-label="Tema claro">
                <Icon name="sun" />
              </button>
              <button className={theme === "dark" ? "on" : ""} onClick={() => applyTheme("dark")} aria-label="Tema escuro">
                <Icon name="moon" />
              </button>
            </div>
          </div>
          <div className="sep" />
          <div className="nav-label">Grupos</div>
          <nav className="nav">
            {groups.map((g) => (
              <button key={g.id} onClick={() => { setMore(false); if (g.id !== group.id) switchGroup(g.id); }}>
                <Icon name="users" />
                <span style={{ flex: 1 }}>{g.name}</span>
                {g.id === group.id && <Icon name="check" style={{ color: "var(--blue)" }} />}
              </button>
            ))}
            <button onClick={() => { setMore(false); newGroup(); }}>
              <Icon name="plus" /> Novo grupo
            </button>
            <div className="sep" />
            <button onClick={() => { setMore(false); setSettings(true); }}>
              <Icon name="settings" /> Configurações
            </button>
            <button onClick={logout}>
              <Icon name="logout" /> Sair
            </button>
          </nav>
          <div className="version">Nosso Caixa v{APP_VERSION}</div>
        </div>
      </div>
    )}
    {settings && <SettingsModal onClose={() => setSettings(false)} />}
    </>
  );
}
