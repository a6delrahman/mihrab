// The notebook: notes on what the person read or learned, each linked to the
// verses, hadith and commentary it is about, or to the chat it came from.
// Notes are kept on the server (HelixDB), beside the chat history.
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Check, MessageSquare, NotebookPen, Plus, Search, Trash2, X } from "lucide-react";
import type { Lang, Note, NoteRef } from "../../../../packages/shared/src/mihrab";
import { createNote, deleteNote, getNote, listNotes, updateNote } from "./api";
import type { Strings } from "./i18n";
import { citationLabel } from "./sources";
import { VoiceButton } from "./voice";

const NOTES_KEY = ["mihrab-notes"];
const refKey = (r: NoteRef) => (r.kind === "node" ? r.id : `chat:${r.conversationId}:${r.question}`);

function RefChip(props: { item: NoteRef; t: Strings; onOpen?: (r: NoteRef) => void; onRemove?: () => void }) {
  const { item, t } = props;
  const label = item.kind === "node" ? item.title : item.question;
  const canOpen = !!props.onOpen && (item.kind === "node" || !!item.conversationId);
  return (
    <span className={`mh-ref-chip is-${item.kind}`}>
      <button type="button" disabled={!canOpen} onClick={() => canOpen && props.onOpen!(item)} title={item.kind === "node" ? item.id : t.fromChat}>
        {item.kind === "node" ? <BookOpen size={12} aria-hidden /> : <MessageSquare size={12} aria-hidden />}
        <span dir="auto">{label.length > 70 ? label.slice(0, 68) + "…" : label}</span>
        {item.kind === "node" && <code>{citationLabel(item.id)}</code>}
      </button>
      {props.onRemove && (
        <button type="button" className="mh-ref-chip__x" onClick={props.onRemove} aria-label={t.removeRef} title={t.removeRef}>
          <X size={12} />
        </button>
      )}
    </span>
  );
}

// ---------- quick composer, from a source or an answer ----------
type ComposerApi = { open: (refs: NoteRef[], body?: string) => void };
const ComposerContext = createContext<ComposerApi | null>(null);
export const useNoteComposer = () => useContext(ComposerContext);

export function NoteComposerProvider(props: { lang: Lang; t: Strings; onOpenNote: (id: string) => void; children: ReactNode }) {
  const { t } = props;
  const [state, setState] = useState<{ refs: NoteRef[]; body: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const queryClient = useQueryClient();
  const api: ComposerApi = {
    open: (refs, body = "") => {
      setState({ refs, body });
      setSavedId(null);
      setError(null);
      setTimeout(() => field.current?.focus(), 0);
    },
  };
  useEffect(() => {
    if (!state) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setState(null);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [!!state]);
  async function save() {
    if (!state || (!state.body.trim() && !state.refs.length)) return;
    setSaving(true);
    setError(null);
    try {
      const note = await createNote({ body: state.body, refs: state.refs });
      setSavedId(note.id);
      void queryClient.invalidateQueries({ queryKey: NOTES_KEY });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <ComposerContext.Provider value={api}>
      {props.children}
      {state && (
        <section className="mh-note-drawer" role="dialog" aria-label={t.addNote}>
          <header>
            <strong>
              <NotebookPen size={15} aria-hidden /> {t.addNote}
            </strong>
            <button type="button" className="mh-icon-btn" onClick={() => setState(null)} aria-label={t.closeLabel} title={t.closeLabel}>
              <X size={16} />
            </button>
          </header>
          {savedId ? (
            <div className="mh-note-drawer__saved">
              <p>
                <Check size={15} aria-hidden /> {t.noteSaved}
              </p>
              <button
                type="button"
                className="mh-btn"
                onClick={() => {
                  setState(null);
                  props.onOpenNote(savedId);
                }}
              >
                {t.openNote}
              </button>
            </div>
          ) : (
            <>
              {state.refs.length > 0 && (
                <div className="mh-ref-list" aria-label={t.linkedTo}>
                  {state.refs.map((r, i) => (
                    <RefChip key={refKey(r)} item={r} t={t} onRemove={() => setState({ ...state, refs: state.refs.filter((_, j) => j !== i) })} />
                  ))}
                </div>
              )}
              <div className="mh-note-drawer__field">
                <textarea
                  ref={field}
                  value={state.body}
                  dir="auto"
                  rows={5}
                  placeholder={t.noteBodyPh}
                  aria-label={t.noteBodyPh}
                  onChange={(e) => setState({ ...state, body: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void save();
                  }}
                />
                <VoiceButton value={state.body} onChange={(body) => setState((s) => (s ? { ...s, body } : s))} lang={props.lang} t={t} />
              </div>
              {error && <p className="mh-error">{error}</p>}
              <footer>
                <button type="button" className="mh-btn" disabled={saving || (!state.body.trim() && !state.refs.length)} onClick={() => void save()}>
                  {saving ? t.saving : t.saveNote}
                </button>
              </footer>
            </>
          )}
        </section>
      )}
    </ComposerContext.Provider>
  );
}

// ---------- the notebook view ----------
function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}
const when = (iso: string, lang: Lang) =>
  new Date(iso).toLocaleDateString(lang === "ar" ? "ar" : lang === "de" ? "de-CH" : "en-GB", { day: "numeric", month: "short", year: "numeric" });

export function Notebook(props: {
  noteId: string | null;
  lang: Lang;
  t: Strings;
  onOpenNote: (id: string | null) => void;
  onOpenRef: (r: NoteRef) => void;
}) {
  const { t } = props;
  const [search, setSearch] = useState("");
  const q = useDebounced(search, 250);
  const queryClient = useQueryClient();
  const notes = useQuery({ queryKey: [...NOTES_KEY, q.trim()], queryFn: () => listNotes(q), placeholderData: (p) => p });
  const [creating, setCreating] = useState(false);
  async function newNote() {
    setCreating(true);
    try {
      const n = await createNote({ body: "", refs: [] });
      await queryClient.invalidateQueries({ queryKey: NOTES_KEY });
      props.onOpenNote(n.id);
    } finally {
      setCreating(false);
    }
  }
  const unavailable = notes.error && /not available|501/i.test(String((notes.error as Error).message));
  return (
    <div className="mh-notebook">
      <aside className="mh-notebook__list" aria-label={t.navNotebook}>
        <div className="mh-notebook__tools">
          <label className="mh-search-field">
            <Search size={15} aria-hidden />
            <input value={search} dir="auto" placeholder={t.searchNotes} aria-label={t.searchNotes} onChange={(e) => setSearch(e.target.value)} />
          </label>
          <button type="button" className="mh-btn" onClick={() => void newNote()} disabled={creating || !!unavailable}>
            <Plus size={15} /> {t.newNote}
          </button>
        </div>
        {unavailable && <p className="mh-warning">{t.notebookUnavailable}</p>}
        {notes.error && !unavailable && <p className="mh-error">{String((notes.error as Error).message)}</p>}
        {notes.data && !notes.data.length && <p className="mh-muted mh-notebook__empty">{t.noNotes}</p>}
        <ul>
          {notes.data?.map((n) => (
            <li key={n.id}>
              <button type="button" className={n.id === props.noteId ? "is-on" : ""} aria-current={n.id === props.noteId ? "page" : undefined} onClick={() => props.onOpenNote(n.id)}>
                <strong dir="auto">{n.title}</strong>
                {n.excerpt && n.excerpt !== n.title && <span dir="auto">{n.excerpt}</span>}
                <small>
                  {when(n.updatedAt, props.lang)}
                  {n.refs > 0 && ` · ${t.linkedTo}: ${n.refs}`}
                </small>
              </button>
            </li>
          ))}
        </ul>
      </aside>
      <section className="mh-notebook__page">
        {props.noteId ? (
          <NoteEditor key={props.noteId} id={props.noteId} lang={props.lang} t={t} onOpenRef={props.onOpenRef} onDeleted={() => props.onOpenNote(null)} />
        ) : (
          <div className="mh-notebook__blank">
            <NotebookPen size={40} aria-hidden />
            <p>{t.pickNote}</p>
          </div>
        )}
      </section>
    </div>
  );
}

type Draft = { title: string; body: string; refs: NoteRef[] };
function NoteEditor(props: { id: string; lang: Lang; t: Strings; onOpenRef: (r: NoteRef) => void; onDeleted: () => void }) {
  const { t } = props;
  const queryClient = useQueryClient();
  const loaded = useQuery({ queryKey: ["mihrab-note", props.id], queryFn: () => getNote(props.id), staleTime: Infinity, gcTime: 0, retry: false });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [autoTitle, setAutoTitle] = useState("");
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [confirming, setConfirming] = useState(false);
  // The fields changed since the last save, sent together after a pause.
  const pending = useRef<Partial<Draft>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const id = props.id;
  useEffect(() => {
    const n = loaded.data;
    if (!n || draft) return;
    setDraft({ title: n.titled ? n.title : "", body: n.body, refs: n.refs });
    setAutoTitle(n.titled ? "" : n.title);
  }, [loaded.data]);
  async function flush() {
    clearTimeout(timer.current);
    const patch = pending.current;
    if (!Object.keys(patch).length) return;
    pending.current = {};
    setStatus("saving");
    try {
      const n: Note = await updateNote(id, patch);
      setAutoTitle(n.titled ? "" : n.title);
      setStatus("saved");
      void queryClient.invalidateQueries({ queryKey: NOTES_KEY });
    } catch {
      pending.current = { ...patch, ...pending.current };
      setStatus("error");
    }
  }
  // Save what is left when the note closes.
  useEffect(() => () => void flush(), []);
  function change(patch: Partial<Draft>) {
    setDraft((d) => (d ? { ...d, ...patch } : d));
    pending.current = { ...pending.current, ...patch };
    setStatus("saving");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 800);
  }
  async function remove() {
    clearTimeout(timer.current);
    pending.current = {};
    await deleteNote(id);
    await queryClient.invalidateQueries({ queryKey: NOTES_KEY });
    props.onDeleted();
  }

  if (loaded.error) return <p className="mh-error">{String((loaded.error as Error).message)}</p>;
  if (!draft || !loaded.data) return <p className="mh-empty-pane">…</p>;
  return (
    <article className="mh-note">
      <header className="mh-note__head">
        <input
          className="mh-note__title"
          value={draft.title}
          dir="auto"
          placeholder={autoTitle || t.noteTitlePh}
          aria-label={t.noteTitlePh}
          onChange={(e) => change({ title: e.target.value })}
        />
        <span className={`mh-note__status is-${status}`} aria-live="polite">
          {status === "saving" ? t.saving : status === "saved" ? t.saved : status === "error" ? t.error : ""}
        </span>
        {confirming ? (
          <span className="mh-note__confirm">
            {t.deleteNoteConfirm}
            <button type="button" className="mh-btn is-danger" onClick={() => void remove()}>
              {t.deleteNote}
            </button>
            <button type="button" className="mh-linklike" onClick={() => setConfirming(false)}>
              {t.cancel}
            </button>
          </span>
        ) : (
          <button type="button" className="mh-icon-btn" onClick={() => setConfirming(true)} aria-label={t.deleteNote} title={t.deleteNote}>
            <Trash2 size={16} />
          </button>
        )}
      </header>
      <p className="mh-muted mh-note__dates">{when(loaded.data.createdAt, props.lang)}</p>
      {draft.refs.length > 0 && (
        <div className="mh-ref-list">
          <span className="mh-ref-list__label">{t.linkedTo}:</span>
          {draft.refs.map((r, i) => (
            <RefChip key={refKey(r)} item={r} t={t} onOpen={props.onOpenRef} onRemove={() => change({ refs: draft.refs.filter((_, j) => j !== i) })} />
          ))}
        </div>
      )}
      <div className="mh-note__body">
        <textarea
          value={draft.body}
          dir="auto"
          placeholder={t.noteBodyPh}
          aria-label={t.noteBodyPh}
          autoFocus={!draft.body}
          onChange={(e) => change({ body: e.target.value })}
          onBlur={() => void flush()}
        />
        <VoiceButton value={draft.body} onChange={(body) => change({ body })} lang={props.lang} t={t} />
      </div>
    </article>
  );
}
