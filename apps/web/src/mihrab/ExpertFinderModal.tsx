// "Ask a Local Expert (Switzerland)": find a federation, chaplaincy,
// institute or mosque nearby, then call, visit the website, or email the
// question with Mihrab's sources filled in. Nothing is sent from here: email
// opens a draft in Gmail (in the account the person chose) or in their mail app.
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Globe, LocateFixed, Mail, MapPin, Phone, Search, X } from "lucide-react";
import {
  INSTITUTION_TYPES,
  type InstitutionType,
  type Lang,
  type SwissInstitution,
} from "../../../../packages/shared/src/mihrab";
import { readStorage, writeStorage } from "../kit/util";
import { fetchExperts } from "./api";
import type { Strings } from "./i18n";
import { VoiceButton } from "./voice";

export type ExpertContext = { question: string; sources: { id: string; title: string }[] };

export const telHref = (phone: string) => "tel:" + phone.replace(/[^\d+]/g, "");
export const webHref = (url: string) => (/^https?:\/\//i.test(url) ? url : "https://" + url);
// How email drafts open: Gmail in the browser (in a chosen Google account),
// or the computer's own mail app through a mailto link. Kept in the browser.
export type MailPrefs = { via: "gmail" | "app"; account: string };
const MAIL_KEY = "mihrab.mail";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function readMailPrefs(): MailPrefs {
  try {
    const v = JSON.parse(readStorage(MAIL_KEY) || "{}");
    return { via: v.via === "app" ? "app" : "gmail", account: typeof v.account === "string" ? v.account : "" };
  } catch {
    return { via: "gmail", account: "" };
  }
}
export function composeHref(email: string, t: Strings, context: ExpertContext | null, mail: MailPrefs = { via: "app", account: "" }) {
  // Mail apps cut long links; keep the question and sources short.
  const question = (context?.question || "").replace(/\s+/g, " ").trim().slice(0, 600);
  const sources = (context?.sources || [])
    .slice(0, 8)
    .map((s) => `- ${s.title} [${s.id}]`)
    .join("\n");
  const subject = t.emailSubject(question ? (question.length > 70 ? question.slice(0, 68) + "…" : question) : "Mihrab");
  const body = t.emailBody(question, sources);
  if (mail.via === "app") return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  // Gmail's compose window; authuser picks the signed-in Google account.
  const p = new URLSearchParams({ view: "cm", fs: "1", to: email, su: subject, body });
  const account = mail.account.trim();
  if (EMAIL.test(account)) p.set("authuser", account);
  return `https://mail.google.com/mail/?${p}`;
}

export function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

function Card({ inst, t, context, mail }: { inst: SwissInstitution; t: Strings; context: ExpertContext | null; mail: MailPrefs }) {
  const curated = inst.verified_tier === "curated_official";
  const member = inst.verified_tier === "member";
  return (
    <article className="mh-expert">
      <header>
        <h3 dir="auto">{inst.name}</h3>
        <span className={`mh-tier ${curated ? "is-curated" : "is-osm"}`} title={curated ? undefined : member ? t.tierMemberHint : t.tierOsmHint}>
          {curated ? t.tierCurated : member ? t.tierMember : t.tierOsm}
        </span>
      </header>
      <p className="mh-expert__where">
        <MapPin size={13} aria-hidden />
        <span>
          {[inst.street_address, [inst.postal_code, inst.city].filter(Boolean).join(" ")].filter(Boolean).join(", ")}
        </span>
        <span className="mh-canton">{inst.canton}</span>
        {inst.distance_km !== null && <span className="mh-distance">{inst.distance_km} km</span>}
      </p>
      <p className="mh-expert__meta">
        <span className="mh-chip">{t.institutionTypes[inst.institution_type] || inst.institution_type}</span>
        {inst.umbrella_affiliation && <span className="mh-chip">{inst.umbrella_affiliation}</span>}
        {!!inst.languages?.length && (
          <span className="mh-expert__langs" title={t.languagesLabel}>
            {inst.languages.map((l) => l.toUpperCase()).join(" · ")}
          </span>
        )}
      </p>
      {!!inst.services_offered?.length && (
        <ul className="mh-expert__services">
          {inst.services_offered.slice(0, 4).map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      )}
      <div className="mh-expert__actions">
        {inst.phone && (
          <a className="mh-btn" href={telHref(inst.phone)}>
            <Phone size={14} /> {t.call} <small dir="ltr">{inst.phone}</small>
          </a>
        )}
        {inst.website && (
          <a className="mh-btn is-quiet" href={webHref(inst.website)} target="_blank" rel="noopener noreferrer">
            <Globe size={14} /> {t.website}
          </a>
        )}
        {inst.email && (
          <a
            className="mh-btn is-quiet"
            href={composeHref(inst.email, t, context, mail)}
            {...(mail.via === "gmail" ? { target: "_blank", rel: "noopener noreferrer" } : {})}
          >
            <Mail size={14} /> {t.emailExpert}
          </a>
        )}
      </div>
    </article>
  );
}

export function ExpertFinderModal(props: { open: boolean; onClose: () => void; lang: Lang; t: Strings; context: ExpertContext | null }) {
  const { t } = props;
  const [query, setQuery] = useState("");
  const [type, setType] = useState<InstitutionType | null>(null);
  const [withContact, setWithContact] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState(false);
  const [mail, setMail] = useState<MailPrefs>(readMailPrefs);
  useEffect(() => {
    writeStorage(MAIL_KEY, JSON.stringify(mail));
  }, [mail]);
  const field = useRef<HTMLInputElement>(null);
  const q = useDebounced(query, 300);

  useEffect(() => {
    if (!props.open) return;
    field.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && props.onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [props.open]);

  const experts = useQuery({
    queryKey: ["mihrab-experts", q.trim(), type, withContact, coords?.lat, coords?.lon],
    queryFn: () => fetchExperts({ q, type, onlyWithContact: withContact, ...coords }),
    enabled: props.open,
    placeholderData: (previous) => previous,
    staleTime: 60_000,
  });

  function locate() {
    if (!navigator.geolocation) return setLocError(true);
    setLocating(true);
    setLocError(false);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setCoords({ lat: p.coords.latitude, lon: p.coords.longitude });
        setLocating(false);
      },
      () => {
        setLocError(true);
        setLocating(false);
      },
      { timeout: 10_000, maximumAge: 300_000 },
    );
  }

  if (!props.open) return null;
  const items = experts.data?.items || [];
  return (
    <div className="mh-modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && props.onClose()}>
      <section className="mh-modal mh-experts" role="dialog" aria-modal="true" aria-labelledby="mh-experts-title">
        <header className="mh-modal__head">
          <div>
            <h2 id="mh-experts-title">
              <span aria-hidden>🕌</span> {t.expertTitle}
            </h2>
            <p>{t.expertIntro}</p>
          </div>
          <button type="button" className="mh-icon-btn" onClick={props.onClose} aria-label={t.closeLabel} title={t.closeLabel}>
            <X size={18} />
          </button>
        </header>
        <div className="mh-experts__controls">
          <form className="mh-search-field" onSubmit={(e) => e.preventDefault()}>
            <Search size={15} aria-hidden />
            <input
              ref={field}
              value={query}
              dir="auto"
              placeholder={t.expertSearch}
              aria-label={t.expertSearch}
              onChange={(e) => setQuery(e.target.value)}
            />
            <VoiceButton value={query} onChange={setQuery} lang={props.lang} t={t} />
          </form>
          <button type="button" className={`mh-btn${coords ? "" : " is-quiet"}`} onClick={coords ? () => setCoords(null) : locate} disabled={locating}>
            <LocateFixed size={15} /> {locating ? t.locating : t.nearMe}
            {coords && <X size={13} aria-label={t.closeLabel} />}
          </button>
        </div>
        <div className="mh-pills" role="group" aria-label={t.expertTitle}>
          <button type="button" className={type === null ? "is-on" : ""} aria-pressed={type === null} onClick={() => setType(null)}>
            {t.allTypes}
          </button>
          {INSTITUTION_TYPES.map((ty) => (
            <button key={ty} type="button" className={type === ty ? "is-on" : ""} aria-pressed={type === ty} onClick={() => setType(type === ty ? null : ty)}>
              {t.institutionTypes[ty]}
            </button>
          ))}
          <label className="mh-check">
            <input type="checkbox" checked={withContact} onChange={(e) => setWithContact(e.target.checked)} /> {t.onlyWithContact}
          </label>
        </div>
        {locError && <p className="mh-warning">{t.locationFailed}</p>}
        <div className="mh-mailvia">
          <span>{t.sendWith}</span>
          <div className="mh-pills" role="radiogroup" aria-label={t.sendWith}>
            {(["gmail", "app"] as const).map((via) => (
              <button key={via} type="button" role="radio" aria-checked={mail.via === via} className={mail.via === via ? "is-on" : ""} onClick={() => setMail({ ...mail, via })}>
                {via === "gmail" ? t.gmail : t.mailApp}
              </button>
            ))}
          </div>
          {mail.via === "gmail" && (
            <input
              type="email"
              dir="ltr"
              value={mail.account}
              placeholder={t.gmailAccountPh}
              aria-label={t.gmailAccount}
              title={t.gmailAccount}
              autoComplete="email"
              onChange={(e) => setMail({ ...mail, account: e.target.value })}
            />
          )}
        </div>
        <p className="mh-muted mh-experts__count">
          {experts.isFetching ? "…" : t.expertCount(items.length)} · {t.emailNote}
        </p>
        <div className="mh-experts__list">
          {experts.error && <p className="mh-error">{String((experts.error as Error).message)}</p>}
          {experts.data && !items.length && <p className="mh-muted">{t.noExperts}</p>}
          {items.map((inst) => (
            <Card key={inst.node_id} inst={inst} t={t} context={props.context} mail={mail} />
          ))}
        </div>
      </section>
    </div>
  );
}
