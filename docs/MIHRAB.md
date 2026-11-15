# Mihrab (مِحْرَاب)

Mihrab is a grounded Islamic knowledge workspace built into this Helix Foundry checkout. It answers questions from a fixed corpus, the **Ring 1 golden corpus**, by following the links between sources (verse → commentary → hadith → topic) before any model is called; the code calls this multi-hop graph retrieval, and the app calls it the **source map**. Every statement cites the node it rests on, and Qur'an and hadith texts are always shown verbatim from the corpus, never written by a model.

Open it at **http://localhost:5173/mihrab** (development) or **http://localhost:3001/mihrab** (Docker).

## Quick start

```sh
pnpm install
./scripts/setup.sh               # .env with Foundry's keys; never overwrites an existing one
pnpm mihrab:seed                 # corpus (if missing) → DuckDB catalog → embeddings
pnpm dev                         # needs the development HelixDB (AGENTS.md → Development setup)
```

- `pnpm mihrab:seed --rebuild --full` re-fetches the corpus with every HadeethEnc item. Without `--full`, the builder keeps its original cap of 300 items.
- `pnpm mihrab:seed --no-embed` skips embeddings. Retrieval then uses BM25 only, and the UI says so.
- `pnpm mihrab:seed --foundry [--publish]`, with the app running, registers Ring 1 in a Foundry workspace named "Mihrab — Ring 1" as HelixDB object types and relationships. Without `--publish`, it leaves a validated proposal for you to review under Reviews.
- `pnpm mihrab:palette [image-url]` regenerates `apps/web/src/styles/mihrab-theme.css` from the reference image.

Embeddings need `ollama pull nomic-embed-text-v2-moe`. The model is multilingual, so German and Arabic questions reach English passages. The run is resumable: re-running `pnpm mihrab:seed` continues where it stopped.

Rebuilding the catalog needs a write lock on the DuckDB file, so stop `pnpm dev` first. The seed skips the rebuild when the catalog is newer than every Parquet table, which is why `--foundry` works while the app is running.

### Models

Set these in `.env` (Compose passes them to the app container):

| Variable                    | Meaning                                                                                                                                                                                         |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AZURE_FOUNDRY_ENDPOINT`    | The Azure AI Foundry resource, as `https://NAME.services.ai.azure.com` or any of its API URLs (`…/anthropic/v1/messages`, `…/models`, `…/openai/v1`). HTTPS only.                             |
| `AZURE_FOUNDRY_API_KEY`     | Never logged. Redirects are refused, so the key cannot be forwarded.                                                                                                                            |
| `AZURE_FOUNDRY_DEPLOYMENTS` | Comma-separated deployment names. Names containing `claude` go through Anthropic's Messages API (the official `@anthropic-ai/foundry-sdk`); the rest use chat completions on the same resource. |
| `AZURE_FOUNDRY_API_VERSION` | For chat-completions deployments. Default `2024-10-21`.                                                                                                                                         |
| `MIHRAB_CLAUDE_EFFORT`      | Optional effort for Claude (`low` … `max`). Unset uses the model's default.                                                                                                                     |
| `MIHRAB_DEFAULT_PROVIDER` / `MIHRAB_DEFAULT_MODEL` | The model to preselect.                                                                                                                                                  |

Claude runs with adaptive thinking. Its reasoning is never shown; the UI shows a "reasoning…" phase. The system prompt is sent as a cached block, and a refusal (`stop_reason: refusal`) is reported as an error rather than as an empty answer.

Ollama models are detected from `/api/tags` at `OLLAMA_URL` (`MODEL_ENDPOINT` in Docker). For thinking models (qwen3), the router asks Ollama to keep reasoning out of the answer, since some builds reason even with `think: false`.

### Embeddings

| Variable                              | Meaning                                                                       |
| ------------------------------------- | ----------------------------------------------------------------------------- |
| `MIHRAB_EMBED_PROVIDER`               | `ollama` (default, `nomic-embed-text-v2-moe`) or `azure_foundry`             |
| `AZURE_FOUNDRY_EMBEDDINGS_ENDPOINT`   | The resource, for example `https://NAME.services.ai.azure.com`               |
| `AZURE_FOUNDRY_EMBEDDINGS_KEY`        | Its key                                                                       |
| `AZURE_FOUNDRY_EMBEDDINGS_DEPLOYMENT` | The deployment name (not the model name), for example `embedding`            |
| `AZURE_FOUNDRY_EMBEDDINGS_DIMENSIONS` | Default `1024` (text-embedding-3 shortens vectors); `full` keeps the model's size |

Build an embedder's vectors with `pnpm mihrab:seed --embed-provider azure_foundry` (or `ollama`). Each embedder writes to its own folder under `data/ring1_golden_corpus/embeddings/`, so both can exist at once. The app searches the vectors of `MIHRAB_EMBED_PROVIDER`, and answers say "BM25 only" until those vectors exist. Questions are embedded with the same embedder at query time, so with Azure every question makes one embeddings call.

### Measuring retrieval

`pnpm mihrab:eval [--misses]` scores Stage 1 on `scripts/mihrab_eval_set.json`: 46 questions in English, German and Arabic, each with the nodes it should find. It reports BM25 alone, and each built embedder alone and fused with BM25, as Hit@3, Hit@10, MRR and recall (overall and per language). A Tafsir passage that explains a gold ayah counts as finding it, because Stage 2 brings the ayah along. `--misses` lists what each setup failed to find. Extend the set when you change retrieval; it is a small, hand-checked set, so treat differences of one or two questions as noise.

## Swiss directory (Ask a Local Expert)

`python3 scripts/ingest_swiss_directory.py` builds `swiss_institutions`: 12 curated federations, chaplaincies and institutes plus named mosques from OpenStreetMap. Canton, city and postcode missing in OpenStreetMap are filled from the coordinates with Nominatim; the results are cached in `data/ring1_golden_corpus/cache/nominatim.json`.

- **Output.** It writes Parquet and JSONL and registers the table in `ring1_knowledge.duckdb`, and a catalog rebuild keeps it.
- **While the app runs.** Use `--skip-duckdb` while the app has the database open, then stop the app for the moment `--register-only` takes.
- **Accuracy.** OpenStreetMap entries are tier `osm_community`, with assumed languages (de, fr, ar). The curated entries' contact details come from the script as written and have not been checked against the organisations.

### In the app

- **Opening the finder.** **🕌 Ask a Local Expert (CH)** in the top bar opens the finder, as does the banner under an answer that needs a human scholar.
- **Finding someone.** Search by PLZ or city (every word must match, accents ignored), use **📍 Near me** (the browser's location, sent only to this computer's API), or filter by type and by "only with contact details".
- **Contacting them.** Each card offers Call (`tel:`), Website, and **Email my question** (`mailto:`). The email is pre-filled in the interface language with the question and the answer's cited sources and node ids, and opens in the person's own mail app. Mihrab sends nothing.
- **When the banner appears.** The model sets `"requires_human_scholar"` and `"escalation_reason"` in a `<mihrab_meta>` line at the end of its reply, which the server removes from the stream and reports in the `done` event as `escalation`. When a model omits the line, the personal-ruling detector decides instead (`source: "detector"`).
- **The API.** `GET /api/experts/switzerland?lat=&lon=&q=&type=&only_with_contact=` sorts by Haversine `distance_km` when coordinates are given; otherwise curated entries come first, then by city.

## Library

**Library** in the top bar (`/mihrab/library`) has six books: the Qur'an (by surah), Tafsir Ibn Kathir (by surah, each passage beside the verses it covers), HadeethEnc (by subject), and Sahih al-Bukhari, Sahih Muslim and an-Nawawi's Forty (by book).

- **Same text as answers.** Every text is served verbatim from the corpus, the same records answers cite.
- **The reader.** It has a contents sidebar with per-chapter progress, an estimate of the reading time left, bookmarks, search within the book, text size and an Arabic toggle, previous and next chapter, and full screen.
- **Asking from the reader.** ✦ **Summarize** and **Ask about this chapter** send a question to the Ask view, and every verse or hadith has its own *Ask about this*. In the Ask view, the source inspector's **Open in Library** opens the passage in context.
- **Stored in this browser.** Progress counts only passages that were actually on screen; jumping to a verse does not mark the chapter read. Progress, bookmarks and the last position are kept in this browser's local storage.
- **Book names.** Bukhari's and Muslim's book (kitab) names come from `collection_books` (`python3 scripts/ingest_ring1.py --books-only` backfills it for an existing corpus). Each hadith is placed by its own reference, since the source's book ranges overlap. Six Bukhari hadiths have no book in the source and are not shown in the reader.

API: `GET /api/mihrab/library`, `GET /api/mihrab/library/:book`, `GET /api/mihrab/library/:book/:chapter?offset=&around=NODE_ID`, `GET /api/mihrab/library/:book/search?q=`, and `GET /api/mihrab/locate/:nodeId`.

## Chat history

The Ask view's sidebar lists saved chats, newest first, grouped by day. You can search them (titles and questions), rename or delete them, and start a new chat. Each chat has its own address (`/mihrab/c/<id>`). The sidebar collapses to a narrow strip and opens as a drawer on small screens.

- **Where chats are kept.** They are stored in Foundry's store (HelixDB in Docker), in a `mihrab` scope of their own, so they are in Foundry's backups.
- **What is saved.** The server saves each answer when its stream ends, whether it finished, failed or was stopped, even if the page was closed meanwhile.
- **What a turn keeps.** The question, the answer, the model, timings, the citation checks and the retrieval trace. Source texts are not stored; reopening a chat rebuilds them verbatim from the corpus by node id.
- **Context.** For a saved chat, the server gives the model the last three finished turns, read from the store. A follow-up that is short or refers back ("…about its virtue?") is searched together with the previous question.

API: `GET /api/mihrab/conversations?q=`, `GET /api/mihrab/conversations/:id`, `PATCH /api/mihrab/conversations/:id` (`{ title }`), `DELETE /api/mihrab/conversations/:id`. `POST /api/mihrab/ask` takes an optional `conversationId`, and its first event is `conversation` (`{ id, title, created }`).

## Source map and connections

The Ask view's right-hand pane has two tabs. **Source map** draws everything found for the selected answer, in columns: what the search found directly, what those sources link to, and the surahs and topics they belong to. **Source inspector** shows one source verbatim, and above it a **Connections** graph: the source in the middle and its direct links around it (the commentary that explains it, the verses it cites, its surah or topic). Click a card to open that source. A source with more than 24 links shows the first 24, explaining links first, and says how many more there are.

## Notebook

**Notebook** (`/mihrab/notebook`) keeps your own notes on what you read or learned. Start one with **New note**, or with **Add note** on a verse or hadith in the Library, in the Source inspector, or under an answer. A note from an answer links to the chat and to up to four verses and hadith the answer cited. Links open the source in the Library, or the chat.

- Notes save on their own as you type (after a short pause, and when you leave the note). Untitled notes are named after their first line.
- The body has a microphone, like every other text field.
- Search covers titles, text and the titles of linked sources.
- Notes are stored beside the chat history in Foundry's store (the `mihrab` scope in HelixDB), so they are in Foundry's backups.

API: `GET /api/mihrab/notes?q=`, `POST /api/mihrab/notes` (`{ title?, body, refs }`), `GET`, `PATCH` (any of `title`, `body`, `refs`; fields left out are kept) and `DELETE /api/mihrab/notes/:id`. A ref is `{ kind: "node", id, title }` or `{ kind: "chat", conversationId, question }`.

## Prayer times

The clock in the top bar shows the time where you are, the next prayer and how long until it. Open it to choose your place: every Swiss cantonal capital and the larger towns, **Other city…** (any city and country), or **My location** (the browser asks first). The panel lists Fajr, Sunrise, Dhuhr, Asr, Maghrib and Isha, and the Hijri date. After Isha it shows tomorrow's Fajr. The choices are kept in the browser (`mihrab.prayer`).

- **Source.** Times come from the AlAdhan API (api.aladhan.com, run by Islamic Network), a free and widely used public service, through `GET /api/prayer-times`. The server asks AlAdhan once per place, day and method and keeps the answer for 12 hours. Only the place's coordinates, or the city and country, are sent.
- **Method.** Muslim World League is the default. You can choose UOIF (France), Diyanet (Türkiye, which many Swiss Turkish mosques follow), ISNA, Egypt, Umm al-Qura or Moonsighting Committee, and the Hanafi Asr time.
- **Caveat.** Calculated times can differ from a mosque's own timetable by a few minutes, especially Fajr and Isha in summer at Swiss latitudes. The panel says so: where a mosque publishes a timetable, follow it.

API: `GET /api/prayer-times?lat=&lon=&tz=` or `?city=&country=`, plus optional `method` (3, 12, 13, 2, 5, 4 or 15), `school` (`standard` or `hanafi`) and `date` (`YYYY-MM-DD`). It returns `{ date, timezone, timings, hijri, method, school, location, source }`, or 502 when AlAdhan cannot be reached.

## Voice input

Every place a question is typed has a microphone: the Ask composer, the reader's ask box and the book search. Speech is transcribed by the browser's Web Speech API in the interface language (en-US, de-DE, ar-SA) into the text field, for you to review and send. Answers are always text.

The Web Speech API works in Chrome, Edge and Safari; elsewhere the button is disabled with an explanation. In Chrome and Edge, the browser vendor's speech service does the recognition, so audio leaves the computer. Safari on macOS can recognise speech on the device.

## Theme

`pnpm mihrab:palette` extracts light mode from the stone-and-cobalt reference image and dark mode from `docs/assets/mihrab-palette-dark.jpg` (a blue tiled mihrab: lapis navy, turquoise, cobalt and calligraphy gold). It checks WCAG contrast and writes `apps/web/src/styles/mihrab-theme.css`. Pass `--dark PATH_OR_URL` to use another image for dark mode.

## Architecture

| Piece                         | Where                                                                                    |
| ----------------------------- | ---------------------------------------------------------------------------------------- |
| Corpus builder (Python)       | `scripts/ingest_ring1.py` → `data/ring1_golden_corpus/{parquet,jsonl}/`, `ring1_knowledge.duckdb` |
| Ontology, contract, citations | `packages/shared/src/mihrab.ts`                                                          |
| DuckDB catalog + BM25         | `services/executor/src/mihrab-catalog.ts`                                                |
| Embeddings (Parquet parts)    | `services/executor/src/mihrab-vectors.ts` → `data/ring1_golden_corpus/embeddings/<model>/` |
| Retrieval (3 stages)          | `apps/api/src/services/mihrabRetriever.ts`                                               |
| Prompt + answer checks        | `apps/api/src/services/mihrabPrompt.ts`                                                  |
| Azure Foundry / Ollama router | `apps/api/src/services/llmProviderRouter.ts`                                             |
| Routes                        | `apps/api/src/routes/mihrab.ts`                                                          |
| Foundry/HelixDB registration  | `apps/api/src/services/mihrabFoundry.ts`                                                 |
| Web workspace                 | `apps/web/src/mihrab/` (route `/mihrab`), theme `apps/web/src/styles/mihrab-theme.css`   |
| Library                       | `apps/api/src/services/mihrabLibrary.ts`, `apps/web/src/mihrab/library/`                 |
| Voice input                   | `apps/web/src/mihrab/voice.tsx`                                                          |
| Chat history                  | `apps/api/src/services/mihrabHistory.ts`, `apps/web/src/mihrab/History.tsx`              |
| Tests                         | `tests/mihrab.test.ts`                                                                   |

### Ontology

Nodes: `Surah`, `Ayah`, `TafsirEntry`, `HadeethEncItem`, `CanonicalHadith`, `Category`.
Edges: `BELONGS_TO_SURAH` (Ayah→Surah), `EXPLAINS_AYAH` (TafsirEntry→Ayah, `coverage` = `direct` | `passage`), `CITES_AYAH` (TafsirEntry→Ayah), `IN_CATEGORY` (HadeethEncItem→Category). The catalog stores the ontology itself in `mihrab_node_types` and `mihrab_edge_types`, with each type's immutable fields: `text_uthmani`, `translation_en`, `translation_de`, `matn_ar`, `matn_en` and `matn_de`.

Ibn Kathir comments on passages, so about 70% of ayahs have no entry of their own. The builder links each such ayah to the passage commentary that covers it (`coverage: passage`). Only Surah 105 (al-Fil) has no Tafsir in this edition, and Mihrab states that rather than hiding it.

In Foundry, relationships are column matches, so the many-to-many edges are link object types (`Tafsir Explanation`, `Tafsir Citation`, `Category Membership`), each with a relationship to both ends.

### Retrieval (before any model call)

1. **Hybrid entry points.** BM25 over per-language chunk indexes (English, German and Arabic Snowball stemmers; Arabic is searched without diacritics) is fused by reciprocal rank with vector similarity. Explicit references such as `2:255` or `Bukhari 1` are pinned.
2. **Graph expansion.** Every Ayah brings its TafsirEntry, and that commentary's cited ayahs (`CITES_AYAH`) each bring their own Tafsir. A TafsirEntry brings the ayahs it explains. Hadith bring their grade, attribution, Sharh, benefits and categories.
3. **Grounded synthesis.** The model reads the context and must cite `[node_id]`s from it. It presents verses and hadith only as `{{quote:node_id}}`, which the UI renders as Immutable Source Cards filled from the corpus.

Explorer mode uses a smaller context than Scholar mode.

After the answer, the server reports any citations not in the context, and any 8-word span of a primary text the model copied into its own prose. The UI shows both, and always shows verified cards for every cited verse and hadith.

**Fatwa guardrail.** The system prompt separates scholarship from personal rulings. For marriage, divorce, inheritance, oaths and the like, the model presents the texts and any recorded positions (ijma' / ikhtilaf) with citations, and advises consulting a qualified living scholar. Personal-ruling questions are also detected deterministically and show a notice above the answer.

### Hadith grades

HadeethEnc items carry their own grade. The canonical collections source (`fawazahmed0/hadith-api`) carries no per-hadith grades, so Bukhari and Muslim show **"Ṣaḥīḥ · collection"** (the collection's status), and Nawawi 40 shows "grade not recorded". The model is told not to assert a grade the data does not give.

## HTTP API

| Method / path                | Result                                                                                               |
| ---------------------------- | ---------------------------------------------------------------------------------------------------- |
| GET `/api/llm/models`        | `{ providers: [{ id, available, reason?, models }], default }`                                       |
| GET `/api/mihrab/status`     | Corpus counts, vector index, ontology                                                                |
| GET `/api/mihrab/nodes/:id`  | `{ source, neighbors, nodes, more }`: the source verbatim and up to 24 direct links                  |
| POST `/api/mihrab/retrieve`  | `{ question, lang?, persona }` → trace, sources, context (no model)                                  |
| POST `/api/mihrab/ask`       | `{ question, lang?, persona, provider, model, history? }` → server-sent events: `retrieval`, `phase`, `token`, `done` (usage, citation check, verbatim spans), `error` |

Notes, chats and prayer times are described in their sections above. These routes are not workspace-scoped (the corpus is read-only and shared) but are subject to Foundry's host and origin checks.
