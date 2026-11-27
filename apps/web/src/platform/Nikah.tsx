// The Nikah area: what it is and its rules, a private profile, suggestions
// from invented sample profiles, and introduction requests that involve a
// wali. No real person can be found here, and there are no photos or names.
import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Languages, MapPin, ShieldAlert, Trash2, UserRound, X } from "lucide-react";
import type { Lang } from "../../../../packages/shared/src/mihrab";
import { CANTONS, MARITAL, MIN_AGE, WALI_RELATIONS, type NikahCard, type NikahProfile, type NikahProfileInput } from "../../../../packages/shared/src/nikah";
import { PERSON_LANGUAGES } from "../../../../packages/shared/src/platform";
import { readStorage, writeStorage } from "../kit/util";
import { askIntroduction, deleteNikahProfile, fetchIntroductions, fetchNikahProfile, fetchSuggestions, saveNikahProfile, withdrawIntroduction } from "./api";
import { Frame } from "./Platform";
import type { PStrings } from "./i18n";

type Ctx = { t: PStrings; lang: Lang; viewer: string };
type Tab = "suggestions" | "requests" | "profile";
const profileKey = (viewer: string) => ["nikah-profile", viewer];
// The rules are accepted once for each person, in this browser.
const ackKey = (viewer: string) => `nikah.ack.${viewer}`;
const thisYear = new Date().getFullYear();

function Gate({ t, viewer, onEnter }: Ctx & { onEnter: () => void }) {
  const n = t.nikah;
  const [checked, setChecked] = useState([false, false, false]);
  return (
    <div className="pf-nikah">
      <section className="pf-hero pf-nikah__hero">
        <span className="pf-card__icon" aria-hidden>
          💍
        </span>
        <h1>{n.title}</h1>
        <p>{n.lead}</p>
      </section>
      <p className="pf-find__note">{n.previewNote}</p>
      <section className="pf-section">
        <h2>{n.principlesTitle}</h2>
        <div className="pf-grid pf-grid--promises">
          {n.principles.map(([title, body]) => (
            <div key={title} className="pf-promise">
              <strong>{title}</strong>
              <p>{body}</p>
            </div>
          ))}
        </div>
      </section>
      <form
        className="pf-nikah__agree"
        onSubmit={(e) => {
          e.preventDefault();
          if (checked.every(Boolean)) {
            writeStorage(ackKey(viewer), "yes");
            onEnter();
          }
        }}
      >
        {[n.agreeAdult, n.agreeMarriage, n.agreeSample].map((text, i) => (
          <label key={text} className="pf-toggle">
            <input type="checkbox" checked={checked[i]} onChange={(e) => setChecked(checked.map((c, j) => (j === i ? e.target.checked : c)))} /> {text}
          </label>
        ))}
        <button type="submit" className="pf-btn is-large" disabled={!checked.every(Boolean)}>
          {n.enter}
        </button>
      </form>
    </div>
  );
}

function Toggles<T extends string>(props: { label: string; options: readonly T[]; names: Record<string, string>; value: T[]; onChange: (v: T[]) => void }) {
  return (
    <fieldset className="pf-interests">
      <legend>{props.label}</legend>
      <div>
        {props.options.map((o) => {
          const on = props.value.includes(o);
          return (
            <button key={o} type="button" aria-pressed={on} className={on ? "is-on" : ""} onClick={() => props.onChange(on ? props.value.filter((x) => x !== o) : [...props.value, o])}>
              {props.names[o] ?? o}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

type Form = Omit<NikahProfileInput, "viewer">;
const blank: Form = {
  gender: "woman",
  birth_year: thisYear - 28,
  canton: "ZH",
  marital: "never_married",
  has_children: false,
  languages: ["de"],
  about: "",
  looking_for: "",
  age_min: 22,
  age_max: 35,
  cantons: [],
  wali_relation: "father",
  wali_name: "",
};

function ProfileForm({ t, viewer, profile }: Ctx & { profile: NikahProfile | null }) {
  const n = t.nikah;
  const c = t.connect;
  const queryClient = useQueryClient();
  const [f, setF] = useState<Form>(() => (profile ? (({ age: _a, updatedAt: _u, ...rest }) => rest)(profile) : blank));
  const [done, setDone] = useState(false);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setDone(false);
    setF((x) => ({ ...x, [k]: v }));
  };
  const save = useMutation({
    mutationFn: () => saveNikahProfile({ ...f, wali_relation: f.wali_relation || null, viewer }),
    onSuccess: (r) => {
      queryClient.setQueryData(profileKey(viewer), r);
      void queryClient.invalidateQueries({ queryKey: ["nikah-suggestions"] });
      setDone(true);
    },
  });
  // The year list only offers adults; the server checks again.
  const ready = f.languages.length > 0 && f.about.trim().length >= 20 && f.looking_for.trim().length >= 20 && f.age_min <= f.age_max && (f.gender === "man" || !!f.wali_relation);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (ready) save.mutate();
  };
  const years = Array.from({ length: thisYear - MIN_AGE - 1940 + 1 }, (_, i) => thisYear - MIN_AGE - i);
  const ages = Array.from({ length: 99 - MIN_AGE + 1 }, (_, i) => MIN_AGE + i);
  return (
    <form className="pf-nikahform" onSubmit={submit}>
      <header>
        <h2>{n.makeTitle}</h2>
        <p className="mh-muted">{n.makeLead}</p>
      </header>
      <div className="mh-pills" role="radiogroup" aria-label={n.gender}>
        <span className="mh-muted">{n.gender}</span>
        {(["woman", "man"] as const).map((g) => (
          <button key={g} type="button" role="radio" aria-checked={f.gender === g} className={f.gender === g ? "is-on" : ""} onClick={() => set("gender", g)}>
            {n.genders[g]}
          </button>
        ))}
      </div>
      <div className="pf-dialog__row is-three">
        <label className="pf-field">
          <span>{n.birthYear}</span>
          <select value={f.birth_year} onChange={(e) => set("birth_year", Number(e.target.value))}>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
        <label className="pf-field">
          <span>{n.canton}</span>
          <select value={f.canton} onChange={(e) => set("canton", e.target.value as Form["canton"])}>
            {CANTONS.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </label>
        <label className="pf-field">
          <span>{n.marital}</span>
          <select value={f.marital} onChange={(e) => set("marital", e.target.value as Form["marital"])}>
            {MARITAL.map((x) => (
              <option key={x} value={x}>
                {n.maritals[x]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="pf-toggle">
        <input type="checkbox" checked={f.has_children} onChange={(e) => set("has_children", e.target.checked)} /> {n.hasChildren}
      </label>
      <Toggles label={n.languages} options={PERSON_LANGUAGES} names={c.languageNames} value={f.languages} onChange={(v) => set("languages", v)} />
      <label className="pf-field">
        <span>{n.about}</span>
        <textarea value={f.about} dir="auto" rows={3} maxLength={1000} placeholder={n.aboutPh} onChange={(e) => set("about", e.target.value)} />
      </label>
      <label className="pf-field">
        <span>{n.lookingFor}</span>
        <textarea value={f.looking_for} dir="auto" rows={3} maxLength={1000} placeholder={n.lookingForPh} onChange={(e) => set("looking_for", e.target.value)} />
      </label>
      <fieldset className="pf-claims">
        <legend>{n.wishes}</legend>
        <div className="pf-agerange">
          <span>{n.ageRange}</span>
          <span>{n.from}</span>
          <select value={f.age_min} onChange={(e) => set("age_min", Number(e.target.value))} aria-label={`${n.ageRange} ${n.from}`}>
            {ages.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
          <span>{n.to}</span>
          <select value={f.age_max} onChange={(e) => set("age_max", Number(e.target.value))} aria-label={`${n.ageRange} ${n.to}`}>
            {ages.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>
        <Toggles label={n.cantons} options={CANTONS} names={{}} value={f.cantons} onChange={(v) => set("cantons", v)} />
      </fieldset>
      <fieldset className="pf-claims">
        <legend>{n.waliTitle}</legend>
        <p className="mh-muted pf-small">{f.gender === "woman" ? n.waliLeadWoman : n.waliLeadMan}</p>
        <div className="pf-dialog__row is-even">
          <label className="pf-field">
            <span>{n.waliRelation}</span>
            <select value={f.wali_relation || ""} onChange={(e) => set("wali_relation", (e.target.value || null) as Form["wali_relation"])}>
              {f.gender === "man" && <option value="">{n.noWali}</option>}
              {WALI_RELATIONS.map((w) => (
                <option key={w} value={w}>
                  {n.waliRelations[w]}
                </option>
              ))}
            </select>
          </label>
          <label className="pf-field">
            <span>{n.waliName}</span>
            <input value={f.wali_name} dir="auto" maxLength={80} onChange={(e) => set("wali_name", e.target.value)} />
          </label>
        </div>
      </fieldset>
      {save.error && (
        <p className="mh-error" role="alert">
          {(save.error as Error).message}
        </p>
      )}
      <footer className="pf-actions">
        {done && (
          <span className="pf-saved">
            <Check size={14} aria-hidden /> {n.saved}
          </span>
        )}
        <button type="submit" className="pf-btn" disabled={!ready || save.isPending}>
          {n.save}
        </button>
      </footer>
    </form>
  );
}

function DeleteProfile({ t, viewer, onDeleted }: Ctx & { onDeleted: () => void }) {
  const n = t.nikah;
  const [asking, setAsking] = useState(false);
  const del = useMutation({ mutationFn: () => deleteNikahProfile(viewer), onSuccess: onDeleted });
  if (!asking)
    return (
      <button type="button" className="pf-link pf-remove" onClick={() => setAsking(true)}>
        <Trash2 size={13} aria-hidden /> {n.deleteProfile}
      </button>
    );
  return (
    <p className="pf-confirm" role="alert">
      <span>{n.confirmDelete}</span>
      <button type="button" className="pf-btn" onClick={() => del.mutate()} disabled={del.isPending}>
        {n.deleteYes}
      </button>
      <button type="button" className="pf-btn is-quiet" onClick={() => setAsking(false)}>
        {n.cancel}
      </button>
      {del.error && <span className="mh-error">{(del.error as Error).message}</span>}
    </p>
  );
}

function IntroDialog({ card, t, lang, viewer, onClose }: Ctx & { card: NikahCard; onClose: () => void }) {
  const n = t.nikah;
  const queryClient = useQueryClient();
  const [message, setMessage] = useState("");
  const [informed, setInformed] = useState(false);
  const send = useMutation({
    mutationFn: () => askIntroduction({ viewer, to: card.id, message, wali_informed: true }, lang),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["nikah-suggestions"] });
      void queryClient.invalidateQueries({ queryKey: ["nikah-intros"] });
    },
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div className="mh-modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        className="pf-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pf-intro-title"
        onSubmit={(e) => {
          e.preventDefault();
          if (informed && message.trim().length >= 10) send.mutate();
        }}
      >
        <header>
          <div>
            <h2 id="pf-intro-title">
              {n.introTitle}: {card.label}, {n.years(card.age)}
            </h2>
            <p>{n.introLead}</p>
          </div>
          <button type="button" className="mh-icon-btn" onClick={onClose} aria-label={n.cancel} title={n.cancel}>
            <X size={18} />
          </button>
        </header>
        {send.isSuccess ? (
          <>
            <p className="pf-saved">
              <Check size={15} aria-hidden /> {n.sentNote}
            </p>
            <footer>
              <button type="button" className="pf-btn" onClick={onClose}>
                {n.close}
              </button>
            </footer>
          </>
        ) : (
          <>
            <label className="pf-field">
              <span className="mh-visually-hidden">{n.introTitle}</span>
              <textarea value={message} dir="auto" rows={4} minLength={10} maxLength={500} placeholder={n.messagePh} onChange={(e) => setMessage(e.target.value)} />
            </label>
            <label className="pf-toggle">
              <input type="checkbox" checked={informed} onChange={(e) => setInformed(e.target.checked)} /> {n.waliInformed}
            </label>
            {send.error && <p className="mh-error">{(send.error as Error).message}</p>}
            <footer>
              <button type="button" className="pf-btn is-quiet" onClick={onClose}>
                {n.cancel}
              </button>
              <button type="submit" className="pf-btn" disabled={!informed || message.trim().length < 10 || send.isPending}>
                {n.send}
              </button>
            </footer>
          </>
        )}
      </form>
    </div>
  );
}

function SuggestionCard({ s, t, onAsk }: { s: NikahCard; t: PStrings; onAsk: () => void }) {
  const n = t.nikah;
  const names = t.connect.languageNames;
  return (
    <article className="pf-place pf-nikahcard">
      <header>
        <h3>
          <span className="pf-avatar" aria-hidden>
            <UserRound size={20} />
          </span>
          {s.label}, {n.years(s.age)}
        </h3>
        <span className="pf-sample">{n.sample}</span>
      </header>
      <p className="pf-place__meta">
        <span className="mh-chip">
          <MapPin size={12} aria-hidden /> {s.canton}
        </span>
        <span className="mh-chip">{n.maritals[s.marital]}</span>
        <span className="mh-chip">{s.has_children ? n.children : n.noChildren}</span>
        {s.wali_relation && (
          <span className="mh-chip">
            {n.wali}: {n.waliRelations[s.wali_relation]}
          </span>
        )}
      </p>
      <p className="pf-place__meta">
        <Languages size={13} aria-hidden /> {n.speaks}: {s.languages.map((l) => names[l]).join(", ")}
        {s.shared_languages.length > 0 && <span className="pf-shared">{n.shared(s.shared_languages.map((l) => names[l]).join(", "))}</span>}
      </p>
      <dl className="pf-nikahcard__text">
        <dt>{n.aboutLabel}</dt>
        <dd dir="auto">{s.about}</dd>
        <dt>{n.lookingLabel}</dt>
        <dd dir="auto">{s.looking_for}</dd>
      </dl>
      <div className="pf-actions">
        {s.requested ? (
          <span className="pf-saved">
            <Check size={14} aria-hidden /> {n.requested}
          </span>
        ) : (
          <button type="button" className="pf-btn" onClick={onAsk}>
            {n.askIntro}
          </button>
        )}
      </div>
    </article>
  );
}

function Suggestions({ t, lang, viewer }: Ctx) {
  const n = t.nikah;
  const [anyCanton, setAnyCanton] = useState(false);
  const [sharedLanguage, setSharedLanguage] = useState(false);
  const [asking, setAsking] = useState<NikahCard | null>(null);
  const list = useQuery({
    queryKey: ["nikah-suggestions", viewer, lang, anyCanton, sharedLanguage],
    queryFn: () => fetchSuggestions(viewer, lang, { anyCanton, sharedLanguage }),
    placeholderData: (previous) => previous,
  });
  const items = list.data?.items || [];
  return (
    <>
      <div className="mh-pills">
        <button type="button" className={anyCanton ? "is-on" : ""} aria-pressed={anyCanton} onClick={() => setAnyCanton(!anyCanton)}>
          {n.anyCanton}
        </button>
        <button type="button" className={sharedLanguage ? "is-on" : ""} aria-pressed={sharedLanguage} onClick={() => setSharedLanguage(!sharedLanguage)}>
          {n.sharedLanguage}
        </button>
      </div>
      <p className="mh-muted pf-find__count">{list.data ? n.count(items.length) : "…"}</p>
      {list.error && <p className="mh-error">{(list.error as Error).message}</p>}
      {list.data && !items.length && <p className="mh-muted">{n.none}</p>}
      <div className="pf-nikahgrid">
        {items.map((s) => (
          <SuggestionCard key={s.id} s={s} t={t} onAsk={() => setAsking(s)} />
        ))}
      </div>
      {asking && <IntroDialog card={asking} t={t} lang={lang} viewer={viewer} onClose={() => setAsking(null)} />}
    </>
  );
}

function Requests({ t, lang, viewer }: Ctx) {
  const n = t.nikah;
  const queryClient = useQueryClient();
  const list = useQuery({ queryKey: ["nikah-intros", viewer, lang], queryFn: () => fetchIntroductions(viewer, lang) });
  const withdraw = useMutation({
    mutationFn: (id: string) => withdrawIntroduction(id, viewer),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["nikah-intros"] });
      void queryClient.invalidateQueries({ queryKey: ["nikah-suggestions"] });
    },
  });
  const date = (iso: string) => new Date(iso).toLocaleDateString(lang, { year: "numeric", month: "short", day: "numeric" });
  return (
    <>
      <p className="pf-lead">{n.requestsLead}</p>
      {list.error && <p className="mh-error">{(list.error as Error).message}</p>}
      {list.data && !list.data.length && <p className="mh-muted">{n.noRequests}</p>}
      <ul className="pf-requests">
        {list.data?.map((r) => (
          <li key={r.id} className="pf-place">
            <header>
              <h3>{r.label}</h3>
              <span className="mh-muted">{date(r.createdAt)}</span>
            </header>
            <p dir="auto">“{r.message}”</p>
            <div className="pf-actions">
              <span className="pf-status">{n.waiting}</span>
              <button type="button" className="pf-btn is-quiet" onClick={() => withdraw.mutate(r.id)} disabled={withdraw.isPending}>
                {n.withdraw}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

function Safety({ t }: { t: PStrings }) {
  return (
    <aside className="pf-warn pf-safety">
      <ShieldAlert size={16} aria-hidden />
      <div>
        <strong>{t.nikah.safetyTitle}</strong>
        <ul>
          {t.nikah.safety.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      </div>
    </aside>
  );
}

function NikahBody({ tab, t, lang, viewer }: Ctx & { tab: Tab }) {
  const n = t.nikah;
  const queryClient = useQueryClient();
  const [acked, setAcked] = useState(() => readStorage(ackKey(viewer)) === "yes");
  const profile = useQuery({ queryKey: profileKey(viewer), queryFn: () => fetchNikahProfile(viewer), enabled: acked });
  if (!acked) return <Gate t={t} lang={lang} viewer={viewer} onEnter={() => setAcked(true)} />;
  if (profile.error) return <p className="mh-error">{(profile.error as Error).message}</p>;
  if (!profile.data) return <p className="mh-muted">…</p>;
  const mine = profile.data.profile;
  const ctx = { t, lang, viewer };
  return (
    <div className="pf-find pf-nikah">
      <nav className="pf-tabs" aria-label={n.title}>
        {(["suggestions", "requests", "profile"] as const).map((x) => (
          <Link key={x} to={x === "suggestions" ? "/nikah" : `/nikah/${x}`} className={tab === x ? "is-on" : ""} aria-current={tab === x ? "page" : undefined}>
            {n.tabs[x]}
          </Link>
        ))}
      </nav>
      <p className="pf-find__note">{n.previewNote}</p>
      {!mine || tab === "profile" ? (
        <>
          <ProfileForm {...ctx} profile={mine} key={mine ? "saved" : "new"} />
          {mine && (
            <DeleteProfile
              {...ctx}
              onDeleted={() => {
                queryClient.setQueryData(profileKey(viewer), { profile: null });
                void queryClient.invalidateQueries({ queryKey: ["nikah-intros"] });
              }}
            />
          )}
        </>
      ) : tab === "requests" ? (
        <Requests {...ctx} />
      ) : (
        <Suggestions {...ctx} />
      )}
      <Safety t={t} />
    </div>
  );
}

export function Nikah() {
  const { pathname } = useLocation();
  const tab: Tab | null = /^\/nikah\/?$/.test(pathname) ? "suggestions" : /^\/nikah\/requests\/?$/.test(pathname) ? "requests" : /^\/nikah\/profile\/?$/.test(pathname) ? "profile" : null;
  if (!tab) return <Navigate to="/nikah" replace />;
  return <Frame page="nikah">{({ t, lang, session }) => <NikahBody tab={tab} t={t} lang={lang} viewer={session?.name || t.guestName} key={session?.name} />}</Frame>;
}
