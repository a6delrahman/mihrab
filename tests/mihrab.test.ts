import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { DuckDBInstance } from "@duckdb/node-api";
import {
  citedIds,
  detectLang,
  isPersonalRuling,
  nodeType,
  normalizeArabic,
  segment,
} from "../packages/shared/src/mihrab.js";
import {
  LLMProviderRouter,
  ThinkFilter,
  azureAnthropicBase,
  azureChatTarget,
  azureSettings,
  type ClaudeClient,
} from "../apps/api/src/services/llmProviderRouter.js";
import {
  azureEmbedder,
  azureEmbeddingsTarget,
  embedderFromEnv,
} from "../services/executor/src/mihrab-vectors.js";
import {
  excerpt,
  explicitRefs,
  fuse,
  isFollowUp,
  MihrabRetriever,
} from "../apps/api/src/services/mihrabRetriever.js";
import {
  DEEP_DIVE_MODE_PROMPT,
  EXPLORER_MODE_PROMPT,
  MIHRAB_CORE_RULES,
  MetaFilter,
  buildMessages,
  checkCitations,
  readMeta,
  verbatimSpans,
} from "../apps/api/src/services/mihrabPrompt.js";
import { AskSchema } from "../packages/shared/src/mihrab.js";
import { ExpertQuerySchema, findExperts } from "../apps/api/src/routes/experts.js";
import { MihrabCorpus } from "../apps/api/src/services/mihrabCorpus.js";
import { buildCatalog, splitText } from "../services/executor/src/mihrab-catalog.js";
import { ring1Bundle } from "../apps/api/src/services/mihrabFoundry.js";
import { MihrabLibrary } from "../apps/api/src/services/mihrabLibrary.js";
import { createApp } from "../apps/api/src/app.js";
import { PrayerQuerySchema, prayerTimes } from "../apps/api/src/routes/prayer.js";
import { PlaceQuerySchema, findPlaces } from "../apps/api/src/routes/places.js";
import { PlatformCommunity } from "../apps/api/src/services/platformCommunity.js";
import { PlatformEvents } from "../apps/api/src/services/platformEvents.js";
import { PlatformLearning } from "../apps/api/src/services/platformLearning.js";
import { PlatformPeople } from "../apps/api/src/services/platformPeople.js";
import { PlatformNikah } from "../apps/api/src/services/platformNikah.js";
import { LEARNING_PATHS, REVIEW_GAPS, ayahAudioUrl, isDue, schedule } from "../packages/shared/src/learning.js";
import { MemoryStore } from "../apps/api/src/store.js";
import { mergeRanges } from "../apps/web/src/mihrab/library/store.js";
import { composeHref } from "../apps/web/src/mihrab/ExpertFinderModal.js";
import { STRINGS } from "../apps/web/src/mihrab/i18n.js";
import { BundleSchema } from "../packages/shared/src/index.js";

// A stand-in for the Claude SDK client: replays stream events, then the final message.
const fakeClaude = (events: any[], final: any, seen: any[]) =>
  ((baseURL: string, apiKey: string) => ({
    messages: {
      stream: (params: any, options: any) => {
        seen.push({ baseURL, apiKey, params, options });
        return {
          async *[Symbol.asyncIterator]() {
            yield* events;
          },
          finalMessage: async () => final,
        };
      },
    },
  })) as unknown as (baseURL: string, apiKey: string) => ClaudeClient;

describe("citations", () => {
  it("splits prose, citation pills and quote cards", () => {
    const s = segment(
      "Allah is the Ever-Living [ayah:2:255; tafsir:ibn_kathir_en:2:255].\n{{quote:ayah:2:255}}\nSee [note] and [hadith:bukhari:1]",
    );
    expect(s.map((x) => x.kind)).toEqual(["text", "cite", "text", "quote", "text", "cite"]);
    expect(s[1]).toMatchObject({ ids: ["ayah:2:255", "tafsir:ibn_kathir_en:2:255"] });
    // "[note]" is not a node id, so it stays prose.
    expect((s[4] as any).text).toContain("[note]");
  });
  it("leaves an unfinished bracket from a stream as text", () => {
    expect(segment("Mercy [ayah:21:1").every((x) => x.kind === "text")).toBe(true);
  });
  it("separates cited ids that are in the context from invented ones", () => {
    const answer = "A [ayah:2:255] B [hadeethenc:99999999] {{quote:hadith:bukhari:1}}";
    expect(citedIds(answer)).toEqual(["ayah:2:255", "hadeethenc:99999999", "hadith:bukhari:1"]);
    expect(checkCitations(answer, new Set(["ayah:2:255", "hadith:bukhari:1"]))).toEqual({
      valid: ["ayah:2:255", "hadith:bukhari:1"],
      unknown: ["hadeethenc:99999999"],
    });
  });
  it("types node ids", () => {
    expect(nodeType("tafsir:ibn_kathir_en:2:255")).toBe("TafsirEntry");
    expect(nodeType("hadeethenc:3142")).toBe("HadeethEncItem");
    expect(nodeType("ayah:2")).toBeUndefined();
  });
});

describe("language and guardrails", () => {
  it("normalises Uthmani script for search", () => {
    expect(normalizeArabic("ٱلرَّحْمَٰنِ ٱلرَّحِيمِ")).toBe("الرحمن الرحيم");
    expect(normalizeArabic("إِلَىٰ")).toBe("الي");
  });
  it("detects the question's language", () => {
    expect(detectLang("Who was the first person to accept Islam?")).toBe("en");
    expect(detectLang("Was sagt der Islam über Geduld?")).toBe("de");
    expect(detectLang("ما فضل الصبر")).toBe("ar");
  });
  it("flags personal rulings, not general questions", () => {
    expect(isPersonalRuling("Can I divorce my husband if he doesn't pray?")).toBe(true);
    expect(isPersonalRuling("How is my late father's estate divided?")).toBe(true);
    expect(isPersonalRuling("Darf ich mich von meinem Ehemann scheiden lassen?")).toBe(true);
    expect(isPersonalRuling("What does the Qur'an say about divorce?")).toBe(false);
    expect(isPersonalRuling("I will read Surah al-Kahf on Friday")).toBe(false);
  });
  it("flags primary text copied into prose, but not quote cards", () => {
    const sources = {
      "ayah:1:2": {
        node_id: "ayah:1:2",
        type: "Ayah" as const,
        title: "Al-Fatiha 1:2",
        translation: { en: "[All] praise is [due] to Allah, Lord of the worlds and all that is in them" },
        meta: {},
      },
    };
    expect(verbatimSpans("{{quote:ayah:1:2}} It praises Allah [ayah:1:2].", sources)).toEqual([]);
    expect(verbatimSpans("It says praise is due to Allah Lord of the worlds and all that", sources)).toHaveLength(1);
  });
  it("builds the specification's prompts around the retrieved knowledge graph", () => {
    const [system, user] = buildMessages({
      question: "Q",
      lang: "de",
      persona: "explorer",
      fatwaSensitive: true,
      context: [{ id: "ayah:1:1", type: "Ayah", hop: 0, label: "x", body: "PRIMARY TEXT", notes: [] }],
      notes: ["BM25 only."],
      history: [],
    });
    expect(system.content.startsWith(MIHRAB_CORE_RULES)).toBe(true);
    expect(system.content).toContain(EXPLORER_MODE_PROMPT);
    expect(system.content).not.toContain(DEEP_DIVE_MODE_PROMPT);
    expect(system.content).toContain("German (Deutsch)");
    expect(system.content).toContain("<mihrab_meta>");
    expect(system.content).toContain("apply rule 5");
    expect(user.content).toContain('<retrieved_knowledge_graph nodes="1">');
    expect(user.content).toContain('<node id="ayah:1:1"');
    expect(user.content).toContain("BM25 only.");
    const [deep] = buildMessages({ question: "Q", lang: "en", persona: "scholar", fatwaSensitive: false, context: [], notes: [], history: [] });
    expect(deep.content).toContain(DEEP_DIVE_MODE_PROMPT);
    expect(deep.content).not.toContain("apply rule 5");
    // The specification's name for Deep-Dive mode is accepted.
    expect(AskSchema.parse({ question: "Q?", persona: "deep_dive", provider: "ollama", model: "m" }).persona).toBe("scholar");
  });
  it("keeps the metadata line out of the streamed answer, even split across chunks", () => {
    const f = new MetaFilter();
    const chunks = ["Mercy [ayah:21:107].\n<mihr", 'ab_meta>{"requires_human_scholar": true, ', '"escalation_reason": "Ask an imam."}</mihrab_meta>'];
    const shown = chunks.map((c) => f.push(c)).join("") + f.flush();
    expect(shown).toBe("Mercy [ayah:21:107].\n");
    expect(f.escalation).toEqual({ requiresHumanScholar: true, reason: "Ask an imam." });
    const plain = new MetaFilter();
    expect(plain.push("No metadata < here") + plain.flush()).toBe("No metadata < here");
    expect(plain.escalation).toBeNull();
    expect(readMeta("<mihrab_meta>not json</mihrab_meta>")).toBeNull();
  });
});

describe("LLM router", () => {
  it("builds the right Azure AI Foundry URL for each endpoint shape", () => {
    const v = "2024-10-21";
    expect(azureChatTarget({ endpoint: "https://r.openai.azure.com", apiVersion: v }, "gpt-4o")).toEqual({
      url: "https://r.openai.azure.com/openai/deployments/gpt-4o/chat/completions?api-version=2024-10-21",
      modelInBody: false,
    });
    expect(azureChatTarget({ endpoint: "https://r.services.ai.azure.com/models", apiVersion: "2024-05-01-preview" }, "DeepSeek-R1")).toEqual({
      url: "https://r.services.ai.azure.com/models/chat/completions?api-version=2024-05-01-preview",
      modelInBody: true,
    });
    expect(azureChatTarget({ endpoint: "https://r.openai.azure.com/openai/v1", apiVersion: v }, "gpt-4.1")).toEqual({
      url: "https://r.openai.azure.com/openai/v1/chat/completions",
      modelInBody: true,
    });
    expect(() => azureChatTarget({ endpoint: "http://r.openai.azure.com", apiVersion: v }, "x")).toThrow(/https/);
  });
  it("reads Azure settings only when complete", () => {
    expect(azureSettings({ AZURE_FOUNDRY_ENDPOINT: "https://r.openai.azure.com/" })).toBeNull();
    expect(
      azureSettings({
        AZURE_FOUNDRY_ENDPOINT: "https://r.openai.azure.com/",
        AZURE_FOUNDRY_API_KEY: "k",
        AZURE_FOUNDRY_DEPLOYMENTS: " gpt-4o, Phi-4 ,",
      }),
    ).toEqual({ endpoint: "https://r.openai.azure.com", apiKey: "k", apiVersion: "2024-10-21", deployments: ["gpt-4o", "Phi-4"] });
  });
  it("drops <think> blocks even when split across chunks", () => {
    const f = new ThinkFilter();
    const out = ["Hel", "lo <thi", "nk>secret</th", "ink> world", " <"].map((c) => f.push(c)).join("") + f.flush();
    expect(out).toBe("Hello  world <");
  });
  it("lists Azure deployments and chat-capable Ollama models", async () => {
    const http = (async (url: string) =>
      new Response(
        JSON.stringify({
          models: [
            { name: "qwen3:4b", capabilities: ["completion", "thinking"], details: { parameter_size: "4.0B" } },
            { name: "nomic-embed-text:latest", capabilities: ["embedding"] },
          ],
        }),
      )) as unknown as typeof fetch;
    const router = new LLMProviderRouter(
      { AZURE_FOUNDRY_ENDPOINT: "https://r.openai.azure.com", AZURE_FOUNDRY_API_KEY: "k", AZURE_FOUNDRY_DEPLOYMENTS: "gpt-4o" },
      "http://ollama",
      http,
    );
    const c = await router.listModels();
    expect(c.providers.map((p) => [p.id, p.models.map((m) => m.id)])).toEqual([
      ["azure_foundry", ["gpt-4o"]],
      ["ollama", ["qwen3:4b"]],
    ]);
    expect(c.default).toEqual({ provider: "azure_foundry", model: "gpt-4o" });
  });
  it("streams an Azure answer with usage, sending the key only as api-key", async () => {
    let seen: any;
    const sse = [
      { choices: [{ delta: { content: "Mercy " } }] },
      { choices: [{ delta: { content: "[ayah:21:107]" } }] },
      { choices: [], usage: { prompt_tokens: 10, completion_tokens: 4 } },
    ]
      .map((j) => `data: ${JSON.stringify(j)}\n\n`)
      .join("") + "data: [DONE]\n\n";
    const http = (async (url: string, init: any) => {
      seen = { url, init };
      return new Response(sse);
    }) as unknown as typeof fetch;
    const router = new LLMProviderRouter(
      { AZURE_FOUNDRY_ENDPOINT: "https://r.openai.azure.com", AZURE_FOUNDRY_API_KEY: "secret", AZURE_FOUNDRY_DEPLOYMENTS: "gpt-4o" },
      "http://ollama",
      http,
    );
    const parts = [];
    for await (const p of router.stream({ provider: "azure_foundry", model: "gpt-4o", messages: [{ role: "user", content: "q" }] }))
      parts.push(p);
    expect(parts).toEqual([
      { type: "token", text: "Mercy " },
      { type: "token", text: "[ayah:21:107]" },
      { type: "usage", promptTokens: 10, completionTokens: 4 },
    ]);
    expect(seen.init.headers["api-key"]).toBe("secret");
    expect(seen.init.redirect).toBe("error");
    expect(seen.url).not.toContain("secret");
  });
});

describe("Claude on Azure AI Foundry", () => {
  const env = {
    AZURE_FOUNDRY_ENDPOINT: "https://res.services.ai.azure.com/anthropic/v1/messages",
    AZURE_FOUNDRY_API_KEY: "secret",
    AZURE_FOUNDRY_DEPLOYMENTS: "claude-sonnet-5,chat-orchestrator",
  };

  it("routes each deployment on one resource", () => {
    expect(azureAnthropicBase(env.AZURE_FOUNDRY_ENDPOINT)).toBe("https://res.services.ai.azure.com/anthropic/");
    expect(azureChatTarget({ endpoint: env.AZURE_FOUNDRY_ENDPOINT, apiVersion: "2024-10-21" }, "chat-orchestrator").url).toBe(
      "https://res.services.ai.azure.com/openai/deployments/chat-orchestrator/chat/completions?api-version=2024-10-21",
    );
  });
  it("streams text, signals thinking, reports usage and sends the system prompt apart", async () => {
    const seen: any[] = [];
    const router = new LLMProviderRouter(env, "http://ollama", fetch, fakeClaude(
      [
        { type: "content_block_start", index: 0, content_block: { type: "thinking", thinking: "" } },
        { type: "content_block_delta", index: 0, delta: { type: "thinking_delta", thinking: "" } },
        { type: "content_block_delta", index: 1, delta: { type: "text_delta", text: "Mercy " } },
        { type: "content_block_delta", index: 1, delta: { type: "text_delta", text: "[ayah:21:107]" } },
      ],
      { stop_reason: "end_turn", usage: { input_tokens: 100, cache_read_input_tokens: 50, cache_creation_input_tokens: 0, output_tokens: 9 } },
      seen,
    ));
    const parts = [];
    for await (const p of router.stream({
      provider: "azure_foundry",
      model: "claude-sonnet-5",
      messages: [
        { role: "system", content: "rules" },
        { role: "user", content: "q" },
      ],
    }))
      parts.push(p);
    expect(parts).toEqual([
      { type: "thinking" },
      { type: "thinking" },
      { type: "token", text: "Mercy " },
      { type: "token", text: "[ayah:21:107]" },
      { type: "usage", promptTokens: 150, completionTokens: 9 },
    ]);
    expect(seen[0]).toMatchObject({
      baseURL: "https://res.services.ai.azure.com/anthropic/",
      apiKey: "secret",
      params: { model: "claude-sonnet-5", thinking: { type: "adaptive" }, messages: [{ role: "user", content: "q" }] },
    });
    expect(seen[0].params.system[0]).toMatchObject({ text: "rules", cache_control: { type: "ephemeral" } });
    expect(seen[0].params).not.toHaveProperty("temperature");
  });
  it("turns a refusal into a clear error", async () => {
    const router = new LLMProviderRouter(env, "http://ollama", fetch, fakeClaude([], { stop_reason: "refusal", usage: {} }, []));
    const run = async () => {
      for await (const _ of router.stream({ provider: "azure_foundry", model: "claude-sonnet-5", messages: [{ role: "user", content: "q" }] }));
    };
    await expect(run()).rejects.toThrow(/declined/);
  });
});

describe("Azure embeddings", () => {
  it("builds the deployments URL and picks the embedder from the environment", () => {
    expect(azureEmbeddingsTarget({ endpoint: "https://res.services.ai.azure.com", deployment: "embedding", apiVersion: "2024-10-21" })).toEqual({
      url: "https://res.services.ai.azure.com/openai/deployments/embedding/embeddings?api-version=2024-10-21",
      modelInBody: false,
    });
    const env = {
      AZURE_FOUNDRY_EMBEDDINGS_ENDPOINT: "https://res.services.ai.azure.com",
      AZURE_FOUNDRY_EMBEDDINGS_KEY: "k",
      AZURE_FOUNDRY_EMBEDDINGS_DEPLOYMENT: "embedding",
    };
    expect(embedderFromEnv(env).id).toBe("nomic-embed-text-v2-moe");
    expect(embedderFromEnv({ ...env, MIHRAB_EMBED_PROVIDER: "azure_foundry" }).id).toBe("azure-embedding-1024");
    expect(() => embedderFromEnv({ MIHRAB_EMBED_PROVIDER: "azure_foundry" })).toThrow(/AZURE_FOUNDRY_EMBEDDINGS/);
  });
  it("orders vectors by index, counts tokens and retries a rate limit", async () => {
    let calls = 0,
      body: any;
    const http = (async (_url: string, init: any) => {
      body = JSON.parse(init.body);
      if (calls++ === 0) return new Response("busy", { status: 429, headers: { "retry-after": "0.01" } });
      return new Response(JSON.stringify({ data: [{ index: 1, embedding: [2] }, { index: 0, embedding: [1] }], usage: { total_tokens: 7 } }));
    }) as unknown as typeof fetch;
    const e = azureEmbedder({ endpoint: "https://res.services.ai.azure.com", apiKey: "k", deployment: "embedding", apiVersion: "2024-10-21", dimensions: 1024 }, http);
    expect(await e.embed(["a", "b"], "document")).toEqual([[1], [2]]);
    expect(calls).toBe(2);
    expect(e.tokens).toBe(7);
    expect(body).toEqual({ input: ["a", "b"], dimensions: 1024 });
  });
});

describe("retrieval helpers", () => {
  it("recognises follow-up questions", () => {
    expect(isFollowUp("And in hadith?")).toBe(true);
    expect(isFollowUp("What does Ibn Kathir say about its virtue?")).toBe(true);
    expect(isFollowUp("Was sagen die Gelehrten über seine Bedeutung?")).toBe(true);
    expect(isFollowUp("ما الذي قاله ابن كثير عن فضلها وعن هذا الحديث؟")).toBe(true);
    expect(isFollowUp("What does the Qur'an teach about patience in hardship?")).toBe(false);
  });
  it("finds explicit references", () => {
    expect(explicitRefs("Explain 2:255 and Sahih Bukhari no. 1, also Nawawi #13")).toEqual([
      "ayah:2:255",
      "hadith:bukhari:1",
      "hadith:nawawi40:13",
    ]);
    expect(explicitRefs("at 10:30:15")).toEqual([]);
  });
  it("fuses ranked lists by reciprocal rank", () => {
    const hit = (node_id: string, seq = 0) => ({ chunk_key: node_id + seq, node_id, node_type: "Ayah" as const, seq, text: "", score: 1 });
    const out = fuse([
      ["bm25", [hit("ayah:1:1"), hit("ayah:1:2"), hit("ayah:1:1", 1)]],
      ["vector", [hit("ayah:1:2"), hit("ayah:1:3")]],
    ]);
    expect(out.map((c) => c.id)).toEqual(["ayah:1:2", "ayah:1:1", "ayah:1:3"]);
    expect(out[1].seqs).toEqual([0, 1]);
  });
  it("splits text into chunks without losing any of it", () => {
    const text = "Heading\n" + "A sentence that goes on. ".repeat(120) + "\nTail.";
    const chunks = splitText(text, 300);
    expect(chunks.every((c) => c.length <= 300)).toBe(true);
    expect(chunks.join(" ").replace(/\s+/g, "")).toBe(text.replace(/\s+/g, ""));
  });
  it("excerpts the opening and matched chunks within budget", () => {
    const chunks = [0, 1, 2, 3].map((seq) => ({ seq, text: `chunk ${seq} `.repeat(10) }));
    const e = excerpt(chunks, [3], 400);
    expect(e).toContain("chunk 0");
    expect(e).toContain("[…]");
    expect(e).toContain("chunk 3");
    expect(e).not.toContain("chunk 1");
  });
});

// A tiny Ring 1 corpus: two ayahs of al-Fatiha with passage commentary, one
// ayah of al-Fil with none, a HadeethEnc item and a Bukhari hadith.
describe("catalog and multi-hop retrieval", () => {
  let dir: string, corpus: MihrabCorpus;
  beforeAll(async () => {
    dir = await mkdtemp(resolve(tmpdir(), "mihrab-"));
    await mkdir(resolve(dir, "parquet"), { recursive: true });
    const db = await DuckDBInstance.create(":memory:");
    const c = await db.connect();
    const out = (t: string, sql: string) => c.run(`COPY (${sql}) TO '${resolve(dir, "parquet", t + ".parquet")}' (FORMAT parquet)`);
    await out("surahs", `SELECT * FROM (VALUES ('surah:1', 1, 'الفاتحة', 'Al-Faatiha', 'The Opening', 'Meccan', 7), ('surah:105', 105, 'الفيل', 'Al-Fil', 'The Elephant', 'Meccan', 5)) t(node_id, surah_number, name_ar, name_en, name_translation_en, revelation_place, ayah_count)`);
    await out("quran_ayahs", `SELECT * FROM (VALUES
      ('ayah:1:1','1:1',1,1,'الفاتحة','Al-Faatiha','Meccan',1,1,'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ','In the name of Allah, the Entirely Merciful, the Especially Merciful.','Im Namen Allahs, des Allerbarmers, des Barmherzigen.'),
      ('ayah:1:2','1:2',1,2,'الفاتحة','Al-Faatiha','Meccan',1,1,'ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ','[All] praise is [due] to Allah, Lord of the worlds','(Alles) Lob gehört Allah, dem Herrn der Weltenbewohner'),
      ('ayah:105:1','105:1',105,1,'الفيل','Al-Fil','Meccan',30,60,'أَلَمْ تَرَ كَيْفَ فَعَلَ رَبُّكَ بِأَصْحَٰبِ ٱلْفِيلِ','Have you not considered how your Lord dealt with the companions of the elephant?','Hast du nicht gesehen, wie dein Herr mit den Leuten des Elefanten verfuhr?')
    ) t(node_id, ayah_key, surah_number, ayah_number, surah_name_ar, surah_name_en, revelation_place, juz_number, hizb_number, text_uthmani, translation_en, translation_de)`);
    await out("tafsir_entries", `SELECT 'tafsir:ibn_kathir_en:1:1' AS "node_id", '1:1' AS "ayah_key", 'ibn_kathir_en' AS "source_slug", 'Hafiz Ibn Kathir' AS "author_name", 'en' AS "language", 'The Basmalah and mercy\nAr-Rahman and Ar-Rahim are names of Allah derived from mercy (rahmah), as in 1:2 and 105:1.' AS "text_clean"`);
    await out("hadeethenc_items", `SELECT 'hadeethenc:1' AS "node_id", '1' AS "hadeeth_id", 'Deeds are by intentions' AS "title_en", 'إنما الأعمال بالنيات' AS "title_ar", NULL::VARCHAR AS "title_de", 'إنما الأعمال بالنيات' AS "matn_ar", 'Actions are only by intentions.' AS "matn_en", NULL::VARCHAR AS "matn_de", 'Agreed upon' AS "attribution_en", 'Authentic' AS "grade_en", 'Intention is the measure of deeds and of mercy.' AS "explanation_en", 'النية' AS "explanation_ar", NULL::VARCHAR AS "explanation_de", ['Sincerity matters'] AS "hints_benefits", ['The Creed'] AS "categories"`);
    await out("canonical_hadiths", `SELECT 'hadith:bukhari:1' AS "node_id", 'bukhari' AS "collection", 1 AS "hadith_number", 1 AS "book_number", 'إنما الأعمال بالنيات' AS "matn_ar", 'The reward of deeds depends upon the intentions.' AS "matn_en", []::STRUCT(name VARCHAR, grade VARCHAR)[] AS "grades"`);
    await out("collection_books", `SELECT 'bukhari' AS "collection", 1 AS "book_number", 'Revelation' AS "name_en", NULL::VARCHAR AS "name_ar", 1 AS "hadith_first", 7 AS "hadith_last"`);
    await out("swiss_institutions", `SELECT * FROM (VALUES
      ('inst:ch:vioz', 'VIOZ – Vereinigung der Islamischen Organisationen in Zürich', 'umbrella_federation', 'ZH', 'Zürich', '8005', 'Pfingstweidstrasse 28', 47.3892, 8.5137, '+41 43 205 21 79', 'info@vioz.ch', 'https://www.vioz.ch', ['de','en'], 'FIDS / VIOZ', ['General Q&A'], 'curated_official'),
      ('inst:ch:fids', 'FIDS – Föderation Islamischer Dachorganisationen Schweiz', 'umbrella_federation', 'ZH', 'Regensdorf', '8105', 'Bahnstrasse 80', 47.4398, 8.4687, NULL, 'info@fids.ch', 'https://fids.ch', ['de'], 'FIDS', ['Referral'], 'curated_official'),
      ('inst:osm:node:1', 'Mosquée de Genève', 'mosque', 'GE', 'Genève', '1209', NULL, 46.2233, 6.1227, NULL, NULL, NULL, ['fr'], NULL, ['Local Prayer & Community Center'], 'osm_community')
    ) t(node_id, name, institution_type, canton, city, postal_code, street_address, latitude, longitude, phone, email, website, languages, umbrella_affiliation, services_offered, verified_tier)`);
    await out("halal_places", `SELECT * FROM (VALUES
      ('place:osm:node:1', 'Saray Grill', 'restaurant', 'fast_food', ['kebab','turkish'], 'only', 'ZH', 'Zürich', '8004', 'Langstrasse 10', 47.3779, 8.5270, NULL, NULL, 'https://saray.example', 'Mo-Su 11:00-23:00', 'https://www.openstreetmap.org/node/1', 'OpenStreetMap'),
      ('place:osm:node:2', 'Boucherie Halal du Léman', 'butcher', 'butcher', []::VARCHAR[], 'name', 'GE', 'Genève', '1201', NULL, 46.2100, 6.1420, '+41 22 000 00 00', NULL, NULL, NULL, 'https://www.openstreetmap.org/node/2', 'OpenStreetMap'),
      ('place:osm:way:3', 'Anatolia Markt', 'shop', 'supermarket', []::VARCHAR[], 'options', 'ZH', 'Winterthur', '8400', NULL, 47.4988, 8.7237, NULL, NULL, NULL, NULL, 'https://www.openstreetmap.org/way/3', 'OpenStreetMap')
    ) t(node_id, name, category, kind, cuisine, halal_status, canton, city, postal_code, street_address, latitude, longitude, phone, email, website, opening_hours, osm_url, source)`);
    await out("categories", `SELECT 'category:the_creed' AS "node_id", 'The Creed' AS "name", '3' AS "hadeethenc_id"`);
    await out("graph_edges", `SELECT * FROM (VALUES
      ('ayah:1:1','surah:1','BELONGS_TO_SURAH','{}'), ('ayah:1:2','surah:1','BELONGS_TO_SURAH','{}'), ('ayah:105:1','surah:105','BELONGS_TO_SURAH','{}'),
      ('tafsir:ibn_kathir_en:1:1','ayah:1:1','EXPLAINS_AYAH','{"coverage":"direct"}'),
      ('tafsir:ibn_kathir_en:1:1','ayah:1:2','EXPLAINS_AYAH','{"coverage":"passage","anchor":"1:1"}'),
      ('tafsir:ibn_kathir_en:1:1','ayah:105:1','CITES_AYAH','{}'),
      ('hadeethenc:1','category:the_creed','IN_CATEGORY','{}')
    ) t(source_id, target_id, edge_type, metadata)`);
    c.closeSync();
    db.closeSync();
    await buildCatalog(dir, () => {});
    corpus = new MihrabCorpus({ dir });
  });
  afterAll(async () => {
    corpus?.close();
    await rm(dir, { recursive: true, force: true });
  });

  it("gives every ayah its Tafsir, through passages and citations", async () => {
    const r = await new MihrabRetriever(corpus).retrieve({
      question: "What do the names of mercy, Ar-Rahman, mean?",
      lang: "en",
      persona: "scholar",
    });
    const ids = r.trace.nodes.map((n) => n.id);
    expect(ids).toEqual(expect.arrayContaining(["ayah:1:1", "tafsir:ibn_kathir_en:1:1", "surah:1"]));
    const explains = r.trace.edges.filter((e) => e.type === "EXPLAINS_AYAH");
    for (const n of r.trace.nodes.filter((n) => n.type === "Ayah" && n.id !== "ayah:105:1"))
      expect(explains.some((e) => e.to === n.id)).toBe(true);
    // 105:1 is cited but has no commentary: the gap is stated, not hidden.
    expect(ids).toContain("ayah:105:1");
    expect(r.trace.notes.join(" ")).toContain("ayah:105:1");
    expect(r.context.find((c) => c.id === "ayah:105:1")?.notes.join(" ")).toMatch(/do not attribute/);
    // Primary texts come back verbatim.
    expect(r.sources["ayah:1:1"].arabic).toBe("بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ");
    expect(r.trace.vector).toBe(false);
  });
  it("attaches grades, Sharh and categories to hadith", async () => {
    const r = await new MihrabRetriever(corpus).retrieve({
      question: "Bukhari 1: actions and intentions",
      lang: "en",
      persona: "scholar",
    });
    expect(r.trace.nodes[0]).toMatchObject({ id: "hadith:bukhari:1", via: expect.arrayContaining(["reference"]) });
    expect(r.sources["hadith:bukhari:1"].grade).toMatchObject({ basis: "collection", label: "Sahih (collection)" });
    expect(r.sources["hadeethenc:1"]).toMatchObject({ grade: { label: "Authentic", basis: "graded" }, benefits: ["Sincerity matters"] });
    expect(r.trace.edges).toContainEqual({ from: "hadeethenc:1", to: "category:the_creed", type: "IN_CATEGORY" });
  });
  it("searches Arabic without diacritics", async () => {
    const hits = await new MihrabRetriever(corpus).bm25("ar", "الرحمن");
    expect(hits[0].node_id).toBe("ayah:1:1");
  });
  it("serves the sources as books, chapters, search hits and locations", async () => {
    const library = new MihrabLibrary(corpus);
    const books = await library.books("en");
    expect(Object.fromEntries(books.map((b) => [b.id, b.total]))).toMatchObject({
      quran: 3,
      "tafsir-ibn-kathir": 1,
      hadeethenc: 1,
      bukhari: 1,
    });
    const fatiha = await library.chapter("quran", "1", { lang: "de" });
    expect(fatiha.items.map((i) => i.source.node_id)).toEqual(["ayah:1:1", "ayah:1:2"]);
    expect(fatiha.items[0].source.translation?.de).toContain("Allerbarmers");
    expect(fatiha.next?.id).toBe("105");
    // A Tafsir passage comes with every ayah it covers, verbatim.
    const tafsir = await library.chapter("tafsir-ibn-kathir", "1", { lang: "en" });
    expect(tafsir.items[0].ayahs?.map((a) => a.node_id)).toEqual(["ayah:1:1", "ayah:1:2"]);
    expect((await library.chapter("bukhari", "1", { lang: "en" })).items[0].source.title).toBe("Sahih al-Bukhari 1");
    expect((await library.search("quran", "merciful", "en"))[0]).toMatchObject({ node_id: "ayah:1:1", chapter: "1" });
    expect(await library.locate("hadeethenc:1", "en")).toEqual({ book: "hadeethenc", chapter: "the_creed" });
    expect(await library.locate("tafsir:ibn_kathir_en:1:1", "en")).toEqual({ book: "tafsir-ibn-kathir", chapter: "1" });
    await expect(library.chapter("quran", "99", { lang: "en" })).rejects.toThrow(/Chapter not found/);
  });
  it("saves chats, continues them with their own context, and reopens them with sources", async () => {
    const seen: any[] = [];
    const env = {
      AZURE_FOUNDRY_ENDPOINT: "https://res.services.ai.azure.com/anthropic/v1/messages",
      AZURE_FOUNDRY_API_KEY: "k",
      AZURE_FOUNDRY_DEPLOYMENTS: "claude-sonnet-5",
    };
    const answer = (text: string) => [{ type: "content_block_delta", index: 0, delta: { type: "text_delta", text } }];
    let reply = answer("Ar-Rahman is a name of mercy [ayah:1:1].");
    const router = new LLMProviderRouter(env, "http://ollama", fetch, ((base: string, key: string) =>
      fakeClaude(reply, { stop_reason: "end_turn", usage: { input_tokens: 10, output_tokens: 5 } }, seen)(base, key)) as any);
    const own = new MihrabCorpus({ dir });
    const app = await createApp(new MemoryStore(), { mihrab: { corpus: own, retriever: new MihrabRetriever(own), router } });
    const events = (body: string) =>
      body
        .split("\n\n")
        .filter((b) => b.startsWith("data: "))
        .map((b) => JSON.parse(b.slice(6)));
    const ask = (payload: Record<string, unknown>) =>
      app.inject({
        method: "POST",
        url: "/api/mihrab/ask",
        payload: { persona: "explorer", lang: "en", provider: "azure_foundry", model: "claude-sonnet-5", ...payload },
      });

    const first = events((await ask({ question: "What do the names of mercy, Ar-Rahman, mean?" })).body);
    const convo = first.find((e) => e.type === "conversation");
    expect(convo).toMatchObject({ created: true, title: "What do the names of mercy, Ar-Rahman, mean?" });
    expect(first.at(-1).type).toBe("done");

    expect(first.at(-1).escalation).toEqual({ requiresHumanScholar: false, reason: "", source: "detector" });

    reply = answer('Mercy also appears in hadith [hadeethenc:1].\n<mihrab_meta>{"requires_human_scholar": true, "escalation_reason": "A local imam can help."}</mihrab_meta>');
    const second = events((await ask({ question: "And in hadith?", conversationId: convo.id })).body);
    expect(second.find((e) => e.type === "conversation")).toMatchObject({ id: convo.id, created: false });
    // The metadata line never reaches the reader; its decision comes with "done".
    expect(second.filter((e) => e.type === "token").map((e) => e.text).join("")).not.toContain("mihrab_meta");
    expect(second.at(-1).escalation).toEqual({ requiresHumanScholar: true, reason: "A local imam can help.", source: "model" });
    // The server gave the model the saved first turn as context.
    expect(seen[1].params.messages.map((m: any) => m.role)).toEqual(["user", "assistant", "user"]);
    expect(seen[1].params.messages[1].content).toContain("Ar-Rahman is a name of mercy");

    const list = (await app.inject({ url: "/api/mihrab/conversations" })).json();
    expect(list).toMatchObject([{ id: convo.id, turns: 2 }]);
    expect((await app.inject({ url: "/api/mihrab/conversations?q=hadith" })).json()).toHaveLength(1);
    expect((await app.inject({ url: "/api/mihrab/conversations?q=zakat" })).json()).toHaveLength(0);

    const opened = (await app.inject({ url: `/api/mihrab/conversations/${convo.id}` })).json();
    expect(opened.turns.map((t: any) => [t.question, t.status])).toEqual([
      ["What do the names of mercy, Ar-Rahman, mean?", "done"],
      ["And in hadith?", "done"],
    ]);
    expect(opened.turns[0].done.citations.valid).toEqual(["ayah:1:1"]);
    // Sources come back verbatim from the corpus, not from the saved record.
    expect(opened.turns[0].sources["ayah:1:1"].arabic).toBe("بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ");

    expect((await app.inject({ method: "PATCH", url: `/api/mihrab/conversations/${convo.id}`, payload: { title: "Mercy" } })).json()).toMatchObject({ title: "Mercy" });
    expect((await app.inject({ method: "DELETE", url: `/api/mihrab/conversations/${convo.id}` })).json()).toEqual({ ok: true });
    expect((await app.inject({ url: "/api/mihrab/conversations" })).json()).toEqual([]);
    expect((await app.inject({ url: `/api/mihrab/conversations/${convo.id}` })).statusCode).toBe(404);
    expect((await ask({ question: "Continue?", conversationId: convo.id })).statusCode).toBe(404);
    own.close();
  });
  it("finds Swiss experts by place, type, contact and distance", async () => {
    const find = (q: Record<string, string>) => findExperts(corpus, ExpertQuerySchema.parse(q));
    expect((await find({})).map((x) => x.node_id)).toEqual(["inst:ch:fids", "inst:ch:vioz", "inst:osm:node:1"]);
    expect((await find({ q: "8105 Regensdorf" })).map((x) => x.node_id)).toEqual(["inst:ch:fids"]);
    expect((await find({ q: "geneve" })).map((x) => x.node_id)).toEqual(["inst:osm:node:1"]);
    expect((await find({ q: "zh" })).length).toBe(2);
    expect((await find({ type: "mosque" })).map((x) => x.node_id)).toEqual(["inst:osm:node:1"]);
    expect((await find({ only_with_contact: "true" })).length).toBe(2);
    // From Zürich main station: VIOZ (about 2.6 km), then FIDS, then Geneva.
    const near = await find({ lat: "47.3779", lon: "8.5403" });
    expect(near.map((x) => x.node_id)).toEqual(["inst:ch:vioz", "inst:ch:fids", "inst:osm:node:1"]);
    expect(near[0].distance_km).toBeGreaterThan(1.5);
    expect(near[0].distance_km).toBeLessThan(4);
    expect(near[2].distance_km).toBeGreaterThan(200);
    expect(() => ExpertQuerySchema.parse({ lat: "47" })).toThrow();
  });
  it("finds halal places by place, category, halal status and distance", async () => {
    const find = async (q: Record<string, string>) => (await findPlaces(corpus, PlaceQuerySchema.parse(q))).items.map((x) => x.node_id);
    expect(await find({})).toEqual(["place:osm:node:2", "place:osm:way:3", "place:osm:node:1"]);
    expect(await find({ category: "butcher" })).toEqual(["place:osm:node:2"]);
    expect(await find({ status: "only" })).toEqual(["place:osm:node:1"]);
    expect(await find({ q: "geneve" })).toEqual(["place:osm:node:2"]);
    expect(await find({ q: "zh" })).toEqual(["place:osm:way:3", "place:osm:node:1"]);
    expect(await find({ q: "kebab 8004" })).toEqual(["place:osm:node:1"]);
    // From Zürich main station: the grill on Langstrasse, then Winterthur, then Geneva.
    const near = await findPlaces(corpus, PlaceQuerySchema.parse({ lat: "47.3779", lon: "8.5403", category: "restaurant" }));
    expect(near.items.map((x) => x.node_id)).toEqual(["place:osm:node:1"]);
    expect(near.items[0].distance_km).toBeLessThan(2);
    expect(near.total).toBe(1);
    expect(await find({ lat: "47.3779", lon: "8.5403" })).toEqual(["place:osm:node:1", "place:osm:way:3", "place:osm:node:2"]);
    expect(() => PlaceQuerySchema.parse({ lon: "8" })).toThrow();
    expect(() => PlaceQuerySchema.parse({ category: "bar" })).toThrow();
  });
  it("keeps members' reviews and places, and lists the places in Find", async () => {
    const own = new MihrabCorpus({ dir });
    const asked: string[] = [];
    // Nominatim, stubbed: Glattbrugg is found, "Nowhere" is not.
    const map = (async (url: any) => {
      asked.push(String(url));
      const hit = String(url).includes("Nowhere") ? [] : [{ lat: "47.4367", lon: "8.5696", address: { "ISO3166-2-lvl4": "CH-ZH" } }];
      return new Response(JSON.stringify(hit), { status: 200 });
    }) as typeof fetch;
    const store = new MemoryStore();
    const app = await createApp(store, { mihrab: { corpus: own, retriever: new MihrabRetriever(own), router: new LLMProviderRouter({}, "http://ollama", fetch), community: new PlatformCommunity(store, map) } });
    const post = (url: string, payload: unknown) => app.inject({ method: "POST", url, payload: payload as any });
    const get = async (url: string) => (await app.inject({ url })).json();

    // Reviews of a place from the corpus.
    const subject = { id: "place:osm:node:1", kind: "place", name: "Saray Grill" };
    const first = (await post("/api/platform/reviews", { subject, rating: 5, text: "  Fresh and friendly. ", author: "Amina" })).json();
    expect(first).toMatchObject({ rating: 5, text: "Fresh and friendly.", author: "Amina", subject });
    await post("/api/platform/reviews", { subject, rating: 2, author: "Bilal" });
    const both = await get("/api/platform/reviews?subject=place:osm:node:1");
    expect(both).toMatchObject({ count: 2, average: 3.5 });
    expect(both.items.map((r: any) => r.author).sort()).toEqual(["Amina", "Bilal"]);
    expect(await get("/api/platform/reviews?subject=place:osm:node:2")).toEqual({ count: 0, average: null, items: [] });
    expect(await get("/api/platform/reviews/summary?ids=place:osm:node:1,place:osm:node:2")).toEqual({ "place:osm:node:1": { count: 2, average: 3.5 } });
    expect((await post("/api/platform/reviews", { subject, rating: 6, author: "Amina" })).statusCode).toBe(400);
    expect((await post("/api/platform/reviews", { subject: { ...subject, id: "ayah:1:1" }, rating: 4, author: "Amina" })).statusCode).toBe(400);
    expect((await app.inject({ method: "DELETE", url: `/api/platform/reviews/${first.id}` })).json()).toEqual({ ok: true });
    expect((await get("/api/platform/reviews?subject=place:osm:node:1")).count).toBe(1);

    // A shop needs its halal claim; an address the map does not know is refused.
    const shop = { type: "shop", name: "Glatt Markt", street_address: "Müllackerstrasse 1", postal_code: "8152", city: "Glattbrugg", added_by: "Amina" };
    expect((await post("/api/platform/places", shop)).statusCode).toBe(400);
    expect((await post("/api/platform/places", { ...shop, claim: "owner", city: "Nowhere" })).statusCode).toBe(422);
    const added = (await post("/api/platform/places", { ...shop, claim: "certificate", certifier: "Halal Certification Services", website: "" })).json();
    expect(added).toMatchObject({ node_id: `place:user:${added.id}`, canton: "ZH", latitude: 47.4367, website: null });
    expect(asked.at(-1)).toContain("postalcode=8152");
    const mosque = (await post("/api/platform/places", { type: "mosque", name: "Glattbrugg Mosque", street_address: "Müllackerstrasse 36", postal_code: "8152", city: "Glattbrugg", claim: "owner", added_by: "Amina" })).json();
    expect(mosque.claim).toBeUndefined();

    // Both show up in Find, by search, filter and distance.
    const halal = await get("/api/places/halal?q=glattbrugg");
    expect(halal).toMatchObject({ total: 1, items: [{ node_id: added.node_id, halal_status: "member", claim: "certificate", certifier: "Halal Certification Services", category: "shop", distance_km: null }] });
    expect((await get("/api/places/halal?status=only")).items.map((x: any) => x.node_id)).toEqual(["place:osm:node:1"]);
    expect((await get("/api/places/halal?category=butcher")).total).toBe(1);
    const near = await get("/api/places/halal?lat=47.4367&lon=8.5696");
    expect(near.total).toBe(4);
    expect(near.items[0]).toMatchObject({ node_id: added.node_id, distance_km: 0 });
    expect((await get("/api/experts/switzerland?type=mosque&q=glattbrugg")).items).toMatchObject([{ node_id: mosque.node_id, verified_tier: "member", institution_type: "mosque" }]);
    expect((await get("/api/experts/switzerland?type=umbrella_federation")).total).toBe(2);
    expect((await get("/api/experts/switzerland?lat=47.4367&lon=8.5696")).items[0].node_id).toBe(mosque.node_id);

    // Removing a place removes its reviews.
    await post("/api/platform/reviews", { subject: { id: added.node_id, kind: "place", name: "Glatt Markt" }, rating: 4, author: "Amina" });
    expect((await app.inject({ method: "DELETE", url: `/api/platform/places/${added.id}` })).json()).toEqual({ ok: true });
    expect((await get(`/api/platform/reviews?subject=${added.node_id}`)).count).toBe(0);
    expect((await get("/api/places/halal?q=glattbrugg")).total).toBe(0);
    expect((await app.inject({ method: "DELETE", url: `/api/platform/places/${added.id}` })).statusCode).toBe(404);
    own.close();
  });
  it("lists events, keeps who is interested, and lets only attendees review", async () => {
    const own = new MihrabCorpus({ dir });
    const map = (async () => new Response(JSON.stringify([{ lat: "47.4367", lon: "8.5696", address: { "ISO3166-2-lvl4": "CH-ZH" } }]), { status: 200 })) as typeof fetch;
    // Noon on 16 November 2026 in Switzerland.
    const noon = Date.parse("2026-11-16T11:00:00Z");
    const store = new MemoryStore();
    const app = await createApp(store, {
      mihrab: { corpus: own, retriever: new MihrabRetriever(own), router: new LLMProviderRouter({}, "http://ollama", fetch), community: new PlatformCommunity(store, map), events: new PlatformEvents(store, map, () => noon) },
    });
    const post = (url: string, payload: unknown) => app.inject({ method: "POST", url, payload: payload as any });
    const get = async (url: string) => (await app.inject({ url })).json();

    // Samples are dated from today: two behind, the rest ahead, soonest first.
    const upcoming = await get("/api/platform/events?viewer=Amina");
    expect(upcoming.items.length).toBe(8);
    expect(upcoming.items[0]).toMatchObject({ id: "event:sample:sisters-swimming", date: "2026-11-18", sample: true, past: false, interested: 0, mine: false, venue: null, distance_km: null });
    expect(upcoming.items.every((e: any, i: number, all: any[]) => !i || all[i - 1].date <= e.date)).toBe(true);
    const past = await get("/api/platform/events?when=past");
    expect(past.items.map((e: any) => e.id)).toEqual(["event:sample:open-mosque-day", "event:sample:uetliberg-hike"]);
    expect((await get("/api/platform/events?category=health")).total).toBe(2);
    expect((await get("/api/platform/events?q=geneve")).items.map((e: any) => e.id)).toEqual(["event:sample:new-muslims-meetup"]);
    expect((await get("/api/platform/events?lang=de")).items[0].title).toBe("Schwimmabend für Schwestern");
    expect((await get("/api/platform/events?lat=47.4988&lon=8.7237")).items[0].distance_km).toBe(0);

    // Interest, on and off.
    const swim = "event:sample:sisters-swimming";
    expect((await post("/api/platform/events/interest", { id: swim, name: "Amina", on: true })).json()).toEqual({ interested: 1, mine: true });
    await post("/api/platform/events/interest", { id: swim, name: "Amina", on: true });
    await post("/api/platform/events/interest", { id: swim, name: "Bilal", on: true });
    expect((await get("/api/platform/events?viewer=Amina")).items[0]).toMatchObject({ interested: 2, mine: true });
    expect((await post("/api/platform/events/interest", { id: swim, name: "Amina", on: false })).json()).toEqual({ interested: 1, mine: false });
    expect((await post("/api/platform/events/interest", { id: "event:sample:nope", name: "Amina", on: true })).statusCode).toBe(404);

    // Reviews: not before the event, and only from someone who attended.
    const review = (id: string, author: string) => post("/api/platform/reviews", { subject: { id, kind: "event", name: "An event" }, rating: 5, author });
    expect((await review(swim, "Bilal")).statusCode).toBe(409);
    const hike = "event:sample:uetliberg-hike";
    expect((await review(hike, "Amina")).statusCode).toBe(403);
    await post("/api/platform/events/interest", { id: hike, name: "Amina", on: true });
    expect((await review(hike, "Amina")).statusCode).toBe(200);
    expect((await get(`/api/platform/reviews?subject=${hike}`)).count).toBe(1);

    // A member's event: located, listed among the others, and removable.
    const input = { title: "Qur'an circle for beginners", category: "learning", date: "2026-11-17", start: "19:00", end: "20:30", venue: "Community room", street_address: "Müllackerstrasse 36", postal_code: "8152", city: "Glattbrugg", organizer: "Islamisches Zentrum Zürich", added_by: "Amina" };
    expect((await post("/api/platform/events", { ...input, end: "18:00" })).statusCode).toBe(400);
    const added = (await post("/api/platform/events", input)).json();
    expect(added).toMatchObject({ title: "Qur'an circle for beginners", canton: "ZH", latitude: 47.4367, sample: false, price: "", end: "20:30" });
    const listed = await get("/api/platform/events");
    expect(listed.total).toBe(9);
    expect(listed.items[0]).toMatchObject({ id: added.id, venue: "Community room", added_by: "Amina" });
    expect((await get("/api/platform/events?q=8152")).total).toBe(1);
    await post("/api/platform/events/interest", { id: added.id, name: "Amina", on: true });
    const uuid = added.id.replace("event:user:", "");
    expect((await app.inject({ method: "DELETE", url: `/api/platform/events/${uuid}` })).json()).toEqual({ ok: true });
    expect((await get("/api/platform/events")).total).toBe(8);
    expect((await app.inject({ method: "DELETE", url: `/api/platform/events/${uuid}` })).statusCode).toBe(404);
    own.close();
  });
  it("schedules memorized verses for review at growing gaps", () => {
    const start = schedule(undefined, "memorize", "2026-11-16")!;
    expect(start).toEqual({ stage: 0, due: "2026-11-17", since: "2026-11-16" });
    expect(isDue(start, "2026-11-16")).toBe(false);
    expect(isDue(start, "2026-11-17")).toBe(true);
    // Memorizing again does not reset a verse already under way.
    expect(schedule({ stage: 3, due: "2026-12-01", since: "2026-11-01" }, "memorize", "2026-11-16")).toEqual({ stage: 3, due: "2026-12-01", since: "2026-11-01" });
    // Known: the gap grows 3, 7, 14… days, and stops growing at the last one.
    const second = schedule(start, "knew", "2026-11-17")!;
    expect(second).toEqual({ stage: 1, due: "2026-11-20", since: "2026-11-16" });
    expect(schedule(second, "knew", "2026-11-20")).toMatchObject({ stage: 2, due: "2026-11-27" });
    const last = REVIEW_GAPS.length - 1;
    expect(schedule({ stage: last, due: "2026-11-16", since: "2026-01-01" }, "knew", "2026-11-16")).toMatchObject({ stage: last, due: "2027-03-16" });
    // Slipped: back to tomorrow, keeping when it was first memorized.
    expect(schedule(second, "again", "2026-11-20")).toEqual({ stage: 0, due: "2026-11-21", since: "2026-11-16" });
    expect(schedule(second, "forget", "2026-11-20")).toBeNull();
    // Al-Fatiha has 7 verses, so Al-Baqara 255 is verse 262 of the whole Qur'an.
    expect(ayahAudioUrl(7, 255)).toBe("https://cdn.islamic.network/quran/audio/128/ar.alafasy/262.mp3");
    // Every lesson has a title and an introduction in each language, and sources to read.
    const lessons = LEARNING_PATHS.flatMap((p) => p.lessons);
    expect(new Set(lessons.map((l) => l.id)).size).toBe(lessons.length);
    for (const l of lessons) {
      expect(l.sources.length).toBeGreaterThan(0);
      expect(l.sources.every((id) => /^(ayah:\d+:\d+|hadith:nawawi40:\d+)$/.test(id))).toBe(true);
      for (const lang of ["en", "de", "ar"] as const) expect(l.title[lang] && l.intro[lang]).toBeTruthy();
    }
  });
  it("keeps each person's lessons and memorized verses", async () => {
    const own = new MihrabCorpus({ dir });
    let now = Date.parse("2026-11-16T11:00:00Z");
    const store = new MemoryStore();
    const app = await createApp(store, { mihrab: { corpus: own, retriever: new MihrabRetriever(own), router: new LLMProviderRouter({}, "http://ollama", fetch), learning: new PlatformLearning(store, () => now) } });
    const post = async (url: string, payload: unknown) => app.inject({ method: "POST", url, payload: payload as any });
    const get = async (viewer: string) => (await app.inject({ url: `/api/platform/learn?viewer=${encodeURIComponent(viewer)}` })).json();

    expect(await get("Amina")).toEqual({ lessons: [], ayahs: {}, today: "2026-11-16" });
    expect((await post("/api/platform/learn/lesson", { viewer: "Amina", lesson: "curious-god", done: true })).json().lessons).toEqual(["curious-god"]);
    await post("/api/platform/learn/lesson", { viewer: "Amina", lesson: "curious-god", done: true });
    await post("/api/platform/learn/lesson", { viewer: "Amina", lesson: "kids-fatiha", done: true });
    expect((await post("/api/platform/learn/lesson", { viewer: "Amina", lesson: "curious-god", done: false })).json().lessons).toEqual(["kids-fatiha"]);
    expect((await post("/api/platform/learn/lesson", { viewer: "Amina", lesson: "no-such-lesson", done: true })).statusCode).toBe(404);

    const ayah = (id: string, action: string, viewer = "Amina") => post("/api/platform/learn/ayah", { viewer, id, action });
    expect((await ayah("ayah:112:1", "memorize")).json().ayahs).toEqual({ "ayah:112:1": { stage: 0, due: "2026-11-17", since: "2026-11-16" } });
    await ayah("ayah:112:2", "memorize");
    // The next day both are due; one is known, one slipped.
    now += 86_400_000;
    await ayah("ayah:112:1", "knew");
    const after = (await ayah("ayah:112:2", "again")).json();
    expect(after).toMatchObject({ today: "2026-11-17", ayahs: { "ayah:112:1": { stage: 1, due: "2026-11-20" }, "ayah:112:2": { stage: 0, due: "2026-11-18" } } });
    expect(Object.keys((await ayah("ayah:112:2", "forget")).json().ayahs)).toEqual(["ayah:112:1"]);
    // Each person has their own progress, whatever their name looks like.
    await ayah("ayah:1:1", "memorize", "Zoë / زهراء");
    expect(Object.keys((await get("Zoë / زهراء")).ayahs)).toEqual(["ayah:1:1"]);
    expect(Object.keys((await get("Amina")).ayahs)).toEqual(["ayah:112:1"]);
    expect((await ayah("ayah:114:6", "memorize")).statusCode).toBe(200);
    expect((await ayah("ayah:2:286", "memorize")).statusCode).toBe(200);
    for (const bad of ["ayah:115:1", "ayah:119:1", "ayah:0:1", "ayah:2:287", "ayah:2:300", "hadith:nawawi40:1"]) expect((await ayah(bad, "memorize")).statusCode).toBe(400);
    expect((await ayah("ayah:1:1", "skip")).statusCode).toBe(400);
    own.close();
  });
  it("lists teachers and students, keeps members' profiles and endorsements", async () => {
    const own = new MihrabCorpus({ dir });
    const asked: string[] = [];
    const map = (async (url: any) => {
      asked.push(String(url));
      return new Response(JSON.stringify([{ lat: "47.4367", lon: "8.5696", address: { "ISO3166-2-lvl4": "CH-ZH" } }]), { status: 200 });
    }) as typeof fetch;
    const store = new MemoryStore();
    const app = await createApp(store, { mihrab: { corpus: own, retriever: new MihrabRetriever(own), router: new LLMProviderRouter({}, "http://ollama", fetch), people: new PlatformPeople(store, map) } });
    const post = (url: string, payload: unknown) => app.inject({ method: "POST", url, payload: payload as any });
    const del = (url: string) => app.inject({ method: "DELETE", url });
    const get = async (url: string) => (await app.inject({ url })).json();

    // Samples: labelled, with no contact, filtered by role, subject and more.
    const all = await get("/api/platform/people");
    expect(all.total).toBe(8);
    expect(all.items.every((p: any) => p.sample && p.email === null && p.phone === "" && p.institution === "")).toBe(true);
    expect((await get("/api/platform/people?role=student")).total).toBe(2);
    expect((await get("/api/platform/people?subject=tajweed")).items.map((p: any) => p.id).sort()).toEqual(["person:sample:emir-hifz", "person:sample:maryam-quran"]);
    expect((await get("/api/platform/people?audience=children&gender=woman")).total).toBe(2);
    expect((await get("/api/platform/people?language=sq")).items[0].id).toBe("person:sample:arben-student");
    expect((await get("/api/platform/people?online=true&role=teacher")).total).toBe(3);
    expect((await get("/api/platform/people?q=lausanne")).items[0].role).toBe("imam");
    expect((await get("/api/platform/people?lang=de&q=winterthur")).items[0].headline).toBe("Wochenendkurse für Kinder von 6 bis 12 Jahren");
    expect((await get("/api/platform/people?lat=47.4988&lon=8.7237")).items[0]).toMatchObject({ id: "person:sample:elif-kids", distance_km: 0 });
    expect((await app.inject({ url: "/api/platform/people?role=sheikh" })).statusCode).toBe(400);

    // A member's profile: located by postcode only, listed before samples.
    const input = { name: "Amina", role: "teacher", gender: "woman", headline: "Tajweed for beginners", subjects: ["tajweed"], audiences: ["women"], languages: ["de"], formats: ["in-person"], postal_code: "8152", city: "Glattbrugg", email: "", added_by: "Amina" };
    expect((await post("/api/platform/people", { ...input, subjects: [] })).statusCode).toBe(400);
    expect((await post("/api/platform/people", { ...input, email: "not an email" })).statusCode).toBe(400);
    const made = (await post("/api/platform/people", input)).json();
    expect(made).toMatchObject({ name: "Amina", canton: "ZH", email: null, sample: false, bio: "", institution: "" });
    expect(asked.at(-1)).toContain("postalcode=8152");
    expect(asked.at(-1)).not.toContain("street=");
    const listed = await get("/api/platform/people?viewer=Amina");
    expect(listed.total).toBe(9);
    expect(listed.items[0]).toMatchObject({ id: made.id, mine: true });

    // Endorsements: not one's own; one per member, replaced by a second.
    const endorse = (person: string, author: string, relation = "studied") => post("/api/platform/endorsements", { person, relation, note: "Patient and clear.", author });
    expect((await endorse(made.id, "Amina")).statusCode).toBe(409);
    await endorse(made.id, "Bilal");
    const second = (await endorse(made.id, "Bilal", "colleague")).json();
    expect(await get(`/api/platform/endorsements?person=${made.id}`)).toMatchObject([{ id: second.id, relation: "colleague", author: "Bilal" }]);
    expect((await get("/api/platform/people?viewer=Bilal")).items.find((p: any) => p.id === made.id)).toMatchObject({ endorsements: 1, endorsed: true, mine: false });
    expect((await endorse("person:sample:nobody", "Bilal")).statusCode).toBe(404);
    expect((await del(`/api/platform/endorsements/${second.id}?viewer=Amina`)).statusCode).toBe(403);
    expect((await del(`/api/platform/endorsements/${second.id}?viewer=Bilal`)).json()).toEqual({ ok: true });

    // Only the maker removes a profile, and its endorsements go with it.
    await endorse(made.id, "Bilal");
    const uuid = made.id.replace("person:user:", "");
    expect((await del(`/api/platform/people/${uuid}?viewer=Bilal`)).statusCode).toBe(403);
    expect((await del(`/api/platform/people/${uuid}?viewer=Amina`)).json()).toEqual({ ok: true });
    expect((await get("/api/platform/people")).total).toBe(8);
    expect(await get(`/api/platform/endorsements?person=${made.id}`)).toEqual([]);
    own.close();
  });
  it("keeps a private Nikah profile, suggests samples and records introduction requests", async () => {
    const own = new MihrabCorpus({ dir });
    const store = new MemoryStore();
    const app = await createApp(store, { mihrab: { corpus: own, retriever: new MihrabRetriever(own), router: new LLMProviderRouter({}, "http://ollama", fetch), nikah: new PlatformNikah(store, () => Date.parse("2026-11-27T11:00:00Z")) } });
    const put = (payload: unknown) => app.inject({ method: "PUT", url: "/api/platform/nikah/profile", payload: payload as any });
    const get = async (url: string) => (await app.inject({ url })).json();
    const ask = (payload: unknown) => app.inject({ method: "POST", url: "/api/platform/nikah/introductions", payload: payload as any });

    expect(await get("/api/platform/nikah/profile?viewer=Bilal")).toEqual({ profile: null });
    expect((await app.inject({ url: "/api/platform/nikah/suggestions?viewer=Bilal" })).statusCode).toBe(409);
    const man = { viewer: "Bilal", gender: "man", birth_year: 1996, canton: "ZH", marital: "never_married", has_children: false, languages: ["de", "ar"], about: "An engineer who prays and likes hiking.", looking_for: "A practising woman who values family.", age_min: 24, age_max: 32, cantons: [] };
    // Adults only; ages in order; a woman names her wali.
    expect((await put({ ...man, birth_year: 2010 })).statusCode).toBe(403);
    expect((await put({ ...man, age_min: 35 })).statusCode).toBe(400);
    expect((await put({ ...man, viewer: "Amina", gender: "woman" })).statusCode).toBe(400);
    expect((await put({ ...man, viewer: "Amina", gender: "woman", wali_relation: "father" })).statusCode).toBe(200);
    expect((await put(man)).json().profile).toMatchObject({ age: 30, gender: "man", wali_relation: null, wali_name: "" });

    // Only women, aged 24 to 32, shared languages first; filters narrow it.
    const all = await get("/api/platform/nikah/suggestions?viewer=Bilal");
    expect(all.items.every((s: any) => s.gender === "woman" && s.age >= 24 && s.age <= 32 && s.sample)).toBe(true);
    expect(all.items.map((s: any) => s.id)).toEqual(["nikah:sample:w1", "nikah:sample:w3", "nikah:sample:w5", "nikah:sample:w2"]);
    expect(all.items[0]).toMatchObject({ label: "Sister in ZH", age: 28, shared_languages: ["de", "ar"], requested: false });
    expect((await get("/api/platform/nikah/suggestions?viewer=Bilal&lang=de")).items[0].label).toBe("Schwester in ZH");
    await put({ ...man, cantons: ["ZH", "BE"] });
    expect((await get("/api/platform/nikah/suggestions?viewer=Bilal")).items.map((s: any) => s.id)).toEqual(["nikah:sample:w1", "nikah:sample:w2"]);
    expect((await get("/api/platform/nikah/suggestions?viewer=Bilal&anyCanton=true")).total).toBe(4);
    await put(man);

    // Introductions: wali informed, once per profile, only to the other gender.
    const message = "Assalamu alaikum, I would like to be introduced.";
    expect((await ask({ viewer: "Bilal", to: "nikah:sample:w1", message, wali_informed: false })).statusCode).toBe(400);
    const sent = (await ask({ viewer: "Bilal", to: "nikah:sample:w1", message, wali_informed: true })).json();
    expect(sent).toMatchObject({ to: "nikah:sample:w1", label: "Sister in ZH", status: "sent" });
    expect((await ask({ viewer: "Bilal", to: "nikah:sample:w1", message, wali_informed: true })).statusCode).toBe(409);
    expect((await ask({ viewer: "Bilal", to: "nikah:sample:m1", message, wali_informed: true })).statusCode).toBe(400);
    expect((await ask({ viewer: "Bilal", to: "nikah:sample:zz", message, wali_informed: true })).statusCode).toBe(404);
    expect((await get("/api/platform/nikah/suggestions?viewer=Bilal")).items[0].requested).toBe(true);
    expect(await get("/api/platform/nikah/introductions?viewer=Amina")).toEqual([]);
    expect((await app.inject({ method: "DELETE", url: `/api/platform/nikah/introductions/${sent.id}?viewer=Amina` })).statusCode).toBe(404);
    expect((await app.inject({ method: "DELETE", url: `/api/platform/nikah/introductions/${sent.id}?viewer=Bilal` })).json()).toEqual({ ok: true });

    // Deleting the profile deletes the requests too.
    await ask({ viewer: "Bilal", to: "nikah:sample:w3", message, wali_informed: true });
    expect((await app.inject({ method: "DELETE", url: "/api/platform/nikah/profile?viewer=Bilal" })).json()).toEqual({ ok: true });
    expect(await get("/api/platform/nikah/profile?viewer=Bilal")).toEqual({ profile: null });
    expect(await get("/api/platform/nikah/introductions?viewer=Bilal")).toEqual([]);
    expect((await get("/api/platform/nikah/profile?viewer=Amina")).profile).toMatchObject({ gender: "woman", wali_relation: "father" });
    own.close();
  });
  it("draws a source's direct links, the explaining ones first", async () => {
    const r = (await new MihrabRetriever(corpus).node("tafsir:ibn_kathir_en:1:1", "en"))!;
    expect(r.neighbors.map((e) => e.type)).toEqual(["EXPLAINS_AYAH", "EXPLAINS_AYAH", "CITES_AYAH"]);
    expect(r.nodes.map((n) => n.id).sort()).toEqual(["ayah:105:1", "ayah:1:1", "ayah:1:2"]);
    expect(r.nodes.every((n) => n.type === "Ayah" && n.label)).toBe(true);
    expect(r.more).toBe(0);
    const ayah = (await new MihrabRetriever(corpus).node("ayah:1:1", "en"))!;
    expect(ayah.nodes.map((n) => n.id)).toEqual(["tafsir:ibn_kathir_en:1:1", "surah:1"]);
    expect(await new MihrabRetriever(corpus).node("ayah:9:9", "en")).toBeNull();
  });
  it("keeps notes linked to sources and chats", async () => {
    const own = new MihrabCorpus({ dir });
    const app = await createApp(new MemoryStore(), { mihrab: { corpus: own, retriever: new MihrabRetriever(own), router: new LLMProviderRouter({}, "http://ollama", fetch) } });
    const chat = "00000000-0000-4000-8000-000000000001";
    const made = await app.inject({
      method: "POST",
      url: "/api/mihrab/notes",
      payload: { body: "Mercy comes first\nAr-Rahman and Ar-Rahim both come from rahmah.", refs: [{ kind: "node", id: "ayah:1:1", title: "Al-Fatiha 1:1" }, { kind: "chat", conversationId: chat, question: "What is mercy?" }] },
    });
    expect(made.statusCode).toBe(200);
    const note = made.json();
    // Untitled: named after its first line, and following it.
    expect(note).toMatchObject({ title: "Mercy comes first", titled: false, refs: [{ kind: "node" }, { kind: "chat", conversationId: chat }] });
    const edited = (await app.inject({ method: "PATCH", url: `/api/mihrab/notes/${note.id}`, payload: { body: "On mercy\nmore" } })).json();
    expect(edited.title).toBe("On mercy");
    const titled = (await app.inject({ method: "PATCH", url: `/api/mihrab/notes/${note.id}`, payload: { title: "Rahmah" } })).json();
    expect(titled).toMatchObject({ title: "Rahmah", titled: true });
    expect((await app.inject({ method: "PATCH", url: `/api/mihrab/notes/${note.id}`, payload: { body: "Changed" } })).json().title).toBe("Rahmah");
    // A note from a source alone takes the source's title.
    const fromSource = (await app.inject({ method: "POST", url: "/api/mihrab/notes", payload: { refs: [{ kind: "node", id: "hadeethenc:1", title: "Deeds are by intentions" }] } })).json();
    expect(fromSource.title).toBe("Deeds are by intentions");
    expect((await app.inject({ url: "/api/mihrab/notes" })).json()).toHaveLength(2);
    expect((await app.inject({ url: "/api/mihrab/notes?q=intentions" })).json().map((n: any) => n.id)).toEqual([fromSource.id]);
    expect((await app.inject({ url: "/api/mihrab/notes?q=changed" })).json()[0]).toMatchObject({ id: note.id, excerpt: "Changed", refs: 2 });
    // Bad references are refused.
    expect((await app.inject({ method: "POST", url: "/api/mihrab/notes", payload: { refs: [{ kind: "node", id: "not an id", title: "x" }] } })).statusCode).toBe(400);
    expect((await app.inject({ method: "DELETE", url: `/api/mihrab/notes/${note.id}` })).json()).toEqual({ ok: true });
    expect((await app.inject({ url: `/api/mihrab/notes/${note.id}` })).statusCode).toBe(404);
    // A chat is not a note.
    expect((await app.inject({ url: `/api/mihrab/notes/${fromSource.id}` })).json().title).toBe("Deeds are by intentions");
    own.close();
  });
  it("describes Ring 1 as a valid Foundry bundle", () => {
    const ids = Object.fromEntries(
      ["ring1_surahs", "ring1_ayahs", "ring1_tafsir", "ring1_hadeethenc", "ring1_canonical_hadith", "ring1_categories", "ring1_explains_ayah", "ring1_cites_ayah", "ring1_in_category"].map((n) => [n, "ds_" + n]),
    );
    const b = BundleSchema.parse(ring1Bundle(ids));
    const types = new Set(b.ontology.map((t) => t.name));
    for (const r of b.relationships) expect(types.has(r.fromType) && types.has(r.toType)).toBe(true);
    expect(b.actions).toEqual([]);
  });
});

describe("reading progress", () => {
  it("merges what has been on screen into ranges", () => {
    expect(mergeRanges([[10, 12], [0, 3], [4, 5], [11, 20]])).toEqual([[0, 5], [10, 20]]);
  });
});

describe("prayer times", () => {
  const aladhan = (over: Record<string, any> = {}) => ({
    code: 200,
    data: {
      timings: { Fajr: "06:06", Sunrise: "07:48", Dhuhr: "13:11", Asr: "16:04", Sunset: "18:33", Maghrib: "18:33", Isha: "20:09 (CEST)", ...over },
      date: { hijri: { day: "7", month: { en: "Jumādá al-ūlá", ar: "جُمادى الأولى" }, year: "1448" } },
      meta: { timezone: "Europe/Zurich", latitude: 47.3769, longitude: 8.5417, method: { id: 3, name: "Muslim World League" } },
    },
  });
  const stub = (body: any, status = 200) => {
    const urls: string[] = [];
    const http = (async (url: string) => {
      urls.push(url);
      return new Response(JSON.stringify(body), { status });
    }) as unknown as typeof fetch;
    return { http, urls };
  };
  it("asks AlAdhan for the place and day, and caches the answer", async () => {
    const { http, urls } = stub(aladhan());
    const q = PrayerQuerySchema.parse({ lat: "47.3769", lon: "8.5417", tz: "Europe/Zurich", date: "2026-10-18" });
    const r = await prayerTimes(q, http);
    expect(urls[0]).toBe("https://api.aladhan.com/v1/timings/18-10-2026?method=3&school=0&latitude=47.3769&longitude=8.5417&timezonestring=Europe%2FZurich");
    expect(r.timings).toEqual({ fajr: "06:06", sunrise: "07:48", dhuhr: "13:11", asr: "16:04", maghrib: "18:33", isha: "20:09" });
    expect(r).toMatchObject({ timezone: "Europe/Zurich", hijri: { day: 7, year: 1448 }, method: { id: 3 }, school: "standard", source: "AlAdhan.com (Islamic Network)" });
    await prayerTimes(q, http);
    expect(urls).toHaveLength(1);
    const { http: h2, urls: u2 } = stub(aladhan());
    await prayerTimes(PrayerQuerySchema.parse({ city: "Bern", country: "Switzerland", method: "13", school: "hanafi", date: "2026-10-18" }), h2);
    expect(u2[0]).toBe("https://api.aladhan.com/v1/timingsByCity/18-10-2026?method=13&school=1&city=Bern&country=Switzerland");
  });
  it("only offers the listed methods and needs a place", () => {
    expect(() => PrayerQuerySchema.parse({ lat: "47", lon: "8", method: "99" })).toThrow(/Unknown calculation method/);
    expect(() => PrayerQuerySchema.parse({ lat: "47" })).toThrow();
    expect(() => PrayerQuerySchema.parse({ city: "Bern" })).toThrow();
    expect(() => PrayerQuerySchema.parse({ lat: "47", lon: "8", tz: "../../etc" })).toThrow();
  });
  it("reports AlAdhan failures and odd answers as unavailable", async () => {
    const q = (date: string) => PrayerQuerySchema.parse({ lat: "46.948", lon: "7.4474", date });
    await expect(prayerTimes(q("2026-10-19"), stub({ code: 400, data: "Invalid date" }, 400).http)).rejects.toMatchObject({ statusCode: 502, message: expect.stringMatching(/Invalid date/) });
    await expect(prayerTimes(q("2026-10-20"), stub(aladhan({ Fajr: "soon" })).http)).rejects.toThrow(/unexpected time/);
    const down = (async () => {
      throw new Error("fetch failed");
    }) as unknown as typeof fetch;
    await expect(prayerTimes(q("2026-10-21"), down)).rejects.toThrow(/unavailable right now/);
  });
});

describe("emailing a local expert", () => {
  const context = { question: "Is this zakat due?", sources: [{ id: "ayah:9:60", title: "At-Tawba 9:60" }] };
  it("opens a Gmail draft in the chosen account", () => {
    const url = new URL(composeHref("info@vioz.ch", STRINGS.en, context, { via: "gmail", account: "someone@gmail.com" }));
    expect(url.origin + url.pathname).toBe("https://mail.google.com/mail/");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ view: "cm", fs: "1", to: "info@vioz.ch", authuser: "someone@gmail.com", su: "Question via Mihrab: Is this zakat due?" });
    expect(url.searchParams.get("body")).toContain("At-Tawba 9:60 [ayah:9:60]");
    // No account, or not an address: Gmail's current account.
    expect(new URL(composeHref("info@vioz.ch", STRINGS.en, context, { via: "gmail", account: "nope" })).searchParams.has("authuser")).toBe(false);
  });
  it("still offers the mail app", () => {
    expect(composeHref("info@vioz.ch", STRINGS.en, context, { via: "app", account: "" })).toMatch(/^mailto:info@vioz\.ch\?subject=Question%20via%20Mihrab/);
  });
});
