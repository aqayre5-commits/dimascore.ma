interface FixtureScore {
  id: number;
  competitionId: number | null;
  seasonYear: number;
  statusCode: string;
  homeTeamId: number | null;
  awayTeamId: number | null;
  homeScore: number | null;
  awayScore: number | null;
  awayScoreFt?: number | null;
  homeScorePen?: number | null;
  awayScorePen?: number | null;
}

export function applyFixtureScoreCorrection<T extends FixtureScore>(fixture: T): T {
  // CAF, U23 AFCON 2027 qualifying second round: Zambia won 3–2 on penalties after a 1–1 aggregate draw.
  // https://www.cafonline.com/caf-u-23-africa-cup-of-nations/news/nigeria-and-ghana-fight-back-as-senegal-set-up-morocco-showdown-in-u-23-afcon-qualifying/
  if (
    fixture.id === 1643183 &&
    fixture.competitionId === 1015 &&
    fixture.seasonYear === 2027 &&
    fixture.statusCode === 'PEN' &&
    fixture.homeTeamId === 20563 &&
    fixture.awayTeamId === 20542 &&
    fixture.homeScore === 1 &&
    fixture.awayScore === 0 &&
    fixture.homeScorePen === null &&
    fixture.awayScorePen === null
  ) {
    return { ...fixture, homeScorePen: 3, awayScorePen: 2 };
  }

  // FRMF, Botola Pro D2 Matchday 4: Wydad Fès 4–0 USM Oujda on 18 October 2026.
  // https://botolapro.gestfootball.com/fr/p4765/
  if (
    fixture.id !== 1641186 ||
    fixture.competitionId !== 201 ||
    fixture.seasonYear !== 2026 ||
    fixture.statusCode !== 'FT' ||
    fixture.homeTeamId !== 3459 ||
    fixture.awayTeamId !== 17716 ||
    fixture.homeScore !== 4 ||
    fixture.awayScore !== 1
  ) {
    return fixture;
  }

  return { ...fixture, awayScore: 0, ...('awayScoreFt' in fixture ? { awayScoreFt: 0 } : {}) };
}
