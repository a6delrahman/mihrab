// The Find area: Swiss mosques and halal places, searched by postcode, city
// or name, sorted by distance, with the chosen place shown on a map.
import { useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Clock3, ExternalLink, Globe, LocateFixed, Mail, MapPin, Navigation, Phone, Search } from "lucide-react";
import {
  HALAL_STATUSES,
  PLACE_CATEGORIES,
  type HalalPlace,
  type HalalStatus,
  type Lang,
  type PlaceCategory,
  type SwissInstitution,
} from "../../../../packages/shared/src/mihrab";
import { fetchExperts, fetchHalalPlaces } from "../mihrab/api";
import { composeHref, readMailPrefs, telHref, useDebounced, webHref } from "../mihrab/ExpertFinderModal";
import { STRINGS, type Strings } from "../mihrab/i18n";
import { SWISS_PLACES, readPrefs } from "../mihrab/PrayerClock";
import { Frame } from "./Platform";
import type { PStrings } from "./i18n";

type Tab = "mosques" | "halal";
// Where distances are measured from: the city chosen for prayer times, the
// person's own position, or nowhere (an alphabetical list).
type Origin = { kind: "city"; name: string; lat: number; lon: number } | { kind: "me"; lat: number; lon: number } | null;
type Spot = { id: string; name: string; latitude: number; longitude: number };

function prayerCity(): Origin {
  const place = readPrefs().place;
  const city = place?.kind === "ch" ? SWISS_PLACES.find((p) => p.name === place.name) : undefined;
  return city ? { kind: "city", name: city.name, lat: city.lat, lon: city.lon } : null;
}
const address = (x: { street_address: string | null; postal_code: string | null; city: string }) =>
  [x.street_address, [x.postal_code, x.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
const kindName = (kind: string, t: PStrings) => t.find.kinds[kind] || kind.replace(/_/g, " ");

// The chosen place on an OpenStreetMap map. The map loads only once a place
// is chosen, and is told the place's position, never the person's.
function MapPanel({ spot, t, osmUrl }: { spot: Spot | null; t: PStrings; osmUrl?: string }) {
  if (!spot)
    return (
      <aside className="pf-map is-empty">
        <MapPin size={22} aria-hidden />
        <p>{t.find.selectHint}</p>
      </aside>
    );
  const { latitude: lat, longitude: lon } = spot;
  const d = 0.004;
  const embed = `https://www.openstreetmap.org/export/embed.html?bbox=${lon - d * 1.6},${lat - d},${lon + d * 1.6},${lat + d}&layer=mapnik&marker=${lat},${lon}`;
  return (
    <aside className="pf-map">
      <strong dir="auto">{spot.name}</strong>
      <iframe key={spot.id} title={spot.name} src={embed} loading="lazy" referrerPolicy="no-referrer" />
      <div className="pf-map__links">
        <a href={`https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`} target="_blank" rel="noopener noreferrer">
          <Navigation size={14} aria-hidden /> {t.find.directions}
        </a>
        <a href={osmUrl || `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=17/${lat}/${lon}`} target="_blank" rel="noopener noreferrer">
          <ExternalLink size={14} aria-hidden /> {t.find.openMap}
        </a>
      </div>
    </aside>
  );
}

function Contact({ phone, website, email, m, t }: { phone: string | null; website: string | null; email: string | null; m: Strings; t: PStrings }) {
  if (!phone && !website && !email) return null;
  const mail = readMailPrefs();
  return (
    <div className="pf-place__actions" onClick={(e) => e.stopPropagation()}>
      {phone && (
        <a href={telHref(phone)}>
          <Phone size={13} aria-hidden /> <span dir="ltr">{phone}</span>
        </a>
      )}
      {website && (
        <a href={webHref(website)} target="_blank" rel="noopener noreferrer">
          <Globe size={13} aria-hidden /> {m.website}
        </a>
      )}
      {email && (
        <a href={composeHref(email, m, null, mail)} {...(mail.via === "gmail" ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
          <Mail size={13} aria-hidden /> {t.find.email}
        </a>
      )}
    </div>
  );
}

function Where({ x }: { x: { street_address: string | null; postal_code: string | null; city: string; canton: string; distance_km: number | null } }) {
  return (
    <p className="pf-place__where">
      <MapPin size={13} aria-hidden />
      <span dir="auto">{address(x)}</span>
      <span className="mh-canton">{x.canton}</span>
      {x.distance_km !== null && <span className="mh-distance">{x.distance_km} km</span>}
    </p>
  );
}

function HalalCard({ place, selected, onSelect, t, m }: { place: HalalPlace; selected: boolean; onSelect: () => void; t: PStrings; m: Strings }) {
  return (
    <article className={`pf-place${selected ? " is-selected" : ""}`} onClick={onSelect}>
      <header>
        <h3 dir="auto">
          <button type="button" onClick={onSelect} aria-pressed={selected}>
            {place.name}
          </button>
        </h3>
        <span className={`pf-halal is-${place.halal_status}`} title={`${t.find.basis}: ${t.find.statusHints[place.halal_status]}`}>
          {t.find.statuses[place.halal_status]}
        </span>
      </header>
      <Where x={place} />
      <p className="pf-place__meta">
        <span className="mh-chip">{kindName(place.kind, t)}</span>
        {place.cuisine.slice(0, 4).map((c) => (
          <span key={c} className="mh-chip">
            {c.replace(/_/g, " ")}
          </span>
        ))}
      </p>
      {place.opening_hours && (
        <p className="pf-place__hours" title={t.find.hours}>
          <Clock3 size={13} aria-hidden /> <span dir="ltr">{place.opening_hours}</span>
        </p>
      )}
      {selected && <p className="pf-place__basis">{t.find.statusHints[place.halal_status]}</p>}
      <Contact phone={place.phone} website={place.website} email={place.email} m={m} t={t} />
    </article>
  );
}

function MosqueCard({ inst, selected, onSelect, t, m }: { inst: SwissInstitution; selected: boolean; onSelect: () => void; t: PStrings; m: Strings }) {
  const curated = inst.verified_tier === "curated_official";
  return (
    <article className={`pf-place${selected ? " is-selected" : ""}`} onClick={onSelect}>
      <header>
        <h3 dir="auto">
          <button type="button" onClick={onSelect} aria-pressed={selected}>
            {inst.name}
          </button>
        </h3>
        <span className={`mh-tier ${curated ? "is-curated" : "is-osm"}`} title={curated ? undefined : m.tierOsmHint}>
          {curated ? m.tierCurated : m.tierOsm}
        </span>
      </header>
      <Where x={inst} />
      <Contact phone={inst.phone} website={inst.website} email={inst.email} m={m} t={t} />
    </article>
  );
}

function FindBody({ tab, t, lang }: { tab: Tab; t: PStrings; lang: Lang }) {
  const m = STRINGS[lang];
  const [query, setQuery] = useState("");
  const q = useDebounced(query, 300);
  const [city] = useState(prayerCity);
  const [origin, setOrigin] = useState<Origin>(city);
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState(false);
  const [category, setCategory] = useState<PlaceCategory | null>(null);
  const [status, setStatus] = useState<HalalStatus | null>(null);
  const [spot, setSpot] = useState<(Spot & { osmUrl?: string }) | null>(null);
  const coords = origin ? { lat: origin.lat, lon: origin.lon } : {};

  const mosques = useQuery({
    queryKey: ["find-mosques", q.trim(), origin?.lat, origin?.lon],
    queryFn: () => fetchExperts({ q, type: "mosque", ...coords }),
    enabled: tab === "mosques",
    placeholderData: (previous) => previous,
    staleTime: 60_000,
  });
  const halal = useQuery({
    queryKey: ["find-halal", q.trim(), category, status, origin?.lat, origin?.lon],
    queryFn: () => fetchHalalPlaces({ q, category, status, ...coords }),
    enabled: tab === "halal",
    placeholderData: (previous) => previous,
    staleTime: 60_000,
  });
  const active = tab === "mosques" ? mosques : halal;
  const shown = active.data?.items.length ?? 0;

  function locate() {
    if (!navigator.geolocation) return setLocError(true);
    setLocating(true);
    setLocError(false);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setOrigin({ kind: "me", lat: p.coords.latitude, lon: p.coords.longitude });
        setLocating(false);
      },
      () => {
        setLocError(true);
        setLocating(false);
      },
      { timeout: 10_000, maximumAge: 300_000 },
    );
  }

  return (
    <div className="pf-find">
      <nav className="pf-tabs" aria-label={t.areas.find.name}>
        <Link to="/find/mosques" className={tab === "mosques" ? "is-on" : ""} aria-current={tab === "mosques" ? "page" : undefined} onClick={() => setSpot(null)}>
          🕌 {t.find.mosques}
        </Link>
        <Link to="/find/halal" className={tab === "halal" ? "is-on" : ""} aria-current={tab === "halal" ? "page" : undefined} onClick={() => setSpot(null)}>
          🍽️ {t.find.halal}
        </Link>
      </nav>
      <div className="pf-find__controls">
        <form className="pf-search" onSubmit={(e) => e.preventDefault()}>
          <Search size={15} aria-hidden />
          <input value={query} dir="auto" placeholder={t.find.searchPh} aria-label={t.find.searchPh} onChange={(e) => setQuery(e.target.value)} />
        </form>
        <div className="mh-pills" role="radiogroup" aria-label={m.nearMe}>
          {city && city.kind === "city" && (
            <button type="button" role="radio" aria-checked={origin?.kind === "city"} className={origin?.kind === "city" ? "is-on" : ""} onClick={() => setOrigin(city)}>
              {t.find.near(city.name)}
            </button>
          )}
          <button type="button" role="radio" aria-checked={origin?.kind === "me"} className={origin?.kind === "me" ? "is-on" : ""} onClick={locate} disabled={locating}>
            <LocateFixed size={13} aria-hidden /> {locating ? m.locating : m.nearMe}
          </button>
          <button type="button" role="radio" aria-checked={!origin} className={!origin ? "is-on" : ""} onClick={() => setOrigin(null)}>
            {t.find.sortAz}
          </button>
        </div>
      </div>
      {tab === "halal" && (
        <div className="pf-find__filters">
          <div className="mh-pills" role="group" aria-label={t.find.halal}>
            <button type="button" className={category === null ? "is-on" : ""} aria-pressed={category === null} onClick={() => setCategory(null)}>
              {t.find.all}
            </button>
            {PLACE_CATEGORIES.map((c) => (
              <button key={c} type="button" className={category === c ? "is-on" : ""} aria-pressed={category === c} onClick={() => setCategory(category === c ? null : c)}>
                {t.find.categories[c]}
              </button>
            ))}
          </div>
          <div className="mh-pills" role="group" aria-label={t.find.basis}>
            <button type="button" className={status === null ? "is-on" : ""} aria-pressed={status === null} onClick={() => setStatus(null)}>
              {t.find.anyStatus}
            </button>
            {HALAL_STATUSES.map((s) => (
              <button key={s} type="button" title={t.find.statusHints[s]} className={status === s ? "is-on" : ""} aria-pressed={status === s} onClick={() => setStatus(status === s ? null : s)}>
                {t.find.statuses[s]}
              </button>
            ))}
          </div>
        </div>
      )}
      {locError && <p className="mh-warning">{m.locationFailed}</p>}
      <p className="pf-find__note">{tab === "halal" ? t.find.basisNote : t.find.mosqueNote}</p>
      <p className="mh-muted pf-find__count" aria-live="polite">
        {active.isFetching && !active.data ? "…" : active.data ? t.find.count(shown, active.data.total) : ""}
      </p>
      <div className="pf-find__body">
        <div className="pf-find__list">
          {active.error && <p className="mh-error">{(active.error as Error).message}</p>}
          {active.data && !shown && <p className="mh-muted">{t.find.none}</p>}
          {tab === "mosques" &&
            mosques.data?.items.map((x) => (
              <MosqueCard key={x.node_id} inst={x} t={t} m={m} selected={spot?.id === x.node_id} onSelect={() => setSpot({ id: x.node_id, name: x.name, latitude: x.latitude, longitude: x.longitude })} />
            ))}
          {tab === "halal" &&
            halal.data?.items.map((x) => (
              <HalalCard
                key={x.node_id}
                place={x}
                t={t}
                m={m}
                selected={spot?.id === x.node_id}
                onSelect={() => setSpot({ id: x.node_id, name: x.name, latitude: x.latitude, longitude: x.longitude, osmUrl: x.osm_url })}
              />
            ))}
        </div>
        <MapPanel spot={spot} t={t} osmUrl={spot?.osmUrl} />
      </div>
    </div>
  );
}

export function Find() {
  const { pathname } = useLocation();
  const tab: Tab | null = /^\/find\/halal\/?$/.test(pathname) ? "halal" : /^\/find\/mosques\/?$/.test(pathname) ? "mosques" : null;
  if (!tab) return <Navigate to="/find/mosques" replace />;
  return <Frame page="find">{({ t, lang }) => <FindBody tab={tab} t={t} lang={lang} />}</Frame>;
}
