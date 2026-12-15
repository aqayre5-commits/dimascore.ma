'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import type { MatchweekOption } from '@/lib/competitions/template-model';
import { localizeRound } from '@/lib/i18n/feed-labels';
import { matchweekNumber } from '@/lib/match/match-view';
import { botolaRoundStageLabel } from '@/lib/competitions/botola-page-content';
import type { Locale } from '@/lib/i18n/config';
import { PeriodSelect } from './CompetitionBits';

export function LeagueMatchweekPicker({
  competitionId,
  seasonYear,
  weeks,
  current,
  onChange,
}: {
  competitionId: number;
  seasonYear: number;
  weeks: readonly MatchweekOption[];
  current: MatchweekOption;
  onChange: (round: number) => void;
}) {
  const locale = useLocale() as Locale;
  const t = useTranslations('leaguePage');
  const currentIndex = weeks.findIndex(({ roundNumber }) => roundNumber === current.roundNumber);
  const previous = weeks[currentIndex - 1];
  const next = weeks[currentIndex + 1];
  const weekLabel = ({ round, roundNumber }: MatchweekOption) =>
    botolaRoundStageLabel(competitionId, seasonYear, roundNumber, locale) ??
    ((matchweekNumber(round) == null && localizeRound(round, locale)) ||
      t('roundNumber', { n: roundNumber }));

  return (
    <div className="pl-matchweek-picker">
      <div className="pl-matchweek-controls">
        <button
          type="button"
          aria-label={t('prevRound')}
          disabled={!previous}
          onClick={() => previous && onChange(previous.roundNumber)}
        >
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
        <PeriodSelect
          ariaLabel={t('selectMatchweek')}
          display={weekLabel(current)}
          value={String(current.roundNumber)}
          onChange={(value) => onChange(Number(value))}
        >
          {weeks.map((week) => (
            <option key={week.roundNumber} value={week.roundNumber}>
              {weekLabel(week)}
              {week.rangeLabel && ` · ${week.rangeLabel}`}
            </option>
          ))}
        </PeriodSelect>
        <button
          type="button"
          aria-label={t('nextRound')}
          disabled={!next}
          onClick={() => next && onChange(next.roundNumber)}
        >
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
