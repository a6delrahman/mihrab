// Sample events for the proof of concept's Gather area. Every one is
// invented and is labelled "Sample" on screen: no real organisation, venue or
// address is named, only a city. Their dates are counted from today, so there
// are always some ahead and some behind.
import type { Lang } from "../../../../packages/shared/src/mihrab.js";
import type { EventCategory } from "../../../../packages/shared/src/platform.js";

type Text = Record<Lang, string>;
export type SampleEvent = {
  slug: string;
  // Days from today; negative is in the past.
  inDays: number;
  start: string;
  end: string;
  category: EventCategory;
  city: string;
  canton: string;
  latitude: number;
  longitude: number;
  // "" when free.
  price: string;
  title: Text;
  description: Text;
};

export const SAMPLE_ORGANIZER: Text = { en: "Sample organiser", de: "Beispiel-Veranstalter", ar: "جهة منظِّمة نموذجية" };

export const SAMPLE_EVENTS: SampleEvent[] = [
  {
    slug: "uetliberg-hike",
    inDays: -20,
    start: "10:00",
    end: "15:00",
    category: "trips",
    city: "Zürich",
    canton: "ZH",
    latitude: 47.3769,
    longitude: 8.5417,
    price: "",
    title: { en: "Autumn hike on the Uetliberg", de: "Herbstwanderung auf den Uetliberg", ar: "نزهة خريفية على جبل أوتليبرغ" },
    description: {
      en: "An easy walk for all ages with a shared picnic and Dhuhr prayer on the way.",
      de: "Eine leichte Wanderung für jedes Alter mit gemeinsamem Picknick und Dhuhr-Gebet unterwegs.",
      ar: "مسير سهل لكل الأعمار مع نزهة طعام مشتركة وصلاة الظهر في الطريق.",
    },
  },
  {
    slug: "open-mosque-day",
    inDays: -6,
    start: "14:00",
    end: "17:00",
    category: "social",
    city: "Bern",
    canton: "BE",
    latitude: 46.948,
    longitude: 7.4474,
    price: "",
    title: { en: "Open mosque day: guided tour and tea", de: "Tag der offenen Moschee: Führung und Tee", ar: "يوم المسجد المفتوح: جولة تعريفية وشاي" },
    description: {
      en: "Neighbours of every faith are welcome to look around, ask questions and stay for tea.",
      de: "Nachbarinnen und Nachbarn jeden Glaubens sind willkommen, sich umzusehen, Fragen zu stellen und zum Tee zu bleiben.",
      ar: "نرحب بالجيران من كل الأديان للتجول وطرح الأسئلة والبقاء لشرب الشاي.",
    },
  },
  {
    slug: "sisters-swimming",
    inDays: 2,
    start: "19:00",
    end: "21:00",
    category: "fitness",
    city: "Winterthur",
    canton: "ZH",
    latitude: 47.4988,
    longitude: 8.7237,
    price: "CHF 8",
    title: { en: "Sisters' swimming evening", de: "Schwimmabend für Schwestern", ar: "أمسية سباحة للأخوات" },
    description: {
      en: "A pool reserved for women, with female lifeguards. Beginners are welcome.",
      de: "Ein für Frauen reserviertes Bad mit Bademeisterinnen. Anfängerinnen sind willkommen.",
      ar: "مسبح مخصص للنساء مع منقذات. المبتدئات مرحَّب بهن.",
    },
  },
  {
    slug: "friday-talk-patience",
    inDays: 4,
    start: "19:30",
    end: "21:00",
    category: "faith",
    city: "Zürich",
    canton: "ZH",
    latitude: 47.3769,
    longitude: 8.5417,
    price: "",
    title: { en: "Evening talk: patience in hard times", de: "Abendvortrag: Geduld in schweren Zeiten", ar: "محاضرة مسائية: الصبر في الشدائد" },
    description: {
      en: "A talk in German with time for questions, followed by Isha prayer together.",
      de: "Ein Vortrag auf Deutsch mit Zeit für Fragen, danach gemeinsames Ischa-Gebet.",
      ar: "محاضرة بالألمانية مع وقت للأسئلة، تليها صلاة العشاء جماعة.",
    },
  },
  {
    slug: "healthy-cooking",
    inDays: 8,
    start: "18:00",
    end: "20:30",
    category: "health",
    city: "Basel",
    canton: "BS",
    latitude: 47.5596,
    longitude: 7.5886,
    price: "CHF 25",
    title: { en: "Healthy cooking workshop: a week of halal meals", de: "Kochworkshop: gesunde Halal-Mahlzeiten für die Woche", ar: "ورشة طبخ صحي: وجبات حلال لأسبوع" },
    description: {
      en: "Cook four balanced dishes with a nutritionist and take the recipes home.",
      de: "Kochen Sie mit einer Ernährungsberaterin vier ausgewogene Gerichte und nehmen Sie die Rezepte mit.",
      ar: "اطبخ أربعة أطباق متوازنة مع أخصائية تغذية وخذ الوصفات معك.",
    },
  },
  {
    slug: "youth-football",
    inDays: 12,
    start: "13:00",
    end: "18:00",
    category: "fitness",
    city: "Lausanne",
    canton: "VD",
    latitude: 46.5197,
    longitude: 6.6323,
    price: "CHF 5",
    title: { en: "Youth football tournament", de: "Fussballturnier für Jugendliche", ar: "دورة كرة قدم للشباب" },
    description: {
      en: "Five-a-side teams aged 12 to 17. Come with a team or join one on the day.",
      de: "Fünferteams von 12 bis 17 Jahren. Kommen Sie als Team oder schliessen Sie sich vor Ort einem an.",
      ar: "فرق خماسية للأعمار من 12 إلى 17. احضر مع فريقك أو انضم إلى فريق في اليوم نفسه.",
    },
  },
  {
    slug: "calligraphy-beginners",
    inDays: 17,
    start: "14:00",
    end: "16:30",
    category: "learning",
    city: "Luzern",
    canton: "LU",
    latitude: 47.0502,
    longitude: 8.3093,
    price: "CHF 30",
    title: { en: "Arabic calligraphy for beginners", de: "Arabische Kalligrafie für Anfänger", ar: "الخط العربي للمبتدئين" },
    description: {
      en: "Learn the first letters with reed pen and ink. Materials are provided; no Arabic is needed.",
      de: "Lernen Sie die ersten Buchstaben mit Rohrfeder und Tinte. Material wird gestellt; Arabischkenntnisse sind nicht nötig.",
      ar: "تعلّم الحروف الأولى بقلم القصب والحبر. الأدوات متوفرة ولا تُشترط معرفة العربية.",
    },
  },
  {
    slug: "rhine-falls-trip",
    inDays: 24,
    start: "09:00",
    end: "17:00",
    category: "trips",
    city: "Schaffhausen",
    canton: "SH",
    latitude: 47.6959,
    longitude: 8.6341,
    price: "CHF 45",
    title: { en: "Family day trip to the Rhine Falls", de: "Familienausflug zum Rheinfall", ar: "رحلة عائلية ليوم واحد إلى شلالات الراين" },
    description: {
      en: "Coach, boat ride and a halal lunch are included. Children under six travel free.",
      de: "Car, Schifffahrt und ein Halal-Mittagessen sind inbegriffen. Kinder unter sechs Jahren reisen gratis.",
      ar: "تشمل الحافلة وجولة القارب وغداء حلالاً. الأطفال دون السادسة مجاناً.",
    },
  },
  {
    slug: "blood-donation",
    inDays: 33,
    start: "10:00",
    end: "16:00",
    category: "health",
    city: "St. Gallen",
    canton: "SG",
    latitude: 47.4245,
    longitude: 9.3767,
    price: "",
    title: { en: "Community blood donation day", de: "Blutspendetag der Gemeinschaft", ar: "يوم التبرع بالدم" },
    description: {
      en: "Give blood with your neighbours. Medical staff are on site and refreshments follow.",
      de: "Spenden Sie gemeinsam mit Ihren Nachbarn Blut. Fachpersonal ist vor Ort, danach gibt es eine Stärkung.",
      ar: "تبرّع بالدم مع جيرانك. يحضر طاقم طبي وتُقدَّم مرطبات بعد التبرع.",
    },
  },
  {
    slug: "new-muslims-meetup",
    inDays: 40,
    start: "18:30",
    end: "21:00",
    category: "social",
    city: "Genève",
    canton: "GE",
    latitude: 46.2044,
    longitude: 6.1432,
    price: "",
    title: { en: "New Muslims' meet-up and dinner", de: "Treffen und Abendessen für neue Muslime", ar: "لقاء وعشاء للمسلمين الجدد" },
    description: {
      en: "An informal evening for people new to Islam, and for the curious, to meet and ask anything.",
      de: "Ein ungezwungener Abend für Menschen, die neu im Islam sind, und für Neugierige: kennenlernen und alles fragen.",
      ar: "أمسية غير رسمية لحديثي العهد بالإسلام وللراغبين في التعرّف، للتعارف وطرح أي سؤال.",
    },
  },
];
