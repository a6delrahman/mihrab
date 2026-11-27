// The Learn area (docs/PLATFORM.md): learning paths, and the schedule for
// reviewing memorized verses of the Qur'an.
//
// A lesson is a title, one sentence saying what it is about, and the verses
// and hadith to read, by their ids in the corpus. The page shows those
// sources verbatim, so the teaching comes from the texts and not from us.
import type { Lang } from "./mihrab.js";

type Text = Record<Lang, string>;
export type Lesson = { id: string; title: Text; intro: Text; sources: string[] };
export type LearningPath = { id: string; icon: string; title: Text; audience: Text; lessons: Lesson[] };

export const LEARNING_PATHS: LearningPath[] = [
  {
    id: "curious",
    icon: "🧭",
    title: { en: "Islam for the curious", de: "Islam für Neugierige", ar: "الإسلام للراغبين في التعرّف" },
    audience: {
      en: "For anyone who wants to know what Muslims believe, in their own sources.",
      de: "Für alle, die wissen möchten, was Muslime glauben, anhand ihrer eigenen Quellen.",
      ar: "لكل من يريد أن يعرف ما يؤمن به المسلمون من مصادرهم.",
    },
    lessons: [
      {
        id: "curious-god",
        title: { en: "Who is God in Islam?", de: "Wer ist Gott im Islam?", ar: "من هو الله في الإسلام؟" },
        intro: {
          en: "Muslims believe in one God, with no partner and nothing like Him. These verses are how the Qur'an describes Him.",
          de: "Muslime glauben an einen einzigen Gott, ohne Partner und ohne Seinesgleichen. So beschreibt Ihn der Koran in diesen Versen.",
          ar: "يؤمن المسلمون بإله واحد لا شريك له وليس كمثله شيء. وهكذا يصفه القرآن في هذه الآيات.",
        },
        sources: ["ayah:112:1", "ayah:112:2", "ayah:112:3", "ayah:112:4", "ayah:2:255"],
      },
      {
        id: "curious-muhammad",
        title: { en: "Who was Muhammad?", de: "Wer war Muhammad?", ar: "من هو محمد ﷺ؟" },
        intro: {
          en: "Muslims hold Muhammad to be the last of God's messengers and an example to follow. This is how the Qur'an speaks of him.",
          de: "Für Muslime ist Muhammad der letzte Gesandte Gottes und ein Vorbild. So spricht der Koran über ihn.",
          ar: "يؤمن المسلمون بأن محمداً ﷺ خاتم رسل الله وقدوة تُتَّبع. وهكذا يتحدث عنه القرآن.",
        },
        sources: ["ayah:21:107", "ayah:33:21", "ayah:33:40"],
      },
      {
        id: "curious-quran",
        title: { en: "What is the Qur'an?", de: "Was ist der Koran?", ar: "ما هو القرآن؟" },
        intro: {
          en: "Muslims believe the Qur'an is God's word, revealed to Muhammad and preserved. These verses include the first ones revealed.",
          de: "Muslime glauben, dass der Koran Gottes Wort ist, Muhammad offenbart und bewahrt. Unter diesen Versen sind die zuerst offenbarten.",
          ar: "يؤمن المسلمون بأن القرآن كلام الله، أُنزل على محمد ﷺ وحُفظ. ومن هذه الآيات أول ما نزل منه.",
        },
        sources: ["ayah:96:1", "ayah:96:2", "ayah:96:3", "ayah:96:4", "ayah:96:5", "ayah:2:2", "ayah:15:9"],
      },
      {
        id: "curious-pillars",
        title: { en: "What do Muslims practise?", de: "Was praktizieren Muslime?", ar: "ماذا يمارس المسلمون؟" },
        intro: {
          en: "Two well-known hadith set out the five pillars of Islam, and what faith and excellence mean.",
          de: "Zwei bekannte Hadithe nennen die fünf Säulen des Islam und erklären, was Glaube und Vortrefflichkeit bedeuten.",
          ar: "حديثان مشهوران يبيّنان أركان الإسلام الخمسة ومعنى الإيمان والإحسان.",
        },
        sources: ["hadith:nawawi40:3", "hadith:nawawi40:2"],
      },
      {
        id: "curious-jesus",
        title: { en: "Jesus and Mary in the Qur'an", de: "Jesus und Maria im Koran", ar: "عيسى ومريم في القرآن" },
        intro: {
          en: "Muslims honour Jesus as a messenger of God, born to the virgin Mary. A chapter of the Qur'an is named after her.",
          de: "Muslime ehren Jesus als Gesandten Gottes, geboren von der Jungfrau Maria. Eine Sure des Korans trägt ihren Namen.",
          ar: "يكرّم المسلمون عيسى رسولاً من عند الله، وُلد من مريم العذراء. وفي القرآن سورة باسمها.",
        },
        sources: ["ayah:3:45", "ayah:19:30", "ayah:19:31", "ayah:19:32", "ayah:19:33", "ayah:2:136"],
      },
      {
        id: "curious-others",
        title: { en: "How are Muslims asked to treat others?", de: "Wie sollen Muslime andere behandeln?", ar: "كيف يُطلب من المسلمين أن يعاملوا غيرهم؟" },
        intro: {
          en: "The Qur'an speaks to all people about their common origin, about justice and kindness, and about freedom of belief.",
          de: "Der Koran spricht zu allen Menschen über ihren gemeinsamen Ursprung, über Gerechtigkeit und Güte und über die Freiheit des Glaubens.",
          ar: "يخاطب القرآن الناس جميعاً عن أصلهم الواحد، وعن العدل والبر، وعن حرية الاعتقاد.",
        },
        sources: ["ayah:49:13", "ayah:60:8", "ayah:2:256", "hadith:nawawi40:13"],
      },
    ],
  },
  {
    id: "new-muslims",
    icon: "🌱",
    title: { en: "First steps for new Muslims", de: "Erste Schritte für neue Muslime", ar: "الخطوات الأولى للمسلمين الجدد" },
    audience: {
      en: "For people who have just embraced Islam. For how to practise in detail, ask a teacher near you.",
      de: "Für Menschen, die den Islam gerade angenommen haben. Für die Praxis im Einzelnen fragen Sie eine Lehrperson in Ihrer Nähe.",
      ar: "لمن دخل في الإسلام حديثاً. ولتفاصيل العمل اسأل معلّماً قريباً منك.",
    },
    lessons: [
      {
        id: "new-shahada",
        title: { en: "The testimony of faith", de: "Das Glaubensbekenntnis", ar: "الشهادتان" },
        intro: {
          en: "Islam begins with bearing witness that there is no god but Allah and that Muhammad is His messenger.",
          de: "Der Islam beginnt mit dem Zeugnis, dass es keinen Gott gibt ausser Allah und dass Muhammad Sein Gesandter ist.",
          ar: "يبدأ الإسلام بشهادة أن لا إله إلا الله وأن محمداً رسول الله.",
        },
        sources: ["ayah:47:19", "ayah:3:18", "hadith:nawawi40:3"],
      },
      {
        id: "new-intention",
        title: { en: "Intention comes first", de: "Die Absicht kommt zuerst", ar: "النية أولاً" },
        intro: {
          en: "Every act of worship is judged by what the person meant by it. This hadith opens many books of Islamic learning.",
          de: "Jede gottesdienstliche Handlung wird nach der Absicht beurteilt. Mit diesem Hadith beginnen viele Bücher des islamischen Wissens.",
          ar: "كل عبادة تُوزن بما نواه صاحبها. وبهذا الحديث تُفتتح كتب كثيرة من كتب العلم.",
        },
        sources: ["hadith:nawawi40:1"],
      },
      {
        id: "new-wudu",
        title: { en: "Washing before prayer", de: "Die Waschung vor dem Gebet", ar: "الوضوء قبل الصلاة" },
        intro: {
          en: "Before praying, a Muslim washes in a set way. This verse is where the Qur'an gives it.",
          de: "Vor dem Gebet wäscht sich ein Muslim auf festgelegte Weise. In diesem Vers nennt sie der Koran.",
          ar: "يتوضأ المسلم قبل الصلاة على صفة محددة. وهذه الآية هي موضع ذكرها في القرآن.",
        },
        sources: ["ayah:5:6"],
      },
      {
        id: "new-prayer",
        title: { en: "The five daily prayers", de: "Die fünf täglichen Gebete", ar: "الصلوات الخمس" },
        intro: {
          en: "Prayer at its set times is the first duty after faith. The Home page shows today's times for your city.",
          de: "Das Gebet zu seinen festen Zeiten ist die erste Pflicht nach dem Glauben. Die Startseite zeigt die heutigen Zeiten für Ihre Stadt.",
          ar: "الصلاة في أوقاتها أول الواجبات بعد الإيمان. وتعرض الصفحة الرئيسية مواقيت اليوم في مدينتك.",
        },
        sources: ["ayah:4:103", "ayah:2:238", "ayah:11:114"],
      },
      {
        id: "new-fasting",
        title: { en: "Fasting in Ramadan", de: "Das Fasten im Ramadan", ar: "صيام رمضان" },
        intro: {
          en: "In the month of Ramadan, Muslims fast from dawn to sunset. These verses set it out, with the allowances for the sick and for travellers.",
          de: "Im Monat Ramadan fasten Muslime von der Morgendämmerung bis zum Sonnenuntergang. Diese Verse legen es fest, mit den Erleichterungen für Kranke und Reisende.",
          ar: "في شهر رمضان يصوم المسلمون من الفجر إلى غروب الشمس. وهذه الآيات تبيّنه مع رخصة المريض والمسافر.",
        },
        sources: ["ayah:2:183", "ayah:2:184", "ayah:2:185"],
      },
      {
        id: "new-zakat",
        title: { en: "Giving: zakat and charity", de: "Geben: Zakat und Spenden", ar: "العطاء: الزكاة والصدقة" },
        intro: {
          en: "A share of one's wealth is owed to those in need. The Qur'an names who may receive it.",
          de: "Ein Teil des Vermögens steht den Bedürftigen zu. Der Koran nennt, wer ihn empfangen darf.",
          ar: "في المال حق للمحتاجين. ويسمّي القرآن من تُصرف لهم الزكاة.",
        },
        sources: ["ayah:2:110", "ayah:9:60"],
      },
      {
        id: "new-mercy",
        title: { en: "Mercy, ease and patience", de: "Barmherzigkeit, Erleichterung und Geduld", ar: "الرحمة واليسر والصبر" },
        intro: {
          en: "Learning takes time. These verses remind a new Muslim that God asks only what a person can bear.",
          de: "Lernen braucht Zeit. Diese Verse erinnern neue Muslime daran, dass Gott nur verlangt, was ein Mensch tragen kann.",
          ar: "التعلّم يحتاج إلى وقت. وهذه الآيات تذكّر المسلم الجديد بأن الله لا يكلّف نفساً إلا وسعها.",
        },
        sources: ["ayah:39:53", "ayah:2:286", "ayah:94:5", "ayah:94:6"],
      },
    ],
  },
  {
    id: "children",
    icon: "🧒",
    title: { en: "For children", de: "Für Kinder", ar: "للأطفال" },
    audience: {
      en: "Short lessons for a parent or teacher to read together with a child.",
      de: "Kurze Lektionen, die Eltern oder Lehrpersonen gemeinsam mit einem Kind lesen.",
      ar: "دروس قصيرة يقرؤها أحد الوالدين أو المعلّم مع الطفل.",
    },
    lessons: [
      {
        id: "kids-fatiha",
        title: { en: "Al-Fatiha, the opening", de: "Al-Fatiha, die Eröffnende", ar: "سورة الفاتحة" },
        intro: {
          en: "The first chapter of the Qur'an, said in every prayer. It is a good first surah to learn by heart.",
          de: "Die erste Sure des Korans, die in jedem Gebet gesprochen wird. Sie eignet sich gut als erste Sure zum Auswendiglernen.",
          ar: "أول سورة في القرآن، تُقرأ في كل صلاة. وهي خير ما يبدأ به الحفظ.",
        },
        sources: ["ayah:1:1", "ayah:1:2", "ayah:1:3", "ayah:1:4", "ayah:1:5", "ayah:1:6", "ayah:1:7"],
      },
      {
        id: "kids-creator",
        title: { en: "Allah gave us hearing, sight and hearts", de: "Allah gab uns Gehör, Augen und Herzen", ar: "الله وهبنا السمع والأبصار والأفئدة" },
        intro: {
          en: "We were born knowing nothing, and were given what we need to learn. Saying thank you is part of faith.",
          de: "Wir kamen zur Welt, ohne etwas zu wissen, und bekamen, was wir zum Lernen brauchen. Danken gehört zum Glauben.",
          ar: "وُلدنا لا نعلم شيئاً، ووُهبنا ما نتعلّم به. والشكر من الإيمان.",
        },
        sources: ["ayah:16:78", "ayah:14:7"],
      },
      {
        id: "kids-parents",
        title: { en: "Being kind to parents", de: "Gut zu den Eltern sein", ar: "بر الوالدين" },
        intro: {
          en: "Right after worshipping God alone, the Qur'an asks us to be good to our mother and father.",
          de: "Gleich nach der Anbetung des einen Gottes verlangt der Koran, gut zu Mutter und Vater zu sein.",
          ar: "بعد الأمر بعبادة الله وحده مباشرة، يأمر القرآن بالإحسان إلى الأم والأب.",
        },
        sources: ["ayah:17:23", "ayah:17:24", "ayah:31:14"],
      },
      {
        id: "kids-truth",
        title: { en: "Telling the truth and speaking kindly", de: "Die Wahrheit sagen und freundlich sprechen", ar: "الصدق والكلمة الطيبة" },
        intro: {
          en: "A believer tells the truth, does not make fun of others, and says something good or stays quiet.",
          de: "Wer glaubt, sagt die Wahrheit, macht sich nicht über andere lustig und sagt Gutes oder schweigt.",
          ar: "المؤمن يصدق، ولا يسخر من غيره، ويقول خيراً أو يصمت.",
        },
        sources: ["ayah:9:119", "ayah:49:11", "hadith:nawawi40:15"],
      },
      {
        id: "kids-deeds",
        title: { en: "Even a tiny good deed counts", de: "Auch eine winzige gute Tat zählt", ar: "حتى مثقال الذرة من الخير" },
        intro: {
          en: "Nothing good we do is too small to be seen, and nothing bad either.",
          de: "Nichts Gutes, das wir tun, ist zu klein, um gesehen zu werden, und nichts Schlechtes auch.",
          ar: "لا يضيع من الخير شيء مهما صغر، ولا من الشر.",
        },
        sources: ["ayah:99:7", "ayah:99:8"],
      },
      {
        id: "kids-short-surahs",
        title: { en: "Three short surahs to learn", de: "Drei kurze Suren zum Lernen", ar: "ثلاث سور قصيرة للحفظ" },
        intro: {
          en: "The last three chapters of the Qur'an are short and often recited. Listen to them in the memorization tool and learn them one verse at a time.",
          de: "Die letzten drei Suren des Korans sind kurz und werden oft rezitiert. Hören Sie sie im Lernwerkzeug und lernen Sie Vers für Vers.",
          ar: "السور الثلاث الأخيرة من القرآن قصيرة وتُتلى كثيراً. استمع إليها في أداة الحفظ واحفظها آية آية.",
        },
        sources: ["ayah:112:1", "ayah:113:1", "ayah:114:1"],
      },
    ],
  },
];
export const LESSON_IDS = new Set(LEARNING_PATHS.flatMap((p) => p.lessons.map((l) => l.id)));

// ---------- Qur'an memorization ----------
// A memorized verse comes back for review after longer and longer gaps
// (days), as long as it is still known; a verse that slipped starts again.
export const REVIEW_GAPS = [1, 3, 7, 14, 30, 60, 120] as const;
export type AyahProgress = { stage: number; due: string; since: string };
export type AyahAction = "memorize" | "knew" | "again" | "forget";
export const AYAH_ACTIONS = ["memorize", "knew", "again", "forget"] as const;
export type LearnProgress = {
  // Lessons marked as done.
  lessons: string[];
  // Memorized verses by id (ayah:2:255), each with when it is next due.
  ayahs: Record<string, AyahProgress>;
  // Today in Switzerland; a verse is due when its date is not after this.
  today: string;
};
const addDays = (date: string, days: number) => new Date(Date.parse(date + "T12:00:00Z") + days * 86_400_000).toISOString().slice(0, 10);
// What a verse's progress becomes after an action; null removes it.
export function schedule(current: AyahProgress | undefined, action: AyahAction, today: string): AyahProgress | null {
  if (action === "forget") return null;
  if (action === "memorize") return current ?? { stage: 0, due: addDays(today, REVIEW_GAPS[0]), since: today };
  const since = current?.since ?? today;
  if (action === "again" || !current) return { stage: 0, due: addDays(today, REVIEW_GAPS[0]), since };
  const stage = Math.min(current.stage + 1, REVIEW_GAPS.length - 1);
  return { stage, due: addDays(today, REVIEW_GAPS[stage]), since };
}
export const isDue = (p: AyahProgress, today: string) => p.due <= today;

// The recitation of one verse, from the Islamic Network audio CDN (the
// organisation behind AlAdhan.com and alquran.cloud). It numbers the verses
// of the whole Qur'an from 1 to 6236; `before` is how many verses the earlier
// surahs hold.
export const RECITER = "Mishary Rashid Alafasy";
export const ayahAudioUrl = (before: number, ayah: number) => `https://cdn.islamic.network/quran/audio/128/ar.alafasy/${before + ayah}.mp3`;
