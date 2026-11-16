// The Gather area: events, upcoming and past. Sample events are invented and
// labelled; members can add real ones. Before an event you say you are
// interested; after it, that you attended, which opens its reviews to you.
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Check, ExternalLink, MapPin, Navigation, Plus, Search, Trash2, Users, X } from "lucide-react";
import type { Lang } from "../../../../packages/shared/src/mihrab";
import { EVENT_CATEGORIES, isMemberEvent, type EventCategory, type PlatformEvent, type ReviewSummary } from "../../../../packages/shared/src/platform";
import { useDebounced } from "../mihrab/ExpertFinderModal";
import { SWISS_PLACES, readPrefs } from "../mihrab/PrayerClock";
import { addEvent, fetchEvents, fetchReviewSummaries, removeEvent, setInterest } from "./api";
import { RatingLine, Reviews } from "./Community";
import { Frame } from "./Platform";
import type { PStrings } from "./i18n";

type When = "upcoming" | "past";
const ICONS: Record<EventCategory, string> = { faith: "🕌", learning: "🎓", health: "🩺", fitness: "⚽", social: "🤝", trips: "🚌" };
const locale = (lang: Lang) => (lang === "de" ? "de-CH" : lang === "ar" ? "ar" : "en-GB");
// An event's date is a calendar day in Switzerland; noon UTC keeps it on that day everywhere.
const day = (date: string) => new Date(date + "T12:00:00Z");
const fmt = (date: string, lang: Lang, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale(lang), { timeZone: "UTC", ...options }).format(day(date));
const hours = (e: PlatformEvent) => (e.end ? `${e.start}–${e.end}` : e.start);
function prayerCoords() {
  const place = readPrefs().place;
  const city = place?.kind === "ch" ? SWISS_PLACES.find((p) => p.name === place.name) : undefined;
  return city ? { lat: city.lat, lon: city.lon } : {};
}
const listKey = ["events"];

function DateBlock({ date, lang }: { date: string; lang: Lang }) {
  return (
    <time className="pf-date" dateTime={date}>
      <span>{fmt(date, lang, { month: "short" })}</span>
      <strong>{fmt(date, lang, { day: "numeric" })}</strong>
      <small>{fmt(date, lang, { weekday: "short" })}</small>
    </time>
  );
}

// "I'm interested" before an event, "I attended" after it.
function InterestButton({ event, viewer, t }: { event: PlatformEvent; viewer: string; t: PStrings }) {
  const queryClient = useQueryClient();
  const toggle = useMutation({
    mutationFn: () => setInterest(event.id, viewer, !event.mine),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: listKey }),
  });
  return (
    <button
      type="button"
      className={`pf-btn pf-interest${event.mine ? "" : " is-quiet"}`}
      aria-pressed={event.mine}
      disabled={toggle.isPending}
      onClick={(e) => {
        e.stopPropagation();
        toggle.mutate();
      }}
    >
      {event.mine && <Check size={14} aria-hidden />} {event.past ? t.gather.attended : t.gather.interested}
    </button>
  );
}

function People({ event, t }: { event: PlatformEvent; t: PStrings }) {
  if (!event.interested) return null;
  return (
    <span className="pf-event__people">
      <Users size={13} aria-hidden /> {event.past ? t.gather.attendedCount(event.interested) : t.gather.interestedCount(event.interested)}
    </span>
  );
}

function EventCard(props: { event: PlatformEvent; selected: boolean; onSelect: () => void; summary?: ReviewSummary; viewer: string; lang: Lang; t: PStrings }) {
  const { event: e, t } = props;
  return (
    <article className={`pf-place pf-event${props.selected ? " is-selected" : ""}`} onClick={props.onSelect}>
      <DateBlock date={e.date} lang={props.lang} />
      <div className="pf-event__main">
        <header>
          <h3 dir="auto">
            <button type="button" onClick={props.onSelect} aria-pressed={props.selected}>
              {e.title}
            </button>
          </h3>
          {e.sample && <span className="pf-sample">{t.gather.sample}</span>}
        </header>
        <p className="pf-place__where">
          <span dir="ltr">{hours(e)}</span>
          <span>·</span>
          <MapPin size={13} aria-hidden />
          <span dir="auto">{[e.venue, e.city].filter(Boolean).join(", ")}</span>
          <span className="mh-canton">{e.canton}</span>
          {e.distance_km !== null && <span className="mh-distance">{e.distance_km} km</span>}
        </p>
        <RatingLine summary={props.summary} t={t} />
        <p className="pf-place__meta">
          <span className="mh-chip">
            <span aria-hidden>{ICONS[e.category]}</span> {t.gather.categories[e.category]}
          </span>
          <span className="mh-chip">{e.price || t.gather.free}</span>
          <People event={e} t={t} />
        </p>
      </div>
      <InterestButton event={e} viewer={props.viewer} t={t} />
    </article>
  );
}

function RemoveEvent({ event, onRemoved, t }: { event: PlatformEvent; onRemoved: () => void; t: PStrings }) {
  const [asking, setAsking] = useState(false);
  useEffect(() => setAsking(false), [event.id]);
  const remove = useMutation({ mutationFn: () => removeEvent(event.id.replace("event:user:", "")), onSuccess: onRemoved });
  if (!asking)
    return (
      <button type="button" className="pf-link pf-remove" onClick={() => setAsking(true)}>
        <Trash2 size={13} aria-hidden /> {t.gather.removeEvent}
      </button>
    );
  return (
    <p className="pf-confirm" role="alert">
      <span>{t.gather.confirmRemove}</span>
      <button type="button" className="pf-btn" onClick={() => remove.mutate()} disabled={remove.isPending}>
        {t.community.remove}
      </button>
      <button type="button" className="pf-btn is-quiet" onClick={() => setAsking(false)}>
        {t.community.cancel}
      </button>
      {remove.error && <span className="mh-error">{(remove.error as Error).message}</span>}
    </p>
  );
}

function EventDetail(props: { event: PlatformEvent | null; viewer: string; lang: Lang; onRemoved: () => void; t: PStrings }) {
  const { event: e, t } = props;
  if (!e)
    return (
      <aside className="pf-map is-empty">
        <CalendarDays size={22} aria-hidden />
        <p>{t.gather.selectHint}</p>
      </aside>
    );
  const d = 0.004;
  const { latitude: lat, longitude: lon } = e;
  return (
    <aside className="pf-map pf-eventdetail">
      <header>
        <strong dir="auto">{e.title}</strong>
        {e.sample && <span className="pf-sample">{t.gather.sample}</span>}
      </header>
      {e.description && <p dir="auto">{e.description}</p>}
      <dl>
        <dt>
          <CalendarDays size={14} aria-hidden />
        </dt>
        <dd>
          {fmt(e.date, props.lang, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · <span dir="ltr">{hours(e)}</span>
        </dd>
        <dt>
          <MapPin size={14} aria-hidden />
        </dt>
        <dd dir="auto">{e.street_address ? `${e.venue}, ${e.street_address}, ${e.postal_code} ${e.city}` : `${e.city} (${e.canton}) · ${t.gather.sampleVenue}`}</dd>
        <dt>
          <Users size={14} aria-hidden />
        </dt>
        <dd dir="auto">
          {t.gather.organizer}: {e.organizer} · {e.price || t.gather.free}
          {e.added_by && ` · ${t.community.addedBy(e.added_by)}`}
        </dd>
      </dl>
      <div className="pf-eventdetail__actions">
        <InterestButton event={e} viewer={props.viewer} t={t} />
        <People event={e} t={t} />
      </div>
      {/* A sample event has no real venue, so there is no map to show. */}
      {e.street_address && (
        <>
          <iframe
            key={e.id}
            title={e.title}
            src={`https://www.openstreetmap.org/export/embed.html?bbox=${lon - d * 1.6},${lat - d},${lon + d * 1.6},${lat + d}&layer=mapnik&marker=${lat},${lon}`}
            loading="lazy"
            referrerPolicy="no-referrer"
          />
          <div className="pf-map__links">
            <a href={`https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`} target="_blank" rel="noopener noreferrer">
              <Navigation size={14} aria-hidden /> {t.find.directions}
            </a>
            <a href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=17/${lat}/${lon}`} target="_blank" rel="noopener noreferrer">
              <ExternalLink size={14} aria-hidden /> {t.find.openMap}
            </a>
          </div>
        </>
      )}
      <Reviews
        subject={{ id: e.id, kind: "event", name: e.title.slice(0, 200) }}
        author={props.viewer}
        lang={props.lang}
        locked={!e.past ? t.gather.lockedUpcoming : !e.mine ? t.gather.lockedNotAttended : undefined}
        t={t}
      />
      {isMemberEvent(e.id) && <RemoveEvent event={e} onRemoved={props.onRemoved} t={t} />}
    </aside>
  );
}

const EMPTY = { title: "", description: "", date: "", start: "", end: "", venue: "", street_address: "", postal_code: "", city: "", organizer: "", price: "" };

function AddEventDialog(props: { open: boolean; author: string; onClose: () => void; onAdded: (id: string, date: string) => void; t: PStrings }) {
  const { t } = props;
  const g = t.gather,
    c = t.community;
  const [category, setCategory] = useState<EventCategory>("social");
  const [f, setF] = useState(EMPTY);
  const first = useRef<HTMLInputElement>(null);
  const save = useMutation({
    mutationFn: () => addEvent({ ...f, category, added_by: props.author }),
    onSuccess: (event) => {
      const date = f.date;
      setF(EMPTY);
      props.onAdded(event.id, date);
    },
  });
  useEffect(() => {
    if (!props.open) return;
    save.reset();
    first.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && props.onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [props.open]);
  if (!props.open) return null;
  const field = (key: keyof typeof EMPTY, label: string, extra: Record<string, unknown> = {}) => (
    <label className="pf-field">
      <span>{label}</span>
      <input value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} dir="auto" {...extra} />
    </label>
  );
  // Times are HH:MM, so they compare as text.
  const endsEarly = !!f.end && f.end <= f.start;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!endsEarly) save.mutate();
  };
  return (
    <div className="mh-modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && props.onClose()}>
      <form className="pf-dialog" role="dialog" aria-modal="true" aria-labelledby="pf-addevent-title" onSubmit={submit}>
        <header>
          <div>
            <h2 id="pf-addevent-title">{g.addEvent}</h2>
            <p>{g.addIntro}</p>
          </div>
          <button type="button" className="mh-icon-btn" onClick={props.onClose} aria-label={c.cancel} title={c.cancel}>
            <X size={18} />
          </button>
        </header>
        <label className="pf-field">
          <span>{g.eventTitle}</span>
          <input ref={first} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} dir="auto" required minLength={3} maxLength={140} />
        </label>
        <div className="mh-pills" role="radiogroup" aria-label={g.kind}>
          {EVENT_CATEGORIES.map((x) => (
            <button key={x} type="button" role="radio" aria-checked={category === x} className={category === x ? "is-on" : ""} onClick={() => setCategory(x)}>
              <span aria-hidden>{ICONS[x]}</span> {g.categories[x]}
            </button>
          ))}
        </div>
        <div className="pf-dialog__row is-three">
          {field("date", g.date, { type: "date", required: true, dir: "ltr" })}
          {field("start", g.start, { type: "time", required: true, dir: "ltr" })}
          {field("end", g.end, { type: "time", dir: "ltr" })}
        </div>
        {field("venue", g.venue, { required: true, minLength: 2, maxLength: 120 })}
        {field("street_address", c.street, { required: true, minLength: 2, maxLength: 120, autoComplete: "off" })}
        <div className="pf-dialog__row">
          {field("postal_code", c.postcode, { required: true, pattern: "\\d{4}", inputMode: "numeric", maxLength: 4, dir: "ltr" })}
          {field("city", c.city, { required: true, minLength: 2, maxLength: 80 })}
        </div>
        {field("organizer", g.organizer, { required: true, minLength: 2, maxLength: 120 })}
        {field("price", g.price, { maxLength: 60 })}
        <label className="pf-field">
          <span>{g.description}</span>
          <textarea value={f.description} dir="auto" rows={3} maxLength={2000} onChange={(e) => setF({ ...f, description: e.target.value })} />
        </label>
        {(endsEarly || save.error) && (
          <p className="mh-error" role="alert">
            {endsEarly ? g.endAfterStart : (save.error as Error).message}
          </p>
        )}
        <footer>
          <small>{c.addressNote}</small>
          <button type="button" className="pf-btn is-quiet" onClick={props.onClose}>
            {c.cancel}
          </button>
          <button type="submit" className="pf-btn" disabled={save.isPending || endsEarly}>
            {g.save}
          </button>
        </footer>
      </form>
    </div>
  );
}

function GatherBody({ when, t, lang, viewer }: { when: When; t: PStrings; lang: Lang; viewer: string }) {
  const g = t.gather;
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");
  const q = useDebounced(query, 300);
  const [category, setCategory] = useState<EventCategory | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [coords] = useState(prayerCoords);
  const events = useQuery({
    queryKey: [...listKey, lang, viewer, when, q.trim(), category],
    queryFn: () => fetchEvents({ lang, viewer, when, q, category, ...coords }),
    placeholderData: (previous) => previous,
  });
  const items = events.data?.items || [];
  const ids = items.map((e) => e.id);
  const summaries = useQuery({
    queryKey: ["review-summaries", "events", ids.join(",")],
    queryFn: () => fetchReviewSummaries(ids),
    enabled: when === "past" && ids.length > 0,
    placeholderData: (previous) => previous,
  });
  const chosen = items.find((e) => e.id === selected) || null;
  return (
    <div className="pf-find">
      <nav className="pf-tabs" aria-label={g.events}>
        <Link to="/gather" className={when === "upcoming" ? "is-on" : ""} aria-current={when === "upcoming" ? "page" : undefined} onClick={() => setSelected(null)}>
          🗓️ {g.upcoming}
        </Link>
        <Link to="/gather/past" className={when === "past" ? "is-on" : ""} aria-current={when === "past" ? "page" : undefined} onClick={() => setSelected(null)}>
          ✅ {g.past}
        </Link>
        <button type="button" className="pf-btn pf-tabs__add" onClick={() => setAdding(true)}>
          <Plus size={15} aria-hidden /> {g.addEvent}
        </button>
      </nav>
      <div className="pf-find__controls">
        <form className="pf-search" onSubmit={(e) => e.preventDefault()}>
          <Search size={15} aria-hidden />
          <input value={query} dir="auto" placeholder={g.searchPh} aria-label={g.searchPh} onChange={(e) => setQuery(e.target.value)} />
        </form>
      </div>
      <div className="pf-find__filters">
        <div className="mh-pills" role="group" aria-label={g.kind}>
          <button type="button" className={category === null ? "is-on" : ""} aria-pressed={category === null} onClick={() => setCategory(null)}>
            {g.all}
          </button>
          {EVENT_CATEGORIES.map((c) => (
            <button key={c} type="button" className={category === c ? "is-on" : ""} aria-pressed={category === c} onClick={() => setCategory(category === c ? null : c)}>
              <span aria-hidden>{ICONS[c]}</span> {g.categories[c]}
            </button>
          ))}
        </div>
      </div>
      <p className="pf-find__note">{g.sampleNote}</p>
      <p className="mh-muted pf-find__count" aria-live="polite">
        {events.data ? g.count(items.length) : events.isFetching ? "…" : ""}
      </p>
      <div className="pf-find__body">
        <div className="pf-find__list">
          {events.error && <p className="mh-error">{(events.error as Error).message}</p>}
          {events.data && !items.length && <p className="mh-muted">{g.none}</p>}
          {items.map((e) => (
            <EventCard key={e.id} event={e} selected={selected === e.id} onSelect={() => setSelected(e.id)} summary={summaries.data?.[e.id]} viewer={viewer} lang={lang} t={t} />
          ))}
        </div>
        <EventDetail
          event={chosen}
          viewer={viewer}
          lang={lang}
          t={t}
          onRemoved={() => {
            setSelected(null);
            void queryClient.invalidateQueries({ queryKey: listKey });
          }}
        />
      </div>
      <AddEventDialog
        open={adding}
        author={viewer}
        t={t}
        onClose={() => setAdding(false)}
        onAdded={(id) => {
          setAdding(false);
          // Show the whole list again, so the new event is in it, and choose it.
          setQuery("");
          setCategory(null);
          setSelected(id);
          void queryClient.invalidateQueries({ queryKey: listKey });
        }}
      />
    </div>
  );
}

export function Gather() {
  const { pathname } = useLocation();
  const when: When | null = /^\/gather\/?$/.test(pathname) ? "upcoming" : /^\/gather\/past\/?$/.test(pathname) ? "past" : null;
  if (!when) return <Navigate to="/gather" replace />;
  return <Frame page="gather">{({ t, lang, session }) => <GatherBody when={when} t={t} lang={lang} viewer={session?.name || t.guestName} />}</Frame>;
}

// The next three events, on Home.
export function ComingUp({ t, lang, viewer }: { t: PStrings; lang: Lang; viewer: string }) {
  const events = useQuery({ queryKey: [...listKey, lang, viewer, "upcoming", "", null], queryFn: () => fetchEvents({ lang, viewer, when: "upcoming", ...prayerCoords() }) });
  const next = (events.data?.items || []).slice(0, 3);
  if (!next.length) return null;
  return (
    <section className="pf-section">
      <h2 className="pf-section__head">
        {t.gather.comingUp}
        <Link className="pf-link" to="/gather">
          {t.gather.seeAll}
        </Link>
      </h2>
      <div className="pf-grid">
        {next.map((e) => (
          <Link key={e.id} className="pf-card pf-upnext" to="/gather">
            <DateBlock date={e.date} lang={lang} />
            <div>
              <strong dir="auto">{e.title}</strong>
              <p>
                <span dir="ltr">{hours(e)}</span> · {e.city}
              </p>
              {e.sample && <span className="pf-sample">{t.gather.sample}</span>}
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
