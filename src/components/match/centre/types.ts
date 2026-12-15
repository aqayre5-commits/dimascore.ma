import type { StandingRow } from '@/lib/db/queries';
import type { LogoStatus } from '@/lib/logos/status';
import type { Locale } from '@/lib/i18n/config';
import type { MatchCoverage } from '@/lib/db/queries/match-detail';
import type { LiveFixture, Phase, TableBase, TableResult } from '@/lib/match/match-centre';

export interface McTeam {
  id: number;
  name: string;
  href: string | null;
  logo: string | null;
  logoStatus?: LogoStatus | null;
  code?: string | null;
  primary?: string | null;
  secondary?: string | null;
}

/** Serializable match view the server hands to the client match centre. */
export interface McMatch {
  competitionId: number;
  seasonYear: number;
  id: number;
  locale: Locale;
  /** BCP 47 tag for numbers and dates (Latin digits in Arabic, as on the rest of the site). */
  bcp: string;
  h1: string;
  coverage: MatchCoverage | null;
  /** Server phase (it knows the clock); the client re-derives it from live status codes. */
  phase: Phase;
  statusCode: string;
  minute: number | null;
  extraMinute: number | null;
  homeScore: number | null;
  awayScore: number | null;
  homeScoreHt: number | null;
  awayScoreHt: number | null;
  homeScorePen: number | null;
  awayScorePen: number | null;
  kickoffIso: string;
  venue: string | null;
  venueAddress?: string | null;
  competition: { id: number; name: string; href: string | null; logo: string | null };
  roundLabel: string | null;
  roundHref?: string;
  home: McTeam;
  away: McTeam;
}

export interface McUpcoming {
  id: number;
  href: string;
  iso: string;
  home: {
    name: string;
    logo: string | null;
    logoStatus?: LogoStatus | null;
    code?: string | null;
    primary?: string | null;
    secondary?: string | null;
  };
  away: {
    name: string;
    logo: string | null;
    logoStatus?: LogoStatus | null;
    code?: string | null;
    primary?: string | null;
    secondary?: string | null;
  };
}

export interface McTable {
  base: TableBase[];
  standings?: StandingRow[];
  /** Finished results between teams of this table (Home / Away scopes). */
  results: TableResult[];
  /** Other fixtures of this table in play (this match is overlaid from the live score). */
  live: LiveFixture[];
}
