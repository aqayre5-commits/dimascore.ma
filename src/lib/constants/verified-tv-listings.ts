import type { Locale } from '@/lib/i18n/config';

type LocalizedText = Record<Locale, string>;

export interface TvListing {
  name: LocalizedText;
  market: LocalizedText;
  source: string;
}

const morocco = { ar: 'المغرب', fr: 'Maroc', en: 'Morocco' };
const mena = {
  ar: 'الشرق الأوسط وشمال أفريقيا',
  fr: 'Moyen-Orient et Afrique du Nord',
  en: 'Middle East and North Africa',
};

const arryadiaName = {
  ar: 'الرياضية (البث الأرضي)',
  fr: 'Arryadia TNT',
  en: 'Arryadia (terrestrial)',
};

const fixtureListings = new Map<number, { date: string; listings: TvListing[] }>([
  [
    1545826,
    {
      date: '2026-09-25',
      listings: [
        {
          name: arryadiaName,
          market: morocco,
          source: 'https://www.snrt.ma/fr/node/4070',
        },
        {
          name: { ar: 'بي إن سبورتس 3', fr: 'beIN SPORTS 3', en: 'beIN SPORTS 3' },
          market: mena,
          source:
            'https://www.beinsports.com/ar-mena/كرة-القدم/تصفيات-كأس-أمم-أفريقيا-0000/الأخبار-الفيديو/المنتخب-المغربي-يفتتح-مشواره-في-التصفيات-بمواجهة-الغابون-2026-09-25',
        },
      ],
    },
  ],
  [
    1489405,
    {
      date: '2026-06-24',
      listings: [
        {
          name: {
            ar: 'الأولى والرياضية (البث الأرضي)',
            fr: 'Al Aoula et Arryadia TNT',
            en: 'Al Aoula and Arryadia (terrestrial)',
          },
          market: morocco,
          source:
            'https://snrtnews.com/fr/article/maroc-haiti-les-lions-de-latlas-visent-la-premiere-place-du-groupe-c-154266',
        },
      ],
    },
  ],
]);

const leagueListings: TvListing[] = [
  {
    name: { ar: 'بي إن سبورتس', fr: 'beIN SPORTS', en: 'beIN SPORTS' },
    market: mena,
    source:
      'https://www.beinsports.com/ar-mena/كرة-القدم/الأخبار-الفيديو/كرة-القدم-الأوروبية-تعود-إلى-bein-sports-في-موسم-2026-2027-2026-08-11',
  },
];

// API-Football IDs for the Premier League, La Liga and Ligue 1.
const leaguesWithConfirmedCoverage = new Set([39, 140, 61]);

export function verifiedFixtureTv(
  fixtureId: number,
  kickoffAt: Date,
  statusCode: string,
): readonly TvListing[] {
  const fixture = fixtureListings.get(fixtureId);
  if (!fixture || ['TBD', 'PST', 'CANC', 'ABD', 'AWD', 'WO'].includes(statusCode)) return [];
  return kickoffAt.toISOString().startsWith(fixture.date) ? fixture.listings : [];
}

export function verifiedLeagueTv(leagueId: number, seasonYear: number): readonly TvListing[] {
  return seasonYear === 2026 && leaguesWithConfirmedCoverage.has(leagueId) ? leagueListings : [];
}
