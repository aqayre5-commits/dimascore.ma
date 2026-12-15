/**
 * Copy for the static footer pages (legal, privacy, terms, cookiePolicy, about, contact, faq).
 *
 * Legal identity (owner's decision, 19 Nov 2026): the data controller and publisher is DimaScore
 * (the operator), a site run by an individual sole operator, not a company; location Manchester,
 * United Kingdom. No company, company number or address is named. The About page (only) names the
 * founder and editor, Abdilahi Qayre, by name and role (owner's decision, 19 Nov 2026). Keep the prose here (not in the i18n message bundles) so it stays co-located and
 * easy to revise. Legal wording is not legal advice — have it reviewed before relying on it.
 *
 * About, privacy and cookie copy (Revamp R7, Nov 2026) states only what the code does:
 * - NEXT_LOCALE remembers explicit language selections for one year; the admin session cookie
 *   is /admin only. Local storage holds `atlas-theme` and `dimascore:follows` (useFollows);
 * - no analytics, pixels or ads (GTM/GA/Meta Pixel removed in #23);
 * - Cloudflare hosts the public site. Some flags use API-Football’s image server. YouTube’s
 *   privacy-enhanced player loads when a video opens. Deployments that enable the realtime
 *   browser connection use Soketi on Railway (NEXT_PUBLIC_PUSHER_HOST).
 * - data from API-Football, refreshed by the live poller and the scheduled ingestion jobs.
 * If any of those change, change this copy in the same PR.
 */
import type { Locale } from '@/lib/i18n/config';

/**
 * Public contact and privacy-request address. Confirmed by the owner on 19 Nov 2026:
 * "contact@dimascore.ma works" (dimascore.ma has Zoho MX; dimascore.com has no MX record).
 * Every static page reads it from here; don't hard-code addresses in the copy.
 */
export const CONTACT_EMAIL = 'contact@dimascore.ma';

/** Hosting providers named in the three localized privacy notices. */
export const HOSTING = { site: 'Cloudflare', realtime: 'Railway' } as const;

export interface PageSection {
  heading: string;
  body: string[];
}

export interface StaticPageContent {
  title: string;
  description: string;
  sections: PageSection[];
}

export interface FaqItem {
  q: string;
  a: string;
}

export interface FaqPageContent {
  title: string;
  description: string;
  items: FaqItem[];
}

export interface SitePagesContent {
  legal: StaticPageContent;
  privacy: StaticPageContent;
  terms: StaticPageContent;
  cookiePolicy: StaticPageContent;
  about: StaticPageContent;
  contact: StaticPageContent;
  faq: FaqPageContent;
}

export const SITE_PAGES_CONTENT: Record<Locale, SitePagesContent> = {
  en: {
    terms: {
      title: 'Terms of Use',
      description: 'The terms governing your use of DimaScore.',
      sections: [
        {
          heading: 'Acceptance',
          body: [
            'By accessing DimaScore you agree to these terms. If you do not agree, please do not use the site.',
          ],
        },
        {
          heading: 'The service',
          body: [
            'DimaScore provides football scores, fixtures, standings and statistics for information purposes only.',
            'DimaScore (the operator) is a site run by an individual sole operator; it is not run by a company. Location: Manchester, United Kingdom.',
          ],
        },
        {
          heading: 'Data accuracy',
          body: [
            'Data is supplied by third-party providers and offered "as is". Scores and times may be delayed or contain errors. DimaScore is not liable for decisions made in reliance on it.',
          ],
        },
        {
          heading: 'No betting',
          body: ['DimaScore does not offer betting or odds and is not a gambling service.'],
        },
        {
          heading: 'Intellectual property',
          body: [
            'The site, its design and original content are protected. Club and competition names and logos belong to their respective owners.',
          ],
        },
        {
          heading: 'Acceptable use',
          body: ['You may not scrape, disrupt, or attempt to compromise the service.'],
        },
        {
          heading: 'Liability',
          body: [
            'The service is provided without warranty of availability or accuracy, to the extent permitted by law.',
          ],
        },
        {
          heading: 'Changes',
          body: [
            'These terms may be updated. Continued use of the site constitutes acceptance of the current version.',
          ],
        },
        {
          heading: 'Governing law',
          body: ['These terms are governed by the laws of England and Wales.'],
        },
        { heading: 'Contact', body: [`Questions about these terms: ${CONTACT_EMAIL}`] },
      ],
    },
    cookiePolicy: {
      title: 'Cookie policy',
      description:
        'How DimaScore remembers language, theme and follow preferences, and how to reset them.',
      sections: [
        {
          heading: 'Cookies',
          body: [
            'When you select a language, DimaScore saves it in the NEXT_LOCALE cookie for one year. DimaScore sets no analytics, advertising or tracking cookies.',
          ],
        },
        {
          heading: 'Local storage',
          body: [
            "Your browser's local storage keeps two things: your theme (light or dark) and the teams and competitions you follow. Neither is sent to us.",
          ],
        },
        {
          heading: 'Third-party content',
          body: [
            "Some country flags load from API-Football's image server. Videos play through YouTube's privacy-enhanced mode only when you open one. The privacy policy explains what these services receive.",
          ],
        },
        {
          heading: 'Removing it',
          body: [
            "Clear this site's data in your browser settings to remove your saved language, theme and follows.",
          ],
        },
        {
          heading: 'Contact',
          body: [`Questions about this policy: ${CONTACT_EMAIL}`],
        },
      ],
    },
    about: {
      title: 'About DimaScore',
      description:
        'Who runs DimaScore, what it covers, where the football data comes from and how often it is updated.',
      sections: [
        {
          heading: 'Who we are',
          body: [
            'DimaScore is a football scores and statistics site in French, English and Arabic, built around Moroccan football.',
            'It is run by an individual sole operator, not a company, based in Manchester, United Kingdom.',
            'Abdilahi Qayre, founder and editor.',
          ],
        },
        {
          heading: 'What we cover',
          body: [
            'We cover Botola Pro, Botola Pro 2, the Coupe du Trône and Morocco’s national teams. Lions Abroad follows Moroccan footballers at clubs outside Morocco.',
            'Our international coverage includes AFCON, WAFCON, the CAF Champions League, the CAF Confederation Cup, the World Cup and leading European competitions.',
            'Match pages show scores, events, lineups and statistics where the data is available. Competition, team and player pages collect relevant fixtures, results and season data.',
          ],
        },
        {
          heading: 'Where the data comes from',
          body: [
            'Fixtures, scores, match events, line-ups, standings and squads come from API-Football, a commercial football data service.',
            'The live score feed runs during matches. Scheduled jobs refresh fixtures, standings and other records as the provider publishes updates. Data availability and timing vary by competition.',
            'Fixture lists are grouped by the calendar day in Morocco. Individual kickoff times can adjust to your device after the page loads.',
          ],
        },
        {
          heading: 'Corrections',
          body: [
            `Report data errors to ${CONTACT_EMAIL}. Include the affected page URL and the fixture or player details so the report can be checked against the underlying record.`,
          ],
        },
        {
          heading: 'What DimaScore is not',
          body: [
            'DimaScore does not offer betting or odds. It shows no advertising and uses no analytics or advertising trackers.',
          ],
        },
      ],
    },
    privacy: {
      title: 'Privacy policy',
      description:
        'What personal data DimaScore handles, why, who else receives it, and your rights.',
      sections: [
        {
          heading: 'Who is responsible',
          body: [
            'The data controller is DimaScore (the operator), a site run by an individual sole operator; it is not run by a company. Location: Manchester, United Kingdom.',
            `For any privacy question or request, email ${CONTACT_EMAIL}.`,
          ],
        },
        {
          heading: 'No account, no tracking',
          body: [
            'You can use DimaScore without an account. We use no analytics tools, advertising pixels or tracking cookies, and we do not sell personal data.',
          ],
        },
        {
          heading: 'What is processed when you visit',
          body: [
            `Like any website, each page request carries technical data such as your IP address, browser type and the page you asked for. Our hosting provider, ${HOSTING.site}, processes it to deliver the site and protect it from abuse.`,
            `When your browser connects to our live-score server on ${HOSTING.realtime}, that server receives the same kind of technical data.`,
            'Some country flags load directly from the image server of our data provider, API-Football (media.api-sports.io), which receives your IP address when it sends them.',
            "Videos play through YouTube's privacy-enhanced mode (youtube-nocookie.com) and load only when you open one.",
          ],
        },
        {
          heading: 'Stored on your device',
          body: [
            "When you choose a language, the site saves your preference in the NEXT_LOCALE cookie for one year. Your theme and the teams and competitions you follow stay in your browser's local storage. You can clear these preferences in your browser settings.",
          ],
        },
        {
          heading: 'If you email us',
          body: ['We use your email address and message only to reply to you.'],
        },
        {
          heading: 'Your rights',
          body: [
            `Under the UK GDPR and, where it applies, the EU GDPR, you can ask for access to, correction or deletion of your personal data, and object to or restrict its processing. Email us at ${CONTACT_EMAIL}.`,
            "You can also complain to the UK Information Commissioner's Office (ico.org.uk) or to the data protection authority where you live.",
          ],
        },
        {
          heading: 'Changes',
          body: ['If what we process changes, we will update this page and the date at the top.'],
        },
      ],
    },
    legal: {
      title: 'Legal notice',
      description: 'Publisher and intellectual-property information for DimaScore.',
      sections: [
        {
          heading: 'Publisher',
          body: [
            'DimaScore is published by an individual sole operator; it is not run by a company. Location: Manchester, United Kingdom.',
            `Contact: ${CONTACT_EMAIL}`,
          ],
        },
        {
          heading: 'Intellectual property',
          body: [
            'The DimaScore name, design and editorial content are protected. Football data, names and logos remain the property of their respective owners.',
            'Reproduction without prior authorisation is prohibited.',
          ],
        },
        {
          heading: 'Responsibility',
          body: [
            'DimaScore does not provide betting or odds services. Predictions are editorial opinion only.',
          ],
        },
      ],
    },
    contact: {
      title: 'Contact',
      description:
        'Contact DimaScore to report a data error or ask about coverage, press or partnerships.',
      sections: [
        {
          heading: 'Email us',
          body: [
            'Use the address below for corrections, general questions, press and partnership enquiries.',
          ],
        },
        {
          heading: 'Report an error',
          body: [
            'Include the page link, the relevant teams or player, and what needs correcting. For a match, include the date and competition. A public source for the correction helps us check the report.',
          ],
        },
      ],
    },
    faq: {
      title: 'Frequently asked questions',
      description: 'Common questions about DimaScore — coverage, data, languages and more.',
      items: [
        {
          q: 'Is DimaScore free to use?',
          a: 'Yes. DimaScore is free to browse — no account is required.',
        },
        {
          q: 'Does DimaScore show betting odds?',
          a: "No. We never display odds. Any predictions are editorial opinion — DimaScore's view of the match, never a wager.",
        },
        {
          q: 'Which competitions do you cover?',
          a: 'Moroccan football (Botola Pro and cups), the Atlas Lions, World Cup 2026, AFCON, WAFCON and a growing set of international competitions.',
        },
        {
          q: 'How often is live data updated?',
          a: 'The live feed updates scores during matches. Schedules, standings and other statistics refresh through separate jobs as provider data becomes available. Some competitions have limited detail or slower updates.',
        },
        {
          q: 'Which time zone do you use?',
          a: 'Fixture lists are grouped by date in Morocco. Kickoff times shown in your local time adjust to your device after the page loads.',
        },
        {
          q: 'Which players appear on Lions Abroad?',
          a: 'Lions Abroad follows Moroccan players assigned to clubs outside Morocco. The season table uses stored club appearances from active competition seasons, so its coverage depends on available match statistics.',
        },
        {
          q: 'How are player ratings calculated?',
          a: 'Match ratings come from the football data provider where available. The Lions Abroad table averages recorded ratings across rated appearances. A match without a rating is excluded from the average.',
        },
        {
          q: 'How do I report incorrect data?',
          a: 'Use the Contact page and send the affected URL, the fixture or player details, and the correction you expect. Include a public source if you have one.',
        },
        {
          q: 'Which languages are available?',
          a: 'DimaScore is available in Arabic, French and English. Use the language switcher in the header to change.',
        },
      ],
    },
  },

  fr: {
    terms: {
      title: "Conditions d'utilisation",
      description: 'Les conditions régissant votre utilisation de DimaScore.',
      sections: [
        {
          heading: 'Acceptation',
          body: [
            "En accédant à DimaScore, vous acceptez ces conditions. Si vous n'êtes pas d'accord, veuillez ne pas utiliser le site.",
          ],
        },
        {
          heading: 'Le service',
          body: [
            'DimaScore fournit des scores, calendriers, classements et statistiques de football à titre informatif uniquement.',
            'DimaScore (l’opérateur) est un site exploité par une personne physique, opérateur individuel ; il n’est pas exploité par une société. Localisation : Manchester, Royaume-Uni.',
          ],
        },
        {
          heading: 'Exactitude des données',
          body: [
            "Les données proviennent de fournisseurs tiers et sont fournies « en l'état ». Les scores et horaires peuvent être retardés ou comporter des erreurs. DimaScore décline toute responsabilité quant aux décisions prises sur cette base.",
          ],
        },
        {
          heading: 'Pas de paris',
          body: [
            "DimaScore ne propose ni paris ni cotes et n'est pas un service de jeux d'argent.",
          ],
        },
        {
          heading: 'Propriété intellectuelle',
          body: [
            'Le site, son design et son contenu original sont protégés. Les noms et logos des clubs et compétitions appartiennent à leurs propriétaires respectifs.',
          ],
        },
        {
          heading: 'Utilisation acceptable',
          body: [
            "Il est interdit d'extraire des données, de perturber ou de tenter de compromettre le service.",
          ],
        },
        {
          heading: 'Responsabilité',
          body: [
            "Le service est fourni sans garantie de disponibilité ni d'exactitude, dans les limites autorisées par la loi.",
          ],
        },
        {
          heading: 'Modifications',
          body: [
            "Ces conditions peuvent être mises à jour. La poursuite de l'utilisation vaut acceptation de la version en vigueur.",
          ],
        },
        {
          heading: 'Droit applicable',
          body: ["Ces conditions sont régies par le droit de l'Angleterre et du Pays de Galles."],
        },
        { heading: 'Contact', body: [`Questions sur ces conditions : ${CONTACT_EMAIL}`] },
      ],
    },
    cookiePolicy: {
      title: 'Politique relative aux cookies',
      description:
        'Comment DimaScore mémorise votre langue, votre thème et vos suivis, et comment effacer ces préférences.',
      sections: [
        {
          heading: 'Cookies',
          body: [
            'Lorsque vous choisissez une langue, DimaScore la mémorise pendant un an dans le cookie NEXT_LOCALE. DimaScore n’utilise ni cookie de mesure d’audience, ni cookie publicitaire, ni cookie de suivi.',
          ],
        },
        {
          heading: 'Stockage local',
          body: [
            'Le stockage local de votre navigateur conserve deux choses : votre thème (clair ou sombre) et les équipes et compétitions que vous suivez. Aucune ne nous est envoyée.',
          ],
        },
        {
          heading: 'Contenus tiers',
          body: [
            'Certains drapeaux sont chargés depuis le serveur d’images d’API-Football. Les vidéos sont lues via le mode de confidentialité renforcée de YouTube, uniquement lorsque vous en ouvrez une. La politique de confidentialité précise ce que ces services reçoivent.',
          ],
        },
        {
          heading: 'Les supprimer',
          body: [
            'Effacez les données du site dans votre navigateur pour supprimer vos préférences de langue, de thème et de suivi.',
          ],
        },
        {
          heading: 'Contact',
          body: [`Questions sur cette politique : ${CONTACT_EMAIL}`],
        },
      ],
    },
    about: {
      title: 'À propos de DimaScore',
      description:
        'Qui édite DimaScore, ce que le site couvre, d’où viennent les données et à quelle fréquence elles sont mises à jour.',
      sections: [
        {
          heading: 'Qui sommes-nous',
          body: [
            'DimaScore est un site de résultats et de statistiques de football en français, en anglais et en arabe, centré sur le football marocain.',
            'Il est exploité depuis Manchester, au Royaume-Uni, par une personne physique, opérateur individuel, et non par une société.',
            'Abdilahi Qayre, fondateur et éditeur.',
          ],
        },
        {
          heading: 'Ce que nous couvrons',
          body: [
            'Nous couvrons la Botola Pro, la Botola Pro 2, la Coupe du Trône et les sélections marocaines. La page Lions à l’étranger suit les footballeurs marocains qui évoluent dans des clubs hors du Maroc.',
            'Notre couverture internationale comprend la CAN, la CAN féminine, la Ligue des champions de la CAF, la Coupe de la Confédération, la Coupe du monde et les grandes compétitions européennes.',
            'Les fiches de match présentent les scores, les événements, les compositions et les statistiques disponibles. Les pages des compétitions, des équipes et des joueurs rassemblent les calendriers, résultats et données de la saison.',
          ],
        },
        {
          heading: 'D’où viennent les données',
          body: [
            'Le calendrier, les scores, les événements de match, les compositions, les classements et les effectifs proviennent d’API-Football, un service commercial de données football.',
            'Le flux en direct actualise les scores pendant les matchs. Des mises à jour programmées récupèrent les calendriers, les classements et les autres données à mesure que le fournisseur les publie. Le niveau de détail et les délais varient selon la compétition.',
            'Les calendriers suivent la date au Maroc. Après le chargement, l’heure du coup d’envoi peut s’adapter au fuseau horaire de votre appareil.',
          ],
        },
        {
          heading: 'Corrections',
          body: [
            `Pour signaler une erreur, écrivez à ${CONTACT_EMAIL}. Indiquez le lien de la page concernée et les détails du match ou du joueur afin que nous puissions retrouver la donnée.`,
          ],
        },
        {
          heading: 'Ce que DimaScore n’est pas',
          body: [
            'DimaScore ne propose ni paris ni cotes. Le site n’affiche aucune publicité et n’utilise ni outil de mesure d’audience ni traceur publicitaire.',
          ],
        },
      ],
    },
    privacy: {
      title: 'Politique de confidentialité',
      description:
        'Les données personnelles que traite DimaScore, pourquoi, qui d’autre les reçoit, et vos droits.',
      sections: [
        {
          heading: 'Responsable du traitement',
          body: [
            'Le responsable du traitement est DimaScore (l’opérateur), un site exploité par une personne physique, opérateur individuel ; il n’est pas exploité par une société. Localisation : Manchester, Royaume-Uni.',
            `Pour toute question ou demande relative à vos données, écrivez à ${CONTACT_EMAIL}.`,
          ],
        },
        {
          heading: 'Sans compte, sans pistage',
          body: [
            'Vous pouvez utiliser DimaScore sans créer de compte. Nous n’utilisons ni outil de mesure d’audience, ni pixel publicitaire, ni cookie de suivi, et nous ne vendons pas de données personnelles.',
          ],
        },
        {
          heading: 'Ce qui est traité lors de votre visite',
          body: [
            `Comme pour tout site web, chaque page demandée transmet des données techniques, comme votre adresse IP, le type de navigateur et la page consultée. Notre hébergeur, ${HOSTING.site}, les traite pour afficher le site et le protéger contre les abus.`,
            `Lorsque votre navigateur se connecte à notre serveur de scores en direct, hébergé chez ${HOSTING.realtime}, ce serveur reçoit le même type de données techniques.`,
            'Certains drapeaux sont chargés directement depuis le serveur d’images de notre fournisseur de données, API-Football (media.api-sports.io), qui reçoit votre adresse IP lorsqu’il les envoie.',
            'Les vidéos sont lues via le mode de confidentialité renforcée de YouTube (youtube-nocookie.com) et ne se chargent que lorsque vous en ouvrez une.',
          ],
        },
        {
          heading: 'Ce qui est stocké sur votre appareil',
          body: [
            'Lorsque vous choisissez une langue, le site conserve ce choix pendant un an dans le cookie NEXT_LOCALE. Votre thème et vos équipes et compétitions suivies restent dans le stockage local de votre navigateur. Vous pouvez effacer ces préférences dans les paramètres du navigateur.',
          ],
        },
        {
          heading: 'Si vous nous écrivez',
          body: [
            'Nous utilisons votre adresse e-mail et votre message uniquement pour vous répondre.',
          ],
        },
        {
          heading: 'Vos droits',
          body: [
            `En vertu du RGPD britannique et, lorsqu’il s’applique, du RGPD de l’UE, vous pouvez demander l’accès à vos données personnelles, leur rectification ou leur effacement, et vous opposer à leur traitement ou le limiter. Écrivez-nous à ${CONTACT_EMAIL}.`,
            'Vous pouvez aussi saisir l’autorité britannique de protection des données (ICO, ico.org.uk) ou l’autorité de protection des données de votre pays.',
          ],
        },
        {
          heading: 'Modifications',
          body: [
            'Si les données que nous traitons changent, nous mettrons à jour cette page et la date indiquée en haut.',
          ],
        },
      ],
    },
    legal: {
      title: 'Mentions légales',
      description: 'Informations sur l’éditeur et la propriété intellectuelle de DimaScore.',
      sections: [
        {
          heading: 'Éditeur',
          body: [
            'DimaScore est édité par une personne physique, opérateur individuel ; il n’est pas exploité par une société. Localisation : Manchester, Royaume-Uni.',
            `Contact : ${CONTACT_EMAIL}`,
          ],
        },
        {
          heading: 'Propriété intellectuelle',
          body: [
            'Le nom DimaScore, le design et les contenus éditoriaux sont protégés. Les données, noms et logos du football restent la propriété de leurs détenteurs respectifs.',
            'Toute reproduction sans autorisation préalable est interdite.',
          ],
        },
        {
          heading: 'Responsabilité',
          body: [
            'DimaScore ne propose aucun service de paris ou de cotes. Les pronostics relèvent d’une opinion éditoriale uniquement.',
          ],
        },
      ],
    },
    contact: {
      title: 'Contact',
      description:
        'Contactez DimaScore pour signaler une erreur ou pour une demande de couverture, de presse ou de partenariat.',
      sections: [
        {
          heading: 'Écrivez-nous',
          body: [
            'Utilisez l’adresse ci-dessous pour une correction, une question ou une demande de presse ou de partenariat.',
          ],
        },
        {
          heading: 'Signaler une erreur',
          body: [
            'Indiquez le lien de la page, les équipes ou le joueur concernés et la correction attendue. Pour un match, ajoutez la date et la compétition. Si vous avez une source publique, joignez-la pour nous aider à vérifier.',
          ],
        },
      ],
    },
    faq: {
      title: 'Foire aux questions',
      description:
        'Questions fréquentes sur DimaScore — couverture, données, langues et plus encore.',
      items: [
        {
          q: 'DimaScore est-il gratuit ?',
          a: 'Oui. La consultation de DimaScore est gratuite — aucun compte n’est nécessaire.',
        },
        {
          q: 'DimaScore affiche-t-il des cotes de paris ?',
          a: 'Non. Nous n’affichons jamais de cotes. Les pronostics sont une opinion éditoriale — l’avis de DimaScore sur le match, jamais un pari.',
        },
        {
          q: 'Quelles compétitions couvrez-vous ?',
          a: 'Le football marocain (Botola Pro et coupes), les Lions de l’Atlas, la Coupe du Monde 2026, la CAN, la CAN féminine et un ensemble croissant de compétitions internationales.',
        },
        {
          q: 'À quelle fréquence les données en direct sont-elles mises à jour ?',
          a: 'Le flux en direct actualise les scores pendant les matchs. Les calendriers, classements et statistiques suivent des mises à jour distinctes, selon les données disponibles auprès du fournisseur. Le niveau de détail et les délais varient selon la compétition.',
        },
        {
          q: 'Quel fuseau horaire utilisez-vous ?',
          a: 'Les calendriers suivent la date au Maroc. Les heures de coup d’envoi affichées en heure locale s’adaptent à votre appareil après le chargement.',
        },
        {
          q: 'Quels joueurs figurent sur la page Lions à l’étranger ?',
          a: 'La page suit les joueurs marocains qui évoluent dans des clubs hors du Maroc. Le tableau utilise les matchs recensés en club dans les compétitions en cours, selon les statistiques disponibles.',
        },
        {
          q: 'Comment sont calculées les notes des joueurs ?',
          a: 'Les notes de match proviennent du fournisseur de données, lorsqu’elles sont disponibles. Le tableau des Lions à l’étranger calcule la moyenne à partir des matchs notés.',
        },
        {
          q: 'Comment signaler une donnée incorrecte ?',
          a: 'Sur la page Contact, vous trouverez l’adresse où envoyer le lien de la page, les détails du match ou du joueur et la correction attendue. Ajoutez une source publique si vous en avez une.',
        },
        {
          q: 'Quelles langues sont disponibles ?',
          a: 'DimaScore est disponible en arabe, français et anglais. Utilisez le sélecteur de langue dans l’en-tête pour changer.',
        },
      ],
    },
  },

  ar: {
    terms: {
      title: 'شروط الاستخدام',
      description: 'الشروط التي تحكم استخدامك لديماسكور.',
      sections: [
        {
          heading: 'القبول',
          body: [
            'بدخولك إلى ديماسكور فإنك توافق على هذه الشروط. إذا لم توافق، يُرجى عدم استخدام الموقع.',
          ],
        },
        {
          heading: 'الخدمة',
          body: [
            'يقدّم ديماسكور نتائج كرة القدم والمباريات والترتيب والإحصاءات لأغراض إعلامية فقط.',
            'ديماسكور (المشغّل) موقع يديره فرد بصفته مشغّلًا مستقلًا، ولا تديره شركة. الموقع: مانشستر، المملكة المتحدة.',
          ],
        },
        {
          heading: 'دقة البيانات',
          body: [
            'تُقدَّم البيانات من مزوّدين خارجيين «كما هي». قد تتأخر النتائج والأوقات أو تحتوي على أخطاء. لا يتحمّل ديماسكور مسؤولية القرارات المتخذة بناءً عليها.',
          ],
        },
        {
          heading: 'لا مراهنات',
          body: ['لا يقدّم ديماسكور مراهنات أو احتمالات، وليس خدمة قمار.'],
        },
        {
          heading: 'الملكية الفكرية',
          body: [
            'الموقع وتصميمه ومحتواه الأصلي محمية. أسماء وشعارات الأندية والبطولات ملك لأصحابها.',
          ],
        },
        {
          heading: 'الاستخدام المقبول',
          body: ['يُمنع استخراج البيانات أو تعطيل الخدمة أو محاولة اختراقها.'],
        },
        {
          heading: 'المسؤولية',
          body: ['تُقدَّم الخدمة دون ضمان للتوفّر أو الدقة، في الحدود التي يسمح بها القانون.'],
        },
        {
          heading: 'التغييرات',
          body: ['قد تُحدَّث هذه الشروط. استمرارك في الاستخدام يعني قبول النسخة السارية.'],
        },
        {
          heading: 'القانون المطبّق',
          body: ['تخضع هذه الشروط لقوانين إنجلترا وويلز.'],
        },
        { heading: 'اتصل بنا', body: [`أسئلة حول هذه الشروط: ${CONTACT_EMAIL}`] },
      ],
    },
    cookiePolicy: {
      title: 'سياسة ملفات تعريف الارتباط',
      description: 'كيف يحفظ ديماسكور تفضيلات اللغة والمظهر والمتابعة، وكيف تمحوها من متصفحك.',
      sections: [
        {
          heading: 'ملفات تعريف الارتباط',
          body: [
            'عندما تختار لغة، يحفظ ديماسكور هذا الاختيار في ملف تعريف الارتباط NEXT_LOCALE لمدة عام. لا يستخدم ديماسكور ملفات تعريف ارتباط لتحليل الزيارات أو للإعلانات أو للتتبع.',
          ],
        },
        {
          heading: 'التخزين المحلي',
          body: [
            'يحتفظ التخزين المحلي في متصفحك بأمرين: المظهر (فاتح أو داكن) والفرق والمسابقات التي تتابعها. ولا يُرسَل أيٌّ منهما إلينا.',
          ],
        },
        {
          heading: 'محتوى الأطراف الثالثة',
          body: [
            'تُحمَّل بعض أعلام الدول من خادم الصور لدى API-Football. وتُشغَّل مقاطع الفيديو عبر وضع الخصوصية المحسّنة في يوتيوب فقط عندما تفتح أحدها. توضّح سياسة الخصوصية ما تتلقاه هذه الخدمات.',
          ],
        },
        {
          heading: 'حذفها',
          body: ['امسح بيانات الموقع من إعدادات متصفحك لحذف تفضيلات اللغة والمظهر والمتابعة.'],
        },
        {
          heading: 'اتصل بنا',
          body: [`أسئلة حول هذه السياسة: ${CONTACT_EMAIL}`],
        },
      ],
    },
    about: {
      title: 'حول ديماسكور',
      description:
        'من يدير ديماسكور، وما الذي يغطيه، ومن أين تأتي بيانات كرة القدم، وكم مرة تُحدَّث.',
      sections: [
        {
          heading: 'من نحن',
          body: [
            'ديماسكور موقع لنتائج كرة القدم وإحصاءاتها بالعربية والفرنسية والإنجليزية، يضع الكرة المغربية في صلب اهتمامه.',
            'يديره فرد بصفته مشغّلًا مستقلًا، وليس شركة، من مانشستر في المملكة المتحدة.',
            'Abdilahi Qayre، المؤسس والمحرّر.',
          ],
        },
        {
          heading: 'ما الذي نغطيه',
          body: [
            'نغطي البطولة الاحترافية بقسميها الأول والثاني وكأس العرش والمنتخبات المغربية. تتابع صفحة «أسود الأطلس بالخارج» اللاعبين المغاربة مع أنديتهم خارج المغرب.',
            'تشمل تغطيتنا الدولية كأس أمم إفريقيا وكأس أمم إفريقيا للسيدات ودوري أبطال إفريقيا وكأس الكونفدرالية وكأس العالم وأبرز المسابقات الأوروبية.',
            'تعرض صفحات المباريات النتائج والأحداث والتشكيلات والإحصاءات المتاحة. وتجمع صفحات المسابقات والفرق واللاعبين المواعيد والنتائج وبيانات الموسم.',
          ],
        },
        {
          heading: 'مصدر البيانات',
          body: [
            'تأتي المواعيد والنتائج وأحداث المباريات والتشكيلات والترتيب وقوائم اللاعبين من API-Football، وهي خدمة تجارية لبيانات كرة القدم.',
            'تصل النتائج من مزوّد البيانات أثناء المباريات. وتُحدَّث المواعيد والترتيب وبقية البيانات دوريًا بحسب ما ينشره المزوّد. يختلف مستوى التفاصيل وسرعة التحديث من مسابقة إلى أخرى.',
            'تُجمع المباريات حسب اليوم بتوقيت المغرب. وقد تتغير ساعة الانطلاق المعروضة إلى توقيت جهازك بعد تحميل الصفحة.',
          ],
        },
        {
          heading: 'تصحيح البيانات',
          body: [
            `للإبلاغ عن خطأ في البيانات، راسلنا على ${CONTACT_EMAIL}. أرسل رابط الصفحة وتفاصيل المباراة أو اللاعب حتى نتمكن من مراجعة البيانات المعنية.`,
          ],
        },
        {
          heading: 'ما لا يقدّمه ديماسكور',
          body: [
            'لا يقدّم ديماسكور رهانات ولا احتمالات مراهنة، ولا يعرض إعلانات، ولا يستخدم أدوات لتحليل الزيارات أو للتتبع الإعلاني.',
          ],
        },
      ],
    },
    privacy: {
      title: 'سياسة الخصوصية',
      description:
        'ما البيانات الشخصية التي يعالجها ديماسكور، ولماذا، ومن يتلقاها أيضًا، وما حقوقك.',
      sections: [
        {
          heading: 'الجهة المسؤولة',
          body: [
            'الجهة المسؤولة عن معالجة البيانات هي ديماسكور (المشغّل)، وهو موقع يديره فرد بصفته مشغّلًا مستقلًا، ولا تديره شركة. الموقع: مانشستر، المملكة المتحدة.',
            `لأي سؤال أو طلب يتعلق بالخصوصية، راسلنا على ${CONTACT_EMAIL}.`,
          ],
        },
        {
          heading: 'دون حساب ودون تتبّع',
          body: [
            'يمكنك استخدام ديماسكور دون إنشاء حساب. لا نستخدم أدوات لتحليل الزيارات ولا بكسلات إعلانية ولا ملفات تعريف ارتباط للتتبع، ولا نبيع البيانات الشخصية.',
          ],
        },
        {
          heading: 'ما يُعالَج عند زيارتك',
          body: [
            `كما في أي موقع، يحمل كل طلب لصفحة بيانات تقنية مثل عنوان IP الخاص بك ونوع المتصفح والصفحة المطلوبة. ويعالجها مزوّد الاستضافة لدينا، ${HOSTING.site}، لعرض الموقع وحمايته من إساءة الاستخدام.`,
            `عندما يتّصل متصفحك بخادم النتائج المباشرة المستضاف لدى ${HOSTING.realtime}، يتلقى الخادم النوع نفسه من البيانات التقنية.`,
            'تُحمَّل بعض أعلام الدول مباشرة من خادم الصور لدى مزوّد بياناتنا API-Football ‏(media.api-sports.io)، الذي يتلقى عنوان IP الخاص بك عند إرسالها.',
            'تُشغَّل مقاطع الفيديو عبر وضع الخصوصية المحسّنة في يوتيوب (youtube-nocookie.com)، ولا تُحمَّل إلا عندما تفتح أحدها.',
          ],
        },
        {
          heading: 'ما يُحفَظ على جهازك',
          body: [
            'عندما تختار لغة، يحفظ الموقع اختيارك في ملف تعريف الارتباط NEXT_LOCALE لمدة عام. ويحتفظ التخزين المحلي في متصفحك بالمظهر والفرق والمسابقات التي تتابعها. يمكنك مسح هذه التفضيلات من إعدادات متصفحك.',
          ],
        },
        {
          heading: 'إذا راسلتنا',
          body: ['نستخدم بريدك الإلكتروني ورسالتك للرد عليك فقط.'],
        },
        {
          heading: 'حقوقك',
          body: [
            `بموجب اللائحة العامة لحماية البيانات في المملكة المتحدة، واللائحة الأوروبية حيث تنطبق، يمكنك طلب الاطلاع على بياناتك الشخصية أو تصحيحها أو حذفها، والاعتراض على معالجتها أو تقييدها. راسلنا على ${CONTACT_EMAIL}.`,
            'يمكنك أيضًا تقديم شكوى إلى مكتب مفوض المعلومات في المملكة المتحدة (ico.org.uk) أو إلى هيئة حماية البيانات في بلدك.',
          ],
        },
        {
          heading: 'التعديلات',
          body: ['إذا تغيّر ما نعالجه من بيانات، سنحدّث هذه الصفحة والتاريخ المذكور في أعلاها.'],
        },
      ],
    },
    legal: {
      title: 'إشعار قانوني',
      description: 'معلومات النشر والملكية الفكرية الخاصة بديماسكور.',
      sections: [
        {
          heading: 'الناشر',
          body: [
            'ينشر ديماسكور فرد بصفته مشغّلًا مستقلًا، ولا تديره شركة. الموقع: مانشستر، المملكة المتحدة.',
            `للتواصل: ${CONTACT_EMAIL}`,
          ],
        },
        {
          heading: 'الملكية الفكرية',
          body: [
            'اسم ديماسكور وتصميمه ومحتواه التحريري محميّة. وتبقى بيانات الكرة وأسماؤها وشعاراتها ملكًا لأصحابها.',
            'يُمنع أيّ استنساخ دون إذن مسبق.',
          ],
        },
        {
          heading: 'المسؤولية',
          body: ['لا يقدّم ديماسكور أيّ خدمات للرهان أو الحصص. التوقّعات رأي تحريري فقط.'],
        },
      ],
    },
    contact: {
      title: 'اتصل بنا',
      description:
        'تواصل مع ديماسكور للإبلاغ عن خطأ أو لطرح سؤال حول التغطية أو الصحافة أو الشراكات.',
      sections: [
        {
          heading: 'راسلنا',
          body: [
            'راسلنا على العنوان أدناه للتصحيحات والأسئلة العامة والاستفسارات الصحفية أو طلبات الشراكة.',
          ],
        },
        {
          heading: 'الإبلاغ عن خطأ',
          body: [
            'أرسل رابط الصفحة وأسماء الفرق أو اللاعب والتصحيح المطلوب. إذا كان الخطأ يتعلق بمباراة، أضف التاريخ واسم المسابقة. وإذا كان لديك مصدر متاح للعموم، أرسله ليساعدنا في التحقق.',
          ],
        },
      ],
    },
    faq: {
      title: 'الأسئلة الشائعة',
      description: 'أسئلة شائعة حول ديماسكور — التغطية والبيانات واللغات وغيرها.',
      items: [
        {
          q: 'هل استخدام ديماسكور مجاني؟',
          a: 'نعم. تصفّح ديماسكور مجاني — ولا يلزم إنشاء حساب.',
        },
        {
          q: 'هل يعرض ديماسكور حصص الرهان؟',
          a: 'لا. لا نعرض الحصص إطلاقًا. التوقّعات رأي تحريري — وجهة نظر ديماسكور في المباراة، وليست رهانًا.',
        },
        {
          q: 'ما المنافسات التي تغطّونها؟',
          a: 'الكرة المغربية (البطولة الاحترافية والكؤوس)، وأسود الأطلس، وكأس العالم 2026، وكأس أمم إفريقيا، وكأس أمم إفريقيا للسيدات، ومجموعة متنامية من المنافسات الدولية.',
        },
        {
          q: 'كم مرّة تُحدَّث البيانات المباشرة؟',
          a: 'تتجدّد النتائج أثناء المباريات. أما المواعيد والترتيب والإحصاءات فتُحدَّث بصورة منفصلة عند توفر بيانات المزوّد. يختلف مستوى التفاصيل وسرعة التحديث بحسب المسابقة.',
        },
        {
          q: 'ما المنطقة الزمنية المستخدمة؟',
          a: 'تُجمع المباريات حسب اليوم بتوقيت المغرب. وتتكيّف مواعيد الانطلاق المعروضة بالتوقيت المحلي مع توقيت جهازك بعد تحميل الصفحة.',
        },
        {
          q: 'من يظهر في صفحة «أسود الأطلس بالخارج»؟',
          a: 'تتابع الصفحة اللاعبين المغاربة لدى أندية خارج المغرب. ويشمل جدول الموسم المشاركات المسجّلة مع الأندية في المسابقات الجارية وفق الإحصاءات المتاحة.',
        },
        {
          q: 'كيف تُحسب تقييمات اللاعبين؟',
          a: 'يقدّم مزوّد البيانات تقييم المباراة عندما يكون متاحًا. ويحسب جدول «أسود الأطلس بالخارج» المتوسط من المباريات التي يتوفر لها تقييم.',
        },
        {
          q: 'كيف أبلغ عن بيانات غير صحيحة؟',
          a: 'استخدم صفحة «اتصل بنا» لإرسال رابط الصفحة وتفاصيل المباراة أو اللاعب والتصحيح المطلوب. وأضف مصدرًا متاحًا للعموم إن أمكن.',
        },
        {
          q: 'ما اللغات المتاحة؟',
          a: 'يتوفّر ديماسكور بالعربية والفرنسية والإنجليزية. استخدم مبدّل اللغة في الأعلى للتغيير.',
        },
      ],
    },
  },
};
