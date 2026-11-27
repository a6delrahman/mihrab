// The Learn area: learning paths built from the corpus's own verses and
// hadith, and a Qur'an memorization tool (listen, mark what you know by
// heart, review it when it comes due).
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, BookOpen, Check, Eye, Play, Repeat, Search, Square } from "lucide-react";
import { LEARNING_PATHS, RECITER, ayahAudioUrl, isDue, type AyahAction, type LearnProgress, type Lesson } from "../../../../packages/shared/src/learning";
import type { Lang, LibraryChapter, SourceNode } from "../../../../packages/shared/src/mihrab";
import { fetchBooks, fetchChapter, fetchNode, locateNode } from "../mihrab/api";
import { STRINGS } from "../mihrab/i18n";
import { SourceCard } from "../mihrab/sources";
import { ayahAction, fetchProgress, setLessonDone } from "./api";
import { Frame } from "./Platform";
import type { PStrings } from "./i18n";

type Ctx = { t: PStrings; lang: Lang; viewer: string };
// Short surahs many people learn first.
const STARTERS = [1, 112, 113, 114, 108, 103, 110];
const locale = (lang: Lang) => (lang === "de" ? "de-CH" : lang === "ar" ? "ar" : "en-GB");
const niceDate = (date: string, lang: Lang) =>
  new Intl.DateTimeFormat(locale(lang), { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(new Date(date + "T12:00:00Z"));
const ayahId = (surah: number, ayah: number) => `ayah:${surah}:${ayah}`;
const parseAyah = (id: string) => {
  const [, s, a] = id.split(":");
  return { surah: Number(s), ayah: Number(a) };
};

// ---------- progress ----------
const progressKey = (viewer: string) => ["learn", viewer];
function useProgress(viewer: string) {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: progressKey(viewer), queryFn: () => fetchProgress(viewer) });
  const keep = (p: LearnProgress) => queryClient.setQueryData(progressKey(viewer), p);
  const lesson = useMutation({ mutationFn: (v: { id: string; done: boolean }) => setLessonDone(viewer, v.id, v.done), onSuccess: keep });
  const ayah = useMutation({ mutationFn: (v: { id: string; action: AyahAction }) => ayahAction(viewer, v.id, v.action), onSuccess: keep });
  return { progress: query.data, error: query.error || lesson.error || ayah.error, lesson, ayah };
}
const dueIds = (p: LearnProgress | undefined) =>
  p
    ? Object.entries(p.ayahs)
        .filter(([, v]) => isDue(v, p.today))
        .map(([id]) => id)
        .sort((a, b) => parseAyah(a).surah - parseAyah(b).surah || parseAyah(a).ayah - parseAyah(b).ayah)
    : [];
const nextDueDate = (p: LearnProgress) =>
  Object.values(p.ayahs)
    .map((v) => v.due)
    .filter((d) => d > p.today)
    .sort()[0];

// The surahs of the Qur'an, and how many verses come before each (for audio).
function useSurahs(lang: Lang) {
  const books = useQuery({ queryKey: ["mihrab-books", lang], queryFn: () => fetchBooks(lang), staleTime: 3600_000 });
  return useMemo(() => {
    const chapters = books.data?.find((b) => b.id === "quran")?.chapters || [];
    const before = new Map<number, number>();
    let sum = 0;
    for (const c of [...chapters].sort((a, b) => a.number - b.number)) {
      before.set(c.number, sum);
      sum += c.count;
    }
    return { chapters, before, error: books.error };
  }, [books.data, books.error]);
}

// ---------- audio ----------
type Track = { id: string; url: string };
// Plays verses one after another, each as many times as asked.
function usePlayer() {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const stop = () => {
    audio.current?.pause();
    audio.current = null;
    setPlaying(null);
  };
  function play(queue: Track[], times: number) {
    stop();
    setFailed(false);
    let index = 0,
      round = 1;
    const start = () => {
      const track = queue[index];
      if (!track) return stop();
      const a = new Audio(track.url);
      audio.current = a;
      setPlaying(track.id);
      a.onended = () => {
        if (round < times) round++;
        else {
          round = 1;
          index++;
        }
        start();
      };
      a.onerror = () => {
        setFailed(true);
        stop();
      };
      void a.play().catch(() => {
        // Stopped before it could start, or blocked by the browser.
        if (audio.current === a) {
          setFailed(true);
          stop();
        }
      });
    };
    start();
  }
  useEffect(() => stop, []);
  return { playing, failed, play, stop };
}

function BackLink({ to, label }: { to: string; label: string }) {
  return (
    <Link className="pf-link pf-back" to={to}>
      <ArrowLeft size={14} aria-hidden /> {label}
    </Link>
  );
}
function Bar({ value, total }: { value: number; total: number }) {
  return (
    <span className="pf-bar" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={value}>
      <span style={{ width: `${total ? Math.round((value / total) * 100) : 0}%` }} />
    </span>
  );
}

// ---------- overview ----------
function LearnHome({ t, lang, viewer }: Ctx) {
  const l = t.learn;
  const { progress } = useProgress(viewer);
  const done = new Set(progress?.lessons || []);
  const memorized = progress ? Object.keys(progress.ayahs).length : 0;
  const due = dueIds(progress).length;
  return (
    <div className="pf-learn">
      <section className="pf-section">
        <h2>{l.paths}</h2>
        <p className="pf-lead">{l.pathsLead}</p>
        <div className="pf-grid">
          {LEARNING_PATHS.map((p) => {
            const n = p.lessons.filter((x) => done.has(x.id)).length;
            return (
              <Link key={p.id} className="pf-card is-ready" to={`/learn/path/${p.id}`}>
                <span className="pf-card__icon" aria-hidden>
                  {p.icon}
                </span>
                <strong>{p.title[lang]}</strong>
                <p>{p.audience[lang]}</p>
                <Bar value={n} total={p.lessons.length} />
                <span className="mh-muted">{l.lessonsDone(n, p.lessons.length)}</span>
              </Link>
            );
          })}
        </div>
      </section>
      <section className="pf-section">
        <h2>{l.quran}</h2>
        <div className="pf-quranhero">
          <div>
            <p>{l.quranLead}</p>
            <p className="pf-quranhero__stats">
              <strong>{l.memorized(memorized)}</strong>
              <span>{due ? l.dueToday(due) : l.nothingDue}</span>
            </p>
          </div>
          <div className="pf-actions">
            <Link className="pf-btn" to="/learn/quran">
              <BookOpen size={15} aria-hidden /> {l.chooseSurah}
            </Link>
            <Link className={`pf-btn${due ? "" : " is-quiet"}`} to="/learn/quran/review">
              <Repeat size={15} aria-hidden /> {l.review}
              {due > 0 && <span className="pf-count">{due}</span>}
            </Link>
          </div>
        </div>
      </section>
      <section className="pf-section">
        <h2>
          {l.tutor} <span className="pf-status">{t.planned}</span>
        </h2>
        <div className="pf-grid pf-grid--promises">
          <div className="pf-promise">
            <strong>🎙️ {l.tutorAi}</strong>
          </div>
          <div className="pf-promise">
            <strong>🧑‍🏫 {l.tutorHuman}</strong>
          </div>
        </div>
        <p className="pf-lead">{l.tutorNote}</p>
      </section>
    </div>
  );
}

// ---------- a learning path ----------
// A lesson's verses and hadith, fetched when the lesson is opened.
function LessonSources({ lesson, lang, t }: { lesson: Lesson; lang: Lang; t: PStrings }) {
  const navigate = useNavigate();
  const sources = useQuery({
    queryKey: ["lesson-sources", lesson.id, lang],
    queryFn: () => Promise.all(lesson.sources.map((id) => fetchNode(id, lang).then((n) => n.source))),
    staleTime: 3600_000,
  });
  const open = (id: string) =>
    locateNode(id, lang)
      .then((at) => navigate(`/mihrab/library/${at.book}/${at.chapter}?at=${encodeURIComponent(id)}`))
      .catch(() => {});
  if (sources.error) return <p className="mh-error">{(sources.error as Error).message}</p>;
  if (!sources.data) return <p className="mh-muted">…</p>;
  return (
    <div className="pf-sources">
      <p className="mh-muted">{t.learn.sourcesNote}</p>
      {sources.data.map((s: SourceNode) => (
        <div key={s.node_id}>
          <SourceCard source={s} lang={lang} showArabic t={STRINGS[lang]} />
          <button type="button" className="pf-link" onClick={() => open(s.node_id)}>
            {t.learn.openInLibrary}
          </button>
        </div>
      ))}
    </div>
  );
}

function PathPage({ id, t, lang, viewer }: Ctx & { id: string }) {
  const l = t.learn;
  const path = LEARNING_PATHS.find((p) => p.id === id);
  const { progress, lesson, error } = useProgress(viewer);
  const [open, setOpen] = useState<string | null>(null);
  if (!path) return <Navigate to="/learn" replace />;
  const done = new Set(progress?.lessons || []);
  const n = path.lessons.filter((x) => done.has(x.id)).length;
  return (
    <div className="pf-learn pf-path">
      <BackLink to="/learn" label={l.back} />
      <header className="pf-path__head">
        <span className="pf-card__icon" aria-hidden>
          {path.icon}
        </span>
        <div>
          <h1>{path.title[lang]}</h1>
          <p>{path.audience[lang]}</p>
        </div>
      </header>
      <p className="pf-path__progress">
        <Bar value={n} total={path.lessons.length} />
        <span className="mh-muted">{l.lessonsDone(n, path.lessons.length)}</span>
      </p>
      {error && <p className="mh-error">{(error as Error).message}</p>}
      <ol className="pf-lessons">
        {path.lessons.map((x, i) => {
          const isOpen = open === x.id;
          const isDone = done.has(x.id);
          return (
            <li key={x.id} className={`pf-lesson${isDone ? " is-done" : ""}${isOpen ? " is-open" : ""}`}>
              <button type="button" className="pf-lesson__head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : x.id)}>
                <span className="pf-lesson__no">{isDone ? <Check size={15} aria-label={l.done} /> : i + 1}</span>
                <span>
                  <small>{l.lesson(i + 1)}</small>
                  <strong>{x.title[lang]}</strong>
                </span>
              </button>
              {isOpen && (
                <div className="pf-lesson__body">
                  <p className="pf-lesson__intro">{x.intro[lang]}</p>
                  <LessonSources lesson={x} lang={lang} t={t} />
                  <div className="pf-actions">
                    <button type="button" className={`pf-btn${isDone ? " is-quiet" : ""}`} disabled={lesson.isPending} onClick={() => lesson.mutate({ id: x.id, done: !isDone })}>
                      {isDone && <Check size={14} aria-hidden />} {isDone ? l.done : l.markDone}
                    </button>
                    {x.id === "kids-short-surahs" && (
                      <Link className="pf-btn is-quiet" to="/learn/quran">
                        {l.quran}
                      </Link>
                    )}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

// ---------- Qur'an: the surahs ----------
function SurahRow({ c, memorized, t }: { c: LibraryChapter; memorized: number; t: PStrings }) {
  return (
    <Link className="pf-surah" to={`/learn/quran/${c.number}`}>
      <span className="pf-lesson__no">{c.number}</span>
      <span className="pf-surah__name">
        <strong>{c.title}</strong>
        <small>{c.subtitle}</small>
      </span>
      {c.titleAr && (
        <span className="pf-surah__ar" lang="ar" dir="rtl">
          {c.titleAr}
        </span>
      )}
      <span className="pf-surah__progress">
        <Bar value={memorized} total={c.count} />
        <small>{memorized ? t.learn.memorizedOf(memorized, c.count) : t.learn.verses(c.count)}</small>
      </span>
    </Link>
  );
}

function QuranHome({ t, lang, viewer }: Ctx) {
  const l = t.learn;
  const { chapters, error } = useSurahs(lang);
  const { progress } = useProgress(viewer);
  const [query, setQuery] = useState("");
  const perSurah = useMemo(() => {
    const m = new Map<number, number>();
    for (const id of Object.keys(progress?.ayahs || {})) m.set(parseAyah(id).surah, (m.get(parseAyah(id).surah) || 0) + 1);
    return m;
  }, [progress]);
  const q = query.trim().toLowerCase();
  const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9؀-ۿ]/g, "");
  const shown = chapters.filter((c) => !q || String(c.number) === q || plain(c.title).includes(plain(q)) || plain(c.subtitle || "").includes(plain(q)) || (c.titleAr || "").includes(query.trim()));
  const due = dueIds(progress).length;
  return (
    <div className="pf-learn">
      <BackLink to="/learn" label={l.back} />
      <header className="pf-path__head">
        <span className="pf-card__icon" aria-hidden>
          🎧
        </span>
        <div>
          <h1>{l.quran}</h1>
          <p>{l.quranLead}</p>
        </div>
        <Link className={`pf-btn${due ? "" : " is-quiet"}`} to="/learn/quran/review">
          <Repeat size={15} aria-hidden /> {l.review}
          {due > 0 && <span className="pf-count">{due}</span>}
        </Link>
      </header>
      {error && <p className="mh-error">{(error as Error).message}</p>}
      <form className="pf-search" onSubmit={(e) => e.preventDefault()}>
        <Search size={15} aria-hidden />
        <input value={query} dir="auto" placeholder={l.searchSurah} aria-label={l.searchSurah} onChange={(e) => setQuery(e.target.value)} />
      </form>
      {!q && (
        <section className="pf-section">
          <h2>{l.suggested}</h2>
          <div className="pf-surahs">
            {STARTERS.map((n) => chapters.find((c) => c.number === n)).map((c) => c && <SurahRow key={c.id} c={c} memorized={perSurah.get(c.number) || 0} t={t} />)}
          </div>
        </section>
      )}
      <section className="pf-section">
        <h2>{l.allSurahs}</h2>
        <div className="pf-surahs">
          {shown.map((c) => (
            <SurahRow key={c.id} c={c} memorized={perSurah.get(c.number) || 0} t={t} />
          ))}
        </div>
      </section>
    </div>
  );
}

// ---------- Qur'an: one surah ----------
function Translation({ s, lang }: { s: SourceNode; lang: Lang }) {
  if (lang === "ar") return null;
  const which = lang === "de" && s.translation?.de ? "de" : "en";
  const text = s.translation?.[which];
  return text ? (
    <p className="pf-ayah__tr" lang={which} dir="ltr">
      {text}
    </p>
  ) : null;
}

function SurahPage({ n, t, lang, viewer }: Ctx & { n: number }) {
  const l = t.learn;
  const { chapters, before } = useSurahs(lang);
  const chapter = chapters.find((c) => c.number === n);
  const page = useQuery({ queryKey: ["quran-surah", n, lang], queryFn: () => fetchChapter("quran", String(n), lang), staleTime: 3600_000 });
  const { progress, ayah, error } = useProgress(viewer);
  const player = usePlayer();
  const [times, setTimes] = useState(1);
  const [hidden, setHidden] = useState(false);
  const [shown, setShown] = useState<Set<string>>(new Set());
  useEffect(() => setShown(new Set()), [hidden, n]);
  const items = page.data?.items || [];
  const offset = before.get(n);
  const track = (s: SourceNode): Track => ({ id: s.node_id, url: ayahAudioUrl(offset ?? 0, parseAyah(s.node_id).ayah) });
  const memorized = items.filter((x) => progress?.ayahs[x.source.node_id]).length;
  const canPlay = offset !== undefined;
  return (
    <div className="pf-learn pf-surahpage">
      <BackLink to="/learn/quran" label={l.surahList} />
      <header className="pf-path__head">
        <span className="pf-lesson__no">{n}</span>
        <div>
          <h1>
            {chapter?.title}{" "}
            {chapter?.titleAr && (
              <span className="pf-surah__ar" lang="ar" dir="rtl">
                {chapter.titleAr}
              </span>
            )}
          </h1>
          <p>{chapter?.subtitle}</p>
        </div>
      </header>
      <p className="pf-path__progress">
        <Bar value={memorized} total={items.length} />
        <span className="mh-muted">{l.memorizedOf(memorized, items.length)}</span>
      </p>
      <div className="pf-surahtools">
        <button type="button" className="pf-btn" disabled={!canPlay || !items.length} onClick={() => (player.playing ? player.stop() : player.play(items.map((x) => track(x.source)), times))}>
          {player.playing ? <Square size={14} aria-hidden /> : <Play size={14} aria-hidden />} {player.playing ? l.stop : l.playAll}
        </button>
        <div className="mh-pills" role="radiogroup" aria-label={l.repeat}>
          <span className="mh-muted">{l.repeat}</span>
          {[1, 3, 5].map((x) => (
            <button key={x} type="button" role="radio" aria-checked={times === x} className={times === x ? "is-on" : ""} onClick={() => setTimes(x)}>
              <span dir="ltr">{x}×</span>
            </button>
          ))}
        </div>
        <label className="pf-toggle">
          <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} /> {l.hideText}
        </label>
      </div>
      {player.failed && <p className="mh-warning">{l.audioError}</p>}
      {(page.error || error) && <p className="mh-error">{((page.error || error) as Error).message}</p>}
      <ol className="pf-ayahs">
        {items.map(({ source: s }) => {
          const no = parseAyah(s.node_id).ayah;
          const mine = progress?.ayahs[s.node_id];
          const veiled = hidden && !shown.has(s.node_id);
          return (
            <li key={s.node_id} className={`pf-ayah${mine ? " is-known" : ""}${player.playing === s.node_id ? " is-playing" : ""}`}>
              <div className="pf-ayah__side">
                <span className="pf-lesson__no">{no}</span>
                <button
                  type="button"
                  className="mh-icon-btn"
                  disabled={!canPlay}
                  aria-label={player.playing === s.node_id ? l.stop : l.play}
                  title={player.playing === s.node_id ? l.stop : l.play}
                  onClick={() => (player.playing === s.node_id ? player.stop() : player.play([track(s)], times))}
                >
                  {player.playing === s.node_id ? <Square size={15} /> : <Play size={15} />}
                </button>
              </div>
              <div className="pf-ayah__text">
                {veiled ? (
                  <button type="button" className="pf-veil" onClick={() => setShown(new Set(shown).add(s.node_id))}>
                    <Eye size={15} aria-hidden /> {l.show}
                  </button>
                ) : (
                  <>
                    <p className="mh-arabic" lang="ar" dir="rtl">
                      {s.arabic}
                    </p>
                    <Translation s={s} lang={lang} />
                  </>
                )}
                <div className="pf-ayah__foot">
                  <button
                    type="button"
                    className={`pf-btn${mine ? "" : " is-quiet"}`}
                    aria-pressed={!!mine}
                    title={mine ? l.unmark : undefined}
                    disabled={ayah.isPending}
                    onClick={() => ayah.mutate({ id: s.node_id, action: mine ? "forget" : "memorize" })}
                  >
                    {mine && <Check size={14} aria-hidden />} {mine ? l.known : l.iKnow}
                  </button>
                  {mine && <span className="mh-muted">{l.nextReview(niceDate(mine.due, lang))}</span>}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <p className="mh-muted pf-credits">
        {l.audioBy(RECITER)} {l.gapsNote}
      </p>
    </div>
  );
}

// ---------- Qur'an: today's review ----------
function ReviewPage({ t, lang, viewer }: Ctx) {
  const l = t.learn;
  const { before } = useSurahs(lang);
  const { progress, ayah, error } = useProgress(viewer);
  const player = usePlayer();
  const due = dueIds(progress);
  const current = due[0];
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    setRevealed(false);
    player.stop();
  }, [current]);
  const node = useQuery({ queryKey: ["review-ayah", current, lang], queryFn: () => fetchNode(current!, lang).then((x) => x.source), enabled: !!current, staleTime: 3600_000 });
  const total = progress ? Object.keys(progress.ayahs).length : 0;
  const upcoming = progress ? nextDueDate(progress) : undefined;
  const at = current ? parseAyah(current) : null;
  const offset = at ? before.get(at.surah) : undefined;
  return (
    <div className="pf-learn pf-review">
      <BackLink to="/learn/quran" label={l.surahList} />
      <header className="pf-path__head">
        <span className="pf-card__icon" aria-hidden>
          🔁
        </span>
        <div>
          <h1>{l.reviewTitle}</h1>
          <p>{l.reviewLead}</p>
        </div>
      </header>
      {error && <p className="mh-error">{(error as Error).message}</p>}
      {progress && !current && (
        <div className="pf-reviewdone">
          <p>
            <strong>{total ? l.reviewDone : l.noneYet}</strong>
          </p>
          {total > 0 && upcoming && <p>{l.nextDue(niceDate(upcoming, lang))}</p>}
          <Link className="pf-btn" to="/learn/quran">
            <BookOpen size={15} aria-hidden /> {l.chooseSurah}
          </Link>
        </div>
      )}
      {current && at && (
        <div className="pf-reviewcard">
          <p className="pf-reviewcard__ref">
            <strong>{node.data?.title || `${at.surah}:${at.ayah}`}</strong>
            <span className="mh-muted">{l.left(due.length)}</span>
          </p>
          {revealed && node.data ? (
            <>
              <p className="mh-arabic" lang="ar" dir="rtl">
                {node.data.arabic}
              </p>
              <Translation s={node.data} lang={lang} />
            </>
          ) : (
            <button type="button" className="pf-veil" onClick={() => setRevealed(true)}>
              <Eye size={15} aria-hidden /> {l.show}
            </button>
          )}
          {player.failed && <p className="mh-warning">{l.audioError}</p>}
          <div className="pf-actions">
            <button type="button" className="pf-btn is-quiet" disabled={offset === undefined} onClick={() => (player.playing ? player.stop() : player.play([{ id: current, url: ayahAudioUrl(offset ?? 0, at.ayah) }], 1))}>
              {player.playing ? <Square size={14} aria-hidden /> : <Play size={14} aria-hidden />} {player.playing ? l.stop : l.play}
            </button>
            <button type="button" className="pf-btn is-quiet" disabled={ayah.isPending} onClick={() => ayah.mutate({ id: current, action: "again" })}>
              {l.again}
            </button>
            <button type="button" className="pf-btn" disabled={ayah.isPending} onClick={() => ayah.mutate({ id: current, action: "knew" })}>
              <Check size={14} aria-hidden /> {l.knew}
            </button>
          </div>
        </div>
      )}
      <p className="mh-muted pf-credits">{l.gapsNote}</p>
    </div>
  );
}

export function Learn() {
  const { pathname } = useLocation();
  const path = /^\/learn\/path\/([a-z-]+)\/?$/.exec(pathname)?.[1];
  const surah = Number(/^\/learn\/quran\/(\d{1,3})\/?$/.exec(pathname)?.[1]);
  const page = /^\/learn\/?$/.test(pathname)
    ? "home"
    : path
      ? "path"
      : /^\/learn\/quran\/?$/.test(pathname)
        ? "quran"
        : /^\/learn\/quran\/review\/?$/.test(pathname)
          ? "review"
          : surah >= 1 && surah <= 114
            ? "surah"
            : null;
  if (!page) return <Navigate to="/learn" replace />;
  return (
    <Frame page="learn">
      {({ t, lang, session }) => {
        const ctx = { t, lang, viewer: session?.name || t.guestName };
        if (page === "home") return <LearnHome {...ctx} />;
        if (page === "path") return <PathPage {...ctx} id={path!} />;
        if (page === "quran") return <QuranHome {...ctx} />;
        if (page === "review") return <ReviewPage {...ctx} />;
        return <SurahPage {...ctx} n={surah} key={surah} />;
      }}
    </Frame>
  );
}

// On Home: a nudge when memorized verses are due for review today.
export function DueToday({ t, viewer }: { t: PStrings; viewer: string }) {
  const { progress } = useProgress(viewer);
  const due = dueIds(progress).length;
  if (!due) return null;
  return (
    <Link className="pf-nudge" to="/learn/quran/review">
      <Repeat size={16} aria-hidden /> <strong>{t.learn.dueToday(due)}</strong> <span>{t.learn.review} →</span>
    </Link>
  );
}
