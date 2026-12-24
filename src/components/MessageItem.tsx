"use client";

import Link from "next/link";
import { memo, useEffect, useRef, useState } from "react";
import { AlertCircle, Check, Copy, Pencil, RefreshCw } from "lucide-react";
import { LogoMark } from "@/components/Logo";
import { Markdown } from "@/components/Markdown";
import { copyText } from "@/lib/client";
import { toModelInfo } from "@/lib/models";
import type { MessageDTO } from "@/lib/types";

type Props = {
  message: MessageDTO;
  isLast: boolean;
  generating: boolean; // este mensaje se está generando ahora mismo
  busy: boolean; // hay alguna generación en curso
  onRegenerate: () => void;
  onEdit: (id: string, text: string) => void;
};

function IconButton({
  label,
  onClick,
  children,
  disabled,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition hover:bg-surface2 hover:text-fg disabled:cursor-not-allowed disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function CopyButton({ text }: { text: string }) {
  const [ok, setOk] = useState(false);
  return (
    <IconButton
      label={ok ? "Copiado" : "Copiar"}
      onClick={async () => {
        if (await copyText(text)) {
          setOk(true);
          setTimeout(() => setOk(false), 1800);
        }
      }}
    >
      {ok ? <Check size={15} className="text-emerald-400" /> : <Copy size={15} />}
    </IconButton>
  );
}

function MessageItemImpl({ message, isLast, generating, busy, onRegenerate, onEdit }: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.content);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const isUser = message.role === "user";
  const persisted = !message.id.startsWith("tmp-");

  useEffect(() => {
    if (editing && taRef.current) {
      const ta = taRef.current;
      ta.focus();
      ta.setSelectionRange(ta.value.length, ta.value.length);
      ta.style.height = "auto";
      ta.style.height = `${Math.min(ta.scrollHeight, 320)}px`;
    }
  }, [editing, draft]);

  if (isUser) {
    return (
      <div className="group flex animate-fade-up flex-col items-end gap-1" data-role="user">
        {editing ? (
          <div className="w-full max-w-[min(100%,42rem)] rounded-2xl border border-accent/50 bg-surface p-3">
            <textarea
              ref={taRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={8000}
              rows={1}
              className="block w-full resize-none bg-transparent text-[0.95rem] leading-relaxed outline-none"
              aria-label="Editar mensaje"
            />
            <div className="mt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditing(false);
                  setDraft(message.content);
                }}
                className="rounded-lg px-3 py-1.5 text-sm text-muted hover:bg-surface2 hover:text-fg"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!draft.trim()}
                onClick={() => {
                  setEditing(false);
                  onEdit(message.id, draft.trim());
                }}
                className="nova-gradient rounded-lg px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
              >
                Guardar y enviar
              </button>
            </div>
          </div>
        ) : (
          <div className="max-w-[min(100%,42rem)] whitespace-pre-wrap break-words rounded-2xl rounded-br-md border border-accent/25 bg-gradient-to-br from-accent/20 to-accent2/15 px-4 py-2.5 text-[0.95rem] leading-relaxed">
            {message.content}
          </div>
        )}
        {!editing && (
          <div className="flex items-center opacity-100 transition md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100">
            <CopyButton text={message.content} />
            <IconButton
              label="Editar mensaje"
              disabled={busy || !persisted}
              onClick={() => {
                setDraft(message.content);
                setEditing(true);
              }}
            >
              <Pencil size={15} />
            </IconButton>
          </div>
        )}
      </div>
    );
  }

  const hasContent = message.content.length > 0;
  return (
    <div className="flex animate-fade-up gap-3" data-role="assistant">
      <div className="pt-0.5">
        <LogoMark size={28} glow={generating} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="mb-1 text-[0.8rem] font-medium tracking-wide text-muted">NOVA</div>
        {hasContent && <Markdown content={message.content} />}
        {generating && !hasContent && (
          <div className="flex items-center gap-1.5 py-2" aria-label="NOVA está pensando">
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-2 w-2 animate-dot rounded-full bg-accent" style={{ animationDelay: `${i * 0.16}s` }} />
            ))}
          </div>
        )}
        {generating && hasContent && (
          <div className="mt-2 flex items-center gap-2 text-xs text-muted">
            <span className="flex gap-1">
              {[0, 1, 2].map((i) => (
                <span key={i} className="h-1.5 w-1.5 animate-dot rounded-full bg-accent" style={{ animationDelay: `${i * 0.16}s` }} />
              ))}
            </span>
            Generando…
          </div>
        )}
        {message.error && (
          <div role="alert" className="mt-2 flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-3 text-sm text-red-400">
            <AlertCircle size={16} className="mt-0.5 shrink-0" />
            <div className="min-w-0 flex-1">
              <p>{message.error.message}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {message.error.code === "NO_API_KEY" || message.error.code === "INVALID_KEY" ? (
                  <Link href="/settings#api-key" className="rounded-lg bg-red-500/20 px-2.5 py-1 text-xs font-medium hover:bg-red-500/30">
                    Configurar API KEY
                  </Link>
                ) : (
                  message.error.code !== "RATE_LIMIT" &&
                  message.error.code !== "DAILY_LIMIT" && (
                    <button
                      type="button"
                      onClick={onRegenerate}
                      disabled={busy}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-red-500/20 px-2.5 py-1 text-xs font-medium hover:bg-red-500/30 disabled:opacity-50"
                    >
                      <RefreshCw size={12} /> Reintentar
                    </button>
                  )
                )}
              </div>
            </div>
          </div>
        )}
        {!generating && (hasContent || message.error) && (
          <div className="mt-2 flex items-center gap-0.5">
            {hasContent && <CopyButton text={message.content} />}
            {isLast && (
              <IconButton label="Regenerar respuesta" onClick={onRegenerate} disabled={busy}>
                <RefreshCw size={15} />
              </IconButton>
            )}
            {message.model && hasContent && <span className="ml-2 hidden text-xs text-muted/80 sm:inline">{toModelInfo(message.model).label}</span>}
          </div>
        )}
      </div>
    </div>
  );
}

export const MessageItem = memo(MessageItemImpl);
