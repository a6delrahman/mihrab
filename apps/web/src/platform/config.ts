// The platform around Mihrab. The name is a working title: change it here and
// every screen follows.
import { readStorage, writeStorage } from "../kit/util";

export const PLATFORM = { name: "Noor", nameAr: "نور" };

// The areas of the platform, in the order the proof of concept builds them.
// `step` is the build step in docs/PLATFORM.md; `to` is set once an area works.
export const AREAS = [
  { id: "knowledge", icon: "📖", step: 0, to: "/mihrab" },
  { id: "find", icon: "🧭", step: 2, to: "/find" },
  { id: "learn", icon: "🎓", step: 5, to: "/learn" },
  { id: "connect", icon: "🤝", step: 6, to: "/connect" },
  { id: "gather", icon: "🗓️", step: 4, to: "/gather" },
  { id: "nikah", icon: "💍", step: 7, to: null },
] as const;
export type AreaId = (typeof AREAS)[number]["id"];

// The mock sign-in: who is "signed in" in this browser. Nothing is checked and
// nothing leaves the browser; a password is never kept.
export type Session = { name: string; email: string; interests: AreaId[]; guest?: boolean };
const SESSION = "platform.session";
const PROFILES = "platform.profiles";

function parse<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(readStorage(key) || "null") ?? fallback;
  } catch {
    return fallback;
  }
}
export const readSession = () => parse<Session | null>(SESSION, null);
export const signOut = () => writeStorage(SESSION, null);
const profiles = () => parse<Record<string, Session>>(PROFILES, {});

export function register(profile: Session): Session {
  const email = profile.email.trim().toLowerCase();
  const session = { ...profile, name: profile.name.trim(), email };
  writeStorage(PROFILES, JSON.stringify({ ...profiles(), [email]: session }));
  writeStorage(SESSION, JSON.stringify(session));
  return session;
}
// Signs in whoever registered with this address in this browser, or makes a
// name from the address.
export function signIn(emailInput: string): Session {
  const email = emailInput.trim().toLowerCase();
  const local = email.split("@")[0].replace(/[._-]+/g, " ").trim();
  const session = profiles()[email] ?? { name: local.replace(/\b\p{L}/gu, (c) => c.toUpperCase()), email, interests: [] };
  writeStorage(SESSION, JSON.stringify(session));
  return session;
}
export function signInAsGuest(name: string): Session {
  const session: Session = { name, email: "", interests: [], guest: true };
  writeStorage(SESSION, JSON.stringify(session));
  return session;
}
