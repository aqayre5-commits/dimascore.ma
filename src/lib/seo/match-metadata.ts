import { presentMatchStatus } from '@/lib/match-status';
import { resultClause } from '@/lib/seo/match-narrative';

type MatchStatusOnly =
  | 'postponed'
  | 'cancelled'
  | 'abandoned'
  | 'suspended'
  | 'interrupted'
  | 'awarded'
  | 'walkover'
  | 'tbd';

export type MatchMetaState = 'upcoming' | 'live' | 'finished' | MatchStatusOnly;

interface MatchMetaCoverage {
  matchweek: number | null;
  kickoffLabel?: string;
  hasLineups: boolean;
  hasKeyEvents: boolean;
  homePenalties?: number | null;
  awayPenalties?: number | null;
}

export interface MatchMetaInput {
  home: string;
  away: string;
  competition: string;
  locale: string;
  state: MatchMetaState;
  homeScore?: number | null;
  awayScore?: number | null;
  dateLabel?: string | null;
  dateLabelLong?: string | null;
  botola?: MatchMetaCoverage;
  coverage?: MatchMetaCoverage;
}

export interface MatchMeta {
  title: string;
  description: string;
}

interface TemplateVars {
  pairing: string;
  comp: string;
  score: string | null;
  dateSuffix: string;
  descriptionDate: string;
}

type PlayState = 'upcoming' | 'live' | 'finished';

const TEMPLATES: Record<string, Record<PlayState, (v: TemplateVars) => MatchMeta>> = {
  fr: {
    upcoming: ({ pairing, comp, dateSuffix, descriptionDate }) => ({
      title: `${pairing}${dateSuffix || ' : heure du match'}`,
      description: `${pairing} en ${comp}${descriptionDate}. Retrouvez l’heure du coup d’envoi au Maroc et les informations du match.`,
    }),
    live: ({ pairing, comp, score, descriptionDate }) => ({
      title: `${pairing} : score en direct`,
      description: `Suivez le match ${pairing} en ${comp}${descriptionDate} : score en direct${score ? ` (${score})` : ''} et état du jeu.`,
    }),
    finished: ({ pairing, comp, score, descriptionDate }) => ({
      title: `${pairing} : ${score ? 'résultat du match' : 'match terminé'}`,
      description: score
        ? `Résultat de ${pairing} en ${comp}${descriptionDate}. Consultez les détails du match.`
        : `Le match ${pairing} en ${comp}${descriptionDate} est terminé. Le score final reste indisponible.`,
    }),
  },
  en: {
    upcoming: ({ pairing, comp, dateSuffix, descriptionDate }) => ({
      title: `${pairing}${dateSuffix || ': kickoff time'}`,
      description: `${pairing} in ${comp}${descriptionDate}. See the kickoff time in Morocco and match details.`,
    }),
    live: ({ pairing, comp, score, descriptionDate }) => ({
      title: `${pairing}: live score`,
      description: `Follow ${pairing} in ${comp}${descriptionDate} for the live score${score ? ` (${score})` : ''} and match status.`,
    }),
    finished: ({ pairing, comp, score, descriptionDate }) => ({
      title: `${pairing}: ${score ? 'match result' : 'match ended'}`,
      description: score
        ? `Result of ${pairing} in ${comp}${descriptionDate}. See the match details.`
        : `${pairing} in ${comp}${descriptionDate} has ended. The final score is unavailable.`,
    }),
  },
  ar: {
    upcoming: ({ pairing, comp, dateSuffix, descriptionDate }) => ({
      title: `${pairing}${dateSuffix || ': موعد المباراة'}`,
      description: `مباراة ${pairing} في ${comp}${descriptionDate}. تابع موعد الانطلاق بتوقيت المغرب وتفاصيل المباراة.`,
    }),
    live: ({ pairing, comp, score, descriptionDate }) => ({
      title: `${pairing}: النتيجة المباشرة`,
      description: `تابع مباراة ${pairing} في ${comp}${descriptionDate} لمعرفة النتيجة المباشرة${score ? ` (${score})` : ''} وحالة المباراة.`,
    }),
    finished: ({ pairing, comp, score, descriptionDate }) => ({
      title: `${pairing}: ${score ? 'نتيجة المباراة' : 'انتهت المباراة'}`,
      description: score
        ? `نتيجة مباراة ${pairing} في ${comp}${descriptionDate}. اطلع على تفاصيل المباراة.`
        : `انتهت مباراة ${pairing} في ${comp}${descriptionDate}. النتيجة النهائية غير متوفرة.`,
    }),
  },
};

const STATUS_COPY: Record<string, Record<MatchStatusOnly, string>> = {
  en: {
    postponed: 'Match postponed',
    cancelled: 'Match cancelled',
    abandoned: 'Match abandoned',
    suspended: 'Match suspended',
    interrupted: 'Match interrupted',
    awarded: 'Result awarded',
    walkover: 'Walkover',
    tbd: 'Kickoff to be confirmed',
  },
  fr: {
    postponed: 'Match reporté',
    cancelled: 'Match annulé',
    abandoned: 'Match abandonné',
    suspended: 'Match suspendu',
    interrupted: 'Match interrompu',
    awarded: 'Résultat attribué',
    walkover: 'Forfait',
    tbd: 'Coup d’envoi à confirmer',
  },
  ar: {
    postponed: 'المباراة مؤجلة',
    cancelled: 'المباراة ملغاة',
    abandoned: 'المباراة متوقفة نهائيًا',
    suspended: 'المباراة معلّقة',
    interrupted: 'المباراة متوقفة مؤقتًا',
    awarded: 'حُسمت النتيجة بقرار إداري',
    walkover: 'حُسمت المباراة بالانسحاب',
    tbd: 'موعد الانطلاق قيد التأكيد',
  },
};

/** The page should describe the recorded status even when no score is available. */
export function getMatchContentState(
  statusCode: string,
  homeScore?: number | null,
  awayScore?: number | null,
): MatchMetaState {
  const code = statusCode.toUpperCase();
  const status = presentMatchStatus(code, { home: homeScore, away: awayScore });
  if (status.kind === 'live') return 'live';
  if (code === 'FT' || code === 'AET' || code === 'PEN') return 'finished';
  return status.kind === 'status' &&
    status.labelKey !== 'fullTime' &&
    status.labelKey !== 'extraTime' &&
    status.labelKey !== 'penalties'
    ? status.labelKey
    : 'upcoming';
}

function scoreFor(input: MatchMetaInput): string | null {
  return typeof input.homeScore === 'number' && typeof input.awayScore === 'number'
    ? `${input.homeScore}–${input.awayScore}`
    : null;
}

function pairingFor(input: MatchMetaInput, score: string | null): string {
  const separator = input.locale === 'en' ? 'vs' : input.locale === 'ar' ? 'ضد' : '–';
  return `${input.home} ${score ?? separator} ${input.away}`;
}

export function matchStatusCopy(input: Pick<MatchMetaInput, 'locale' | 'state'>): string | null {
  if (input.state === 'upcoming' || input.state === 'live' || input.state === 'finished')
    return null;
  return (STATUS_COPY[input.locale] ?? STATUS_COPY.fr)[input.state];
}

export function buildMatchMeta(input: MatchMetaInput): MatchMeta {
  const { locale, state, competition: comp } = input;
  const score = scoreFor(input);
  const pairing = pairingFor(input, state === 'finished' ? score : null);
  const coverage = input.botola ?? input.coverage;
  const suffix = coverage ? ' | DimaScore' : '';
  if (state !== 'upcoming' && state !== 'live' && state !== 'finished') {
    const label = (STATUS_COPY[locale] ?? STATUS_COPY.fr)[state];
    return {
      title: `${pairing} — ${label}${suffix}`,
      description: `${pairing} — ${comp}. ${label}.`,
    };
  }

  const date = input.dateLabel?.trim();
  const descDate = (state === 'finished' ? input.dateLabelLong?.trim() : null) || date;
  const descriptionDate = descDate
    ? ` ${locale === 'ar' ? 'يوم' : locale === 'en' ? 'on' : 'le'} ${descDate}`
    : '';
  const metadata = (TEMPLATES[locale] ?? TEMPLATES.fr)[state]({
    pairing,
    comp,
    score,
    dateSuffix: date ? ` (${date})` : '',
    descriptionDate,
  });

  if (!coverage) return metadata;
  if (state === 'finished' && input.homeScore != null && input.awayScore != null) {
    return {
      title: `${pairing} — ${comp}${suffix}`,
      description: finishedCoverageDescription(
        input,
        coverage,
        input.homeScore,
        input.awayScore,
        descriptionDate,
      ),
    };
  }
  const kickoff = coverage.kickoffLabel;
  if (state === 'upcoming' && kickoff) {
    const description =
      locale === 'ar'
        ? `مباراة ${pairing} في ${comp}. موعد الانطلاق ${kickoff}. اطّلع على تفاصيل المباراة.`
        : locale === 'en'
          ? `${pairing} in ${comp} kicks off ${kickoff}. See the match details.`
          : `${pairing} en ${comp}. Coup d’envoi ${kickoff}. Retrouvez les détails du match.`;
    return { title: `${metadata.title}${suffix}`, description };
  }
  return { ...metadata, title: `${metadata.title}${suffix}` };
}

function finishedCoverageDescription(
  input: MatchMetaInput,
  coverage: MatchMetaCoverage,
  homeScore: number,
  awayScore: number,
  date: string,
): string {
  const { locale, home, away, competition } = input;
  const english = locale === 'en';
  const arabic = locale === 'ar';
  const { homePenalties, awayPenalties, matchweek: week, hasLineups, hasKeyEvents } = coverage;
  const penaltiesDecided =
    homePenalties != null && awayPenalties != null && homePenalties !== awayPenalties;
  const draw = homeScore === awayScore && !penaltiesDecided;
  const proseAway =
    input.botola && draw && locale === 'fr' && away === 'Maghreb de Fès' ? `le ${away}` : away;
  const result =
    english && draw
      ? `${home} drew ${homeScore}–${awayScore} with ${away}`
      : resultClause({
          state: 'finished',
          home,
          away: proseAway,
          homeScore,
          awayScore,
          homePen: homePenalties,
          awayPen: awayPenalties,
          locale,
        });

  const lead = result + date;
  if (arabic) {
    const round = week ? ` ضمن الجولة ${week} من ${competition}` : ` في ${competition}`;
    const details = [hasKeyEvents && 'أحداث المباراة', hasLineups && 'التشكيلتين'].filter(Boolean);
    return `${lead}${round}.${details.length ? ` اطّلع على ${details.join(' و')}.` : ''}`;
  }
  if (english) {
    const round = ` in ${competition}${week ? ` Matchweek ${week}` : ''}`;
    const details = [hasLineups && 'the lineups', hasKeyEvents && 'key events'].filter(Boolean);
    return `${lead}${round}.${details.length ? ` See ${details.join(' and ')}.` : ''}`;
  }
  const ordinal = week === 1 ? '1re' : `${week}e`;
  const round = week ? ` lors de la ${ordinal} journée de ${competition}` : ` en ${competition}`;
  const details = [hasLineups && 'les compositions', hasKeyEvents && 'les faits marquants'].filter(
    Boolean,
  );
  return `${lead}${round}.${details.length ? ` Retrouvez ${details.join(' et ')}.` : ''}`;
}

export function buildMatchH1(input: MatchMetaInput): string {
  const pairing = pairingFor(input, input.state === 'finished' ? scoreFor(input) : null);
  const status = matchStatusCopy(input);
  return [pairing, input.competition, status].filter(Boolean).join(' — ');
}
