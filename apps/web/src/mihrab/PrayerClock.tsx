// The prayer-times clock: the time where the person lives, the next prayer
// with a countdown, and the day's times from AlAdhan.com via the API.
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Clock3 } from "lucide-react";
import {
  PRAYER_METHODS,
  PRAYERS,
  type Lang,
  type Prayer,
  type PrayerTimes,
} from "../../../../packages/shared/src/mihrab";
import { readStorage, writeStorage } from "../kit/util";
import { fetchPrayerTimes } from "./api";
import type { Strings } from "./i18n";

// Every cantonal capital and the larger towns, so every canton is covered.
export const SWISS_PLACES: { name: string; canton: string; lat: number; lon: number }[] = [
  { name: "Aarau", canton: "AG", lat: 47.3925, lon: 8.0444 },
  { name: "Altdorf", canton: "UR", lat: 46.8805, lon: 8.6444 },
  { name: "Appenzell", canton: "AI", lat: 47.3313, lon: 9.4093 },
  { name: "Baden", canton: "AG", lat: 47.4733, lon: 8.306 },
  { name: "Basel", canton: "BS", lat: 47.5596, lon: 7.5886 },
  { name: "Bellinzona", canton: "TI", lat: 46.1946, lon: 9.0244 },
  { name: "Bern", canton: "BE", lat: 46.948, lon: 7.4474 },
  { name: "Biel/Bienne", canton: "BE", lat: 47.1368, lon: 7.2468 },
  { name: "Chur", canton: "GR", lat: 46.8508, lon: 9.532 },
  { name: "Delémont", canton: "JU", lat: 47.3649, lon: 7.3446 },
  { name: "Dübendorf", canton: "ZH", lat: 47.3972, lon: 8.6188 },
  { name: "Emmen", canton: "LU", lat: 47.0782, lon: 8.2735 },
  { name: "Frauenfeld", canton: "TG", lat: 47.5536, lon: 8.8987 },
  { name: "Fribourg", canton: "FR", lat: 46.8065, lon: 7.162 },
  { name: "Genève", canton: "GE", lat: 46.2044, lon: 6.1432 },
  { name: "Glarus", canton: "GL", lat: 47.0405, lon: 9.068 },
  { name: "Herisau", canton: "AR", lat: 47.3858, lon: 9.2792 },
  { name: "Kreuzlingen", canton: "TG", lat: 47.65, lon: 9.175 },
  { name: "Kriens", canton: "LU", lat: 47.0337, lon: 8.2779 },
  { name: "La Chaux-de-Fonds", canton: "NE", lat: 47.0999, lon: 6.8259 },
  { name: "Lausanne", canton: "VD", lat: 46.5197, lon: 6.6323 },
  { name: "Liestal", canton: "BL", lat: 47.4842, lon: 7.7349 },
  { name: "Lugano", canton: "TI", lat: 46.0037, lon: 8.9511 },
  { name: "Luzern", canton: "LU", lat: 47.0502, lon: 8.3093 },
  { name: "Montreux", canton: "VD", lat: 46.4312, lon: 6.9107 },
  { name: "Neuchâtel", canton: "NE", lat: 46.99, lon: 6.9293 },
  { name: "Olten", canton: "SO", lat: 47.35, lon: 7.9033 },
  { name: "Rapperswil-Jona", canton: "SG", lat: 47.2266, lon: 8.8184 },
  { name: "Regensdorf", canton: "ZH", lat: 47.4341, lon: 8.4686 },
  { name: "Sarnen", canton: "OW", lat: 46.8961, lon: 8.2456 },
  { name: "Schaffhausen", canton: "SH", lat: 47.6959, lon: 8.6341 },
  { name: "Schwyz", canton: "SZ", lat: 47.0207, lon: 8.653 },
  { name: "Sion", canton: "VS", lat: 46.2331, lon: 7.3606 },
  { name: "Solothurn", canton: "SO", lat: 47.2088, lon: 7.5323 },
  { name: "St. Gallen", canton: "SG", lat: 47.4245, lon: 9.3767 },
  { name: "Stans", canton: "NW", lat: 46.9579, lon: 8.3659 },
  { name: "Thun", canton: "BE", lat: 46.758, lon: 7.628 },
  { name: "Uster", canton: "ZH", lat: 47.3471, lon: 8.7209 },
  { name: "Vernier", canton: "GE", lat: 46.217, lon: 6.0848 },
  { name: "Wil", canton: "SG", lat: 47.4615, lon: 9.0455 },
  { name: "Winterthur", canton: "ZH", lat: 47.4988, lon: 8.7237 },
  { name: "Yverdon-les-Bains", canton: "VD", lat: 46.7785, lon: 6.6411 },
  { name: "Zug", canton: "ZG", lat: 47.1662, lon: 8.5155 },
  { name: "Zürich", canton: "ZH", lat: 47.3769, lon: 8.5417 },
];

export type Place =
  | { kind: "ch"; name: string }
  | { kind: "city"; city: string; country: string }
  | { kind: "coords"; lat: number; lon: number; tz: string };
export type Prefs = { place: Place | null; method: number; school: "standard" | "hanafi" };
const DEFAULTS: Prefs = { place: null, method: PRAYER_METHODS[0].id, school: "standard" };
export function readPrefs(): Prefs {
  try {
    return { ...DEFAULTS, ...JSON.parse(readStorage("mihrab.prayer") || "{}") };
  } catch {
    return DEFAULTS;
  }
}
const browserTz = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

// The date (YYYY-MM-DD) and minutes since midnight in a timezone.
export function clockIn(tz: string, at: number) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(at))
      .map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hhmm: `${parts.hour}:${parts.minute}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}
export const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
export const nextDay = (date: string) => new Date(Date.parse(date + "T12:00:00Z") + 86_400_000).toISOString().slice(0, 10);
// Wrapped in direction isolates, so "7 h 13 min" keeps its order inside Arabic text.
export const span = (min: number) => `\u2066${min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`}\u2069`;
// The five prayers; sunrise only marks the end of Fajr.
export const SALAH: Prayer[] = ["fajr", "dhuhr", "asr", "maghrib", "isha"];

export function placeQuery(place: Place) {
  if (place.kind === "ch") {
    const p = SWISS_PLACES.find((x) => x.name === place.name)!;
    return { lat: p.lat, lon: p.lon, tz: "Europe/Zurich" };
  }
  if (place.kind === "coords") return { lat: place.lat, lon: place.lon, tz: place.tz };
  return { city: place.city, country: place.country };
}
export const placeName = (place: Place, t: Strings) =>
  place.kind === "ch" ? place.name : place.kind === "city" ? place.city : t.myLocation;

export function PrayerClock({ lang, t }: { lang: Lang; t: Strings }) {
  const [prefs, setPrefs] = useState<Prefs>(readPrefs);
  const [open, setOpen] = useState(() => false);
  const [now, setNow] = useState(Date.now());
  const [other, setOther] = useState({ city: "", country: "" });
  const [choosingOther, setChoosingOther] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    writeStorage("mihrab.prayer", JSON.stringify(prefs));
  }, [prefs]);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => root.current && !root.current.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    window.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      window.removeEventListener("keydown", esc);
    };
  }, [open]);

  // The place's timezone is known once AlAdhan has answered for it.
  const [tz, setTz] = useState<string>(() => (prefs.place?.kind === "ch" ? "Europe/Zurich" : prefs.place?.kind === "coords" ? prefs.place.tz : browserTz()));
  const here = clockIn(tz, now);
  const query = (date: string) => ({ ...placeQuery(prefs.place!), method: prefs.method, school: prefs.school, date });
  const today = useQuery({
    queryKey: ["prayer", prefs, here.date],
    queryFn: () => fetchPrayerTimes(query(here.date)),
    enabled: !!prefs.place,
    staleTime: 6 * 3600_000,
    retry: 1,
  });
  useEffect(() => {
    if (today.data?.timezone && today.data.timezone !== tz) setTz(today.data.timezone);
  }, [today.data?.timezone]);
  const times: PrayerTimes | undefined = today.data;
  const afterIsha = !!times && here.minutes >= minutesOf(times.timings.isha);
  const tomorrow = useQuery({
    queryKey: ["prayer", prefs, nextDay(here.date)],
    queryFn: () => fetchPrayerTimes(query(nextDay(here.date))),
    enabled: !!prefs.place && afterIsha,
    staleTime: 6 * 3600_000,
  });
  let next: { prayer: Prayer; at: string; inMin: number } | null = null;
  if (times) {
    const p = SALAH.find((x) => minutesOf(times.timings[x]) > here.minutes);
    if (p) next = { prayer: p, at: times.timings[p], inMin: minutesOf(times.timings[p]) - here.minutes };
    else if (tomorrow.data) next = { prayer: "fajr", at: tomorrow.data.timings.fajr, inMin: 1440 - here.minutes + minutesOf(tomorrow.data.timings.fajr) };
  }

  const setPlace = (place: Place) => {
    setTz(place.kind === "ch" ? "Europe/Zurich" : place.kind === "coords" ? place.tz : tz);
    setPrefs({ ...prefs, place });
    setChoosingOther(false);
  };
  function onPlaceSelect(value: string) {
    if (value === "__other") return setChoosingOther(true);
    if (value === "__here")
      return navigator.geolocation?.getCurrentPosition(
        (pos) => setPlace({ kind: "coords", lat: pos.coords.latitude, lon: pos.coords.longitude, tz: browserTz() }),
        () => {},
        { timeout: 10_000 },
      );
    setPlace({ kind: "ch", name: value });
  }
  const selectValue = !prefs.place ? "" : prefs.place.kind === "ch" ? prefs.place.name : prefs.place.kind === "coords" ? "__here" : "__city";
  const hijri =
    times &&
    (lang === "ar" ? `${times.hijri.day} ${times.hijri.monthAr} ${times.hijri.year} هـ` : `${times.hijri.day} ${times.hijri.monthEn} ${times.hijri.year} AH`);

  return (
    <div className="mh-prayer" ref={root}>
      <button type="button" className="mh-prayer__btn" aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(!open)} title={t.prayerTitle}>
        <Clock3 size={15} aria-hidden />
        {prefs.place ? (
          <>
            <strong dir="ltr">{here.hhmm}</strong>
            {next && (
              <span>
                {t.nextPrayer(t.prayerNames[next.prayer], span(next.inMin))}
              </span>
            )}
          </>
        ) : (
          <span>{t.prayerTitle}</span>
        )}
      </button>
      {open && (
        <div className="mh-prayer__panel" role="dialog" aria-label={t.prayerTitle}>
          <header>
            <strong>{t.prayerTitle}</strong>
            {prefs.place && <span>{placeName(prefs.place, t)}</span>}
          </header>
          <label className="mh-field">
            <span>{t.placeLabel}</span>
            <select value={choosingOther ? "__other" : selectValue} onChange={(e) => onPlaceSelect(e.target.value)}>
              {!prefs.place && <option value="">{t.choosePlace}</option>}
              <optgroup label="Schweiz · Suisse · Svizzera">
                {SWISS_PLACES.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name} ({p.canton})
                  </option>
                ))}
              </optgroup>
              <optgroup label="—">
                {prefs.place?.kind === "city" && <option value="__city">{prefs.place.city}, {prefs.place.country}</option>}
                <option value="__other">{t.otherCity}</option>
                <option value="__here">{t.myLocation}</option>
              </optgroup>
            </select>
          </label>
          {choosingOther && (
            <form
              className="mh-prayer__other"
              onSubmit={(e) => {
                e.preventDefault();
                if (other.city.trim() && other.country.trim()) setPlace({ kind: "city", city: other.city.trim(), country: other.country.trim() });
              }}
            >
              <input value={other.city} placeholder={t.cityName} aria-label={t.cityName} onChange={(e) => setOther({ ...other, city: e.target.value })} />
              <input value={other.country} placeholder={t.countryName} aria-label={t.countryName} onChange={(e) => setOther({ ...other, country: e.target.value })} />
              <button type="submit" className="mh-btn">
                {t.show}
              </button>
            </form>
          )}
          {times && (
            <ol className="mh-prayer__times">
              {PRAYERS.map((p) => (
                <li
                  key={p}
                  className={`${next?.prayer === p && !afterIsha ? "is-next" : ""}${minutesOf(times.timings[p]) <= here.minutes ? " is-past" : ""}${p === "sunrise" ? " is-sunrise" : ""}`}
                >
                  <span>{t.prayerNames[p]}</span>
                  <strong dir="ltr">{times.timings[p]}</strong>
                </li>
              ))}
            </ol>
          )}
          {afterIsha && next && (
            <p className="mh-prayer__tomorrow">
              {t.prayerNames.fajr} · <strong dir="ltr">{next.at}</strong>
            </p>
          )}
          {hijri && <p className="mh-prayer__hijri">{hijri}</p>}
          {today.error && <p className="mh-error">{String((today.error as Error).message)}</p>}
          <label className="mh-field">
            <span>{t.methodLabel}</span>
            <select value={prefs.method} onChange={(e) => setPrefs({ ...prefs, method: Number(e.target.value) })}>
              {PRAYER_METHODS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
          <label className="mh-field">
            <span>{t.asrLabel}</span>
            <select value={prefs.school} onChange={(e) => setPrefs({ ...prefs, school: e.target.value as Prefs["school"] })}>
              <option value="standard">{t.asrStandard}</option>
              <option value="hanafi">{t.asrHanafi}</option>
            </select>
          </label>
          {times && <p className="mh-muted mh-prayer__source">{t.prayerSource(times.source, times.method.name)}</p>}
        </div>
      )}
    </div>
  );
}
