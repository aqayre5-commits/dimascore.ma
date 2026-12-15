import { describe, expect, it, vi } from 'vitest';
import { PgDialect } from 'drizzle-orm/pg-core';
import type { SQL } from 'drizzle-orm';
import {
  FEATURED_COMPETITION_IDS,
  TOP_TIER_COMPETITION_IDS,
  TOP_WOMEN_COMPETITION_IDS,
  isMatchIndexable,
  isPlayerIndexable,
  FINISHED_MATCH_MAX_AGE_MONTHS,
  MOROCCO_SENIOR_NATIONAL_TEAM_IDS,
  OLD_MATCH_ALLOWLIST_COMPETITION_IDS,
  isOldMatchExempt,
  matchIndexableSitemapCondition,
  oldMatchAllowList,
  playerIndexableSitemapCondition,
} from '@/lib/seo/indexable';

const dialect = new PgDialect();
const render = (q: SQL) => dialect.sqlToQuery(q).sql.replace(/\s+/g, ' ');

function fakeDb(indexable: boolean) {
  const execute = vi.fn<(q: SQL) => Promise<{ rows: { indexable: boolean }[] }>>(async () => ({
    rows: [{ indexable }],
  }));
  return { db: { execute } as never, execute };
}

describe('match index policy SQL', () => {
  const q = render(matchIndexableSitemapCondition);

  it('applies the started-edition cap before all match rules', () => {
    const query = dialect.sqlToQuery(matchIndexableSitemapCondition);
    expect(query.params[0]).toBe(3);
    expect(q).toContain('("fixtures"."competition_id", "fixtures"."season_year") IN (');
    expect(q).toContain(
      'row_number() OVER (PARTITION BY season.competition_id ORDER BY season.year DESC)',
    );
    expect(q).toContain('edition_fixture.season_year = season.year');
    expect(q).toContain('season.start_date <=');
    expect(q).toContain('edition_rank <=');
    expect(q.indexOf('edition_rank <=')).toBeLessThan(q.indexOf('AND ( (NOT'));
  });

  it('keeps the featured-competition branch for matches that are not old and finished', () => {
    expect(FEATURED_COMPETITION_IDS).toEqual([1, 6, 922, 200, 201, 822]);
    expect(q).toContain('"fixtures"."competition_id" IN (1, 6, 922, 200, 201, 822)');
  });

  it('limits top-tier comps to 180 days past / 14 days ahead', () => {
    expect(TOP_TIER_COMPETITION_IDS).toEqual([2, 3, 848, 39, 140, 78, 135, 61]);
    expect(q).toContain('"fixtures"."competition_id" IN (2, 3, 848, 39, 140, 78, 135, 61)');
    expect(q).toContain(`"fixtures"."kickoff_at" >= NOW() - INTERVAL '180 days'`);
    expect(q).toContain(`"fixtures"."kickoff_at" <= NOW() + INTERVAL '14 days'`);
  });

  it('keeps top women competitions in the same window, exempt from the youth/women rule', () => {
    // UWCL 525, WSL 44, Liga F 142, Frauen-Bundesliga 82, Serie A Women 139, D1 Arkema 64, WWC 8
    expect(TOP_WOMEN_COMPETITION_IDS).toEqual([525, 44, 142, 82, 139, 64, 8]);
    const women = q.indexOf('"fixtures"."competition_id" IN (525, 44, 142, 82, 139, 64, 8)');
    expect(women).toBeGreaterThan(0);
    // The women branch is OR-ed in *before* (outside) the youth/women exclusion…
    const youthRule = q.indexOf('COALESCE(wc.is_women, false)');
    expect(women).toBeLessThan(youthRule);
    expect(q.slice(women, youthRule)).toMatch(
      /AND \(\( "fixtures"\."kickoff_at" >= NOW\(\) - INTERVAL '180 days' AND "fixtures"\."kickoff_at" <= NOW\(\) \+ INTERVAL '14 days' \) OR \( CASE WHEN/,
    );
    // …but still behind the finished-with-no-data gate.
    expect(q.indexOf(`"fixtures"."status_code" IN`)).toBeLessThan(women);
  });

  it('limits the Liga F exception to the three reviewed results with events and two full XIs', () => {
    expect(q.match(/"fixtures"\."id" IN \(1397198, 1397209, 1397229\)/g)).toHaveLength(1);
    const pilot = q.slice(
      q.indexOf('CASE WHEN "fixtures"."id" IN'),
      q.indexOf('COALESCE(wc.is_women, false)'),
    );
    expect(pilot).toContain('"fixtures"."competition_id" = 142');
    expect(pilot).toContain('"fixtures"."season_year" = 2025');
    expect(pilot).toContain(`"fixtures"."kickoff_at" < NOW() - INTERVAL '180 days'`);
    expect(pilot).toContain(`"fixtures"."status_code" = 'FT'`);
    expect(pilot).toContain('"fixtures"."home_score" >= 0');
    expect(pilot).toContain('"fixtures"."away_score" >= 0');
    expect(pilot).toContain('FROM fixture_events pilot_event');
    expect(pilot).toContain('SELECT count(*) = 2 FROM fixture_lineups pilot_lineup');
    expect(pilot).toContain(
      'pilot_lineup.team_id IN ("fixtures"."home_team_id", "fixtures"."away_team_id")',
    );
    expect(pilot).toContain("count(DISTINCT lower(btrim(starter->>'name'))) = 11");
    expect(pilot).toContain('ELSE FALSE END');
  });

  it('keeps Morocco and senior national sides', () => {
    expect(q).toContain('"fixtures"."home_team_id" = 31');
    expect(q).toContain('"fixtures"."away_team_id" = 31');
    expect(q).toContain('COALESCE(nt.is_national, false)');
  });

  it('drops youth / women and finished games with no events and no lineups', () => {
    expect(q).toContain('COALESCE(wc.is_women, false)');
    expect(q).toContain('COALESCE(yt.is_women, false)');
    expect(q).toContain(String.raw`'(\mU-?(1[5-9]|2[0-3])\M|\sW$|women|ladies)'`);
    expect(q).toContain(`"fixtures"."status_code" IN ('FT', 'AET', 'PEN', 'AWD', 'WO')`);
    expect(q).toMatch(
      /NOT EXISTS \(SELECT 1 FROM fixture_events fe .*NOT EXISTS \(SELECT 1 FROM fixture_lineups fl/,
    );
  });

  it('youth/women name pattern matches the real API-Football names', () => {
    const re = /(\bU-?(1[5-9]|2[0-3])\b|\sW$|women|ladies)/i; // JS twin of the Postgres regex
    for (const n of ['Japan U17', 'Romania U-19', 'Senegal W', 'Tunisia Women', 'Arsenal Ladies']) {
      expect(re.test(n)).toBe(true);
    }
    for (const n of ['Morocco', 'Wydad AC', 'Bayern Munich', 'Union Berlin', 'Wolves']) {
      expect(re.test(n)).toBe(false);
    }
  });
});

describe('isMatchIndexable', () => {
  it('runs the shared SQL even for a featured competition', async () => {
    const { db, execute } = fakeDb(false);
    expect(await isMatchIndexable(db, 1, 200)).toBe(false);
    const sent = render(execute.mock.calls[0][0]);
    expect(sent).toContain(render(matchIndexableSitemapCondition));
  });

  it('runs the exact sitemap condition for other fixtures', async () => {
    const { db, execute } = fakeDb(true);
    expect(await isMatchIndexable(db, 1610877, 10)).toBe(true);
    const sent = render(execute.mock.calls[0][0]);
    expect(sent).toContain(render(matchIndexableSitemapCondition));
    expect(sent).toMatch(/FROM fixtures WHERE "fixtures"\."id" = \$\d+$/);
  });
});

describe('player index policy', () => {
  const q = render(playerIndexableSitemapCondition);

  it('Moroccan nationals, or current team + current/previous season stats', () => {
    expect(q).toContain(`"players"."nationality_code" = 'MA'`);
    expect(q).toContain('"players"."current_team_id" IS NOT NULL');
    expect(q).toContain(
      `pss.season_year >= (EXTRACT(YEAR FROM NOW() - INTERVAL '6 months')::int) - 1`,
    );
    expect(q).toContain('player_season_stats pss_u');
    expect(q).toContain('transfers tr');
    expect(q).toContain('player_trophies pt');
    expect(q).toContain('fixture_player_stats fps');
  });

  it('isPlayerIndexable runs the same SQL and rejects placeholder slugs', async () => {
    const { db, execute } = fakeDb(true);
    expect(await isPlayerIndexable(db, 7, 'unknown-7')).toBe(false);
    expect(execute).not.toHaveBeenCalled();
    expect(await isPlayerIndexable(db, 8, 'achraf-hakimi-8')).toBe(true);
    expect(render(execute.mock.calls[0][0])).toContain(q);
  });
});

describe('old finished match allow-list', () => {
  const q = render(matchIndexableSitemapCondition);
  const allow = render(oldMatchAllowList);

  it('uses one cutoff and one allow-list, shared by robots and the sitemap SQL', () => {
    expect(FINISHED_MATCH_MAX_AGE_MONTHS).toBe(12);
    expect(MOROCCO_SENIOR_NATIONAL_TEAM_IDS).toEqual([31, 14461]);
    expect(OLD_MATCH_ALLOWLIST_COMPETITION_IDS).toEqual([1, 8, 6, 922]);
    expect(allow).toContain('"fixtures"."home_team_id" IN (31, 14461)');
    expect(allow).toContain('"fixtures"."away_team_id" IN (31, 14461)');
    expect(allow).toContain('oc.id IN (1, 8, 6, 922)');
    expect(allow).toContain(`COALESCE(oc.name->>'en', '') !~* 'qualif'`);
    expect(q).toContain(allow);
    // Cancelled and abandoned count as finished, so an old qualifier cannot
    // skip the allow-list via the senior-national recent rule.
    expect(q).toContain(
      `"fixtures"."status_code" IN ('FT', 'AET', 'PEN', 'WO', 'AWD', 'CANC', 'ABD')`,
    );
    expect(q).toContain(`"fixtures"."kickoff_at" < NOW() - (12 * INTERVAL '1 month')`);
    expect(q).toContain('EXISTS (SELECT 1 FROM fixture_events fe');
    expect(q).toContain('EXISTS (SELECT 1 FROM fixture_lineups fl');
  });

  it('does not exempt a qualifier, including one filed under a final-tournament id', () => {
    // Libya v Nigeria, AFCON Qualification, 15 Oct 2024. Id 36, and the same
    // name under id 6 (the finals id) is still a qualifier.
    expect(
      isOldMatchExempt({
        homeTeamId: 1526,
        awayTeamId: 19,
        competitionId: 36,
        competitionName: 'Africa Cup of Nations - Qualification',
      }),
    ).toBe(false);
    expect(
      isOldMatchExempt({
        homeTeamId: 1526,
        awayTeamId: 19,
        competitionId: 6,
        competitionName: 'Africa Cup of Nations - Qualification',
      }),
    ).toBe(false);
    // Eritrea v Tanzania, WC Qualification Africa, 11 Oct 2025.
    expect(
      isOldMatchExempt({
        homeTeamId: 1498,
        awayTeamId: 1489,
        competitionId: 29,
        competitionName: 'World Cup - Qualification Africa',
      }),
    ).toBe(false);
    expect(
      isOldMatchExempt({
        homeTeamId: 1498,
        awayTeamId: 1489,
        competitionId: 1,
        competitionName: 'World Cup - Qualification Africa',
      }),
    ).toBe(false);
  });

  it('exempts a Morocco senior qualifier and the AFCON, WAFCON and World Cup finals', () => {
    expect(
      isOldMatchExempt({
        homeTeamId: 31,
        awayTeamId: 1489,
        competitionId: 29,
        competitionName: 'World Cup - Qualification Africa',
      }),
    ).toBe(true);
    expect(
      isOldMatchExempt({
        homeTeamId: 1498,
        awayTeamId: 14461,
        competitionId: 36,
        competitionName: 'Africa Cup of Nations - Qualification',
      }),
    ).toBe(true);
    // AFCON 2025, WAFCON 2022, World Cup 2010.
    expect(
      isOldMatchExempt({
        homeTeamId: 1526,
        awayTeamId: 19,
        competitionId: 6,
        competitionName: 'Africa Cup of Nations',
      }),
    ).toBe(true);
    expect(
      isOldMatchExempt({
        homeTeamId: 1526,
        awayTeamId: 19,
        competitionId: 922,
        competitionName: 'Africa Cup of Nations - Women',
      }),
    ).toBe(true);
    expect(
      isOldMatchExempt({
        homeTeamId: 1526,
        awayTeamId: 19,
        competitionId: 1,
        competitionName: 'World Cup',
      }),
    ).toBe(true);
  });
});
