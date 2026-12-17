import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ArrowLeft, Inbox, MessageSquarePlus, RefreshCw, Trash2 } from 'lucide-react';
import { Modal } from './Modal';
import { useToast } from './Toast';
import { sendFeedback } from '../lib/social';

const KINDS = [
  { id: 'idea', label: '💡 Idea' },
  { id: 'bug', label: '🐞 Bug' },
  { id: 'puzzle', label: '🧩 Puzzle problem' },
  { id: 'other', label: '💬 Other' },
] as const;
type Kind = (typeof KINDS)[number]['id'];
const KIND_LABEL = Object.fromEntries(KINDS.map((k) => [k.id, k.label])) as Record<string, string>;

/** A button that opens the feedback form. `kind` preselects a type (e.g. 'puzzle' from a game). */
export function FeedbackButton({ kind = 'idea', className, children }: { kind?: Kind; className?: string; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        {children ?? (
          <>
            <MessageSquarePlus size={16} /> Send feedback
          </>
        )}
      </button>
      {open && <FeedbackForm initialKind={kind} onClose={() => setOpen(false)} />}
    </>
  );
}

function FeedbackForm({ initialKind, onClose }: { initialKind: Kind; onClose: () => void }) {
  const toast = useToast();
  const [kind, setKind] = useState<Kind>(initialKind);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      await sendFeedback(kind, text, location.hash || '#/');
      toast('Thanks! Your feedback was sent.');
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title="Send feedback">
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Type of feedback">
          {KINDS.map((k) => (
            <button
              key={k.id}
              type="button"
              role="radio"
              aria-checked={kind === k.id}
              onClick={() => setKind(k.id)}
              className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${kind === k.id ? 'border-ink bg-ink text-white dark:border-white dark:bg-white dark:text-ink' : 'border-rule dark:border-rule-dark'}`}
            >
              {k.label}
            </button>
          ))}
        </div>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, 1000))}
          rows={5}
          autoFocus
          placeholder={kind === 'puzzle' ? 'Which puzzle, and what’s wrong with it? (a wrong answer, a confusing clue…)' : kind === 'bug' ? 'What happened, and what did you expect?' : 'Tell us what you think…'}
          className="w-full rounded-lg border border-rule bg-white p-3 text-base dark:border-rule-dark dark:bg-night-2"
        />
        <div className="flex items-center justify-between text-xs text-neutral-500">
          <span>Sent with your username and the page you’re on.</span>
          <span className="tabular-nums">{text.length}/1000</span>
        </div>
        {error && <p className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200">{error}</p>}
        <button className="w-full rounded-full bg-ink py-3 font-bold text-white disabled:opacity-40 dark:bg-white dark:text-ink" disabled={busy || text.trim().length < 3}>
          {busy ? 'Sending…' : 'Send'}
        </button>
      </form>
    </Modal>
  );
}

interface FeedbackItem {
  id: string;
  kind: string;
  text: string;
  page: string;
  username: string;
  at: number;
}

/** Feedback messages, newest first, with delete. `token` is ADMIN_TOKEN or an admin-panel session. */
export function FeedbackList({ token, onDenied }: { token: string; onDenied?: () => void }) {
  const [items, setItems] = useState<FeedbackItem[] | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setError('');
    const res = await fetch('/api/feedback', { headers: { authorization: `Bearer ${token}` } }).catch(() => null);
    const data = await res?.json().catch(() => null);
    if (!res?.ok) {
      setItems(null);
      if (res?.status === 403) onDenied?.();
      setError(res?.status === 403 ? 'That token isn’t right. Use the ADMIN_TOKEN value from Cloudflare.' : 'Couldn’t load feedback.');
      return;
    }
    setItems(data.items);
  }, [token, onDenied]);
  useEffect(() => {
    load();
  }, [load]);
  const remove = async (id: string) => {
    const res = await fetch(`/api/feedback/${encodeURIComponent(id)}`, { method: 'DELETE', headers: { authorization: `Bearer ${token}` } }).catch(() => null);
    if (res?.ok) setItems((xs) => xs?.filter((x) => x.id !== id) ?? null);
  };
  return (
    <div>
      <div className="mb-3 flex items-center gap-3 text-sm">
        <span className="flex-1 text-neutral-600 dark:text-neutral-400">{items ? `${items.length} message${items.length === 1 ? '' : 's'}, newest first` : error ? '' : 'Loading…'}</span>
        <button onClick={load} className="inline-flex items-center gap-1 rounded-full border border-rule px-3 py-1.5 font-semibold dark:border-rule-dark">
          <RefreshCw size={14} /> Refresh
        </button>
      </div>
      {error && <p className="mb-3 text-sm text-red-700 dark:text-red-300">{error}</p>}
      {items?.length === 0 && <p className="rounded-xl border-2 border-dashed border-rule p-8 text-center text-neutral-500 dark:border-rule-dark">No feedback yet.</p>}
      <ul className="space-y-3">
        {items?.map((f) => (
          <li key={f.id} className="rounded-xl border border-rule bg-white p-4 dark:border-rule-dark dark:bg-night-2">
            <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-neutral-500">
              <span className="rounded-full bg-neutral-100 px-2 py-0.5 font-semibold text-ink dark:bg-neutral-800 dark:text-white">{KIND_LABEL[f.kind] ?? f.kind}</span>
              <span className="font-semibold">{f.username}</span>
              <span>{new Date(f.at).toLocaleString('en-AU', { dateStyle: 'medium', timeStyle: 'short' })}</span>
              {f.page && <span className="truncate">on {f.page}</span>}
              <button onClick={() => remove(f.id)} className="ml-auto rounded-full p-1.5 hover:bg-neutral-100 dark:hover:bg-neutral-800" aria-label="Delete this feedback">
                <Trash2 size={15} />
              </button>
            </div>
            <p className="text-sm whitespace-pre-wrap">{f.text}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Owner-only page at #/feedback-inbox. Needs the ADMIN_TOKEN secret; the token is kept only for this browser tab. */
export function FeedbackInbox() {
  const [token, setToken] = useState(() => sessionStorage.getItem('dailyfiling:admin') ?? '');
  const [draft, setDraft] = useState('');
  const [denied, setDenied] = useState(false);
  const lock = useCallback(() => {
    sessionStorage.removeItem('dailyfiling:admin');
    setToken('');
  }, []);
  const onDenied = useCallback(() => {
    lock();
    setDenied(true);
  }, [lock]);

  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <a href="#/" className="mb-4 inline-flex items-center gap-1 text-sm font-semibold">
        <ArrowLeft size={16} /> Home
      </a>
      <h1 className="mb-4 flex items-center gap-2 font-serif text-3xl font-black">
        <Inbox size={26} /> Feedback inbox
      </h1>
      {!token ? (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            sessionStorage.setItem('dailyfiling:admin', draft.trim());
            setDenied(false);
            setToken(draft.trim());
            setDraft('');
          }}
        >
          <p className="text-sm text-neutral-600 dark:text-neutral-400">For the site owner. Enter your ADMIN_TOKEN (the secret set in Cloudflare). It’s kept only until you close this tab. (Or use the Admin panel in the Clubhouse.)</p>
          <input type="password" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="ADMIN_TOKEN" autoComplete="off" className="w-full rounded-lg border border-rule bg-white p-3 dark:border-rule-dark dark:bg-night-2" />
          {denied && <p className="text-sm text-red-700 dark:text-red-300">That token isn’t right. Use the ADMIN_TOKEN value from Cloudflare.</p>}
          <button className="rounded-full bg-ink px-6 py-2.5 font-bold text-white disabled:opacity-40 dark:bg-white dark:text-ink" disabled={!draft.trim()}>
            Open inbox
          </button>
        </form>
      ) : (
        <>
          <button onClick={lock} className="mb-3 rounded-full border border-rule px-3 py-1.5 text-sm font-semibold dark:border-rule-dark">
            Lock
          </button>
          <FeedbackList token={token} onDenied={onDenied} />
        </>
      )}
    </div>
  );
}
