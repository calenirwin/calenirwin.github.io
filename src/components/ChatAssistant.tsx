import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';
import { hasApi } from '@/lib/api';

// The site assistant: a quiet pill in the corner that opens into a small chat
// panel. It talks to the Rust Worker at /api/chat and renders nothing when the
// API is absent (GitHub Pages, local static preview) or not configured.

type Config = { enabled: boolean; turnstileSiteKey?: string; tools?: { email: boolean; booking: boolean } };
type Trace = { name: string; input: unknown; result: string };
type Slot = { start: string; label: string };
type ChatEvent =
  | { type: 'slots'; minutes: number; slots: Slot[] }
  | { type: 'email_sent'; subject: string }
  | { type: 'booked'; label: string; meet?: string | null };
type Message = { id: string; role: 'user' | 'assistant'; content: string; trace?: Trace[]; events?: ChatEvent[]; error?: boolean };

const STORE = 'chat-assistant:v1';
const CONFIG_STORE = 'chat-assistant:config';
const ease = [0.2, 0.8, 0.2, 1] as const;

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      reset: (id: string) => void;
      remove: (id: string) => void;
    };
  }
}

function loadTurnstile(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  const existing = document.querySelector<HTMLScriptElement>('script[data-turnstile]');
  return new Promise((resolve, reject) => {
    const script = existing ?? Object.assign(document.createElement('script'), {
      src: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',
      async: true,
    });
    script.dataset.turnstile = '';
    script.addEventListener('load', () => resolve(), { once: true });
    script.addEventListener('error', () => reject(new Error('turnstile')), { once: true });
    if (!existing) document.head.append(script);
  });
}

const uid = () => Math.random().toString(36).slice(2, 10);

/** Paragraphs and [links](/path/) only; anything else stays plain text. */
function RichText({ text }: { text: string }) {
  return (
    <>
      {text.split(/\n{2,}/).map((para, i) => {
        const parts: ReactNode[] = [];
        const re = /\[([^\]]+)\]\(((?:\/|https:\/\/)[^)\s]*)\)/g;
        let last = 0;
        for (let m = re.exec(para); m; m = re.exec(para)) {
          parts.push(para.slice(last, m.index));
          const external = m[2].startsWith('https://');
          parts.push(
            <a key={m.index} href={m[2]} className="underline decoration-1 underline-offset-[.2em] hover:opacity-70" {...(external ? { target: '_blank', rel: 'noreferrer' } : {})}>
              {m[1]}
            </a>,
          );
          last = m.index + m[0].length;
        }
        parts.push(para.slice(last));
        return <p key={i} className="m-0 whitespace-pre-line [&+p]:mt-2">{parts}</p>;
      })}
    </>
  );
}

function Spark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" className={className}>
      <path d="M12 2.5c.5 4.6 2.9 7 9.5 9.5-6.6 2.5-9 4.9-9.5 9.5-.5-4.6-2.9-7-9.5-9.5 6.6-2.5 9-4.9 9.5-9.5Z" fill="currentColor" />
    </svg>
  );
}

function Typing() {
  const reduced = useReducedMotion();
  return (
    <div className="flex gap-1.5 py-2" role="status" aria-label="The assistant is writing">
      {[0, 1, 2].map(i => (
        <motion.span
          key={i}
          className="size-1.5 rounded-full bg-[var(--deep)]"
          initial={{ opacity: 0.25 }}
          animate={reduced ? { opacity: 0.5 } : { opacity: [0.25, 1, 0.25], y: [0, -3, 0] }}
          transition={reduced ? undefined : { duration: 1.1, repeat: Infinity, delay: i * 0.16, ease: 'easeInOut' }}
        />
      ))}
    </div>
  );
}

function EventCard({ event, onPick, disabled }: { event: ChatEvent; onPick: (s: Slot) => void; disabled: boolean }) {
  if (event.type === 'slots') {
    return (
      <div className="mt-3 flex flex-wrap gap-1.5" aria-label={`Open ${event.minutes} minute times`}>
        {event.slots.map(slot => (
          <button
            key={slot.start}
            type="button"
            disabled={disabled}
            onClick={() => onPick(slot)}
            className="min-h-9 rounded-full border border-[var(--line)] bg-[var(--paper)] px-3 text-[.78rem] text-[var(--ink)] transition-colors duration-200 hover:border-[var(--deep)] hover:bg-[var(--mist)] disabled:opacity-50"
          >
            {slot.label.replace(/ [A-Z]{2,5}$|\s[+-]\d+$/, '')}
          </button>
        ))}
      </div>
    );
  }
  const booked = event.type === 'booked';
  return (
    <div className="mt-3 flex items-start gap-3 rounded-2xl bg-[color-mix(in_srgb,var(--mist)_55%,transparent)] px-3.5 py-3 text-[.82rem] text-[var(--deep)]">
      <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" className="mt-0.5 shrink-0">
        <circle cx="10" cy="10" r="9" fill="var(--deep)" />
        <path d="m6 10.2 2.6 2.6L14 7.6" stroke="var(--mist)" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div>
        <div className="font-medium">{booked ? 'Call booked' : 'Message sent to Calen'}</div>
        <div className="text-[var(--muted)]">{booked ? event.label : event.subject}</div>
        {booked && event.meet && (
          <a href={event.meet} target="_blank" rel="noreferrer" className="underline underline-offset-[.2em]">Google Meet link</a>
        )}
      </div>
    </div>
  );
}

export default function ChatAssistant() {
  const reduced = useReducedMotion();
  const [config, setConfig] = useState<Config | null>(null);
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const sessionUntil = useRef(0);
  const turnstileBox = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);

  // Discover whether the API exists here. Cached for the tab's session.
  useEffect(() => {
    if (!hasApi) return setConfig({ enabled: false });
    const cached = sessionStorage.getItem(CONFIG_STORE);
    if (cached) return setConfig(JSON.parse(cached));
    fetch('/api/chat/config', { headers: { accept: 'application/json' } })
      .then(r => (r.ok && r.headers.get('content-type')?.includes('json') ? r.json() : { enabled: false }))
      .catch(() => ({ enabled: false }))
      .then((c: Config) => {
        sessionStorage.setItem(CONFIG_STORE, JSON.stringify(c));
        setConfig(c);
      });
  }, []);

  // Other parts of the site (the studio page) can open the panel with `chat:open`.
  useEffect(() => {
    if (!config?.enabled) return;
    const openChat = () => setOpen(true);
    window.addEventListener('chat:open', openChat);
    return () => window.removeEventListener('chat:open', openChat);
  }, [config?.enabled]);

  useEffect(() => {
    const saved = sessionStorage.getItem(STORE);
    if (saved) {
      const s = JSON.parse(saved);
      setMessages(s.messages ?? []);
      sessionUntil.current = s.sessionUntil ?? 0;
    }
  }, []);

  useEffect(() => {
    sessionStorage.setItem(STORE, JSON.stringify({ messages: messages.slice(-30), sessionUntil: sessionUntil.current }));
  }, [messages]);

  useLayoutEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: reduced ? 'auto' : 'smooth' });
  }, [messages, busy, reduced]);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => input.current?.focus(), 120);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        launcher.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  /** Runs Turnstile (usually invisibly) and trades the token for a session cookie. */
  const verify = useCallback(async () => {
    if (sessionUntil.current > Date.now() / 1000 + 60) return true;
    if (!config?.turnstileSiteKey || !turnstileBox.current) return false;
    setVerifying(true);
    try {
      await loadTurnstile();
      const token = await new Promise<string>((resolve, reject) => {
        const id = window.turnstile!.render(turnstileBox.current!, {
          sitekey: config.turnstileSiteKey,
          appearance: 'interaction-only',
          theme: 'light',
          action: 'chat',
          callback: (t: string) => {
            resolve(t);
            setTimeout(() => window.turnstile?.remove(id), 0);
          },
          'error-callback': () => reject(new Error('turnstile')),
        });
      });
      const res = await fetch('/api/chat/session', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      if (!res.ok) return false;
      sessionUntil.current = (await res.json()).expiresAt ?? 0;
      return true;
    } catch {
      return false;
    } finally {
      setVerifying(false);
    }
  }, [config]);

  const send = useCallback(
    async (text: string) => {
      const content = text.trim();
      if (!content || busy) return;
      const history: Message[] = [...messages.filter(m => !m.error), { id: uid(), role: 'user', content }];
      setMessages(prev => [...prev, history[history.length - 1]]);
      setDraft('');
      setBusy(true);
      const fail = (msg: string) => setMessages(prev => [...prev, { id: uid(), role: 'assistant', content: msg, error: true }]);
      try {
        for (let attempt = 0; attempt < 2; attempt++) {
          if (!(await verify())) return fail("I couldn't confirm you're human just now. Please try again.");
          const res = await fetch('/api/chat', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              messages: history.slice(-24).map(({ role, content, trace }) => ({ role, content, trace: trace ?? [] })),
              timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            }),
          });
          const data = await res.json().catch(() => ({}));
          if (res.status === 401) {
            sessionUntil.current = 0;
            continue;
          }
          if (!res.ok) return fail(data.message ?? 'Something went wrong. Please try again.');
          setMessages(prev => [...prev, { id: uid(), role: 'assistant', content: data.reply, trace: data.trace, events: data.events }]);
          return;
        }
        fail('Your session expired. Please try again.');
      } catch {
        fail("I couldn't reach the assistant. Check your connection and try again.");
      } finally {
        setBusy(false);
      }
    },
    [busy, messages, verify],
  );

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void send(draft);
  };

  if (!config?.enabled) return null;

  const suggestions = [
    'What does Calen work on?',
    config.tools?.email && 'I’d like to send Calen a message',
    config.tools?.booking && 'Can I book a 30 minute call?',
  ].filter(Boolean) as string[];
  const lastAssistant = [...messages].reverse().find(m => m.role === 'assistant');
  const spring = reduced ? { duration: 0 } : { type: 'spring' as const, stiffness: 380, damping: 34, mass: 0.9 };

  return (
    <div className="chat-assistant pointer-events-none fixed inset-x-4 bottom-4 z-40 flex justify-end sm:inset-x-auto sm:right-6 sm:bottom-6 [&>*]:pointer-events-auto">
      <AnimatePresence initial={false} mode="popLayout">
        {open ? (
          <motion.section
            key="panel"
            layoutId={reduced ? undefined : 'chat-shell'}
            transition={spring}
            role="dialog"
            aria-label="Chat with Calen's site assistant"
            style={{ borderRadius: 22 }}
            className="flex h-[min(620px,calc(100svh-2rem))] w-full flex-col overflow-hidden rounded-[22px] bg-[var(--surface)] text-[var(--ink)] shadow-[0_30px_80px_-30px_#052d4666,0_0_0_1px_var(--line)] sm:w-[392px]"
          >
            <motion.header
              initial={reduced ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.08, duration: 0.24 }}
              className="relative flex items-start gap-3 overflow-hidden bg-[var(--deep)] px-5 pt-5 pb-4 text-[var(--paper)]"
            >
              <div aria-hidden="true" className="pointer-events-none absolute -top-16 -right-10 size-48 rounded-full bg-[var(--mist)] opacity-25 blur-3xl" />
              <Spark className="mt-1 text-[var(--mist)]" />
              <div className="flex-1">
                <h2 className="m-0 font-serif text-[1.6rem] leading-none tracking-[-.02em]">Ask about Calen</h2>
                <p className="m-0 mt-1.5 text-[.78rem] leading-snug text-[color-mix(in_srgb,var(--paper)_72%,transparent)]">
                  His work, a note to his inbox{config.tools?.booking ? ', or a time on his calendar' : ''}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  launcher.current?.focus();
                }}
                className="-mt-1 -mr-2 inline-flex size-11 items-center justify-center rounded-full text-[var(--mist)] transition-colors hover:bg-white/10"
                aria-label="Close chat"
              >
                <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M5 5l10 10M15 5 5 15" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
              </button>
            </motion.header>

            <div ref={scroller} className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 text-[.9rem] leading-relaxed" aria-live="polite">
              {messages.length === 0 && (
                <motion.div initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.14, duration: 0.3, ease }}>
                  <p className="m-0 text-[var(--muted)]">Hi. I can tell you about Calen’s work{config.tools?.email ? ', pass him a message' : ''}{config.tools?.booking ? ' or find a time to talk' : ''}.</p>
                  <div className="mt-4 flex flex-col items-start gap-2">
                    {suggestions.map((s, i) => (
                      <motion.button
                        key={s}
                        type="button"
                        initial={reduced ? false : { opacity: 0, x: -6 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.2 + i * 0.06, duration: 0.28, ease }}
                        onClick={() => void send(s)}
                        className="min-h-10 rounded-full border border-[var(--line)] bg-[var(--paper)] px-4 text-left text-[.82rem] transition-colors duration-200 hover:border-[var(--deep)] hover:bg-[var(--mist)]"
                      >
                        {s}
                      </motion.button>
                    ))}
                  </div>
                </motion.div>
              )}
              <ol className="m-0 flex list-none flex-col gap-3 p-0">
                {messages.map(m => (
                  <motion.li
                    key={m.id}
                    initial={reduced ? false : { opacity: 0, y: 10, scale: 0.985 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: 0.32, ease }}
                    className={cn('max-w-[88%]', m.role === 'user' ? 'self-end' : 'self-start')}
                  >
                    {m.role === 'user' ? (
                      <div className="rounded-[18px] rounded-br-md bg-[var(--deep)] px-4 py-2.5 text-[var(--paper)]">{m.content}</div>
                    ) : (
                      <div className={cn('pt-1', m.error && 'text-[var(--muted)] italic')}>
                        <RichText text={m.content} />
                        {m.events?.map((ev, i) => (
                          <EventCard key={i} event={ev} disabled={busy || m !== lastAssistant} onPick={s => void send(`Let’s do ${s.label}.`)} />
                        ))}
                      </div>
                    )}
                  </motion.li>
                ))}
                {busy && (
                  <li className="self-start">
                    <Typing />
                  </li>
                )}
              </ol>
              <div ref={turnstileBox} className={cn('flex justify-center', verifying && 'mt-3')} />
            </div>

            <form onSubmit={submit} className="flex items-end gap-2 border-t border-[var(--line)] bg-[var(--surface)] p-3">
              <label htmlFor="chat-input" className="sr-only">Message</label>
              <textarea
                id="chat-input"
                ref={input}
                rows={1}
                value={draft}
                maxLength={2000}
                placeholder="Ask anything about Calen…"
                onChange={e => setDraft(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void send(draft);
                  }
                }}
                className="max-h-32 min-h-11 flex-1 resize-none rounded-[18px] bg-[var(--paper)] px-4 py-2.5 text-[.9rem] leading-snug text-[var(--ink)] shadow-[inset_0_0_0_1px_var(--line)] outline-none placeholder:text-[var(--muted)] focus:shadow-[inset_0_0_0_1.5px_var(--deep)] [field-sizing:content]"
              />
              <motion.button
                type="submit"
                disabled={busy || !draft.trim()}
                whileTap={reduced ? undefined : { scale: 0.92 }}
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-[var(--deep)] text-[var(--paper)] transition-opacity disabled:opacity-35"
                aria-label="Send"
              >
                <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M10 16V4M5 9l5-5 5 5" stroke="currentColor" strokeWidth="1.7" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </motion.button>
            </form>
            <p className="m-0 bg-[var(--surface)] px-5 pb-3 text-[.68rem] leading-snug text-[var(--muted)]">
              An AI assistant; it can make mistakes.{' '}
              {messages.length > 0 && (
                <button type="button" className="underline underline-offset-2 hover:text-[var(--ink)]" onClick={() => setMessages([])}>
                  Start over
                </button>
              )}
            </p>
          </motion.section>
        ) : (
          <motion.button
            key="launcher"
            ref={launcher}
            layoutId={reduced ? undefined : 'chat-shell'}
            transition={spring}
            type="button"
            onClick={() => setOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={open}
            initial={reduced ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            whileHover={reduced ? undefined : { y: -2 }}
            whileTap={reduced ? undefined : { scale: 0.97 }}
            className="group inline-flex min-h-12 items-center gap-2.5 rounded-full bg-[var(--deep)] py-2 pr-5 pl-3.5 text-[.85rem] font-medium text-[var(--paper)] shadow-[0_18px_40px_-16px_#052d46b3]"
            style={{ borderRadius: 999 }}
          >
            <span className="relative inline-flex size-7 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--mist)_22%,transparent)] text-[var(--mist)]">
              {!reduced && (
                <motion.span
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full bg-[var(--mist)]"
                  animate={{ opacity: [0.35, 0], scale: [1, 1.7] }}
                  transition={{ duration: 2.6, repeat: Infinity, ease: 'easeOut', repeatDelay: 1.4 }}
                />
              )}
              <Spark className="relative transition-transform duration-500 group-hover:rotate-45" />
            </span>
            Ask about Calen
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
