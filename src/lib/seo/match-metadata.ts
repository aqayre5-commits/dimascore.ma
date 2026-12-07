import { presentMatchStatus } from '@/lib/match-status';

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
  if (state !== 'upcoming' && state !== 'live' && state !== 'finished') {
    const label = (STATUS_COPY[locale] ?? STATUS_COPY.fr)[state];
    return {
      title: `${pairing} — ${label}`,
      description: `${pairing} — ${comp}. ${label}.`,
    };
  }

  const date = input.dateLabel?.trim();
  const descDate = (state === 'finished' ? input.dateLabelLong?.trim() : null) || date;
  const descriptionDate = descDate
    ? ` ${locale === 'ar' ? 'يوم' : locale === 'en' ? 'on' : 'le'} ${descDate}`
    : '';
  return (TEMPLATES[locale] ?? TEMPLATES.fr)[state]({
    pairing,
    comp,
    score,
    dateSuffix: date ? ` (${date})` : '',
    descriptionDate,
  });
}

export function buildMatchH1(input: MatchMetaInput): string {
  const pairing = pairingFor(input, input.state === 'finished' ? scoreFor(input) : null);
  const status = matchStatusCopy(input);
  return [pairing, input.competition, status].filter(Boolean).join(' — ');
}
