import { hasLocale } from 'next-intl';
import { trackerComparisonQuery } from '@/components/league/tracker/botola-tracker-comparison';
import {
  positionSegments,
  smoothPositionPath,
} from '@/components/league/tracker/position-history-model';
import {
  trackerShareChartData,
  type TrackerShareSnapshot,
} from '@/components/league/tracker/tracker-share-export';
import { locales } from '@/lib/i18n/config';
import { getBotolaTrackerShare } from '@/lib/og/botola-tracker-share';
import {
  OG_CACHE_DEFAULT,
  OG_FONT_FAMILY,
  ogStaticFallbackPng,
  renderOgImage,
} from '@/lib/og/og-image';
import { OgText } from '@/lib/og/og-text';

const seriesColors = ['#3853c8', '#b86100', '#873ba2', '#007354'];
const seriesDashes = ['none', '12 6', '4 6', '12 5 2 5'];
const labels = {
  ar: { league: 'البطولة الاحترافية', title: 'البطولة، جولة بعد جولة' },
  fr: { league: 'Botola Pro', title: 'Le championnat, journée après journée' },
  en: { league: 'Botola Pro', title: 'Standings by matchweek' },
};

function TrackerPreview({ snapshot }: { snapshot: TrackerShareSnapshot }) {
  const { locale, firstRound, selectedRound, rankCount, season } = snapshot;
  const rtl = locale === 'ar';
  const { rounds, series, roundLabel } = trackerShareChartData(snapshot);
  const width = 1030;
  const height = 305;
  const edge = 18;
  const x = (index: number) => {
    if (rounds.length === 1) return width / 2;
    const offset = (index * (width - 2 * edge)) / (rounds.length - 1);
    return rtl ? width - edge - offset : edge + offset;
  };
  const y = (rank: number) =>
    edge + ((rank - 1) * (height - 2 * edge)) / Math.max(1, rankCount - 1);
  const ticks = Array.from({ length: rankCount }, (_, index) => index + 1).filter(
    (rank) => rank === 1 || rank % 4 === 0 || rank === rankCount,
  );
  const range =
    firstRound === selectedRound ? String(selectedRound) : `${firstRound}–${selectedRound}`;
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        padding: '32px 46px',
        background: '#f7f9f8',
        color: '#15201b',
        fontFamily: OG_FONT_FAMILY,
        fontWeight: 700,
      }}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: rtl ? 'row-reverse' : 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: 23,
          color: '#007354',
        }}
      >
        <OgText text={labels[locale].league} locale={locale} />
        <span>DimaScore</span>
      </div>
      <OgText
        text={labels[locale].title}
        locale={locale}
        style={{ fontSize: 42, marginTop: 9, justifyContent: 'flex-start' }}
      />
      <OgText
        text={`${season} · ${roundLabel} ${range}`}
        locale={locale}
        style={{
          fontSize: 20,
          marginTop: 6,
          color: '#4f5e55',
          justifyContent: 'flex-start',
        }}
      />
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          marginTop: 23,
          padding: '14px 19px',
          background: 'white',
          border: '2px solid #dae4dd',
          borderRadius: 16,
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: rtl ? 'row-reverse' : 'row',
            alignItems: 'center',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              position: 'relative',
              width: 34,
              height,
            }}
          >
            {ticks.map((rank) => (
              <span
                key={rank}
                style={{
                  position: 'absolute',
                  top: y(rank) - 9,
                  left: 1,
                  fontSize: 16,
                  color: '#4f5e55',
                }}
              >
                {rank}
              </span>
            ))}
          </div>
          <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
            {ticks.map((rank) => (
              <path key={rank} d={`M0 ${y(rank)}H${width}`} stroke="#e0e9e3" />
            ))}
            {series.map(({ club, values }, index) => {
              const segments = positionSegments(
                values.map((rank, offset) => (rank == null ? null : [x(offset), y(rank)])),
              );
              return (
                <g key={club.id}>
                  <path
                    d={segments.map(smoothPositionPath).join(' ')}
                    fill="none"
                    stroke={seriesColors[index]}
                    strokeWidth={5}
                    strokeDasharray={seriesDashes[index]}
                    strokeLinecap="round"
                  />
                  {segments.map((segment) => {
                    const [cx, cy] = segment[segment.length - 1];
                    return <circle key={cx} cx={cx} cy={cy} r={5} fill={seriesColors[index]} />;
                  })}
                </g>
              );
            })}
          </svg>
        </div>
        <div
          style={{
            display: 'flex',
            flexDirection: rtl ? 'row-reverse' : 'row',
            flexWrap: 'wrap',
            gap: 22,
            marginTop: 6,
          }}
        >
          {series.map(({ club }, index) => (
            <div
              key={club.id}
              style={{
                display: 'flex',
                flexDirection: rtl ? 'row-reverse' : 'row',
                alignItems: 'center',
                gap: 7,
              }}
            >
              <span
                style={{ width: 11, height: 11, background: seriesColors[index], borderRadius: 6 }}
              />
              <OgText text={club.name} locale={locale} style={{ fontSize: 19 }} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export async function GET(request: Request) {
  const search = new URL(request.url).searchParams;
  const locale = search.get('locale');
  const season = search.get('season');
  if (!locale || !hasLocale(locales, locale) || !season || !/^\d{4}$/.test(season)) {
    return new Response(null, { status: 400 });
  }
  const share = await getBotolaTrackerShare(
    locale,
    Number(season),
    trackerComparisonQuery(search),
  ).catch(() => null);
  if (!share) {
    return new Response(ogStaticFallbackPng(), {
      headers: { 'content-type': 'image/png', 'cache-control': OG_CACHE_DEFAULT },
    });
  }
  return renderOgImage(
    <TrackerPreview snapshot={share.snapshot} />,
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '100%',
        height: '100%',
        background: '#f7f9f8',
        fontFamily: OG_FONT_FAMILY,
      }}
    >
      <OgText text={labels[locale].league} locale={locale} style={{ fontSize: 60 }} />
    </div>,
    { cacheControl: 'public, max-age=0, s-maxage=300, stale-while-revalidate=600' },
  );
}
