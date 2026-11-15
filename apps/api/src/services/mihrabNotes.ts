// Mihrab's notebook: notes on what was read or learned, kept in Foundry's
// store (HelixDB) beside the chat history, each with links back to its
// sources or chat.
import type {
  Note,
  NoteRef,
  NoteSummary,
} from "../../../../packages/shared/src/mihrab.js";
import type { Resource } from "../../../../packages/shared/src/index.js";
import { AppError } from "../security.js";
import { resource, transaction, type Store } from "../store.js";
import { HISTORY_SCOPE } from "./mihrabHistory.js";

const NOTE = "mihrabNote";
// A note without a title is named after its first line.
export const noteTitle = (title: string | undefined, body: string, refs: NoteRef[]) => {
  const t = title?.trim();
  if (t) return t;
  const first = body.split("\n").find((l) => l.trim())?.trim();
  if (first) return first.length > 80 ? first.slice(0, 78).replace(/\s+\S*$/, "") + "…" : first;
  const ref = refs[0];
  return ref ? (ref.kind === "node" ? ref.title : ref.question.slice(0, 80)) : "Untitled note";
};
const note = (r: Resource): Note => ({
  id: r.id,
  title: r.name,
  titled: !!r.data.titled,
  body: r.data.body || "",
  refs: r.data.refs || [],
  createdAt: r.createdAt,
  updatedAt: r.updatedAt,
});
const summary = (r: Resource): NoteSummary => ({
  id: r.id,
  title: r.name,
  excerpt: String(r.data.body || "").replace(/\s+/g, " ").trim().slice(0, 160),
  refs: (r.data.refs || []).length,
  createdAt: r.createdAt,
  updatedAt: r.updatedAt,
});

export class MihrabNotes {
  constructor(private store: Store) {}

  async list(search?: string): Promise<NoteSummary[]> {
    const q = search?.trim().toLowerCase();
    return (await this.store.list(HISTORY_SCOPE, NOTE))
      .filter(
        (r) =>
          !q ||
          r.name.toLowerCase().includes(q) ||
          String(r.data.body || "").toLowerCase().includes(q) ||
          (r.data.refs as NoteRef[] | undefined)?.some((x) => (x.kind === "node" ? x.title : x.question).toLowerCase().includes(q)),
      )
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map(summary);
  }

  async get(id: string) {
    const r = await this.store.get(HISTORY_SCOPE, id);
    if (r?.kind !== NOTE) throw new AppError(404, "Note not found");
    return note(r);
  }

  async create(input: { title?: string; body: string; refs: NoteRef[] }) {
    const r = await transaction(this.store, HISTORY_SCOPE, async (tx) =>
      tx.put(
        resource(HISTORY_SCOPE, NOTE, noteTitle(input.title, input.body, input.refs), {
          body: input.body,
          refs: input.refs,
          titled: !!input.title?.trim(),
        }),
      ),
    );
    return note(r);
  }

  async update(id: string, patch: { title?: string; body?: string; refs?: NoteRef[] }) {
    return transaction(this.store, HISTORY_SCOPE, async (tx) => {
      const r = await tx.get(id);
      if (r?.kind !== NOTE) throw new AppError(404, "Note not found");
      const body = patch.body ?? r.data.body ?? "";
      const refs = patch.refs ?? r.data.refs ?? [];
      // An explicit title stays; an untitled note follows its first line.
      const title = patch.title !== undefined ? noteTitle(patch.title, body, refs) : r.data.titled ? r.name : noteTitle(undefined, body, refs);
      return note(
        tx.put({
          ...r,
          name: title,
          data: { ...r.data, body, refs, titled: patch.title !== undefined ? !!patch.title.trim() : r.data.titled },
          revision: r.revision + 1,
          updatedAt: new Date().toISOString(),
        }),
      );
    });
  }

  async remove(id: string) {
    await transaction(this.store, HISTORY_SCOPE, async (tx) => {
      const r = await tx.get(id);
      if (r?.kind !== NOTE) throw new AppError(404, "Note not found");
      tx.delete(id);
    });
  }
}
