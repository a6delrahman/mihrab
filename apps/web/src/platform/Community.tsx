// What members add in the Find area: star ratings and reviews of a place,
// and a form for a place that is missing from the map.
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Star, Trash2, X } from "lucide-react";
import {
  HALAL_CLAIMS,
  MEMBER_PLACE_TYPES,
  type HalalClaim,
  type MemberPlaceType,
  type ReviewSubjectKind,
  type ReviewSummary,
} from "../../../../packages/shared/src/platform";
import { addPlace, addReview, fetchReviews, removeReview } from "./api";
import type { PStrings } from "./i18n";

export function Stars({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <span className="pf-stars" aria-hidden>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={size} className={value >= n - 0.25 ? "is-on" : value >= n - 0.75 ? "is-half" : ""} />
      ))}
    </span>
  );
}

// The rating on a card: the average and how many reviews, or nothing yet.
export function RatingLine({ summary, t }: { summary?: ReviewSummary; t: PStrings }) {
  if (!summary?.count || summary.average === null) return null;
  return (
    <p className="pf-rating" title={t.community.stars(summary.average)}>
      <Stars value={summary.average} />
      <strong dir="ltr">{summary.average.toFixed(1)}</strong>
      <span>· {t.community.reviewCount(summary.count)}</span>
    </p>
  );
}

function StarInput({ value, onChange, t }: { value: number; onChange: (n: number) => void; t: PStrings }) {
  return (
    <div className="pf-starinput" role="radiogroup" aria-label={t.community.yourRating}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={t.community.stars(n)} title={t.community.stars(n)} className={value >= n ? "is-on" : ""} onClick={() => onChange(n)}>
          <Star size={22} />
        </button>
      ))}
    </div>
  );
}

// `locked` closes the form and says why (an event not yet attended).
export function Reviews(props: { subject: { id: string; kind: ReviewSubjectKind; name: string }; author: string; lang: string; locked?: string; t: PStrings }) {
  const { subject, t } = props;
  const c = t.community;
  const queryClient = useQueryClient();
  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  useEffect(() => {
    setRating(0);
    setText("");
  }, [subject.id]);
  const reviews = useQuery({ queryKey: ["reviews", subject.id], queryFn: () => fetchReviews(subject.id) });
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["reviews", subject.id] });
    void queryClient.invalidateQueries({ queryKey: ["review-summaries"] });
  };
  const post = useMutation({
    mutationFn: () => addReview({ subject, rating, text, author: props.author }),
    onSuccess: () => {
      setRating(0);
      setText("");
      refresh();
    },
  });
  const remove = useMutation({ mutationFn: removeReview, onSuccess: refresh });
  const data = reviews.data;
  const date = (iso: string) => new Date(iso).toLocaleDateString(props.lang, { year: "numeric", month: "short", day: "numeric" });
  return (
    <section className="pf-reviews" aria-label={c.reviews}>
      <header>
        <h4>{c.reviews}</h4>
        {!!data?.count && data.average !== null && (
          <span className="pf-rating">
            <Stars value={data.average} />
            <strong dir="ltr">{data.average.toFixed(1)}</strong>
            <span>· {c.reviewCount(data.count)}</span>
          </span>
        )}
      </header>
      {reviews.error && <p className="mh-error">{(reviews.error as Error).message}</p>}
      {data && !data.count && <p className="mh-muted">{c.noReviews}</p>}
      {!!data?.items.length && (
        <ul>
          {data.items.map((r) => (
            <li key={r.id}>
              <div className="pf-review__head">
                <Stars value={r.rating} size={13} />
                <strong dir="auto">{r.author}</strong>
                <span className="mh-muted">{date(r.createdAt)}</span>
                {r.author === props.author && (
                  <button type="button" className="pf-iconlink" onClick={() => remove.mutate(r.id)} disabled={remove.isPending} aria-label={c.remove} title={c.remove}>
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
              {r.text && <p dir="auto">{r.text}</p>}
            </li>
          ))}
        </ul>
      )}
      {props.locked && <p className="pf-reviews__locked">{props.locked}</p>}
      <form
        className="pf-reviewform"
        hidden={!!props.locked}
        onSubmit={(e) => {
          e.preventDefault();
          if (rating) post.mutate();
        }}
      >
        <strong>{c.writeReview}</strong>
        <StarInput value={rating} onChange={setRating} t={t} />
        <textarea value={text} dir="auto" rows={3} maxLength={2000} placeholder={c.reviewPh} aria-label={c.reviewPh} onChange={(e) => setText(e.target.value)} />
        {post.error && <p className="mh-error">{(post.error as Error).message}</p>}
        <div className="pf-reviewform__foot">
          <small>{c.reviewNote}</small>
          <button type="submit" className="pf-btn" disabled={!rating || post.isPending}>
            {c.post}
          </button>
        </div>
      </form>
    </section>
  );
}

const EMPTY = { name: "", street_address: "", postal_code: "", city: "", phone: "", website: "", email: "", certifier: "" };

export function AddPlaceDialog(props: { open: boolean; initialType: MemberPlaceType; author: string; onClose: () => void; onAdded: (place: { node_id: string; type: MemberPlaceType }) => void; t: PStrings }) {
  const { t } = props;
  const c = t.community;
  const [type, setType] = useState<MemberPlaceType>(props.initialType);
  const [claim, setClaim] = useState<HalalClaim>("owner");
  const [f, setF] = useState(EMPTY);
  const first = useRef<HTMLInputElement>(null);
  const save = useMutation({
    mutationFn: () => addPlace({ type, ...f, claim: type === "mosque" ? undefined : claim, certifier: type !== "mosque" && claim === "certificate" ? f.certifier : "", added_by: props.author }),
    onSuccess: (place) => {
      setF(EMPTY);
      props.onAdded({ node_id: place.node_id, type: place.type });
    },
  });
  useEffect(() => {
    if (!props.open) return;
    setType(props.initialType);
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
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate();
  };
  return (
    <div className="mh-modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && props.onClose()}>
      <form className="pf-dialog" role="dialog" aria-modal="true" aria-labelledby="pf-add-title" onSubmit={submit}>
        <header>
          <div>
            <h2 id="pf-add-title">{c.addTitle}</h2>
            <p>{c.addIntro}</p>
          </div>
          <button type="button" className="mh-icon-btn" onClick={props.onClose} aria-label={c.cancel} title={c.cancel}>
            <X size={18} />
          </button>
        </header>
        <div className="mh-pills" role="radiogroup" aria-label={c.kind}>
          {MEMBER_PLACE_TYPES.map((x) => (
            <button key={x} type="button" role="radio" aria-checked={type === x} className={type === x ? "is-on" : ""} onClick={() => setType(x)}>
              {c.types[x]}
            </button>
          ))}
        </div>
        <label className="pf-field">
          <span>{c.placeName}</span>
          <input ref={first} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} dir="auto" required minLength={2} maxLength={120} />
        </label>
        {field("street_address", c.street, { required: true, minLength: 2, maxLength: 120, autoComplete: "off" })}
        <div className="pf-dialog__row">
          {field("postal_code", c.postcode, { required: true, pattern: "\\d{4}", inputMode: "numeric", maxLength: 4, dir: "ltr" })}
          {field("city", c.city, { required: true, minLength: 2, maxLength: 80 })}
        </div>
        {type !== "mosque" && (
          <fieldset className="pf-claims">
            <legend>{c.claimLabel}</legend>
            {HALAL_CLAIMS.map((x) => (
              <label key={x}>
                <input type="radio" name="claim" checked={claim === x} onChange={() => setClaim(x)} /> {c.claims[x]}
              </label>
            ))}
            {claim === "certificate" && field("certifier", c.certifier, { maxLength: 120 })}
          </fieldset>
        )}
        <div className="pf-dialog__row">
          {field("phone", c.phone, { type: "tel", maxLength: 40, dir: "ltr" })}
          {field("website", c.website, { maxLength: 200, dir: "ltr" })}
        </div>
        {field("email", c.email, { type: "email", maxLength: 200, dir: "ltr" })}
        {save.error && (
          <p className="mh-error" role="alert">
            {(save.error as Error).message}
          </p>
        )}
        <footer>
          <small>{c.addressNote}</small>
          <button type="button" className="pf-btn is-quiet" onClick={props.onClose}>
            {c.cancel}
          </button>
          <button type="submit" className="pf-btn" disabled={save.isPending}>
            {c.save}
          </button>
        </footer>
      </form>
    </div>
  );
}
