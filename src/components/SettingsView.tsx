"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  Brain,
  Check,
  CheckCircle2,
  Cpu,
  Download,
  Info,
  KeyRound,
  Loader2,
  Moon,
  Palette,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  User,
  XCircle,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { api, errorMessage } from "@/lib/client";
import { FALLBACK_MODELS, type ModelInfo } from "@/lib/models";
import { DEFAULT_PERSONALITY, MAX_PERSONALITY_LENGTH } from "@/lib/personality";
import type { SettingsDTO, UserDTO } from "@/lib/types";

const TABS = [
  { id: "appearance", label: "Apariencia", icon: Palette },
  { id: "api-key", label: "API KEY", icon: KeyRound },
  { id: "model", label: "Modelo", icon: Cpu },
  { id: "personality", label: "Personalidad", icon: Sparkles },
  { id: "memory", label: "Memoria e historial", icon: Brain },
  { id: "privacy", label: "Privacidad", icon: ShieldCheck },
  { id: "account", label: "Perfil", icon: User },
  { id: "about", label: "Acerca de", icon: Info },
] as const;
type TabId = (typeof TABS)[number]["id"];

type Notice = { kind: "ok" | "error"; text: string } | null;

const inputCls =
  "w-full rounded-xl border border-line bg-surface2 px-3.5 py-2.5 text-[0.95rem] text-fg outline-none transition placeholder:text-muted/70 focus:border-accent focus:ring-2 focus:ring-accent/25";
const btnPrimary =
  "nova-gradient inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50";
const btnGhost =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-surface2 px-4 py-2.5 text-sm font-medium transition hover:border-accent/50 disabled:cursor-not-allowed disabled:opacity-50";
const btnDanger =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-sm font-medium text-red-400 transition hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-50";

function Card({ title, desc, children }: { title: string; desc?: string; children: ReactNode }) {
  return (
    <section className="animate-fade-up rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      {desc && <p className="mt-1 text-sm text-muted">{desc}</p>}
      <div className="mt-5 space-y-4">{children}</div>
    </section>
  );
}

function NoticeBox({ notice }: { notice: Notice }) {
  if (!notice) return null;
  const ok = notice.kind === "ok";
  return (
    <div
      role={ok ? "status" : "alert"}
      className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-sm ${
        ok ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400" : "border-red-500/30 bg-red-500/10 text-red-400"
      }`}
    >
      {ok ? <CheckCircle2 size={16} className="mt-0.5 shrink-0" /> : <XCircle size={16} className="mt-0.5 shrink-0" />}
      <span>{notice.text}</span>
    </div>
  );
}

function Toggle({ checked, onChange, label, desc, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; desc?: string; disabled?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <div className="font-medium">{label}</div>
        {desc && <div className="mt-0.5 text-sm text-muted">{desc}</div>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative mt-1 h-6 w-11 shrink-0 rounded-full transition ${checked ? "nova-gradient" : "bg-line"} disabled:opacity-50`}
      >
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? "left-[22px]" : "left-0.5"}`} />
      </button>
    </div>
  );
}

export function SettingsView({ user: initialUser }: { user: UserDTO }) {
  const [tab, setTab] = useState<TabId>("appearance");
  const [user, setUser] = useState(initialUser);
  const [settings, setSettings] = useState<SettingsDTO | null>(null);
  const [models, setModels] = useState<ModelInfo[]>(FALLBACK_MODELS);
  const [modelSource, setModelSource] = useState<"groq" | "fallback">("fallback");
  const [modelsLoading, setModelsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // API key
  const [keyInput, setKeyInput] = useState("");
  const [keyBusy, setKeyBusy] = useState<"save" | "test" | "delete" | null>(null);
  const [keyNotice, setKeyNotice] = useState<Notice>(null);

  // Personalidad
  const [personality, setPersonality] = useState("");
  const [personalityNotice, setPersonalityNotice] = useState<Notice>(null);

  // Memoria / privacidad / perfil
  const [memNotice, setMemNotice] = useState<Notice>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [name, setName] = useState(initialUser.name);
  const [profileNotice, setProfileNotice] = useState<Notice>(null);
  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [pwNotice, setPwNotice] = useState<Notice>(null);
  const [delPw, setDelPw] = useState("");
  const [delNotice, setDelNotice] = useState<Notice>(null);
  const [modelNotice, setModelNotice] = useState<Notice>(null);

  useEffect(() => {
    const hash = window.location.hash.replace("#", "") as TabId;
    if (TABS.some((t) => t.id === hash)) setTab(hash);
  }, []);

  const loadModels = useCallback(async () => {
    setModelsLoading(true);
    try {
      const d = await api<{ models: ModelInfo[]; source: "groq" | "fallback" }>("/api/models");
      setModels(d.models);
      setModelSource(d.source);
    } catch {
      /* se mantiene la lista por defecto */
    } finally {
      setModelsLoading(false);
    }
  }, []);

  useEffect(() => {
    api<{ settings: SettingsDTO }>("/api/settings")
      .then((d) => {
        setSettings(d.settings);
        setPersonality(d.settings.personality || DEFAULT_PERSONALITY);
      })
      .catch((e) => setLoadError(errorMessage(e)));
    loadModels();
  }, [loadModels]);

  function selectTab(id: TabId) {
    setTab(id);
    window.history.replaceState(null, "", `#${id}`);
  }

  async function patch(body: Partial<Pick<SettingsDTO, "theme" | "model" | "personality" | "memoryEnabled">>) {
    const d = await api<{ settings: SettingsDTO }>("/api/settings", { method: "PATCH", body });
    setSettings(d.settings);
    return d.settings;
  }

  async function setTheme(theme: "dark" | "light") {
    document.documentElement.classList.toggle("light", theme === "light");
    document.documentElement.classList.toggle("dark", theme === "dark");
    try {
      await patch({ theme });
    } catch (e) {
      setLoadError(errorMessage(e));
    }
  }

  async function saveKey() {
    setKeyBusy("save");
    setKeyNotice(null);
    try {
      const d = await api<{ settings: SettingsDTO }>("/api/settings/api-key", { method: "PUT", body: { provider: "groq", apiKey: keyInput } });
      setSettings(d.settings);
      setKeyInput("");
      setKeyNotice({ kind: "ok", text: "API KEY guardada de forma segura en el servidor. Pulsa «Probar conexión» para verificarla." });
      loadModels();
    } catch (e) {
      setKeyNotice({ kind: "error", text: errorMessage(e) });
    } finally {
      setKeyBusy(null);
    }
  }

  async function testKey() {
    setKeyBusy("test");
    setKeyNotice(null);
    try {
      const d = await api<{ ok: boolean; message: string; settings: SettingsDTO }>("/api/settings/api-key/test", { method: "POST" });
      setSettings(d.settings);
      setKeyNotice({ kind: d.ok ? "ok" : "error", text: d.message });
      if (d.ok) loadModels();
    } catch (e) {
      setKeyNotice({ kind: "error", text: errorMessage(e) });
    } finally {
      setKeyBusy(null);
    }
  }

  async function deleteKey() {
    setKeyBusy("delete");
    setKeyNotice(null);
    try {
      const d = await api<{ settings: SettingsDTO }>("/api/settings/api-key", { method: "DELETE" });
      setSettings(d.settings);
      setKeyNotice({ kind: "ok", text: "API KEY eliminada del servidor." });
      loadModels();
    } catch (e) {
      setKeyNotice({ kind: "error", text: errorMessage(e) });
    } finally {
      setKeyBusy(null);
    }
  }

  async function savePersonality(value: string) {
    setPersonalityNotice(null);
    try {
      const isDefault = value.trim() === DEFAULT_PERSONALITY.trim() || !value.trim();
      await patch({ personality: isDefault ? "" : value });
      setPersonality(isDefault ? DEFAULT_PERSONALITY : value);
      setPersonalityNotice({ kind: "ok", text: "Personalidad guardada. Se aplicará a tus próximas respuestas." });
    } catch (e) {
      setPersonalityNotice({ kind: "error", text: errorMessage(e) });
    }
  }

  async function clearHistory() {
    setMemNotice(null);
    try {
      await api("/api/conversations", { method: "DELETE" });
      setConfirmClear(false);
      setMemNotice({ kind: "ok", text: "Historial eliminado por completo." });
    } catch (e) {
      setMemNotice({ kind: "error", text: errorMessage(e) });
    }
  }

  async function saveProfile() {
    setProfileNotice(null);
    try {
      const d = await api<{ user: UserDTO }>("/api/account", { method: "PATCH", body: { name } });
      setUser(d.user);
      setProfileNotice({ kind: "ok", text: "Perfil actualizado." });
    } catch (e) {
      setProfileNotice({ kind: "error", text: errorMessage(e) });
    }
  }

  async function changePassword() {
    setPwNotice(null);
    try {
      await api("/api/account", { method: "PATCH", body: { currentPassword: curPw, newPassword: newPw } });
      setCurPw("");
      setNewPw("");
      setPwNotice({ kind: "ok", text: "Contraseña actualizada." });
    } catch (e) {
      setPwNotice({ kind: "error", text: errorMessage(e) });
    }
  }

  async function deleteAccount() {
    setDelNotice(null);
    try {
      await api("/api/account", { method: "DELETE", body: { password: delPw } });
      window.location.href = "/register";
    } catch (e) {
      setDelNotice({ kind: "error", text: errorMessage(e) });
    }
  }

  const status = settings?.connectionStatus ?? "unknown";
  const statusUi = !settings?.hasKey
    ? { dot: "bg-muted", text: "Sin API KEY configurada" }
    : status === "connected"
      ? { dot: "bg-emerald-400", text: "Conectado" }
      : status === "error"
        ? { dot: "bg-red-500", text: "Error de conexión" }
        : { dot: "bg-amber-400", text: "Sin verificar" };

  return (
    <div className="nova-bg min-h-dvh">
      <header className="sticky top-0 z-20 border-b border-line bg-bg/80 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
          <Link href="/" className="inline-flex items-center gap-2 rounded-xl px-2.5 py-2 text-sm text-muted transition hover:bg-surface2 hover:text-fg">
            <ArrowLeft size={16} /> <span className="hidden sm:inline">Volver al chat</span>
          </Link>
          <div className="ml-auto">
            <Logo size={26} />
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-5xl gap-6 px-4 py-6 md:grid-cols-[14rem_1fr]">
        <nav aria-label="Secciones de ajustes" className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-col md:overflow-visible md:px-0">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => selectTab(t.id)}
              aria-current={tab === t.id ? "page" : undefined}
              className={`flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-sm transition ${
                tab === t.id ? "bg-surface2 font-medium text-fg" : "text-muted hover:bg-surface2/60 hover:text-fg"
              }`}
            >
              <t.icon size={16} className={tab === t.id ? "text-accent" : ""} />
              {t.label}
            </button>
          ))}
        </nav>

        <div className="min-w-0 space-y-6">
          <h1 className="sr-only">Ajustes de NOVA AI</h1>
          {loadError && <NoticeBox notice={{ kind: "error", text: loadError }} />}
          {!settings && !loadError && (
            <div className="flex justify-center py-16 text-muted">
              <Loader2 className="animate-spin" />
            </div>
          )}

          {settings && tab === "appearance" && (
            <Card title="Apariencia" desc="Elige el tema de la interfaz. Se guarda en tu cuenta.">
              <div className="grid grid-cols-2 gap-3">
                {(["dark", "light"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTheme(t)}
                    aria-pressed={settings.theme === t}
                    className={`relative rounded-2xl border p-4 text-left transition ${settings.theme === t ? "border-accent bg-accent/10" : "border-line hover:border-accent/40"}`}
                  >
                    <div className={`mb-3 flex h-16 items-end gap-1.5 rounded-lg p-2 ${t === "dark" ? "bg-[#08080c]" : "bg-[#f4f4f8]"}`}>
                      <div className={`h-full w-1/4 rounded ${t === "dark" ? "bg-[#17171e]" : "bg-white"}`} />
                      <div className="flex h-full flex-1 flex-col justify-end gap-1">
                        <div className="nova-gradient h-2 w-2/3 self-end rounded" />
                        <div className={`h-2 w-1/2 rounded ${t === "dark" ? "bg-[#25252f]" : "bg-[#dcdce6]"}`} />
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-sm font-medium">
                      {t === "dark" ? <Moon size={15} /> : <Sun size={15} />}
                      {t === "dark" ? "Oscuro" : "Claro"}
                    </div>
                    {settings.theme === t && <Check size={16} className="absolute right-3 top-3 text-accent" />}
                  </button>
                ))}
              </div>
            </Card>
          )}

          {settings && tab === "api-key" && (
            <div id="api-key" className="space-y-6">
              <Card
                title="CONFIGURACIÓN DE API KEY"
                desc="NOVA AI usa la API oficial de Groq. Tu clave se guarda cifrada en el servidor y nunca se envía de vuelta al navegador."
              >
                <label className="block space-y-1.5">
                  <span className="text-sm text-muted">Proveedor</span>
                  <select className={inputCls} value="groq" onChange={() => {}} aria-label="Proveedor de IA">
                    <option value="groq">Groq</option>
                  </select>
                </label>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface2 px-4 py-3">
                  <div className="text-sm">
                    <span className="text-muted">Variable: </span>
                    <code className="rounded bg-bg px-1.5 py-0.5 font-mono text-[0.85rem]">GROQ_API_KEY</code>
                  </div>
                  <div className="flex items-center gap-2 text-sm" aria-live="polite">
                    <span className={`h-2.5 w-2.5 rounded-full ${statusUi.dot}`} />
                    {statusUi.text}
                  </div>
                </div>

                {settings.keySource === "user" && (
                  <p className="text-sm text-muted">
                    Clave guardada: <code className="font-mono text-fg">{settings.keyMask}</code>
                  </p>
                )}
                {settings.keySource === "env" && (
                  <p className="text-sm text-muted">
                    Se está usando la variable de entorno <code className="font-mono text-fg">GROQ_API_KEY</code> del servidor. Puedes guardar tu propia clave aquí para sustituirla.
                  </p>
                )}

                <label className="block space-y-1.5">
                  <span className="text-sm text-muted">{settings.keySource === "user" ? "Sustituir API KEY" : "Tu API KEY de Groq"}</span>
                  <input
                    className={`${inputCls} font-mono`}
                    type="password"
                    value={keyInput}
                    onChange={(e) => setKeyInput(e.target.value)}
                    placeholder="gsk_…"
                    autoComplete="off"
                    spellCheck={false}
                    aria-label="API KEY de Groq"
                  />
                </label>

                <div className="flex flex-wrap gap-2.5">
                  <button type="button" className={btnPrimary} onClick={saveKey} disabled={!keyInput.trim() || keyBusy !== null}>
                    {keyBusy === "save" && <Loader2 size={15} className="animate-spin" />}
                    Guardar API KEY
                  </button>
                  <button type="button" className={btnGhost} onClick={testKey} disabled={!settings.hasKey || keyBusy !== null}>
                    {keyBusy === "test" ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
                    Probar conexión
                  </button>
                  {settings.keySource === "user" && (
                    <button type="button" className={btnDanger} onClick={deleteKey} disabled={keyBusy !== null}>
                      {keyBusy === "delete" ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
                      Eliminar
                    </button>
                  )}
                </div>
                <NoticeBox notice={keyNotice} />
                <p className="text-sm text-muted">
                  ¿No tienes clave? Créala gratis en{" "}
                  <a className="text-accent2 underline underline-offset-2" href="https://console.groq.com/keys" target="_blank" rel="noopener noreferrer">
                    console.groq.com/keys
                  </a>
                  .
                </p>
              </Card>
              <Card title="Alternativa con variables de entorno">
                <p className="text-sm text-muted">
                  Si prefieres no introducir la clave desde la interfaz, define <code className="font-mono text-fg">GROQ_API_KEY</code> en las variables de entorno del servidor (por ejemplo en tu
                  plataforma de despliegue) y reinicia. NOVA AI la usará automáticamente para los usuarios que no tengan clave propia. Para cifrar las claves guardadas con tu propio secreto, define también{" "}
                  <code className="font-mono text-fg">APP_SECRET</code> (cadena aleatoria de 32+ caracteres).
                </p>
              </Card>
            </div>
          )}

          {settings && tab === "model" && (
            <Card title="Modelo de IA" desc="Proveedor: Groq. El modelo seleccionado se usa en todas tus conversaciones.">
              <div className="flex items-center justify-between gap-3 text-sm text-muted">
                <span>
                  {modelSource === "groq" ? "Modelos disponibles para tu clave en Groq." : "Lista recomendada (añade y prueba tu API KEY para ver todos los modelos disponibles)."}
                </span>
                <button type="button" onClick={loadModels} className={`${btnGhost} !px-3 !py-1.5`} disabled={modelsLoading}>
                  {modelsLoading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                  Actualizar
                </button>
              </div>
              <div role="radiogroup" aria-label="Modelo" className="grid gap-2">
                {(models.some((m) => m.id === settings.model) ? models : [{ id: settings.model, label: settings.model, description: "Modelo actual" }, ...models]).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    role="radio"
                    aria-checked={settings.model === m.id}
                    onClick={async () => {
                      setModelNotice(null);
                      try {
                        await patch({ model: m.id });
                        setModelNotice({ kind: "ok", text: `Modelo cambiado a ${m.label}.` });
                      } catch (e) {
                        setModelNotice({ kind: "error", text: errorMessage(e) });
                      }
                    }}
                    className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition ${settings.model === m.id ? "border-accent bg-accent/10" : "border-line hover:border-accent/40"}`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{m.label}</div>
                      <div className="truncate text-sm text-muted">{m.description}</div>
                      <div className="truncate font-mono text-xs text-muted/70">{m.id}</div>
                    </div>
                    {settings.model === m.id && <Check size={18} className="shrink-0 text-accent" />}
                  </button>
                ))}
              </div>
              <NoticeBox notice={modelNotice} />
            </Card>
          )}

          {settings && tab === "personality" && (
            <Card title="Personalidad de NOVA" desc="Estas instrucciones definen cómo se comporta y responde NOVA en todas tus conversaciones.">
              <textarea
                className={`${inputCls} min-h-64 resize-y font-mono text-[0.85rem] leading-relaxed`}
                value={personality}
                onChange={(e) => setPersonality(e.target.value)}
                maxLength={MAX_PERSONALITY_LENGTH}
                aria-label="Instrucciones de personalidad"
              />
              <div className="text-right text-xs text-muted">
                {personality.length}/{MAX_PERSONALITY_LENGTH}
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button type="button" className={btnPrimary} onClick={() => savePersonality(personality)}>
                  Guardar personalidad
                </button>
                <button type="button" className={btnGhost} onClick={() => savePersonality(DEFAULT_PERSONALITY)}>
                  Restaurar predeterminada
                </button>
              </div>
              <NoticeBox notice={personalityNotice} />
            </Card>
          )}

          {settings && tab === "memory" && (
            <>
              <Card title="Memoria" desc="Controla el contexto que NOVA recuerda dentro de cada conversación.">
                <Toggle
                  checked={settings.memoryEnabled}
                  label="Memoria de la conversación"
                  desc="Activada: NOVA recibe el historial de la conversación actual para mantener el contexto. Desactivada: cada mensaje se responde de forma independiente. Las conversaciones nunca se mezclan entre sí."
                  onChange={async (v) => {
                    setMemNotice(null);
                    try {
                      await patch({ memoryEnabled: v });
                    } catch (e) {
                      setMemNotice({ kind: "error", text: errorMessage(e) });
                    }
                  }}
                />
              </Card>
              <Card title="Historial" desc="Tus conversaciones se guardan automáticamente en tu cuenta.">
                {!confirmClear ? (
                  <button type="button" className={btnDanger} onClick={() => setConfirmClear(true)}>
                    <Trash2 size={15} /> Eliminar todo el historial
                  </button>
                ) : (
                  <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4">
                    <p className="mb-3 text-sm">Se eliminarán todas tus conversaciones de forma permanente. ¿Continuar?</p>
                    <div className="flex gap-2.5">
                      <button type="button" className={btnDanger} onClick={clearHistory}>
                        Sí, eliminar todo
                      </button>
                      <button type="button" className={btnGhost} onClick={() => setConfirmClear(false)}>
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}
                <NoticeBox notice={memNotice} />
              </Card>
            </>
          )}

          {settings && tab === "privacy" && (
            <>
              <Card title="Privacidad" desc="Cómo trata NOVA AI tus datos.">
                <ul className="list-disc space-y-2 pl-5 text-sm text-muted">
                  <li>Tus conversaciones solo son accesibles desde tu cuenta.</li>
                  <li>Tu API KEY se almacena cifrada (AES-256-GCM) en el servidor; nunca se muestra completa ni se guarda en el navegador.</li>
                  <li>Los mensajes se envían a Groq para generar las respuestas, según sus políticas de privacidad.</li>
                  <li>Las contraseñas se guardan con hash seguro (bcrypt).</li>
                </ul>
                <a href="/api/account/export" className={btnGhost} download>
                  <Download size={15} /> Exportar mis datos (JSON)
                </a>
              </Card>
              <Card title="Eliminar cuenta" desc="Borra tu cuenta, tus conversaciones, tus ajustes y tu API KEY. Esta acción es irreversible.">
                <input className={inputCls} type="password" placeholder="Tu contraseña" value={delPw} onChange={(e) => setDelPw(e.target.value)} autoComplete="current-password" aria-label="Contraseña para eliminar la cuenta" />
                <button type="button" className={btnDanger} onClick={deleteAccount} disabled={!delPw}>
                  <Trash2 size={15} /> Eliminar mi cuenta
                </button>
                <NoticeBox notice={delNotice} />
              </Card>
            </>
          )}

          {settings && tab === "account" && (
            <>
              <Card title="Perfil" desc={user.email}>
                <label className="block space-y-1.5">
                  <span className="text-sm text-muted">Nombre</span>
                  <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
                </label>
                <button type="button" className={btnPrimary} onClick={saveProfile} disabled={!name.trim() || name.trim() === user.name}>
                  Guardar perfil
                </button>
                <NoticeBox notice={profileNotice} />
              </Card>
              <Card title="Cambiar contraseña">
                <input className={inputCls} type="password" placeholder="Contraseña actual" value={curPw} onChange={(e) => setCurPw(e.target.value)} autoComplete="current-password" />
                <input className={inputCls} type="password" placeholder="Nueva contraseña (mín. 8 caracteres)" value={newPw} onChange={(e) => setNewPw(e.target.value)} autoComplete="new-password" />
                <button type="button" className={btnPrimary} onClick={changePassword} disabled={!curPw || newPw.length < 8}>
                  Actualizar contraseña
                </button>
                <NoticeBox notice={pwNotice} />
              </Card>
              <Card title="Sesión">
                <button
                  type="button"
                  className={btnGhost}
                  onClick={async () => {
                    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
                    window.location.href = "/login";
                  }}
                >
                  Cerrar sesión
                </button>
              </Card>
            </>
          )}

          {settings && tab === "about" && (
            <Card title="Acerca de NOVA AI">
              <div className="flex items-center gap-4">
                <Logo size={40} />
              </div>
              <p className="text-sm text-muted">
                NOVA AI es una plataforma de inteligencia artificial personal: potente, moderna y accesible. Chat con respuestas en streaming, historial persistente, memoria configurable y
                personalidad a tu medida.
              </p>
              <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
                <dt className="text-muted">Versión</dt>
                <dd>1.0.0</dd>
                <dt className="text-muted">Proveedor de IA</dt>
                <dd>Groq (API oficial)</dd>
                <dt className="text-muted">Tecnología</dt>
                <dd>Next.js, React, TypeScript, Tailwind CSS, PostgreSQL</dd>
                <dt className="text-muted">Cuenta</dt>
                <dd className="truncate">{user.email}</dd>
              </dl>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
