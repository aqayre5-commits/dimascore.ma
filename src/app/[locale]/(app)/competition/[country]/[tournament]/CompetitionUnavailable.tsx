import { mcFont } from '@/components/match/centre/font';
import { CompetitionIdentity } from '@/components/league/template/CompetitionBits';
import type { Locale } from '@/lib/i18n/config';
import '@/components/match/centre/match-centre.css';
import '@/components/league/competition-page.css';

interface CompetitionUnavailableProps {
  locale: Locale;
  competitionId?: number;
  name: string;
  basePath: string;
  message: string;
  logoSrc?: string | null;
  invertLogo?: boolean;
  countryName?: string | null;
  countryHref?: string;
  countryFlag?: string | null;
}

export function CompetitionUnavailable({
  locale,
  competitionId,
  name,
  basePath,
  message,
  logoSrc = null,
  invertLogo = false,
  countryName = null,
  countryHref,
  countryFlag = null,
}: CompetitionUnavailableProps) {
  return (
    <div className={`mc ${mcFont.variable}`}>
      <div className="mc-mainarea">
        <div className="pl pl-page">
          {competitionId != null ? (
            <CompetitionIdentity
              competitionId={competitionId}
              name={name}
              logoSrc={logoSrc}
              invertLogo={invertLogo}
              countryName={countryName}
              countryHref={countryHref}
              countryFlag={countryFlag}
              seasonYear={0}
              availableSeasons={[]}
              locale={locale}
              basePath={basePath}
            />
          ) : (
            <div className="pl-identity">
              <div>
                <h1>{name}</h1>
              </div>
            </div>
          )}
          <div className="pl-layout">
            <p className="pl-main pl-empty">{message}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
