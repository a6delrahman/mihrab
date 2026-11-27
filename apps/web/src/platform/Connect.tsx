// The Connect area: teachers, imams and students who made a profile, with
// endorsements in place of star ratings, and the Swiss organisations from the
// directory. Contact happens by the person's own email or phone.
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Award,
  Globe,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import {
  INSTITUTION_TYPES,
  type InstitutionType,
  type Lang,
  type SwissInstitution,
} from "../../../../packages/shared/src/mihrab";
import {
  ENDORSEMENT_RELATIONS,
  PERSON_AUDIENCES,
  PERSON_FORMATS,
  PERSON_LANGUAGES,
  PERSON_ROLES,
  PERSON_SUBJECTS,
  isMemberPerson,
  type Person,
  type PersonRole,
} from "../../../../packages/shared/src/platform";
import { fetchExperts } from "../mihrab/api";
import {
  readMailPrefs,
  telHref,
  useDebounced,
  webHref,
} from "../mihrab/ExpertFinderModal";
import { STRINGS } from "../mihrab/i18n";
import { SWISS_PLACES, readPrefs } from "../mihrab/PrayerClock";
import {
  addEndorsement,
  addPerson,
  fetchEndorsements,
  fetchPeople,
  removeEndorsement,
  removePerson,
} from "./api";
import { Frame } from "./Platform";
import type { PStrings } from "./i18n";

type Ctx = { t: PStrings; lang: Lang; viewer: string };
const ROLE_ICONS: Record<PersonRole, string> = {
  teacher: "🧑‍🏫",
  imam: "🕌",
  student: "📚",
};
const peopleKey = ["people"];
// Organisations: everything in the directory except mosques, which Find lists.
const ORG_TYPES = INSTITUTION_TYPES.filter((x) => x !== "mosque");

function prayerCity() {
  const place = readPrefs().place;
  const city =
    place?.kind === "ch"
      ? SWISS_PLACES.find((p) => p.name === place.name)
      : undefined;
  return city ? { name: city.name, lat: city.lat, lon: city.lon } : null;
}
// An email draft in Gmail or the mail app, as the person chose in Mihrab.
function mailHref(to: string, name: string, t: PStrings) {
  const mail = readMailPrefs();
  const subject = t.connect.emailSubject,
    body = t.connect.emailBody(name);
  if (mail.via === "app")
    return {
      href: `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
      external: false,
    };
  const p = new URLSearchParams({ view: "cm", fs: "1", to, su: subject, body });
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail.account.trim()))
    p.set("authuser", mail.account.trim());
  return { href: `https://mail.google.com/mail/?${p}`, external: true };
}

function Pills<T extends string>(props: {
  label: string;
  value: T | null;
  options: readonly T[];
  names: Record<string, string>;
  onChange: (v: T | null) => void;
  allLabel: string;
}) {
  return (
    <div className="mh-pills" role="group" aria-label={props.label}>
      <button
        type="button"
        className={props.value === null ? "is-on" : ""}
        aria-pressed={props.value === null}
        onClick={() => props.onChange(null)}
      >
        {props.allLabel}
      </button>
      {props.options.map((o) => (
        <button
          key={o}
          type="button"
          className={props.value === o ? "is-on" : ""}
          aria-pressed={props.value === o}
          onClick={() => props.onChange(props.value === o ? null : o)}
        >
          {props.names[o]}
        </button>
      ))}
    </div>
  );
}

function PersonCard({
  p,
  selected,
  onSelect,
  t,
}: {
  p: Person;
  selected: boolean;
  onSelect: () => void;
  t: PStrings;
}) {
  const c = t.connect;
  return (
    <article
      className={`pf-place pf-person${selected ? " is-selected" : ""}`}
      onClick={onSelect}
    >
      <span className="pf-avatar" aria-hidden>
        {ROLE_ICONS[p.role]}
      </span>
      <div className="pf-event__main">
        <header>
          <h3 dir="auto">
            <button type="button" onClick={onSelect} aria-pressed={selected}>
              {p.name}
            </button>
          </h3>
          {p.sample && <span className="pf-sample">{c.sample}</span>}
        </header>
        <p className="pf-person__headline" dir="auto">
          {p.headline}
        </p>
        <p className="pf-place__where">
          <span className="mh-chip">{c.roles[p.role]}</span>
          <MapPin size={13} aria-hidden />
          <span dir="auto">
            {p.postal_code} {p.city}
          </span>
          <span className="mh-canton">{p.canton}</span>
          {p.distance_km !== null && (
            <span className="mh-distance">{p.distance_km} km</span>
          )}
        </p>
        <p className="pf-place__meta">
          {p.subjects.slice(0, 4).map((s) => (
            <span key={s} className="mh-chip">
              {c.subjects[s]}
            </span>
          ))}
          <span className="mh-muted" dir="ltr">
            {p.languages.map((l) => l.toUpperCase()).join(" · ")}
          </span>
          {p.formats.includes("online") && (
            <span className="mh-chip">{c.formats.online}</span>
          )}
          {p.endorsements > 0 && (
            <span className="pf-event__people">
              <Award size={13} aria-hidden />{" "}
              {c.endorsementCount(p.endorsements)}
            </span>
          )}
        </p>
      </div>
    </article>
  );
}

function Endorsements({
  p,
  viewer,
  lang,
  t,
}: {
  p: Person;
  viewer: string;
  lang: Lang;
  t: PStrings;
}) {
  const c = t.connect;
  const queryClient = useQueryClient();
  const [relation, setRelation] =
    useState<(typeof ENDORSEMENT_RELATIONS)[number]>("studied");
  const [note, setNote] = useState("");
  useEffect(() => setNote(""), [p.id]);
  const list = useQuery({
    queryKey: ["endorsements", p.id],
    queryFn: () => fetchEndorsements(p.id),
  });
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["endorsements", p.id] });
    void queryClient.invalidateQueries({ queryKey: peopleKey });
  };
  const add = useMutation({
    mutationFn: () =>
      addEndorsement({ person: p.id, relation, note, author: viewer }),
    onSuccess: () => {
      setNote("");
      refresh();
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => removeEndorsement(id, viewer),
    onSuccess: refresh,
  });
  const date = (iso: string) =>
    new Date(iso).toLocaleDateString(lang, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  return (
    <section className="pf-reviews" aria-label={c.endorsements}>
      <header>
        <h4>{c.endorsements}</h4>
        {!!list.data?.length && (
          <span className="pf-rating">
            {c.endorsementCount(list.data.length)}
          </span>
        )}
      </header>
      <p className="mh-muted pf-small">{c.endorsementsLead}</p>
      {list.error && (
        <p className="mh-error">{(list.error as Error).message}</p>
      )}
      {list.data && !list.data.length && (
        <p className="mh-muted">{c.noEndorsements}</p>
      )}
      {!!list.data?.length && (
        <ul>
          {list.data.map((e) => (
            <li key={e.id}>
              <div className="pf-review__head">
                <Award size={14} aria-hidden />
                <strong dir="auto">{e.author}</strong>
                <span>· {c.relationShort[e.relation]}</span>
                <span className="mh-muted">{date(e.createdAt)}</span>
                {e.author === viewer && (
                  <button
                    type="button"
                    className="pf-iconlink"
                    onClick={() => remove.mutate(e.id)}
                    disabled={remove.isPending}
                    aria-label={t.community.remove}
                    title={t.community.remove}
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
              {e.note && <p dir="auto">{e.note}</p>}
            </li>
          ))}
        </ul>
      )}
      {p.mine ? (
        <p className="pf-reviews__locked">{c.ownProfile}</p>
      ) : (
        <form
          className="pf-reviewform"
          onSubmit={(e) => {
            e.preventDefault();
            add.mutate();
          }}
        >
          <fieldset className="pf-claims">
            <legend>{c.endorseLabel}</legend>
            {ENDORSEMENT_RELATIONS.map((r) => (
              <label key={r}>
                <input
                  type="radio"
                  name="relation"
                  checked={relation === r}
                  onChange={() => setRelation(r)}
                />{" "}
                {c.relations[r]}
              </label>
            ))}
          </fieldset>
          <textarea
            value={note}
            dir="auto"
            rows={2}
            maxLength={500}
            placeholder={c.notePh}
            aria-label={c.notePh}
            onChange={(e) => setNote(e.target.value)}
          />
          {add.error && (
            <p className="mh-error">{(add.error as Error).message}</p>
          )}
          <div className="pf-reviewform__foot">
            <span />
            <button type="submit" className="pf-btn" disabled={add.isPending}>
              <Award size={14} aria-hidden /> {c.endorse}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

function RemoveProfile({
  p,
  viewer,
  onRemoved,
  t,
}: {
  p: Person;
  viewer: string;
  onRemoved: () => void;
  t: PStrings;
}) {
  const [asking, setAsking] = useState(false);
  useEffect(() => setAsking(false), [p.id]);
  const remove = useMutation({
    mutationFn: () => removePerson(p.id.replace("person:user:", ""), viewer),
    onSuccess: onRemoved,
  });
  if (!asking)
    return (
      <button
        type="button"
        className="pf-link pf-remove"
        onClick={() => setAsking(true)}
      >
        <Trash2 size={13} aria-hidden /> {t.connect.removeProfile}
      </button>
    );
  return (
    <p className="pf-confirm" role="alert">
      <span>{t.connect.confirmRemove}</span>
      <button
        type="button"
        className="pf-btn"
        onClick={() => remove.mutate()}
        disabled={remove.isPending}
      >
        {t.community.remove}
      </button>
      <button
        type="button"
        className="pf-btn is-quiet"
        onClick={() => setAsking(false)}
      >
        {t.community.cancel}
      </button>
      {remove.error && (
        <span className="mh-error">{(remove.error as Error).message}</span>
      )}
    </p>
  );
}

function PersonDetail(props: {
  p: Person | null;
  viewer: string;
  lang: Lang;
  onRemoved: () => void;
  t: PStrings;
}) {
  const { p, t } = props;
  const c = t.connect;
  if (!p)
    return (
      <aside className="pf-map is-empty">
        <UserRound size={22} aria-hidden />
        <p>{c.selectHint}</p>
      </aside>
    );
  const mail = p.email ? mailHref(p.email, p.name, t) : null;
  return (
    <aside className="pf-map pf-eventdetail">
      <header>
        <strong dir="auto">
          <span aria-hidden>{ROLE_ICONS[p.role]}</span> {p.name}
        </strong>
        {p.sample && <span className="pf-sample">{c.sample}</span>}
      </header>
      <p className="pf-person__headline" dir="auto">
        {p.headline}
      </p>
      {p.bio && <p dir="auto">{p.bio}</p>}
      <dl>
        <dt>{c.roleLabel}</dt>
        <dd>
          {c.roles[p.role]}
          {p.gender && ` · ${c.genders[p.gender]}`}
        </dd>
        <dt>{c.subjectsLabel}</dt>
        <dd>{p.subjects.map((s) => c.subjects[s]).join(", ")}</dd>
        {p.audiences.length > 0 && (
          <>
            <dt>{c.teaches}</dt>
            <dd>{p.audiences.map((a) => c.audiences[a]).join(", ")}</dd>
          </>
        )}
        <dt>{c.languagesLabel}</dt>
        <dd>{p.languages.map((l) => c.languageNames[l]).join(", ")}</dd>
        <dt>{c.formatsLabel}</dt>
        <dd>
          {p.formats.map((f) => c.formats[f]).join(", ")} · {p.postal_code}{" "}
          {p.city} ({p.canton})
        </dd>
        {p.institution && (
          <>
            <dt>{c.institution.replace(/\s*\(.*\)$/, "")}</dt>
            <dd dir="auto">{p.institution}</dd>
          </>
        )}
      </dl>
      {p.audiences.includes("children") && (
        <p className="pf-warn">
          <ShieldAlert size={15} aria-hidden /> {c.childNote}
        </p>
      )}
      <div className="pf-contact">
        <strong>{c.contact}</strong>
        {p.sample ? (
          <p className="mh-muted">{c.sampleNoContact}</p>
        ) : !mail && !p.phone ? (
          <p className="mh-muted">{c.noContact}</p>
        ) : (
          <>
            <div className="pf-place__actions">
              {mail && (
                <a
                  href={mail.href}
                  {...(mail.external
                    ? { target: "_blank", rel: "noopener noreferrer" }
                    : {})}
                >
                  <Mail size={13} aria-hidden /> {c.email}
                </a>
              )}
              {p.phone && (
                <a href={telHref(p.phone)}>
                  <Phone size={13} aria-hidden />{" "}
                  <span dir="ltr">{p.phone}</span>
                </a>
              )}
            </div>
            <p className="mh-muted pf-small">{c.contactNote}</p>
          </>
        )}
      </div>
      <Endorsements p={p} viewer={props.viewer} lang={props.lang} t={t} />
      {p.mine && isMemberPerson(p.id) && (
        <RemoveProfile
          p={p}
          viewer={props.viewer}
          onRemoved={props.onRemoved}
          t={t}
        />
      )}
    </aside>
  );
}

// Toggle buttons for a list of choices (subjects, languages…).
function Choices<T extends string>(props: {
  label: string;
  options: readonly T[];
  names: Record<string, string>;
  value: T[];
  onChange: (v: T[]) => void;
}) {
  return (
    <fieldset className="pf-interests">
      <legend>{props.label}</legend>
      <div>
        {props.options.map((o) => {
          const on = props.value.includes(o);
          return (
            <button
              key={o}
              type="button"
              aria-pressed={on}
              className={on ? "is-on" : ""}
              onClick={() =>
                props.onChange(
                  on ? props.value.filter((x) => x !== o) : [...props.value, o],
                )
              }
            >
              {props.names[o]}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

const EMPTY = {
  name: "",
  headline: "",
  bio: "",
  postal_code: "",
  city: "",
  institution: "",
  email: "",
  phone: "",
};

function ProfileDialog(props: {
  open: boolean;
  viewer: string;
  onClose: () => void;
  onAdded: (id: string) => void;
  t: PStrings;
}) {
  const { t } = props;
  const c = t.connect;
  const [role, setRole] = useState<PersonRole>("teacher");
  const [gender, setGender] = useState<"woman" | "man" | "none">("none");
  const [subjects, setSubjects] = useState<string[]>([]);
  const [audiences, setAudiences] = useState<string[]>([]);
  const [languages, setLanguages] = useState<string[]>(["de"]);
  const [formats, setFormats] = useState<string[]>(["in-person"]);
  const [f, setF] = useState(EMPTY);
  const first = useRef<HTMLInputElement>(null);
  const missing = !subjects.length || !languages.length || !formats.length;
  const save = useMutation({
    mutationFn: () =>
      addPerson({
        ...f,
        role,
        gender: gender === "none" ? null : gender,
        subjects: subjects as never,
        audiences: role === "student" ? [] : (audiences as never),
        languages: languages as never,
        formats: formats as never,
        added_by: props.viewer,
      }),
    onSuccess: (p) => {
      setF(EMPTY);
      setSubjects([]);
      setAudiences([]);
      props.onAdded(p.id);
    },
  });
  useEffect(() => {
    if (!props.open) return;
    save.reset();
    setF((x) => ({ ...x, name: x.name || props.viewer }));
    first.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && props.onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [props.open]);
  if (!props.open) return null;
  const field = (
    key: keyof typeof EMPTY,
    label: string,
    extra: Record<string, unknown> = {},
  ) => (
    <label className="pf-field">
      <span>{label}</span>
      <input
        value={f[key]}
        onChange={(e) => setF({ ...f, [key]: e.target.value })}
        dir="auto"
        {...extra}
      />
    </label>
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!missing) save.mutate();
  };
  return (
    <div
      className="mh-modal-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && props.onClose()}
    >
      <form
        className="pf-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pf-profile-title"
        onSubmit={submit}
      >
        <header>
          <div>
            <h2 id="pf-profile-title">{c.makeTitle}</h2>
            <p>{c.makeIntro}</p>
          </div>
          <button
            type="button"
            className="mh-icon-btn"
            onClick={props.onClose}
            aria-label={t.community.cancel}
            title={t.community.cancel}
          >
            <X size={18} />
          </button>
        </header>
        <div className="mh-pills" role="radiogroup" aria-label={c.roleLabel}>
          <span className="mh-muted">{c.roleLabel}</span>
          {PERSON_ROLES.map((r) => (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={role === r}
              className={role === r ? "is-on" : ""}
              onClick={() => setRole(r)}
            >
              <span aria-hidden>{ROLE_ICONS[r]}</span> {c.roles[r]}
            </button>
          ))}
        </div>
        <label className="pf-field">
          <span>{c.name}</span>
          <input
            ref={first}
            value={f.name}
            onChange={(e) => setF({ ...f, name: e.target.value })}
            dir="auto"
            required
            minLength={2}
            maxLength={80}
          />
        </label>
        <div className="mh-pills" role="radiogroup" aria-label={c.genderLabel}>
          <span className="mh-muted">{c.genderLabel}</span>
          {(["woman", "man", "none"] as const).map((g) => (
            <button
              key={g}
              type="button"
              role="radio"
              aria-checked={gender === g}
              className={gender === g ? "is-on" : ""}
              onClick={() => setGender(g)}
            >
              {c.genders[g]}
            </button>
          ))}
        </div>
        {field("headline", c.headline, {
          required: true,
          minLength: 3,
          maxLength: 140,
        })}
        <Choices
          label={c.subjectsLabel}
          options={PERSON_SUBJECTS}
          names={c.subjects}
          value={subjects}
          onChange={setSubjects}
        />
        {role !== "student" && (
          <Choices
            label={c.audiencesLabel}
            options={PERSON_AUDIENCES}
            names={c.audiences}
            value={audiences}
            onChange={setAudiences}
          />
        )}
        <Choices
          label={c.languagesLabel}
          options={PERSON_LANGUAGES}
          names={c.languageNames}
          value={languages}
          onChange={setLanguages}
        />
        <Choices
          label={c.formatsLabel}
          options={PERSON_FORMATS}
          names={c.formats}
          value={formats}
          onChange={setFormats}
        />
        <div className="pf-dialog__row">
          {field("postal_code", t.community.postcode, {
            required: true,
            pattern: "\\d{4}",
            inputMode: "numeric",
            maxLength: 4,
            dir: "ltr",
          })}
          {field("city", t.community.city, {
            required: true,
            minLength: 2,
            maxLength: 80,
          })}
        </div>
        {role !== "student" &&
          field("institution", c.institution, { maxLength: 120 })}
        <label className="pf-field">
          <span>{c.bio}</span>
          <textarea
            value={f.bio}
            dir="auto"
            rows={3}
            maxLength={1500}
            onChange={(e) => setF({ ...f, bio: e.target.value })}
          />
        </label>
        <div className="pf-dialog__row is-even">
          {field("email", c.emailLabel, {
            type: "email",
            maxLength: 200,
            dir: "ltr",
          })}
          {field("phone", c.phoneLabel, {
            type: "tel",
            maxLength: 40,
            dir: "ltr",
          })}
        </div>
        {save.error && (
          <p className="mh-error" role="alert">
            {(save.error as Error).message}
          </p>
        )}
        <footer>
          <small>{c.postcodeNote}</small>
          <button
            type="button"
            className="pf-btn is-quiet"
            onClick={props.onClose}
          >
            {t.community.cancel}
          </button>
          <button
            type="submit"
            className="pf-btn"
            disabled={save.isPending || missing}
          >
            {c.save}
          </button>
        </footer>
      </form>
    </div>
  );
}

function PeopleBody({
  t,
  lang,
  viewer,
  making,
  setMaking,
}: Ctx & { making: boolean; setMaking: (v: boolean) => void }) {
  const c = t.connect;
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");
  const q = useDebounced(query, 300);
  const [role, setRole] = useState<PersonRole | null>(null);
  const [subject, setSubject] = useState<string | null>(null);
  const [audience, setAudience] = useState<string | null>(null);
  const [language, setLanguage] = useState<string | null>(null);
  const [gender, setGender] = useState<"woman" | "man" | null>(null);
  const [online, setOnline] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [city] = useState(prayerCity);
  const filter = {
    q,
    role,
    subject,
    audience,
    language,
    gender,
    online,
    ...(city ? { lat: city.lat, lon: city.lon } : {}),
  };
  const people = useQuery({
    queryKey: [...peopleKey, lang, viewer, JSON.stringify(filter)],
    queryFn: () => fetchPeople(lang, viewer, filter),
    placeholderData: (previous) => previous,
  });
  const items = people.data?.items || [];
  const chosen = items.find((p) => p.id === selected) || null;
  return (
    <>
      <div className="pf-find__controls">
        <form className="pf-search" onSubmit={(e) => e.preventDefault()}>
          <Search size={15} aria-hidden />
          <input
            value={query}
            dir="auto"
            placeholder={c.searchPh}
            aria-label={c.searchPh}
            onChange={(e) => setQuery(e.target.value)}
          />
        </form>
        <label className="pf-field pf-field--inline">
          <span className="mh-visually-hidden">{c.languagesLabel}</span>
          <select
            value={language || ""}
            onChange={(e) => setLanguage(e.target.value || null)}
            aria-label={c.languagesLabel}
          >
            <option value="">{c.anyLanguage}</option>
            {PERSON_LANGUAGES.map((l) => (
              <option key={l} value={l}>
                {c.languageNames[l]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="pf-find__filters">
        <Pills
          label={c.roleLabel}
          value={role}
          options={PERSON_ROLES}
          names={c.rolesPlural}
          onChange={setRole}
          allLabel={c.all}
        />
        <div className="mh-pills" role="group" aria-label={c.teaches}>
          <button
            type="button"
            className={gender === "woman" ? "is-on" : ""}
            aria-pressed={gender === "woman"}
            onClick={() => setGender(gender === "woman" ? null : "woman")}
          >
            {c.womenTeachers}
          </button>
          <button
            type="button"
            className={gender === "man" ? "is-on" : ""}
            aria-pressed={gender === "man"}
            onClick={() => setGender(gender === "man" ? null : "man")}
          >
            {c.menTeachers}
          </button>
          {PERSON_AUDIENCES.map((a) => (
            <button
              key={a}
              type="button"
              className={audience === a ? "is-on" : ""}
              aria-pressed={audience === a}
              onClick={() => setAudience(audience === a ? null : a)}
            >
              {c.teaches}: {c.audiences[a]}
            </button>
          ))}
          <button
            type="button"
            className={online ? "is-on" : ""}
            aria-pressed={online}
            onClick={() => setOnline(!online)}
          >
            <Globe size={12} aria-hidden /> {c.onlineOnly}
          </button>
        </div>
      </div>
      <div className="pf-find__filters">
        <Pills
          label={c.subjectsLabel}
          value={subject}
          options={PERSON_SUBJECTS}
          names={c.subjects}
          onChange={setSubject}
          allLabel={c.all}
        />
      </div>
      <p className="pf-find__note">{c.sampleNote}</p>
      <p className="mh-muted pf-find__count" aria-live="polite">
        {people.data ? c.count(items.length) : people.isFetching ? "…" : ""}
        {city && people.data ? ` · ${c.near} ${city.name}` : ""}
      </p>
      <div className="pf-find__body">
        <div className="pf-find__list">
          {people.error && (
            <p className="mh-error">{(people.error as Error).message}</p>
          )}
          {people.data && !items.length && <p className="mh-muted">{c.none}</p>}
          {items.map((p) => (
            <PersonCard
              key={p.id}
              p={p}
              selected={selected === p.id}
              onSelect={() => setSelected(p.id)}
              t={t}
            />
          ))}
        </div>
        <PersonDetail
          p={chosen}
          viewer={viewer}
          lang={lang}
          t={t}
          onRemoved={() => {
            setSelected(null);
            void queryClient.invalidateQueries({ queryKey: peopleKey });
          }}
        />
      </div>
      <ProfileDialog
        open={making}
        viewer={viewer}
        t={t}
        onClose={() => setMaking(false)}
        onAdded={(id) => {
          setMaking(false);
          // Show everyone again, so the new profile is in the list, and choose it.
          setQuery("");
          setRole(null);
          setSubject(null);
          setAudience(null);
          setLanguage(null);
          setGender(null);
          setOnline(false);
          setSelected(id);
          void queryClient.invalidateQueries({ queryKey: peopleKey });
        }}
      />
    </>
  );
}
function OrgCard({
  inst,
  t,
  lang,
}: {
  inst: SwissInstitution;
  t: PStrings;
  lang: Lang;
}) {
  return (
    <article className="pf-place">
      <header>
        <h3 dir="auto">{inst.name}</h3>
      </header>
      <p className="pf-place__where">
        <MapPin size={13} aria-hidden />
        <span dir="auto">
          {[
            inst.street_address,
            [inst.postal_code, inst.city].filter(Boolean).join(" "),
          ]
            .filter(Boolean)
            .join(", ")}
        </span>
        <span className="mh-canton">{inst.canton}</span>
        {inst.distance_km !== null && (
          <span className="mh-distance">{inst.distance_km} km</span>
        )}
      </p>
      {!!inst.services_offered?.length && (
        <p className="pf-place__meta">
          {inst.umbrella_affiliation && (
            <span className="mh-chip">{inst.umbrella_affiliation}</span>
          )}
          {inst.services_offered.slice(0, 3).map((s) => (
            <span key={s} className="mh-chip">
              {s}
            </span>
          ))}
        </p>
      )}
      <div className="pf-place__actions">
        {inst.phone && (
          <a href={telHref(inst.phone)}>
            <Phone size={13} aria-hidden /> <span dir="ltr">{inst.phone}</span>
          </a>
        )}
        {inst.website && (
          <a
            href={webHref(inst.website)}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Globe size={13} aria-hidden /> {STRINGS[lang].website}
          </a>
        )}
        {inst.email &&
          (() => {
            const mail = mailHref(inst.email, inst.name, t);
            return (
              <a
                href={mail.href}
                {...(mail.external
                  ? { target: "_blank", rel: "noopener noreferrer" }
                  : {})}
              >
                <Mail size={13} aria-hidden /> {t.connect.email}
              </a>
            );
          })()}
      </div>
    </article>
  );
}

function OrgsBody({ t, lang }: Ctx) {
  const c = t.connect;
  const m = STRINGS[lang];
  const [type, setType] = useState<InstitutionType | null>(null);
  const [query, setQuery] = useState("");
  const q = useDebounced(query, 300);
  const [city] = useState(prayerCity);
  const orgs = useQuery({
    queryKey: ["connect-orgs", type, q.trim()],
    queryFn: async () => {
      const coords = city ? { lat: city.lat, lon: city.lon } : {};
      if (type) return (await fetchExperts({ q, type, ...coords })).items;
      const all = await Promise.all(
        ORG_TYPES.map((ty) =>
          fetchExperts({ q, type: ty, ...coords }).then((r) => r.items),
        ),
      );
      return all
        .flat()
        .sort(
          (a, b) =>
            (a.distance_km ?? 0) - (b.distance_km ?? 0) ||
            a.name.localeCompare(b.name),
        );
    },
    placeholderData: (previous) => previous,
  });
  const items = orgs.data || [];
  return (
    <>
      <p className="pf-lead">{c.orgsLead}</p>
      <div className="pf-find__controls">
        <form className="pf-search" onSubmit={(e) => e.preventDefault()}>
          <Search size={15} aria-hidden />
          <input
            value={query}
            dir="auto"
            placeholder={c.searchPh}
            aria-label={c.searchPh}
            onChange={(e) => setQuery(e.target.value)}
          />
        </form>
      </div>
      <div className="pf-find__filters">
        <Pills
          label={c.organisations}
          value={type}
          options={ORG_TYPES}
          names={m.institutionTypes}
          onChange={setType}
          allLabel={c.all}
        />
      </div>
      <p className="mh-muted pf-find__count" aria-live="polite">
        {orgs.data ? c.orgCount(items.length) : "…"}
        {city && orgs.data ? ` · ${c.near} ${city.name}` : ""}
      </p>
      {orgs.error && (
        <p className="mh-error">{(orgs.error as Error).message}</p>
      )}
      <div className="pf-orgs">
        {items.map((x) => (
          <OrgCard key={x.node_id} inst={x} t={t} lang={lang} />
        ))}
      </div>
    </>
  );
}

function ConnectBody({ tab, ...ctx }: Ctx & { tab: "people" | "orgs" }) {
  const { t } = ctx;
  const [making, setMaking] = useState(false);
  return (
    <div className="pf-find">
      <nav className="pf-tabs" aria-label={t.areas.connect.name}>
        <Link
          to="/connect"
          className={tab === "people" ? "is-on" : ""}
          aria-current={tab === "people" ? "page" : undefined}
        >
          🧑‍🏫 {t.connect.people}
        </Link>
        <Link
          to="/connect/organisations"
          className={tab === "orgs" ? "is-on" : ""}
          aria-current={tab === "orgs" ? "page" : undefined}
        >
          🏛️ {t.connect.organisations}
        </Link>
        {tab === "people" && (
          <button
            type="button"
            className="pf-btn pf-tabs__add"
            onClick={() => setMaking(true)}
          >
            <Plus size={15} aria-hidden /> {t.connect.makeProfile}
          </button>
        )}
      </nav>
      {tab === "people" ? (
        <PeopleBody {...ctx} making={making} setMaking={setMaking} />
      ) : (
        <OrgsBody {...ctx} />
      )}
    </div>
  );
}

export function Connect() {
  const { pathname } = useLocation();
  const tab = /^\/connect\/?$/.test(pathname)
    ? "people"
    : /^\/connect\/organisations\/?$/.test(pathname)
      ? "orgs"
      : null;
  if (!tab) return <Navigate to="/connect" replace />;
  return (
    <Frame page="connect">
      {({ t, lang, session }) => (
        <ConnectBody
          tab={tab}
          t={t}
          lang={lang}
          viewer={session?.name || t.guestName}
        />
      )}
    </Frame>
  );
}
