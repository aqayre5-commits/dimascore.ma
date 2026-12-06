import type { Locale } from '../i18n/config';
import data from './botola-fixture-url-data.json';

export const BOTOLA_AR_MATCH_PREFIX = encodeURI('/ar/مباراة/');

// Retain the exact paths published by the matchweek 9–10 pilot.
const fixtures: Partial<Record<number, readonly [string, string, string]>> = {
  1651749: ['hassania-agadir', 'widad-temara', 'حسنية-أكادير-ضد-وداد-تمارة'],
  1651750: ['cr-khemis-zemamra', 'wydad-ac', 'نهضة-الزمامرة-ضد-الوداد-الرياضي'],
  1651751: ['moghreb-tetouan', 'uts-rabat', 'المغرب-التطواني-ضد-اتحاد-تواركة'],
  1651752: ['fus-rabat', 'ittihad-tanger', 'الفتح-الرباطي-ضد-اتحاد-طنجة'],
  1651753: ['kawkab-marrakech', 'moghreb-tetouan', 'الكوكب-المراكشي-ضد-المغرب-التطواني'],
  1651754: ['widad-temara', 'fus-rabat', 'وداد-تمارة-ضد-الفتح-الرباطي'],
  1651755: ['amal-tiznit', 'cr-khemis-zemamra', 'أمل-تيزنيت-ضد-نهضة-الزمامرة'],
  1651756: ['difaa-el-jadida', 'hassania-agadir', 'الدفاع-الحسني-الجديدي-ضد-حسنية-أكادير'],
  1651757: ['codm-meknes', 'raja-casablanca', 'النادي-المكناسي-ضد-الرجاء-الرياضي'],
  1651758: ['ittihad-tanger', 'renaissance-berkane', 'اتحاد-طنجة-ضد-نهضة-بركان'],
  1651759: ['wydad-ac', 'maghreb-fes', 'الوداد-الرياضي-ضد-المغرب-الفاسي'],
  1651760: ['uts-rabat', 'far-rabat', 'اتحاد-تواركة-ضد-الجيش-الملكي'],
};

// The migration snapshot covers existing Botola Pro fixtures by ID. Team names are
// stored once, keeping the data small for match links rendered in the browser.
const fixtureTeams = data.fixtures as Partial<Record<number, readonly number[]>>;
const teamSlugs = data.teams as Partial<Record<number, readonly string[]>>;

function snapshotSlugs(id: number): [string, string, string] | undefined {
  const pair = fixtureTeams[id];
  if (!pair) return;
  const [homeId, awayId] = pair;
  const home = teamSlugs[homeId];
  const away = teamSlugs[awayId];
  if (!home || !away) return;
  return [home[0], away[0], `${home[1]}-ضد-${away[1]}`];
}

export function botolaFixturePath(id: number, locale: Locale): string | undefined {
  const fixture = fixtures[id] ?? snapshotSlugs(id);
  if (!fixture) return;
  const [home, away, arabic] = fixture;
  if (locale === 'ar') return `${BOTOLA_AR_MATCH_PREFIX}${encodeURIComponent(arabic)}-${id}`;
  const versus = locale === 'fr' ? 'contre' : 'v';
  return `/${locale}/match/${home}-${versus}-${away}-${id}`;
}

export function switchBotolaFixtureLocale(pathname: string, locale: Locale): string | null {
  const path = new URL(pathname, 'https://dimascore.invalid').pathname;
  const legacyPath = path.startsWith(BOTOLA_AR_MATCH_PREFIX)
    ? '/ar/match/' + path.slice(BOTOLA_AR_MATCH_PREFIX.length)
    : path;
  const match = /^\/(ar|en|fr)\/match\/(?:[^/]+-)?(\d+)\/?$/.exec(legacyPath);
  return match ? (botolaFixturePath(Number(match[2]), locale) ?? null) : null;
}
