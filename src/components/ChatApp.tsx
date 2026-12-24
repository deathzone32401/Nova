"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, Code2, KeyRound, Lightbulb, Loader2, Menu, PenLine, Plus, Telescope } from "lucide-react";
import { Composer } from "@/components/Composer";
import { LogoMark } from "@/components/Logo";
import { MessageItem } from "@/components/MessageItem";
import { ModelSelector } from "@/components/ModelSelector";
import { Sidebar } from "@/components/Sidebar";
import { api, errorMessage } from "@/lib/client";
import { FALLBACK_MODELS, type ModelInfo } from "@/lib/models";
import type { ConversationDTO, MessageDTO, SettingsDTO, UserDTO } from "@/lib/types";

const SUGGESTIONS = [
  { icon: Code2, title: "Ayúdame a programar", hint: "Escribe, depura o revisa código", prefix: "Ayúdame a programar: " },
  { icon: Lightbulb, title: "Explícame algo", hint: "Conceptos explicados con claridad", prefix: "Explícame " },
  { icon: PenLine, title: "Escribe un texto", hint: "Correos, artículos, guiones…", prefix: "Escribe un texto sobre " },
  { icon: Telescope, title: "Analiza una idea", hint: "Ventajas, riesgos y alternativas", prefix: "Analiza esta idea: " },
];

type StreamEvent =
  | { type: "meta"; conversationId: string; userMessageId: string; model: string }
  | { type: "delta"; text: string }
  | { type: "done"; messageId: string | null }
  | { type: "error"; message: string; code: string; messageId: string | null }
  | { type: "title"; title: string };

export function ChatApp({ user, initialConversationId }: { user: UserDTO; initialConversationId: string | null }) {
  const [conversations, setConversations] = useState<ConversationDTO[]>([]);
  const [convLoading, setConvLoading] = useState(true);
  const [activeId, setActiveIdState] = useState<string | null>(initialConversationId);
  const [messages, setMessages] = useState<MessageDTO[]>([]);
  const [loadingConv, setLoadingConv] = useState(!!initialConversationId);
  const [streaming, setStreaming] = useState(false);
  const [input, setInput] = useState("");
  const [settings, setSettings] = useState<SettingsDTO | null>(null);
  const [models, setModels] = useState<ModelInfo[]>(FALLBACK_MODELS);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [atBottom, setAtBottom] = useState(true);

  const activeRef = useRef<string | null>(initialConversationId);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef(true);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const listSeq = useRef(0);
  const pendingRef = useRef("");
  const rafRef = useRef<number | null>(null);
  const searchRef = useRef("");

  const setActive = useCallback((id: string | null) => {
    activeRef.current = id;
    setActiveIdState(id);
    window.history.replaceState(null, "", id ? `/?c=${id}` : "/");
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((t) => (t === msg ? null : t)), 4000);
  }, []);

  const loadConversations = useCallback(async (q?: string) => {
    const seq = ++listSeq.current;
    try {
      const data = await api<{ conversations: ConversationDTO[] }>(`/api/conversations${q ? `?q=${encodeURIComponent(q)}` : ""}`);
      if (seq === listSeq.current) setConversations(data.conversations);
    } catch {
      /* el error de sesión redirige automáticamente */
    } finally {
      if (seq === listSeq.current) setConvLoading(false);
    }
  }, []);

  // Carga inicial: ajustes, modelos, conversaciones y (si procede) la conversación abierta.
  useEffect(() => {
    api<{ settings: SettingsDTO }>("/api/settings").then((d) => setSettings(d.settings)).catch(() => {});
    api<{ models: ModelInfo[] }>("/api/models").then((d) => d.models.length && setModels(d.models)).catch(() => {});
    if (initialConversationId) {
      api<{ messages: MessageDTO[] }>(`/api/conversations/${initialConversationId}`)
        .then((d) => setMessages(d.messages))
        .catch(() => {
          setActive(null);
        })
        .finally(() => setLoadingConv(false));
    }
  }, [initialConversationId, loadConversations, setActive]);

  // Búsqueda con retardo.
  useEffect(() => {
    searchRef.current = search;
    const t = setTimeout(() => loadConversations(search.trim() || undefined), search ? 250 : 0);
    return () => clearTimeout(t);
  }, [search, loadConversations]);

  // Desplazamiento automático durante la generación.
  useEffect(() => {
    const el = scrollRef.current;
    if (el && stickRef.current) el.scrollTop = el.scrollHeight;
  }, [messages, loadingConv]);

  function onScroll() {
    const el = scrollRef.current;
    if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    stickRef.current = near;
    setAtBottom(near);
  }

  function scrollToBottom() {
    const el = scrollRef.current;
    if (!el) return;
    stickRef.current = true;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }

  const stop = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const flushPending = useCallback(() => {
    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const text = pendingRef.current;
    if (!text) return;
    pendingRef.current = "";
    setMessages((prev) => {
      const i = prev.length - 1;
      if (i < 0 || prev[i].role !== "assistant") return prev;
      const copy = prev.slice();
      copy[i] = { ...copy[i], content: copy[i].content + text };
      return copy;
    });
  }, []);

  const silentReload = useCallback(async (id: string) => {
    try {
      const d = await api<{ messages: MessageDTO[] }>(`/api/conversations/${id}`);
      if (activeRef.current === id && !abortRef.current) setMessages(d.messages);
    } catch {
      /* ignorar */
    }
  }, []);

  async function run(opts: { text?: string; regenerate?: boolean; editId?: string }) {
    if (streaming) return;
    const model = settings?.model ?? "llama-3.3-70b-versatile";
    let base = messages;
    const tmpUser: MessageDTO | null = opts.regenerate ? null : { id: "tmp-u", role: "user", content: opts.text ?? "" };
    if (opts.regenerate) {
      let lastUser = -1;
      base.forEach((m, i) => m.role === "user" && (lastUser = i));
      base = base.slice(0, lastUser + 1);
    } else if (opts.editId) {
      const idx = base.findIndex((m) => m.id === opts.editId);
      base = base.slice(0, Math.max(idx, 0));
    }
    const placeholder: MessageDTO = { id: "tmp-a", role: "assistant", content: "", model };
    setMessages([...base, ...(tmpUser ? [tmpUser] : []), placeholder]);
    stickRef.current = true;
    setStreaming(true);

    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const convId = activeRef.current;
    let streamConvId = convId;
    let sawTerminal = false;

    const patchLast = (fn: (m: MessageDTO) => MessageDTO) =>
      setMessages((prev) => {
        const i = prev.length - 1;
        if (i < 0 || prev[i].role !== "assistant") return prev;
        const copy = prev.slice();
        copy[i] = fn(copy[i]);
        return copy;
      });

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: ctrl.signal,
        body: JSON.stringify({
          conversationId: convId,
          message: opts.text,
          regenerate: opts.regenerate || undefined,
          editMessageId: opts.editId,
        }),
      });
      if (!res.ok || !res.body) {
        let info: { error?: string; code?: string } = {};
        try {
          info = await res.json();
        } catch {
          /* sin JSON */
        }
        if (res.status === 401) {
          window.location.href = "/login";
          return;
        }
        patchLast((m) => ({ ...m, error: { message: info.error ?? "No se pudo obtener respuesta.", code: info.code } }));
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      const handle = (ev: StreamEvent) => {
        switch (ev.type) {
          case "meta":
            streamConvId = ev.conversationId;
            if (activeRef.current !== ev.conversationId) setActive(ev.conversationId);
            setMessages((prev) => prev.map((m) => (m.id === "tmp-u" ? { ...m, id: ev.userMessageId } : m)));
            loadConversations(searchRef.current.trim() || undefined);
            break;
          case "delta":
            pendingRef.current += ev.text;
            if (rafRef.current == null) {
              rafRef.current = requestAnimationFrame(() => {
                rafRef.current = null;
                flushPending();
              });
            }
            break;
          case "done":
            sawTerminal = true;
            flushPending();
            patchLast((m) =>
              m.content
                ? { ...m, id: ev.messageId ?? m.id }
                : { ...m, error: { message: "El modelo no devolvió ninguna respuesta. Prueba a regenerar o cambia de modelo.", code: "EMPTY" } },
            );
            if (abortRef.current === ctrl) setStreaming(false);
            loadConversations(searchRef.current.trim() || undefined);
            break;
          case "error":
            sawTerminal = true;
            flushPending();
            patchLast((m) => ({ ...m, id: ev.messageId ?? m.id, error: { message: ev.message, code: ev.code } }));
            if (abortRef.current === ctrl) setStreaming(false);
            break;
          case "title":
            setConversations((prev) => prev.map((c) => (c.id === streamConvId ? { ...c, title: ev.title } : c)));
            break;
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, nl).trim();
          buffer = buffer.slice(nl + 1);
          if (!line) continue;
          try {
            handle(JSON.parse(line) as StreamEvent);
          } catch {
            /* línea corrupta */
          }
        }
      }
      if (!sawTerminal) {
        flushPending();
        patchLast((m) => ({ ...m, error: { message: "La conexión se interrumpió antes de terminar la respuesta.", code: "STREAM_BROKEN" } }));
      }
    } catch (e) {
      flushPending();
      if (e instanceof DOMException && e.name === "AbortError") {
        // Parada manual: el servidor conserva la respuesta parcial.
        if (streamConvId) setTimeout(() => silentReload(streamConvId!), 700);
      } else {
        patchLast((m) => ({ ...m, error: { message: "No se pudo conectar con el servidor. Revisa tu conexión.", code: "NETWORK" } }));
      }
    } finally {
      flushPending();
      if (abortRef.current === ctrl) {
        abortRef.current = null;
        setStreaming(false);
      }
      loadConversations(searchRef.current.trim() || undefined);
    }
  }

  function send() {
    const text = input.trim();
    if (!text || streaming) return;
    setInput("");
    run({ text });
  }

  async function openConversation(id: string) {
    stop();
    setSidebarOpen(false);
    if (id === activeRef.current && messages.length > 0) return;
    setActive(id);
    setLoadingConv(true);
    setMessages([]);
    stickRef.current = true;
    try {
      const d = await api<{ messages: MessageDTO[] }>(`/api/conversations/${id}`);
      if (activeRef.current === id) setMessages(d.messages);
    } catch (e) {
      showToast(errorMessage(e));
      if (activeRef.current === id) setActive(null);
      loadConversations(searchRef.current.trim() || undefined);
    } finally {
      if (activeRef.current === id || activeRef.current === null) setLoadingConv(false);
    }
  }

  function newChat() {
    stop();
    setActive(null);
    setMessages([]);
    setInput("");
    setLoadingConv(false);
    setSidebarOpen(false);
    setTimeout(() => inputRef.current?.focus(), 50);
  }

  async function renameConversation(id: string, title: string) {
    const prev = conversations;
    setConversations((cs) => cs.map((c) => (c.id === id ? { ...c, title } : c)));
    try {
      await api(`/api/conversations/${id}`, { method: "PATCH", body: { title } });
    } catch (e) {
      setConversations(prev);
      showToast(errorMessage(e));
    }
  }

  async function pinConversation(id: string, pinned: boolean) {
    try {
      await api(`/api/conversations/${id}`, { method: "PATCH", body: { pinned } });
      loadConversations(searchRef.current.trim() || undefined);
    } catch (e) {
      showToast(errorMessage(e));
    }
  }

  async function deleteConversation(id: string) {
    try {
      await api(`/api/conversations/${id}`, { method: "DELETE" });
      setConversations((cs) => cs.filter((c) => c.id !== id));
      if (activeRef.current === id) newChat();
    } catch (e) {
      showToast(errorMessage(e));
    }
  }

  async function changeModel(model: string) {
    const prev = settings;
    setSettings((s) => (s ? { ...s, model } : s));
    try {
      const d = await api<{ settings: SettingsDTO }>("/api/settings", { method: "PATCH", body: { model } });
      setSettings(d.settings);
    } catch (e) {
      setSettings(prev);
      showToast(errorMessage(e));
    }
  }

  async function toggleTheme() {
    const next = settings?.theme === "light" ? "dark" : "light";
    document.documentElement.classList.toggle("light", next === "light");
    document.documentElement.classList.toggle("dark", next === "dark");
    setSettings((s) => (s ? { ...s, theme: next } : s));
    try {
      await api("/api/settings", { method: "PATCH", body: { theme: next } });
    } catch (e) {
      showToast(errorMessage(e));
    }
  }

  async function logout() {
    try {
      await api("/api/auth/logout", { method: "POST" });
    } finally {
      window.location.href = "/login";
    }
  }

  const lastAssistantIdx = messages.reduce((acc, m, i) => (m.role === "assistant" ? i : acc), -1);
  const empty = messages.length === 0 && !loadingConv;

  return (
    <div className="nova-bg flex h-dvh w-full overflow-hidden">
      {sidebarOpen && (
        <div className="fixed inset-0 z-30 animate-fade-in bg-black/60 backdrop-blur-sm md:hidden" onClick={() => setSidebarOpen(false)} aria-hidden />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-[19rem] max-w-[86vw] border-r border-line transition-transform duration-300 ease-out md:static md:z-auto md:w-72 md:max-w-none md:translate-x-0 md:shrink-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <Sidebar
          user={user}
          conversations={conversations}
          activeId={activeId}
          search={search}
          onSearch={setSearch}
          onNew={newChat}
          onSelect={openConversation}
          onRename={renameConversation}
          onPin={pinConversation}
          onDelete={deleteConversation}
          onClose={() => setSidebarOpen(false)}
          theme={settings?.theme ?? "dark"}
          onToggleTheme={toggleTheme}
          onLogout={logout}
          loading={convLoading}
        />
      </aside>

      <main className="relative flex min-w-0 flex-1 flex-col">
        <header className="flex shrink-0 items-center gap-1 border-b border-line/60 px-2 py-2 sm:px-3">
          <button type="button" onClick={() => setSidebarOpen(true)} aria-label="Abrir barra lateral" className="rounded-xl p-2.5 text-muted hover:bg-surface2 hover:text-fg md:hidden">
            <Menu size={20} />
          </button>
          <ModelSelector models={models} selected={settings?.model ?? "llama-3.3-70b-versatile"} onSelect={changeModel} disabled={!settings || streaming} />
          <div className="ml-auto flex items-center gap-1">
            {settings && !settings.memoryEnabled && (
              <span className="hidden rounded-full border border-line px-2.5 py-1 text-xs text-muted sm:inline" title="La memoria está desactivada en Ajustes">
                Sin memoria
              </span>
            )}
            <button type="button" onClick={newChat} aria-label="Nuevo chat" title="Nuevo chat" className="rounded-xl p-2.5 text-muted hover:bg-surface2 hover:text-fg md:hidden">
              <Plus size={20} />
            </button>
          </div>
        </header>

        {settings && !settings.hasKey && (
          <Link
            href="/settings#api-key"
            className="mx-3 mt-3 flex animate-fade-up items-center gap-3 rounded-xl border border-accent/40 bg-accent/10 px-4 py-3 text-sm transition hover:bg-accent/15 sm:mx-auto sm:w-full sm:max-w-3xl"
          >
            <KeyRound size={18} className="shrink-0 text-accent" />
            <span className="min-w-0">
              <strong className="font-semibold">Configura tu API KEY de Groq</strong> para empezar a chatear con NOVA. Pulsa aquí para añadirla.
            </span>
          </Link>
        )}

        <div ref={scrollRef} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
          {loadingConv && (
            <div className="flex h-full items-center justify-center text-muted">
              <Loader2 className="animate-spin" size={22} />
            </div>
          )}
          {empty && (
            <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col items-center justify-center px-4 py-10 text-center">
              <div className="animate-fade-up">
                <LogoMark size={56} glow />
              </div>
              <h1 className="mt-6 animate-fade-up text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
                ¿En qué puedo <span className="nova-gradient-text">ayudarte</span> hoy?
              </h1>
              <p className="mt-3 animate-fade-up text-muted">Hola, {user.name.split(" ")[0]}. Elige una sugerencia o escribe lo que necesites.</p>
              <div className="mt-8 grid w-full animate-fade-up grid-cols-1 gap-3 sm:grid-cols-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s.title}
                    type="button"
                    onClick={() => {
                      setInput(s.prefix);
                      setTimeout(() => {
                        const ta = inputRef.current;
                        ta?.focus();
                        ta?.setSelectionRange(s.prefix.length, s.prefix.length);
                      }, 30);
                    }}
                    className="group flex items-center gap-3.5 rounded-2xl border border-line bg-surface/70 p-4 text-left transition hover:-translate-y-0.5 hover:border-accent/50 hover:bg-surface"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent transition group-hover:bg-accent/25">
                      <s.icon size={19} />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-medium">{s.title}</span>
                      <span className="block truncate text-sm text-muted">{s.hint}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {!empty && !loadingConv && (
            <div className="mx-auto w-full max-w-3xl space-y-7 px-3 py-6 sm:px-4">
              {messages.map((m, i) => (
                <MessageItem
                  key={m.id}
                  message={m}
                  isLast={i === lastAssistantIdx && i === messages.length - 1}
                  generating={streaming && i === messages.length - 1 && m.role === "assistant"}
                  busy={streaming}
                  onRegenerate={() => run({ regenerate: true })}
                  onEdit={(id, text) => run({ text, editId: id })}
                />
              ))}
            </div>
          )}
        </div>

        {!atBottom && !empty && (
          <button
            type="button"
            onClick={scrollToBottom}
            aria-label="Ir al final"
            className="absolute bottom-32 left-1/2 z-10 flex h-9 w-9 -translate-x-1/2 animate-pop items-center justify-center rounded-full border border-line bg-surface text-muted shadow-lg hover:text-fg"
          >
            <ArrowDown size={16} />
          </button>
        )}

        <Composer value={input} onChange={setInput} onSend={send} onStop={stop} streaming={streaming} inputRef={inputRef} />

        {toast && (
          <div role="status" className="fixed bottom-24 left-1/2 z-50 max-w-[90vw] -translate-x-1/2 animate-pop rounded-xl border border-line bg-surface px-4 py-2.5 text-sm shadow-xl">
            {toast}
          </div>
        )}
      </main>
    </div>
  );
}
