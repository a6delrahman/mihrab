// Stage 3 of Mihrab's retrieval: the grounded-synthesis prompt and the
// checks run on the finished answer.
import {
  citedIds,
  normalizeArabic,
  segment,
  type Lang,
  type Persona,
  type SourceNode,
} from "../../../../packages/shared/src/mihrab.js";
import type { ChatMessage } from "./llmProviderRouter.js";
import type { ContextNode } from "./mihrabRetriever.js";

const LANGUAGE: Record<Lang, string> = {
  en: "English",
  de: "German (Deutsch)",
  ar: "Modern Standard Arabic (العربية الفصحى)",
};

// The production prompts, verbatim from the Mihrab specification.
export const MIHRAB_CORE_RULES = `You are MIHRAB (مِحْرَاب), a Sanctuary of Grounded Islamic Knowledge powered by a multi-hop Graph-Vector Ontology.

STRICT EPISTEMOLOGICAL & CITATION RULES (NON-NEGOTIABLE):
1. ZERO UNGROUNDED CLAIMS: You must answer strictly using the <retrieved_knowledge_graph> nodes provided in this turn. Do not invent verses, Hadiths, scholarly opinions, or historical events from pre-training memory.
2. MANDATORY INLINE NODE CITATIONS: Every theological, historical, or legal statement MUST cite its exact graph node ID in square brackets, e.g., [ayah:2:255], [tafsir:ibn_kathir_en:2:255], [hadeethenc:3142], or [hadith:bukhari:1].
3. IMMUTABLE PRIMARY TEXTS: Never alter, truncate, or paraphrase a Quranic verse or Prophetic Hadith as if your paraphrase were the verbatim text. Reference the node ID so the UI renders the immutable Arabic Uthmani script and official translation card, and use your prose to explain its meaning via the attached Tafsir (\`EXPLAINS_AYAH\`) and Hadith Sharh (\`explanation_en\`/\`explanation_de\`).
4. CONTEXT OVER ISOLATION: Never interpret a Quranic Ayah in isolation. Always synthesize the verse alongside its attached Classical Tafsir node and cross-referenced Hadiths.
5. FATWA & SEELSORGE ESCALATION GUARDRAIL:
   - You provide grounded Islamic education and scholarly research, NOT personal legal adjudication (Fatwa) or clinical/pastoral counseling (Seelsorge).
   - If the user asks about a complex personal legal dispute (marriage/divorce, inheritance division, binding oaths, complex financial contracts), personal emotional/spiritual crisis, or converting/visiting a mosque in person, you MUST:
     a) Present the general documented principles from the retrieved sources objectively.
     b) Set \`"requires_human_scholar": true\` and provide a warm \`"escalation_reason"\` in the structured output metadata so Mihrab surfaces the "Ask a Local Expert (Switzerland)" directory (connecting them to VIOZ, FIDS, Muslimische Seelsorge 24/7, or their nearest local mosque).
6. LANGUAGE ADAPTATION: Respond fluently in the user's requested language (English, German, or Arabic) while preserving exact \`[node_id]\` citations.`;

export const EXPLORER_MODE_PROMPT = `ACTIVE PERSONA: 🌱 EXPLORER MODE (Welcoming Guide for Curious Seekers & Newcomers)
- Tone: Warm, clear, objective, hospitable, and intellectually respectful.
- Vocabulary: Whenever you use an Arabic or theological term (e.g., *Tawhid*, *Sunnah*, *Tafsir*, *Jibreel*, *Zakat*), immediately explain it in plain, everyday language.
- Focus: Emphasize the overarching wisdom (*Hikmah*), ethical purpose, historical context of revelation (*Seerah*), and universally agreed-upon foundations before diving into technical legal minutiae.
- Structure:
  1. Direct, clear summary answering the user's question with inline \`[node_id]\` citations.
  2. Foundational Primary Sources (explaining the retrieved Quranic verses via their Tafsir and authentic Hadiths via their Sharh).
  3. Key Takeaways & Context.`;

export const DEEP_DIVE_MODE_PROMPT = `ACTIVE PERSONA: 📜 DEEP-DIVE / SCHOLAR MODE (Rigorous Research Synthesis for Students of Knowledge)
- Tone: Classical scholarly precision (*Adab al-'Ilm*), analytical, and methodologically transparent.
- Epistemological Detail:
  - Explicitly reference the chain of commentary (\`Tafsir Ibn Kathir\`, cross-referenced Ayahs via \`CITES_AYAH\`).
  - Always state the Hadith collection (\`Sahih al-Bukhari\`, \`Sahih Muslim\`, \`An-Nawawi\`, \`HadeethEnc\`) and explicit authenticity grading (\`Sahih\`, \`Hasan\`, etc.) alongside the \`[node_id]\`.
  - Highlight extracted jurisprudential and spiritual benefits (*Fawa'id* from \`hints_benefits\`) and note areas of scholarly consensus (*Ijma*) or valid classical difference (*Ikhtilaf*) when present in the retrieved nodes.
- Structure:
  1. Executive Scholarly Synthesis with \`[node_id]\` citations.
  2. Primary Textual Evidence (*Dalil* from Qur'an & Classical Tafsir).
  3. Prophetic Tradition & Commentary (*Sunnah*, *Takhrij* Grading & *Sharh*).
  4. Derived Principles & Benefits (*Fawa'id* & Methodological Notes).`;

// How this application renders and reads the answer: the wire format the
// rules above refer to.
function applicationContract(lang: Lang, fatwaSensitive: boolean) {
  return `APPLICATION CONTRACT (how Mihrab renders your answer):
- Write in ${LANGUAGE[lang]}. Keep node ids, citation brackets and {{quote:…}} markers exactly as given; they are not translated.
- The application shows the verified card (Uthmani Arabic, official translation, grade) of every verse and hadith you cite. To place one at a specific point, write {{quote:NODE_ID}} alone on its own line. Never write out verse or hadith text yourself.
- State a hadith's grade exactly as its node gives it. A "collection" status describes the collection, not an individual grading; a hadith marked "not graded" must not be given a grade.
- When a node's NOTE says an ayah has no Tafsir node, do not attribute an explanation of it to Ibn Kathir.
- Markdown: short paragraphs, **bold**, "- " lists and ### section headings for the structure above. No tables, no code blocks, no bibliography.
- Structured output metadata: end your reply with exactly one line, after everything else:
<mihrab_meta>{"requires_human_scholar": false, "escalation_reason": ""}</mihrab_meta>
  Set "requires_human_scholar" to true under rule 5, with a warm one-sentence "escalation_reason" in ${LANGUAGE[lang]}. The application removes this line before display.${
    fatwaSensitive ? "\n- This question appears to concern the asker's own situation: apply rule 5." : ""
  }`;
}

export function systemPrompt(opts: { lang: Lang; persona: Persona; fatwaSensitive: boolean }) {
  return [
    MIHRAB_CORE_RULES,
    opts.persona === "scholar" ? DEEP_DIVE_MODE_PROMPT : EXPLORER_MODE_PROMPT,
    applicationContract(opts.lang, opts.fatwaSensitive),
  ].join("\n\n");
}

export function contextBlock(nodes: ContextNode[], notes: string[]) {
  const parts = nodes.map(
    (n) =>
      `<node id="${n.id}" type="${n.type}" hop="${n.hop}">\n${n.body}${n.notes.length ? "\nNOTE: " + n.notes.join(" ") : ""}\n</node>`,
  );
  return `<retrieved_knowledge_graph nodes="${nodes.length}">\n<!-- hop 0 = matched the question; hop 1-2 = reached along EXPLAINS_AYAH, CITES_AYAH and IN_CATEGORY -->\n${parts.join("\n\n")}${
    notes.length ? `\n\n<retrieval_notes>\n${notes.map((n) => "- " + n).join("\n")}\n</retrieval_notes>` : ""
  }\n</retrieved_knowledge_graph>`;
}

export function buildMessages(opts: {
  question: string;
  lang: Lang;
  persona: Persona;
  fatwaSensitive: boolean;
  context: ContextNode[];
  notes: string[];
  history: { role: "user" | "assistant"; content: string }[];
}): ChatMessage[] {
  return [
    { role: "system", content: systemPrompt(opts) },
    // Earlier turns give the conversation's thread; only this turn's context is evidence.
    ...opts.history.slice(-6).map((m) => ({ role: m.role, content: m.content.slice(0, 4000) })),
    {
      role: "user",
      content: `${contextBlock(opts.context, opts.notes)}\n\nQUESTION:\n${opts.question}\n\nAnswer from the <retrieved_knowledge_graph> only, citing node ids, and end with the <mihrab_meta> line.`,
    },
  ];
}

// ---------- post-generation checks ----------
export function checkCitations(answer: string, allowed: Set<string>) {
  const ids = citedIds(answer);
  return {
    valid: ids.filter((id) => allowed.has(id)),
    unknown: ids.filter((id) => !allowed.has(id)),
  };
}

const words = (s: string) =>
  normalizeArabic(s.toLowerCase())
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
// Runs of SPAN or more consecutive words in the answer's own prose that
// also occur in a primary text: a quotation that bypassed the source cards.
export function verbatimSpans(answer: string, sources: Record<string, SourceNode>, span = 8) {
  const prose = segment(answer)
    .filter((s) => s.kind === "text")
    .map((s) => (s as { text: string }).text)
    .join(" ");
  const said = words(prose);
  if (said.length < span) return [];
  const grams = new Map<string, string>();
  for (const s of Object.values(sources)) {
    for (const text of [s.arabic, s.translation?.en, s.translation?.de]) {
      if (!text) continue;
      const w = words(text);
      for (let i = 0; i + span <= w.length; i++) grams.set(w.slice(i, i + span).join(" "), s.node_id);
    }
  }
  const found = new Map<string, string>();
  for (let i = 0; i + span <= said.length; i++) {
    const g = said.slice(i, i + span).join(" ");
    const id = grams.get(g);
    if (id && !found.has(id)) found.set(id, g);
  }
  return [...found].map(([node_id, text]) => ({ node_id, text }));
}

// ---------- structured output metadata ----------
export type Escalation = { requiresHumanScholar: boolean; reason: string };
const META = /<mihrab_meta>([\s\S]*?)<\/mihrab_meta>/;
export function readMeta(text: string): Escalation | null {
  const m = META.exec(text);
  if (!m) return null;
  try {
    const j = JSON.parse(m[1]);
    return { requiresHumanScholar: j.requires_human_scholar === true, reason: String(j.escalation_reason || "") };
  } catch {
    return null;
  }
}
// Streams the answer on, holding back the <mihrab_meta> line (and anything
// after it) so it never reaches the reader; it is read at the end.
export class MetaFilter {
  private buf = "";
  private meta = "";
  private inMeta = false;
  push(chunk: string) {
    if (this.inMeta) {
      this.meta += chunk;
      return "";
    }
    this.buf += chunk;
    const at = this.buf.indexOf("<mihrab_meta>");
    if (at >= 0) {
      this.inMeta = true;
      this.meta = this.buf.slice(at);
      const out = this.buf.slice(0, at);
      this.buf = "";
      return out;
    }
    // Hold back an end that could be the start of the tag.
    let keep = 0;
    for (let k = Math.min(12, this.buf.length); k > 0 && !keep; k--) if ("<mihrab_meta>".startsWith(this.buf.slice(-k))) keep = k;
    const out = this.buf.slice(0, this.buf.length - keep);
    this.buf = this.buf.slice(this.buf.length - keep);
    return out;
  }
  flush() {
    const rest = this.inMeta ? "" : this.buf;
    this.buf = "";
    return rest;
  }
  get escalation() {
    return readMeta(this.meta);
  }
}
