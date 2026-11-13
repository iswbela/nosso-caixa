"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/client";
import { Icon } from "./Icons";
import { Avatar } from "./ui";
import { useApp } from "./AppProvider";
import { SettingsModal } from "./MobileAdd";
import { FullLoader } from "./Loader";
import { useDelayedLoader } from "./useDelayedLoader";
import { ALL_SCREENS, MENU, SETTINGS } from "@/lib/nav";

const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? "";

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
  const { people, viewerId, toast, menuOpen: more, setMenuOpen: setMore, tabs } = useApp();
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const ref = useRef<HTMLDivElement>(null);

  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem("nc_sidebar") === "collapsed");
    } catch {}
  }, []);
  function toggleCollapsed() {
    setOpen(false);
    setCollapsed((c) => {
      try {
        localStorage.setItem("nc_sidebar", c ? "open" : "collapsed");
      } catch {}
      return !c;
    });
  }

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

  // Troca de grupo: tela de carregamento em tela cheia até o novo grupo terminar de renderizar.
  const [loading, setLoading] = useState<{ title: string; text: string } | null>(null);
  const [posting, setPosting] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const loaderPhase = useDelayedLoader(posting || refreshing);

  async function switchGroup(id: string) {
    setOpen(false);
    setLoading({ title: groups.find((g) => g.id === id)?.name ?? "", text: "Trocando de grupo…" });
    setPosting(true);
    try {
      await api("POST", "/api/groups/switch", { groupId: id });
      startRefresh(() => router.refresh());
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setPosting(false);
    }
  }
  async function newGroup() {
    const name = prompt("Nome do novo grupo (ex.: Casa da praia, República)");
    if (!name?.trim()) return;
    setLoading({ title: name.trim(), text: "Criando grupo…" });
    setPosting(true);
    try {
      await api("POST", "/api/groups", { name: name.trim() });
      setOpen(false);
      startRefresh(() => {
        router.push("/");
        router.refresh();
      });
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setPosting(false);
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
      <Link key={i.href} href={i.href + q} className={active ? "active" : ""} aria-current={active ? "page" : undefined} title={i.label}>
        <Icon name={i.icon} />
        <span className="nav-text">{i.label}</span>
      </Link>
    );
  };

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  // Celular: as abas escolhidas nas configurações ficam embaixo; o menu completo abre pelo botão do topo.
  const TABS = tabs.map((h) => ALL_SCREENS.find((i) => i.href === h)).filter((i) => !!i);

  // A aba tocada acende na hora (o fundo desliza até ela), sem esperar a tela nova chegar do servidor.
  const [tapped, setTapped] = useState<string | null>(null);
  useEffect(() => setTapped(null), [pathname]);
  const routeTab = TABS.findIndex((t) => isActive(t.href));
  const tappedTab = tapped ? TABS.findIndex((t) => t.href === tapped) : -1;
  const activeTab = tappedTab >= 0 ? tappedTab : routeTab;
  // Fora das abas (tela aberta pelo menu), o fundo some onde estava em vez de pular para o início.
  const lastTab = useRef(Math.max(0, activeTab));
  if (activeTab >= 0) lastTab.current = activeTab;
  function tapTab(e: React.MouseEvent, href: string) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    setTapped(href);
  }
  const ALL = ALL_SCREENS;

  return (
    <>
    <aside className={`sidebar${collapsed ? " collapsed" : ""}`}>
      <div className="side-head">
        <Link href={"/" + q} className="side-logo" aria-label="Visão geral" title={group.name}>
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <circle cx="12.5" cy="16" r="6" fill="#fff" />
            <circle cx="19.5" cy="16" r="6" fill="#f43f5e" fillOpacity=".9" />
          </svg>
        </Link>
        <div className="side-group">
          <div className="brand-name">{group.name}</div>
          <div className="brand-sub">{subtitle}</div>
        </div>
        <button className="side-toggle" onClick={toggleCollapsed} aria-label={collapsed ? "Expandir menu" : "Recolher menu"} title={collapsed ? "Expandir menu" : "Recolher menu"}>
          <Icon name="panel" />
        </button>
      </div>

      <div className="side-scroll">
        <div className="nav-label">Menu principal</div>
        <nav className="nav">{MENU.map(link)}</nav>
        <div className="nav-label">Ajustes</div>
        <nav className="nav">{SETTINGS.map(link)}</nav>
      </div>

      <div className="sidebar-bottom">
        <nav className="nav">
          <div className="theme-row" title="Tema" onClick={() => collapsed && applyTheme(theme === "dark" ? "light" : "dark")}>
            <span>
              <Icon name={theme === "dark" ? "moon" : "sun"} />
              <span className="nav-text">Tema</span>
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
        </nav>

        <div className="nav-label">Conta</div>
        <div className="user-card" ref={ref}>
          <button className="user-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open} title={user.name}>
            <span className="user-avatar">
              <Avatar name={user.name} color={me?.color ?? "#2563eb"} size="lg" />
              <i className={others.length === 0 ? "alone" : "shared"} />
            </span>
            <div className="user-text">
              <div className="user-name">{user.name}</div>
              <div className="user-status">
                {others.length === 0
                  ? "Não compartilhado"
                  : `Com ${others.length === 1 ? others[0].name.split(" ")[0] : `${others.length} pessoas`}`}
              </div>
            </div>
            <Icon name="up" className="user-caret" width={14} height={14} />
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
      </div>
    </aside>

    {/* Celular: barra de abas + gaveta "Mais" */}
    <nav className="tabbar" aria-label="Navegação" style={{ gridTemplateColumns: `repeat(${TABS.length}, 1fr)` }}>
      <span
        className={`tab-pill${activeTab < 0 ? " off" : ""}`}
        style={{ "--n": TABS.length, "--i": lastTab.current } as React.CSSProperties}
        aria-hidden="true"
      />
      {TABS.map((t, i) => (
        <Link
          key={t.href}
          href={t.href + q}
          className={i === activeTab ? "active" : ""}
          aria-current={i === routeTab ? "page" : undefined}
          onClick={(e) => tapTab(e, t.href)}
        >
          <Icon name={t.tabIcon ?? t.icon} />
          {t.short}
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
    {loaderPhase !== "hidden" && loading && <FullLoader title={loading.title} text={loading.text} leaving={loaderPhase === "leaving"} />}
    </>
  );
}
