// The platform around Mihrab: the welcome page, the mock sign-in and register
// screens, Home, and a page for each area that is still planned.
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, LogOut, Monitor, Moon, Sun } from "lucide-react";
import { PRAYERS, type Lang, type Prayer } from "../../../../packages/shared/src/mihrab";
import { readStorage, writeStorage } from "../kit/util";
import { fetchPrayerTimes } from "../mihrab/api";
import { STRINGS } from "../mihrab/i18n";
import { SALAH, SWISS_PLACES, clockIn, minutesOf, nextDay, placeName, placeQuery, readPrefs, span, type Prefs } from "../mihrab/PrayerClock";
import { AREAS, PLATFORM, readSession, register, signIn, signInAsGuest, signOut, type AreaId, type Session } from "./config";
import { PSTRINGS, type PStrings } from "./i18n";
import { Find } from "./Find";
import { ComingUp, Gather } from "./Gather";
import { DueToday, Learn } from "./Learn";
import { Connect } from "./Connect";
import { Nikah } from "./Nikah";
import "../styles/mihrab-theme.css";
import "../mihrab/mihrab.css";
import "./platform.css";

type ThemePref = "system" | "light" | "dark";
const LANGS: Lang[] = ["en", "de", "ar"];

// Language and theme are shared with Mihrab, so they carry across areas.
function usePrefs() {
  const [lang, setLang] = useState<Lang>(() => {
    const l = readStorage("mihrab.lang", "en") as Lang;
    return LANGS.includes(l) ? l : "en";
  });
  const [theme, setTheme] = useState<ThemePref>(() => (readStorage("mihrab.theme", "system") as ThemePref) || "system");
  useEffect(() => writeStorage("mihrab.lang", lang), [lang]);
  useEffect(() => {
    writeStorage("mihrab.theme", theme);
    const root = document.documentElement;
    if (theme === "system") delete root.dataset.mihrabTheme;
    else root.dataset.mihrabTheme = theme;
    return () => {
      delete root.dataset.mihrabTheme;
    };
  }, [theme]);
  return { lang, setLang, theme, setTheme };
}

// Where the person was going when they were sent to sign in; every link
// between the welcome, sign-in and register pages carries it along.
function useFrom() {
  const from = (useLocation().state as { from?: string } | null)?.from;
  return from ? { from } : undefined;
}

export function PlatformMark({ size = 28 }: { size?: number }) {
  return (
    <svg className="pf-mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <path d="M16 3a13 13 0 1 0 9.6 21.8A10.5 10.5 0 0 1 16 3Z" />
      <path d="m22.5 9 1.1 2.6 2.8.3-2.1 1.9.6 2.8-2.4-1.5-2.4 1.5.6-2.8-2.1-1.9 2.8-.3Z" />
    </svg>
  );
}

// Sends anyone who is not signed in to the welcome page, and remembers where
// they were going.
export function RequireSession({ children }: { children: ReactNode }) {
  const location = useLocation();
  if (!readSession()) return <Navigate to="/welcome" replace state={{ from: location.pathname + location.search }} />;
  return <>{children}</>;
}

export function Frame(props: { page: string; children: (ctx: { t: PStrings; lang: Lang; session: Session | null }) => ReactNode }) {
  const { lang, setLang, theme, setTheme } = usePrefs();
  const navigate = useNavigate();
  const t = PSTRINGS[lang];
  const session = readSession();
  const from = useFrom();
  useEffect(() => {
    document.title = `${PLATFORM.name} · ${PLATFORM.nameAr}`;
  }, []);
  return (
    <div className="mh-root pf-root" dir={lang === "ar" ? "rtl" : "ltr"} lang={lang}>
      <header className="mh-top pf-top">
        <Link className="mh-brand" to={session ? "/home" : "/welcome"} aria-label={PLATFORM.name}>
          <PlatformMark />
          <span className="mh-brand__name">{PLATFORM.name}</span>
          <span className="mh-brand__ar" lang="ar">
            {PLATFORM.nameAr}
          </span>
        </Link>
        <span className="pf-badge" title={t.pocNote}>
          {t.pocBadge}
        </span>
        <span className="pf-spacer" />
        <div className="mh-seg mh-seg--lang" role="radiogroup" aria-label="Language">
          {LANGS.map((l) => (
            <button key={l} role="radio" aria-checked={lang === l} className={lang === l ? "is-on" : ""} onClick={() => setLang(l)}>
              {l.toUpperCase()}
            </button>
          ))}
        </div>
        <button
          className="mh-icon-btn"
          aria-label={`${t.theme}: ${theme}`}
          title={`${t.theme}: ${theme}`}
          onClick={() => setTheme(theme === "system" ? "light" : theme === "light" ? "dark" : "system")}
        >
          {theme === "system" ? <Monitor size={16} /> : theme === "light" ? <Sun size={16} /> : <Moon size={16} />}
        </button>
        {session ? (
          <>
            <span className="pf-user" dir="auto">
              {session.name}
            </span>
            <button
              type="button"
              className="pf-btn is-quiet"
              onClick={() => {
                signOut();
                navigate("/welcome");
              }}
            >
              <LogOut size={14} aria-hidden /> {t.signOut}
            </button>
          </>
        ) : (
          props.page === "welcome" && (
            <>
              <Link className="pf-btn is-quiet" to="/login" state={from}>
                {t.signIn}
              </Link>
              <Link className="pf-btn" to="/register" state={from}>
                {t.register}
              </Link>
            </>
          )
        )}
      </header>
      <div className="pf-main">{props.children({ t, lang, session })}</div>
    </div>
  );
}

function AreaCard({ id, t, signedIn }: { id: AreaId; t: PStrings; signedIn: boolean }) {
  const area = AREAS.find((a) => a.id === id)!;
  const text = t.areas[id];
  const target = area.to ?? `/areas/${id}`;
  return (
    // Before sign-in, a card leads to registering and then on to its area.
    <Link className={`pf-card${area.to ? " is-ready" : ""}`} to={signedIn ? target : "/register"} state={signedIn ? undefined : { from: target }}>
      <span className="pf-card__icon" aria-hidden>
        {area.icon}
      </span>
      <strong>{text.name}</strong>
      <p>{text.line}</p>
      <span className={`pf-status${area.to ? " is-ready" : ""}`}>{area.to ? t.ready : t.plannedStep(area.step)}</span>
    </Link>
  );
}

function Welcome() {
  const navigate = useNavigate();
  const from = useFrom();
  if (readSession()) return <Navigate to="/home" replace />;
  return (
    <Frame page="welcome">
      {({ t }) => (
        <>
          <section className="pf-hero">
            <PlatformMark size={64} />
            <h1>{t.tagline}</h1>
            <p>{t.lead}</p>
            <div className="pf-actions">
              <Link className="pf-btn is-large" to="/register" state={from}>
                {t.register} <ArrowRight size={16} aria-hidden />
              </Link>
              <Link className="pf-btn is-quiet is-large" to="/login" state={from}>
                {t.signIn}
              </Link>
            </div>
            <button
              type="button"
              className="pf-link"
              onClick={() => {
                signInAsGuest(t.guestName);
                navigate(from?.from || "/home");
              }}
            >
              {t.guest}
            </button>
          </section>
          <section className="pf-section">
            <h2>{t.areasTitle}</h2>
            <div className="pf-grid">
              {AREAS.map((a) => (
                <AreaCard key={a.id} id={a.id} t={t} signedIn={false} />
              ))}
            </div>
          </section>
          <section className="pf-section">
            <h2>{t.principlesTitle}</h2>
            <div className="pf-grid pf-grid--promises">
              {t.principles.map(([title, body]) => (
                <div key={title} className="pf-promise">
                  <strong>{title}</strong>
                  <p>{body}</p>
                </div>
              ))}
            </div>
          </section>
          <p className="pf-note">{t.pocNote}</p>
        </>
      )}
    </Frame>
  );
}

function AuthForm({ mode, t }: { mode: "login" | "register"; t: PStrings }) {
  const navigate = useNavigate();
  const state = useFrom();
  const from = state?.from;
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [interests, setInterests] = useState<AreaId[]>([]);
  function submit(e: FormEvent) {
    e.preventDefault();
    // The password field is never read: this is a mock sign-in.
    if (mode === "register") register({ name, email, interests });
    else signIn(email);
    navigate(from || "/home", { replace: true });
  }
  const toggle = (id: AreaId) => setInterests((all) => (all.includes(id) ? all.filter((x) => x !== id) : [...all, id]));
  return (
    <form className="pf-auth" onSubmit={submit}>
      <PlatformMark size={44} />
      <h1>{mode === "register" ? t.createTitle : t.welcomeBack}</h1>
      {mode === "register" && (
        <label className="pf-field">
          <span>{t.name}</span>
          <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} autoComplete="name" autoFocus />
        </label>
      )}
      <label className="pf-field">
        <span>{t.email}</span>
        <input type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={200} autoComplete="email" autoFocus={mode === "login"} />
      </label>
      <label className="pf-field">
        <span>{t.password}</span>
        <input type="password" dir="ltr" required autoComplete="off" />
      </label>
      {mode === "register" && (
        <fieldset className="pf-interests">
          <legend>{t.interests}</legend>
          <div>
            {AREAS.map((a) => (
              <button key={a.id} type="button" aria-pressed={interests.includes(a.id)} className={interests.includes(a.id) ? "is-on" : ""} onClick={() => toggle(a.id)}>
                <span aria-hidden>{a.icon}</span> {t.areas[a.id].name}
              </button>
            ))}
          </div>
          <small>{t.interestsHint}</small>
        </fieldset>
      )}
      <button type="submit" className="pf-btn is-large">
        {mode === "register" ? t.register : t.signIn}
      </button>
      <p className="pf-auth__demo">{t.demoAuth}</p>
      <p className="pf-auth__switch">
        {mode === "register" ? t.haveAccount : t.noAccount}{" "}
        <Link to={mode === "register" ? "/login" : "/register"} state={state}>
          {mode === "register" ? t.signIn : t.register}
        </Link>
      </p>
      <Link className="pf-link" to="/welcome" state={state}>
        ← {t.back}
      </Link>
    </form>
  );
}

// Today's prayer times for the city chosen here or in Mihrab's prayer clock.
function TodayCard({ t, lang }: { t: PStrings; lang: Lang }) {
  const m = STRINGS[lang];
  const [prefs, setPrefs] = useState<Prefs>(readPrefs);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 20_000);
    return () => clearInterval(id);
  }, []);
  const choose = (name: string) => {
    const next: Prefs = { ...prefs, place: { kind: "ch", name } };
    writeStorage("mihrab.prayer", JSON.stringify(next));
    setPrefs(next);
  };
  const place = prefs.place;
  const guessTz = !place || place.kind === "city" ? Intl.DateTimeFormat().resolvedOptions().timeZone : place.kind === "ch" ? "Europe/Zurich" : place.tz;
  const query = (date: string) => ({ ...placeQuery(place!), method: prefs.method, school: prefs.school, date });
  const first = clockIn(guessTz, now);
  const today = useQuery({ queryKey: ["prayer", prefs, first.date], queryFn: () => fetchPrayerTimes(query(first.date)), enabled: !!place, staleTime: 6 * 3600_000, retry: 1 });
  const times = today.data;
  const here = clockIn(times?.timezone || guessTz, now);
  const afterIsha = !!times && here.minutes >= minutesOf(times.timings.isha);
  const tomorrow = useQuery({
    queryKey: ["prayer", prefs, nextDay(first.date)],
    queryFn: () => fetchPrayerTimes(query(nextDay(first.date))),
    enabled: !!place && afterIsha,
    staleTime: 6 * 3600_000,
  });
  let next: { prayer: Prayer; at: string; inMin: number } | null = null;
  if (times) {
    const p = SALAH.find((x) => minutesOf(times.timings[x]) > here.minutes);
    if (p) next = { prayer: p, at: times.timings[p], inMin: minutesOf(times.timings[p]) - here.minutes };
    else if (tomorrow.data) next = { prayer: "fajr", at: tomorrow.data.timings.fajr, inMin: 1440 - here.minutes + minutesOf(tomorrow.data.timings.fajr) };
  }
  const hijri = times && (lang === "ar" ? `${times.hijri.day} ${times.hijri.monthAr} ${times.hijri.year} هـ` : `${times.hijri.day} ${times.hijri.monthEn} ${times.hijri.year} AH`);
  return (
    <section className="pf-today" aria-label={m.prayerTitle}>
      <header>
        <div>
          <span className="pf-today__label">{t.today}</span>
          <strong className="pf-today__clock" dir="ltr">
            {here.hhmm}
          </strong>
          {hijri && <span className="pf-today__hijri">{hijri}</span>}
        </div>
        <label className="pf-field pf-field--inline">
          <span>{t.city}</span>
          <select value={place?.kind === "ch" ? place.name : place ? "__other" : ""} onChange={(e) => e.target.value && e.target.value !== "__other" && choose(e.target.value)}>
            {!place && <option value="">—</option>}
            {place && place.kind !== "ch" && <option value="__other">{placeName(place, m)}</option>}
            {SWISS_PLACES.map((p) => (
              <option key={p.name} value={p.name}>
                {p.name} ({p.canton})
              </option>
            ))}
          </select>
        </label>
      </header>
      {!place && <p className="pf-today__empty">{t.choosePlace}</p>}
      {today.error && <p className="mh-error">{(today.error as Error).message}</p>}
      {times && (
        <>
          {next && (
            <p className="pf-today__next">
              {afterIsha ? `${t.tomorrowFajr} · \u2066${next.at}\u2069 · ${span(next.inMin)}` : t.nextIn(m.prayerNames[next.prayer], span(next.inMin))}
            </p>
          )}
          <ol className="pf-today__times">
            {PRAYERS.map((p) => (
              <li key={p} className={`${next?.prayer === p && !afterIsha ? "is-next" : ""}${minutesOf(times.timings[p]) <= here.minutes ? " is-past" : ""}${p === "sunrise" ? " is-sunrise" : ""}`}>
                <span>{m.prayerNames[p]}</span>
                <strong dir="ltr">{times.timings[p]}</strong>
              </li>
            ))}
          </ol>
          <p className="pf-today__source">{m.prayerSource(times.source, times.method.name)}</p>
        </>
      )}
    </section>
  );
}

function Home() {
  return (
    <Frame page="home">
      {({ t, lang, session }) => {
        const mine = AREAS.filter((a) => session!.interests.includes(a.id));
        const rest = AREAS.filter((a) => !session!.interests.includes(a.id));
        const [ask, library, notebook] = t.knowledgeLinks;
        return (
          <>
            <section className="pf-greeting">
              <h1 dir="auto">{t.greeting(session!.name)}</h1>
              <p>{t.homeLead}</p>
            </section>
            <TodayCard t={t} lang={lang} />
            <nav className="pf-quick" aria-label={t.allAreas}>
              <Link to="/mihrab">📖 {ask}</Link>
              <Link to="/mihrab/library">📚 {library}</Link>
              <Link to="/mihrab/notebook">📝 {notebook}</Link>
              <Link to="/find/mosques">🕌 {t.find.findMosque}</Link>
              <Link to="/find/halal">🍽️ {t.find.halal}</Link>
              <Link to="/gather">🗓️ {t.gather.events}</Link>
              <Link to="/learn/quran">🎧 {t.learn.quran}</Link>
              <Link to="/connect">🤝 {t.connect.findTeacher}</Link>
            </nav>
            <DueToday t={t} viewer={session!.name} />
            <ComingUp t={t} lang={lang} viewer={session!.name} />
            {mine.length > 0 && (
              <section className="pf-section">
                <h2>{t.yourAreas}</h2>
                <div className="pf-grid">
                  {mine.map((a) => (
                    <AreaCard key={a.id} id={a.id} t={t} signedIn />
                  ))}
                </div>
              </section>
            )}
            <section className="pf-section">
              <h2>{t.allAreas}</h2>
              <div className="pf-grid">
                {rest.map((a) => (
                  <AreaCard key={a.id} id={a.id} t={t} signedIn />
                ))}
              </div>
            </section>
            <p className="pf-note">{t.pocNote}</p>
          </>
        );
      }}
    </Frame>
  );
}

function AreaPage() {
  const { id } = useParams();
  const area = AREAS.find((a) => a.id === id);
  if (!area) return <Navigate to="/home" replace />;
  if (area.to) return <Navigate to={area.to} replace />;
  return (
    <Frame page="area">
      {({ t }) => (
        <section className="pf-area">
          <Link className="pf-link" to="/home">
            ← {t.home}
          </Link>
          <span className="pf-card__icon" aria-hidden>
            {area.icon}
          </span>
          <h1>{t.areas[area.id].name}</h1>
          <p className="pf-area__line">{t.areas[area.id].line}</p>
          <span className="pf-status">{t.planned}</span>
          <p>{t.areaPlanned}</p>
          <ul>
            {t.areas[area.id].planned.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          <p className="mh-muted">{t.areaStep(area.step)}</p>
        </section>
      )}
    </Frame>
  );
}

export default function Platform({ page }: { page: "welcome" | "login" | "register" | "home" | "area" | "find" | "gather" | "learn" | "connect" | "nikah" }) {
  if (page === "welcome") return <Welcome />;
  if (page === "login" || page === "register") {
    if (readSession()) return <Navigate to="/home" replace />;
    return <Frame page={page}>{({ t }) => <AuthForm mode={page} t={t} />}</Frame>;
  }
  return <RequireSession>{page === "home" ? <Home /> : page === "find" ? <Find /> : page === "gather" ? <Gather /> : page === "learn" ? <Learn /> : page === "connect" ? <Connect /> : page === "nikah" ? <Nikah /> : <AreaPage />}</RequireSession>;
}
