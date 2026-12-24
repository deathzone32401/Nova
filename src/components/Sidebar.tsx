"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { LogOut, MoreHorizontal, Moon, Pencil, Pin, PinOff, Plus, Search, Settings, Sun, Trash2, X } from "lucide-react";
import { Logo } from "@/components/Logo";
import type { ConversationDTO, UserDTO } from "@/lib/types";

type Props = {
  user: UserDTO;
  conversations: ConversationDTO[];
  activeId: string | null;
  search: string;
  onSearch: (v: string) => void;
  onNew: () => void;
  onSelect: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onPin: (id: string, pinned: boolean) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
  theme: "dark" | "light";
  onToggleTheme: () => void;
  onLogout: () => void;
  loading: boolean;
};

function groupLabel(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(d)) / 86400000);
  if (days <= 0) return "Hoy";
  if (days === 1) return "Ayer";
  if (days <= 7) return "Últimos 7 días";
  if (days <= 30) return "Últimos 30 días";
  return "Anteriores";
}

function ConversationItem({
  c,
  active,
  onSelect,
  onRename,
  onPin,
  onDelete,
}: {
  c: ConversationDTO;
  active: boolean;
  onSelect: () => void;
  onRename: (title: string) => void;
  onPin: () => void;
  onDelete: () => void;
}) {
  const [menu, setMenu] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(c.title);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setMenu(false);
        setConfirm(false);
      }
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menu]);

  function commit() {
    setEditing(false);
    const t = title.trim();
    if (t && t !== c.title) onRename(t);
    else setTitle(c.title);
  }

  if (editing) {
    return (
      <input
        autoFocus
        value={title}
        maxLength={120}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") {
            setEditing(false);
            setTitle(c.title);
          }
        }}
        aria-label="Renombrar conversación"
        className="w-full rounded-lg border border-accent bg-surface2 px-3 py-2 text-sm outline-none"
      />
    );
  }

  return (
    <div ref={ref} className="relative">
      <div
        className={`group flex items-center rounded-lg transition ${active ? "bg-surface2" : "hover:bg-surface2/60"}`}
      >
        <button
          type="button"
          onClick={onSelect}
          className="flex min-w-0 flex-1 items-center gap-2 px-3 py-2 text-left text-sm"
          title={c.title}
        >
          {c.pinned && <Pin size={12} className="shrink-0 text-accent" />}
          <span className={`truncate ${active ? "text-fg" : "text-fg/85"}`}>{c.title}</span>
        </button>
        <button
          type="button"
          aria-label="Opciones de la conversación"
          onClick={() => {
            setMenu((m) => !m);
            setConfirm(false);
          }}
          className={`mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted hover:bg-line hover:text-fg ${
            menu ? "opacity-100" : "opacity-100 md:opacity-0 md:group-hover:opacity-100 md:focus:opacity-100"
          }`}
        >
          <MoreHorizontal size={16} />
        </button>
      </div>
      {menu && (
        <div className="absolute right-1 top-full z-30 mt-1 w-48 animate-pop rounded-xl border border-line bg-surface p-1 shadow-2xl shadow-black/40">
          {confirm ? (
            <div className="p-2">
              <p className="mb-2 text-xs text-muted">¿Eliminar esta conversación?</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMenu(false);
                    onDelete();
                  }}
                  className="flex-1 rounded-lg bg-red-500/90 px-2 py-1.5 text-xs font-medium text-white hover:bg-red-500"
                >
                  Eliminar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirm(false)}
                  className="flex-1 rounded-lg bg-surface2 px-2 py-1.5 text-xs hover:bg-line"
                >
                  Cancelar
                </button>
              </div>
            </div>
          ) : (
            <>
              <MenuItem
                icon={<Pencil size={14} />}
                label="Renombrar"
                onClick={() => {
                  setMenu(false);
                  setEditing(true);
                }}
              />
              <MenuItem
                icon={c.pinned ? <PinOff size={14} /> : <Pin size={14} />}
                label={c.pinned ? "Desfijar" : "Fijar"}
                onClick={() => {
                  setMenu(false);
                  onPin();
                }}
              />
              <MenuItem icon={<Trash2 size={14} />} label="Eliminar" danger onClick={() => setConfirm(true)} />
            </>
          )}
        </div>
      )}
    </div>
  );
}

function MenuItem({ icon, label, onClick, danger }: { icon: React.ReactNode; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition hover:bg-surface2 ${danger ? "text-red-400" : ""}`}
    >
      {icon}
      {label}
    </button>
  );
}

export function Sidebar(p: Props) {
  const [userMenu, setUserMenu] = useState(false);
  const userRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!userMenu) return;
    const close = (e: MouseEvent) => {
      if (userRef.current && !userRef.current.contains(e.target as Node)) setUserMenu(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [userMenu]);

  const pinned = p.conversations.filter((c) => c.pinned);
  const groups: { label: string; items: ConversationDTO[] }[] = [];
  if (pinned.length) groups.push({ label: "Fijados", items: pinned });
  for (const c of p.conversations.filter((c) => !c.pinned)) {
    const label = groupLabel(c.updatedAt);
    const g = groups.find((x) => x.label === label);
    if (g) g.items.push(c);
    else groups.push({ label, items: [c] });
  }

  return (
    <div className="flex h-full flex-col bg-surface">
      <div className="flex items-center justify-between px-4 pb-3 pt-4">
        <Logo />
        <button type="button" onClick={p.onClose} aria-label="Cerrar barra lateral" className="rounded-lg p-2 text-muted hover:bg-surface2 md:hidden">
          <X size={18} />
        </button>
      </div>

      <div className="px-3">
        <button
          type="button"
          onClick={p.onNew}
          className="nova-gradient flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-white shadow-lg shadow-accent/20 transition hover:brightness-110"
        >
          <Plus size={17} /> Nuevo chat
        </button>
        <div className="relative mt-3">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            value={p.search}
            onChange={(e) => p.onSearch(e.target.value)}
            placeholder="Buscar chats…"
            aria-label="Buscar chats"
            className="w-full rounded-xl border border-line bg-surface2 py-2 pl-9 pr-8 text-sm outline-none transition placeholder:text-muted/70 focus:border-accent/60"
          />
          {p.search && (
            <button type="button" aria-label="Limpiar búsqueda" onClick={() => p.onSearch("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-fg">
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      <nav className="mt-3 min-h-0 flex-1 space-y-4 overflow-y-auto px-2 pb-3" aria-label="Historial de conversaciones">
        {p.loading && p.conversations.length === 0 && (
          <div className="space-y-2 px-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-8 animate-pulse rounded-lg bg-surface2" />
            ))}
          </div>
        )}
        {!p.loading && p.conversations.length === 0 && (
          <p className="px-3 py-6 text-center text-sm text-muted">
            {p.search ? "Ningún chat coincide con tu búsqueda." : "Aún no tienes conversaciones. ¡Empieza una!"}
          </p>
        )}
        {groups.map((g) => (
          <div key={g.label}>
            <div className="px-3 pb-1 text-[0.7rem] font-medium uppercase tracking-wider text-muted/80">{g.label}</div>
            <div className="space-y-0.5">
              {g.items.map((c) => (
                <ConversationItem
                  key={c.id}
                  c={c}
                  active={c.id === p.activeId}
                  onSelect={() => p.onSelect(c.id)}
                  onRename={(t) => p.onRename(c.id, t)}
                  onPin={() => p.onPin(c.id, !c.pinned)}
                  onDelete={() => p.onDelete(c.id)}
                />
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div ref={userRef} className="relative border-t border-line p-2">
        {userMenu && (
          <div className="absolute bottom-full left-2 right-2 mb-2 animate-pop rounded-xl border border-line bg-surface p-1 shadow-2xl shadow-black/40">
            <div className="truncate px-3 py-2 text-xs text-muted">{p.user.email}</div>
            <Link href="/settings" className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm hover:bg-surface2">
              <Settings size={15} /> Ajustes
            </Link>
            <button type="button" onClick={p.onToggleTheme} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm hover:bg-surface2">
              {p.theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
              {p.theme === "dark" ? "Tema claro" : "Tema oscuro"}
            </button>
            <button type="button" onClick={p.onLogout} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-red-400 hover:bg-surface2">
              <LogOut size={15} /> Cerrar sesión
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={() => setUserMenu((o) => !o)}
          aria-haspopup="menu"
          aria-expanded={userMenu}
          className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition hover:bg-surface2"
        >
          <span className="nova-gradient flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white">
            {p.user.name.trim().charAt(0).toUpperCase() || "?"}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{p.user.name}</span>
            <span className="block text-xs text-muted">Configuración</span>
          </span>
          <Settings size={16} className="text-muted" />
        </button>
      </div>
    </div>
  );
}
