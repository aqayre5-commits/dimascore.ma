import { localizedTeamName } from '@/lib/constants/team-names-i18n';

type TeamLike = {
  id?: number | null;
  name: Record<string, string>;
  shortName: Record<string, string>;
  code: string | null;
  countryCode?: string | null;
  isNational?: boolean | null;
};

/**
 * Shared team display-name resolver.
 *
 * Fallback chain: name[locale] → curated fr/ar name (team-names-i18n: national teams via the
 * country name, Moroccan clubs by ID) → name.en → shortName[locale] → shortName.en → code → 'TBD'
 *
 * Arabic: use a stored Arabic name, a verified fallback or a stored Arabic short name
 * before the English name.
 *
 * This matches the pattern already used by tournament components (GroupTable,
 * FeaturedMatchCard, etc.) and prefers full names over short codes.
 */
export function getTeamDisplayName(team: TeamLike | null, locale: string): string {
  if (!team) return 'TBD';
  if (locale === 'ar') {
    // A stored name.ar is only trusted when it is actually Arabic: the DB holds Latin copies of
    // the English name for some teams (e.g. {ar: "Morocco"}), which used to beat the curated name.
    return (
      arabicOnly(team.name['ar']) ??
      localizedTeamName(team, 'ar') ??
      arabicOnly(team.shortName['ar']) ??
      team.name['en'] ??
      team.shortName['en'] ??
      team.code ??
      'TBD'
    );
  }
  return (
    team.name[locale] ??
    localizedTeamName(team, locale) ??
    team.name['en'] ??
    team.shortName[locale] ??
    team.shortName['en'] ??
    team.code ??
    'TBD'
  );
}

/**
 * Compact locale-aware team label for space-constrained contexts (ticker, score strips).
 *
 * National teams prefer their (FIFA) tri-code — the scoreboard convention (BRA, ARG,
 * RSA). Clubs prefer their real (short) name; a cryptic federation code (RAJ, ORA) is
 * only a last resort. For AR, Arabic shortName/name comes first either way, since Latin
 * codes embedded in RTL text cause bidi artifacts.
 *
 * National AR:    shortName.ar → name.ar trunc → code → shortName.en → name.en trunc → 'TBD'
 * National EN/FR: code → shortName[locale] → shortName.en → name[locale] trunc → name.en trunc → 'TBD'
 * Club AR:        shortName.ar → name.ar trunc → shortName.en → name.en trunc → code → 'TBD'
 * Club EN/FR:     shortName[locale] → shortName.en → name[locale] trunc → name.en trunc → code → 'TBD'
 */
export function getCompactTeamLabel(team: TeamLike | null, locale: string, maxLen = 6): string {
  if (!team) return '—';

  const isNational = team.isNational ?? false;

  if (locale === 'ar') {
    const curated = arabicCompactName(team);
    const shortAr = arabicOnly(team.shortName['ar']);
    const nameAr = arabicOnly(team.name['ar']);
    return isNational
      ? (shortAr ??
          curated ??
          truncate(nameAr, maxLen) ??
          team.code ??
          team.shortName['en'] ??
          truncate(team.name['en'], maxLen) ??
          'TBD')
      : (shortAr ??
          curated ??
          truncate(nameAr, maxLen) ??
          team.shortName['en'] ??
          truncate(team.name['en'], maxLen) ??
          team.code ??
          'TBD');
  }

  if (isNational) {
    // National teams: the FIFA tri-code is the ideal compact label (BRA, ARG, RSA).
    return (
      team.code ??
      team.shortName[locale] ??
      team.shortName['en'] ??
      truncate(team.name[locale], maxLen) ??
      truncate(team.name['en'], maxLen) ??
      'TBD'
    );
  }

  // Club teams: prefer the real (short) name; a cryptic code is the last resort.
  return (
    team.shortName[locale] ??
    team.shortName['en'] ??
    truncate(team.name[locale], maxLen) ??
    truncate(team.name['en'], maxLen) ??
    team.code ??
    'TBD'
  );
}

/**
 * Curated Arabic name (team-names-i18n: Moroccan clubs by ID, national teams via the country) for
 * compact Arabic labels. Kept whole (cutting an Arabic name mid-word reads as a different word);
 * names longer than 16 characters fall through to the next option.
 */
const AR_COMPACT_MAX = 16;
function arabicCompactName(team: TeamLike): string | null {
  const ar = localizedTeamName(team, 'ar');
  return ar && ar.length <= AR_COMPACT_MAX ? ar : null;
}

/**
 * Short label for score cards (competition featured-match card, league right-rail card).
 * EN/FR: the scoreboard code (MAR, WYD), else the short name, else the first three letters.
 * AR: an Arabic name first (stored, else curated), so Arabic pages don't show Latin labels.
 */
export function getScoreCardLabel(team: TeamLike | null, locale: string): string {
  if (!team) return '—';
  if (locale === 'ar') {
    const ar =
      arabicOnly(team.shortName['ar']) ?? arabicCompactName(team) ?? arabicOnly(team.name['ar']);
    if (ar) return ar;
  }
  return (
    team.code ??
    team.shortName[locale] ??
    team.shortName['en'] ??
    (team.name[locale] ?? team.name['en'] ?? '—').slice(0, 3).toUpperCase()
  );
}

/** The value when it contains Arabic letters, else undefined (Latin copies don't count). */
export function arabicOnly(value: string | null | undefined): string | undefined {
  return value && /[\u0600-\u06FF]/.test(value) ? value : undefined;
}

function truncate(value: string | undefined, maxLen: number): string | null {
  if (!value) return null;
  return value.length <= maxLen ? value : value.slice(0, maxLen).trimEnd();
}

// Generic club-name prefixes/suffixes that carry no identity — skipped when deriving a code.
const CODE_STOPWORDS = new Set([
  'FC',
  'CF',
  'CS',
  'AS',
  'US',
  'SC',
  'AC',
  'CD',
  'SV',
  'SS',
  'RC',
  'ES',
  'CA',
  'FK',
  'SK',
  'BK',
  'IF',
  'W',
  'CLUB',
  'DE',
  'THE',
]);

/** Derive a ~3-letter uppercase code from a team name when no real `code` exists. */
function deriveTriCode(value: string | undefined | null): string | null {
  const cleaned = value?.trim();
  if (!cleaned) return null;
  const words = cleaned.split(/[\s.\-_/]+/).filter(Boolean);
  const significant = words.filter((w) => !CODE_STOPWORDS.has(w.toUpperCase()));
  const source = significant.length > 0 ? significant : words;
  if (source.length >= 3)
    return source
      .slice(0, 3)
      .map((w) => w[0]!.toUpperCase())
      .join('');
  if (source.length === 2) return (source[0][0]! + source[1].slice(0, 2)).toUpperCase();
  return source[0].slice(0, 3).toUpperCase();
}

/**
 * 3-letter scoreboard code for the ticker.
 *
 * EN/FR: real `team.code` wins (BRA, ARS, JUV, S04); else a tri-code derived from short/full name.
 * AR: Arabic short/name first (Latin codes inside RTL text cause bidi artifacts), Latin code/derived
 * only as a last resort. Never returns blank — falls back to 'TBD'.
 */
export function getTickerCode(team: TeamLike | null, locale: string): string {
  if (!team) return '—';

  if (locale === 'ar') {
    const stored = arabicOnly(team.shortName['ar']) ?? arabicOnly(team.name['ar']);
    if (stored) return truncate(stored, 12) ?? stored;
    const curated = arabicCompactName(team);
    if (curated) return curated;
    return (
      (team.code && team.code.trim()) ||
      deriveTriCode(team.shortName['en'] ?? team.name['en']) ||
      'TBD'
    );
  }

  if (team.code && team.code.trim().length > 0) return team.code.trim().toUpperCase();
  return (
    deriveTriCode(
      team.shortName[locale] ?? team.shortName['en'] ?? team.name[locale] ?? team.name['en'],
    ) ?? 'TBD'
  );
}
