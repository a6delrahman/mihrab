// Sample profiles for the Nikah area of the proof of concept. All invented,
// all labelled "Sample", with no name, photo or contact: each is shown as
// "Sister" or "Brother" and a canton. They never reply to a request.
import type { Lang } from "../../../../packages/shared/src/mihrab.js";
import type { NikahCard } from "../../../../packages/shared/src/nikah.js";

type Text = Record<Lang, string>;
export type SampleNikah = Omit<NikahCard, "id" | "label" | "age" | "about" | "looking_for" | "sample" | "shared_languages" | "requested"> & {
  slug: string;
  birthYear: number;
  about: Text;
  looking_for: Text;
};

export const SAMPLE_NIKAH: SampleNikah[] = [
  {
    slug: "w1",
    gender: "woman",
    birthYear: 1998,
    canton: "ZH",
    marital: "never_married",
    has_children: false,
    languages: ["de", "ar", "en"],
    wali_relation: "father",
    about: {
      en: "Works as a nurse, prays regularly and is learning tajweed. Close to her family and enjoys hiking.",
      de: "Arbeitet als Pflegefachfrau, betet regelmässig und lernt Tadschwid. Steht ihrer Familie nahe und wandert gern.",
      ar: "تعمل ممرضة، وتحافظ على الصلاة وتتعلم التجويد. قريبة من أسرتها وتحب المشي في الطبيعة.",
    },
    looking_for: {
      en: "A practising, kind man who wants to build a calm home and respects her work.",
      de: "Einen praktizierenden, freundlichen Mann, der ein ruhiges Zuhause aufbauen möchte und ihre Arbeit respektiert.",
      ar: "رجلاً ملتزماً لطيفاً يريد بناء بيت هادئ ويحترم عملها.",
    },
  },
  {
    slug: "w2",
    gender: "woman",
    birthYear: 1994,
    canton: "BE",
    marital: "divorced",
    has_children: true,
    languages: ["de", "bs"],
    wali_relation: "brother",
    about: {
      en: "A teacher and mother of one child. Calm, organised and fond of reading.",
      de: "Lehrerin und Mutter eines Kindes. Ruhig, organisiert und liest gern.",
      ar: "معلمة وأم لطفل واحد. هادئة ومنظمة وتحب القراءة.",
    },
    looking_for: {
      en: "A patient man who would welcome her child as his own.",
      de: "Einen geduldigen Mann, der ihr Kind wie sein eigenes aufnehmen würde.",
      ar: "رجلاً صبوراً يتقبّل طفلها كأنه ابنه.",
    },
  },
  {
    slug: "w3",
    gender: "woman",
    birthYear: 2000,
    canton: "VD",
    marital: "never_married",
    has_children: false,
    languages: ["fr", "ar"],
    wali_relation: "father",
    about: {
      en: "Studies pharmacy in Lausanne. Volunteers with a youth group and loves cooking.",
      de: "Studiert Pharmazie in Lausanne. Engagiert sich in einer Jugendgruppe und kocht gern.",
      ar: "تدرس الصيدلة في لوزان. تتطوع مع مجموعة شبابية وتحب الطبخ.",
    },
    looking_for: {
      en: "Someone who will support her finishing her studies, and who speaks French.",
      de: "Jemanden, der sie beim Abschluss des Studiums unterstützt und Französisch spricht.",
      ar: "شخصاً يدعمها في إتمام دراستها ويتحدث الفرنسية.",
    },
  },
  {
    slug: "w4",
    gender: "woman",
    birthYear: 1990,
    canton: "BS",
    marital: "widowed",
    has_children: false,
    languages: ["de", "tr", "en"],
    wali_relation: "uncle",
    about: {
      en: "Works in an office, enjoys gardening and is active at her local mosque.",
      de: "Arbeitet im Büro, gärtnert gern und ist in ihrer Moschee aktiv.",
      ar: "تعمل في مكتب، وتحب البستنة، وهي نشيطة في مسجدها.",
    },
    looking_for: {
      en: "A mature, sincere man who is ready to marry soon.",
      de: "Einen reifen, aufrichtigen Mann, der bald heiraten möchte.",
      ar: "رجلاً ناضجاً صادقاً مستعداً للزواج قريباً.",
    },
  },
  {
    slug: "w5",
    gender: "woman",
    birthYear: 1996,
    canton: "SG",
    marital: "never_married",
    has_children: false,
    languages: ["sq", "de"],
    wali_relation: "father",
    about: {
      en: "A graphic designer who loves calligraphy and family gatherings.",
      de: "Grafikerin, die Kalligrafie und Familientreffen liebt.",
      ar: "مصممة جرافيك تحب الخط العربي واللقاءات العائلية.",
    },
    looking_for: {
      en: "A man of good character, ideally living in eastern Switzerland.",
      de: "Einen Mann mit gutem Charakter, idealerweise in der Ostschweiz.",
      ar: "رجلاً حسن الخلق، ويُفضَّل أن يعيش في شرق سويسرا.",
    },
  },
  {
    slug: "m1",
    gender: "man",
    birthYear: 1995,
    canton: "ZH",
    marital: "never_married",
    has_children: false,
    languages: ["de", "ar"],
    wali_relation: "father",
    about: {
      en: "A software engineer who attends Friday prayer and teaches children Qur'an at weekends.",
      de: "Softwareingenieur, der zum Freitagsgebet geht und am Wochenende Kindern Koran beibringt.",
      ar: "مهندس برمجيات يحافظ على صلاة الجمعة ويعلّم الأطفال القرآن في عطلة الأسبوع.",
    },
    looking_for: {
      en: "A practising woman who values family and learning.",
      de: "Eine praktizierende Frau, der Familie und Lernen wichtig sind.",
      ar: "امرأة ملتزمة تقدّر الأسرة وطلب العلم.",
    },
  },
  {
    slug: "m2",
    gender: "man",
    birthYear: 1991,
    canton: "AG",
    marital: "divorced",
    has_children: true,
    languages: ["de", "sq"],
    wali_relation: "brother",
    about: {
      en: "Runs a small business and is a devoted father of two. Enjoys football and cooking for friends.",
      de: "Führt ein kleines Geschäft und ist ein liebevoller Vater von zwei Kindern. Mag Fussball und kocht gern für Freunde.",
      ar: "يدير عملاً صغيراً وأب محب لطفلين. يحب كرة القدم والطبخ للأصدقاء.",
    },
    looking_for: {
      en: "A warm-hearted woman who would be at ease with his children.",
      de: "Eine herzliche Frau, die sich mit seinen Kindern wohlfühlt.",
      ar: "امرأة طيبة القلب ترتاح مع أطفاله.",
    },
  },
  {
    slug: "m3",
    gender: "man",
    birthYear: 1999,
    canton: "GE",
    marital: "never_married",
    has_children: false,
    languages: ["fr", "en", "ar"],
    wali_relation: null,
    about: {
      en: "A young doctor in training, calm and humorous, who reads a lot about history.",
      de: "Junger Arzt in Ausbildung, ruhig und humorvoll, liest viel über Geschichte.",
      ar: "طبيب شاب تحت التدريب، هادئ وصاحب دعابة، يقرأ كثيراً في التاريخ.",
    },
    looking_for: {
      en: "A kind, educated woman ready to start a family in the next years.",
      de: "Eine freundliche, gebildete Frau, die in den nächsten Jahren eine Familie gründen möchte.",
      ar: "امرأة لطيفة متعلمة مستعدة لتكوين أسرة في السنوات القادمة.",
    },
  },
  {
    slug: "m4",
    gender: "man",
    birthYear: 1988,
    canton: "BE",
    marital: "widowed",
    has_children: false,
    languages: ["de", "tr"],
    wali_relation: "uncle",
    about: {
      en: "Works in logistics, volunteers at the mosque and likes quiet evenings at home.",
      de: "Arbeitet in der Logistik, hilft in der Moschee mit und mag ruhige Abende zu Hause.",
      ar: "يعمل في الخدمات اللوجستية، ويتطوع في المسجد، ويحب الأمسيات الهادئة في البيت.",
    },
    looking_for: {
      en: "A sincere woman who wants a stable, faithful marriage.",
      de: "Eine aufrichtige Frau, die eine stabile, treue Ehe möchte.",
      ar: "امرأة صادقة تريد زواجاً مستقراً وفياً.",
    },
  },
  {
    slug: "m5",
    gender: "man",
    birthYear: 1997,
    canton: "LU",
    marital: "never_married",
    has_children: false,
    languages: ["de", "bs", "en"],
    wali_relation: "father",
    about: {
      en: "An electrician who memorised part of the Qur'an and enjoys cycling.",
      de: "Elektriker, der einen Teil des Korans auswendig kann und gern Velo fährt.",
      ar: "كهربائي يحفظ جزءاً من القرآن ويحب ركوب الدراجة.",
    },
    looking_for: {
      en: "A practising woman with a good heart, anywhere in central Switzerland.",
      de: "Eine praktizierende Frau mit gutem Herzen, irgendwo in der Zentralschweiz.",
      ar: "امرأة ملتزمة طيبة القلب، في أي مكان من وسط سويسرا.",
    },
  },
];
