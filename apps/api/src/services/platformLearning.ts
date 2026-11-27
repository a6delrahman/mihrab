// The Learn area's progress for one person: lessons done, and memorized
// verses with the day each is next due for review. Kept in Foundry's store
// beside reviews, places and events.
import { LESSON_IDS, schedule, type AyahAction, type AyahProgress, type LearnProgress } from "../../../../packages/shared/src/learning.js";
import { AppError } from "../security.js";
import { resource, transaction, type Store } from "../store.js";
import { PLATFORM_SCOPE } from "./platformCommunity.js";
import { zurichClock } from "./platformEvents.js";

const PROGRESS = "platformLearning";
// One record for each person, named after them.
const recordId = (viewer: string) => `learn-${Buffer.from(viewer).toString("base64url")}`;
type Data = { viewer: string; lessons: string[]; ayahs: Record<string, AyahProgress> };

export class PlatformLearning {
  constructor(
    private store: Store,
    private now: () => number = Date.now,
  ) {}
  private today() {
    return zurichClock(this.now()).date;
  }
  async get(viewer: string): Promise<LearnProgress> {
    const r = await this.store.get(PLATFORM_SCOPE, recordId(viewer));
    const d = (r?.kind === PROGRESS ? r.data : {}) as Partial<Data>;
    return { lessons: d.lessons || [], ayahs: d.ayahs || {}, today: this.today() };
  }
  private async change(viewer: string, fn: (d: Data) => void): Promise<LearnProgress> {
    const data = await transaction(this.store, PLATFORM_SCOPE, async (tx) => {
      const r = await tx.get(recordId(viewer));
      const before = (r?.kind === PROGRESS ? r.data : {}) as Partial<Data>;
      const next: Data = { viewer, lessons: [...(before.lessons || [])], ayahs: { ...(before.ayahs || {}) } };
      fn(next);
      if (r) tx.put({ ...r, data: next, revision: r.revision + 1, updatedAt: new Date().toISOString() });
      else tx.put(resource(PLATFORM_SCOPE, PROGRESS, viewer, next, recordId(viewer)));
      return next;
    });
    return { lessons: data.lessons, ayahs: data.ayahs, today: this.today() };
  }
  setLesson(viewer: string, lesson: string, done: boolean) {
    if (!LESSON_IDS.has(lesson)) throw new AppError(404, "Lesson not found");
    return this.change(viewer, (d) => {
      d.lessons = d.lessons.filter((x) => x !== lesson);
      if (done) d.lessons.push(lesson);
    });
  }
  // "memorize" starts a verse, "knew" and "again" answer a review, "forget" drops it.
  ayah(viewer: string, id: string, action: AyahAction) {
    const today = this.today();
    return this.change(viewer, (d) => {
      const next = schedule(d.ayahs[id], action, today);
      if (next) d.ayahs[id] = next;
      else delete d.ayahs[id];
    });
  }
}
