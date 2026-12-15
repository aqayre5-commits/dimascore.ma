import { afterEach, describe, expect, it, vi } from 'vitest';
import { getTranslations } from 'next-intl/server';
import type { Locale } from '@/lib/i18n/config';
import { buildPlayerMeta } from '@/lib/seo/hub-metadata';
import { buildPlayerMetaForPilot } from '@/lib/seo/player-title-pilot';

vi.mock('@/lib/seo/player-title-pilot-cohort.json', () => ({
  default: { playerIds: [901] },
}));

vi.mock('next-intl/server', () => ({
  getTranslations: vi.fn(async ({ locale }: { locale: Locale }) => {
    const labels = { en: 'Defender', fr: 'Défenseur', ar: 'مدافع' };
    return () => labels[locale];
  }),
}));

const flag = 'DIMASCORE_PLAYER_TITLE_PILOT_PREVIEW';
const member = {
  playerId: 901,
  indexable: true,
  player: 'Test Player',
  club: 'Test Club',
  locale: 'en',
  position: 'Defender',
} as const;

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe('player title pilot', () => {
  it.each(['en', 'fr', 'ar'] as const)(
    'leaves %s controls byte-for-byte unchanged',
    async (locale) => {
      vi.stubEnv(flag, 'true');
      const control = { ...member, locale, playerId: 902 };
      expect(await buildPlayerMetaForPilot(control)).toEqual(buildPlayerMeta(control));
      expect(getTranslations).not.toHaveBeenCalled();
    },
  );

  it.each([undefined, 'false', '1'])(
    'is off unless the preview flag is true (%s)',
    async (value) => {
      vi.stubEnv(flag, value);
      expect(await buildPlayerMetaForPilot(member)).toEqual(buildPlayerMeta(member));
      expect(getTranslations).not.toHaveBeenCalled();
    },
  );

  it('leaves a noindexed cohort page unchanged', async () => {
    vi.stubEnv(flag, 'true');
    const noindex = { ...member, indexable: false };
    expect(await buildPlayerMetaForPilot(noindex)).toEqual(buildPlayerMeta(noindex));
    expect(getTranslations).not.toHaveBeenCalled();
  });

  it.each([
    ['en', 'Test Player', 'Test Club', 'Test Player – Defender, Test Club'],
    ['fr', 'Test Player', 'Test Club', 'Test Player – Défenseur, Test Club'],
    ['ar', 'لاعب تجريبي', 'نادي تجريبي', 'لاعب تجريبي – مدافع، نادي تجريبي'],
  ] as const)('uses verified facts for all %s member URLs', async (locale, player, club, title) => {
    vi.stubEnv(flag, 'true');
    const input = { ...member, locale, player, club };
    const result = await buildPlayerMetaForPilot(input);
    expect(result.title).toBe(title);
    expect(result.description).toBe(buildPlayerMeta(input).description);
  });

  it('omits blank or unrecognized facts without leaving separators', async () => {
    vi.stubEnv(flag, 'true');
    const input = { ...member, club: '  ', position: 'Unknown' };
    expect(await buildPlayerMetaForPilot(input)).toEqual({
      title: 'Test Player',
      description: buildPlayerMeta(input).description,
    });
    expect(getTranslations).not.toHaveBeenCalled();
  });

  it('keeps the full name if the extra details would make the title too long', async () => {
    vi.stubEnv(flag, 'true');
    const player = 'A Player With An Especially Long Full Name That Must Remain Intact';
    const input = { ...member, player };
    const result = await buildPlayerMetaForPilot(input);
    expect(result.title).toBe(player);
    expect(result.description).toBe(buildPlayerMeta(input).description);
  });
});
