import type { Locale } from '../i18n/config';

// The eight fixtures in Botola Pro 2026/27 Round 10. Keep the published Arabic
// slugs stable if a translation or the provider's team name changes later.
const roundTen = {
  1651753: ['kawkab-marrakech-moghreb-tetouan', 'الكوكب-المراكشي-ضد-المغرب-التطواني'],
  1651754: ['widad-temara-fus-rabat', 'وداد-تمارة-ضد-الفتح-الرباطي'],
  1651755: ['amal-tiznit-cr-khemis-zemamra', 'أمل-تيزنيت-ضد-نهضة-الزمامرة'],
  1651756: ['difaa-el-jadida-hassania-agadir', 'الدفاع-الحسني-الجديدي-ضد-حسنية-أكادير'],
  1651757: ['codm-meknes-raja-casablanca', 'النادي-المكناسي-ضد-الرجاء-الرياضي'],
  1651758: ['ittihad-tanger-renaissance-berkane', 'اتحاد-طنجة-ضد-نهضة-بركان'],
  1651759: ['wydad-ac-maghreb-fes', 'الوداد-الرياضي-ضد-المغرب-الفاسي'],
  1651760: ['uts-rabat-far-rabat', 'اتحاد-تواركة-ضد-الجيش-الملكي'],
} as const satisfies Record<number, readonly [string, string]>;

export function arabicBotolaFixtureSlug(id: number): string | undefined {
  const pair = (roundTen as Partial<Record<number, readonly [string, string]>>)[id];
  return pair && `${pair[1]}-${id}`;
}

export function switchBotolaFixtureLocale(pathname: string, locale: Locale): string | null {
  const id = Number(/^\/(ar|en|fr)\/match\/[^/]+-(\d+)$/.exec(pathname)?.[2]);
  const pair = (roundTen as Partial<Record<number, readonly [string, string]>>)[id];
  return pair
    ? `/${locale}/match/${encodeURIComponent(pair[locale === 'ar' ? 1 : 0])}-${id}`
    : null;
}
