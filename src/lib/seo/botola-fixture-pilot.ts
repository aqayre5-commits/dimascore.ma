import type { Locale } from '../i18n/config';

export const BOTOLA_AR_MATCH_PREFIX = encodeURI('/ar/مباراة/');

// Botola Pro 2026/27 matchweeks 9–10. Preserve the published slugs if names change.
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

export function botolaFixturePath(id: number, locale: Locale): string | undefined {
  const fixture = fixtures[id];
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
