import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { TEAM_IDS } from '../src/lib/constants/canonical-ids';
import { getCountryNames } from '../src/lib/constants/country-names-i18n';
import { slugify } from '../src/lib/ingestion/slug';

// node --import tsx scripts/generate-national-squad-routes.ts <profile-snapshot.json> [--report-only]
// The snapshot is a complete inventory of indexable national profiles and their rendered identities.
// This script reads local files only. Existing assignments are retained on subsequent runs.
const outputPath = fileURLToPath(
  new URL('../src/lib/team/national-squad-routes.json', import.meta.url),
);

type Registry = Record<string, Record<string, number>>;

interface Profile {
  path: string;
  team_id: number | null;
  status: number;
  lang: string;
  heading: string | null;
  byline: string | null;
  national: boolean;
  flag_codes: string[];
  hydration_country_code: string | null;
  rendered_ok: boolean;
}

interface Snapshot {
  expected_count: number;
  profiles: Profile[];
}

const pinnedRoutes: Registry = {
  morocco: {
    men: TEAM_IDS.MOROCCO_MEN,
    women: TEAM_IDS.MOROCCO_WOMEN,
    'men-u23': TEAM_IDS.MOROCCO_MEN_U23,
  },
  algeria: {
    men: 1532,
    women: 18257,
    'men-u23': 10186,
    'men-u20': 11017,
    'men-u18': 19068,
    'men-u17': 21295,
  },
  tunisia: {
    men: 28,
    women: 14463,
    'men-u23': 20562,
    'men-u20': 11049,
    'men-u18': TEAM_IDS.TUNISIA_MEN_U18,
    'men-u17': 22930,
  },
};

/** Stable football association names where the common label differs from the display dictionary. */
const associationNames: Partial<Record<string, { slug?: string; names: string[] }>> = {
  AE: { names: ['UAE', 'United Arab Emirates'] },
  CD: { slug: 'dr-congo', names: ['Congo DR', 'DR Congo', 'Democratic Republic of the Congo'] },
  CG: { slug: 'congo', names: ['Congo', 'Republic of the Congo'] },
  CI: { names: ['Ivory Coast', "Côte d'Ivoire"] },
  CN: { names: ['China', 'China PR'] },
  CV: { names: ['Cape Verde', 'Cape Verde Islands', 'Cabo Verde'] },
  IE: { names: ['Ireland', 'Rep. of Ireland', 'Republic of Ireland'] },
  KG: { names: ['Kyrgyzstan', 'Kyrgyz Republic'] },
  KP: { names: ['North Korea', 'Korea DPR'] },
  KR: { names: ['South Korea', 'Korea Republic'] },
  MK: { names: ['North Macedonia', 'FYR Macedonia'] },
  MO: { names: ['Macau', 'Macao', 'Mação'] },
  SD: { slug: 'sudan', names: ['Sudan'] },
  SS: { slug: 'south-sudan', names: ['South Sudan'] },
  SX: { slug: 'sint-maarten', names: ['Sint Maarten'] },
  TR: { names: ['Turkey', 'Türkiye'] },
  US: { slug: 'united-states', names: ['USA', 'United States', 'United States of America'] },
  VC: {
    names: ['St. Vincent and the Grenadines', 'St. Vincent / Grenadines', 'St. Vincent / Gren.'],
  },
};

const ageMarker = /\bU[ -]?(\d{2})\b/gi;
const womenMarker = /\b(?:women(?:['’]s)?|female|w)\b/gi;
const cleanSegment = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const countryCode = /^[A-Z]{2}(?:-[A-Z]{3})?$/;

interface Association {
  slug: string;
  names: string[];
}

function knownAssociations(): Map<string, Association> {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const codes = [
    ...Array.from(alphabet, (first) => Array.from(alphabet, (second) => first + second)).flat(),
    'GB-ENG',
    'GB-NIR',
    'GB-SCT',
    'GB-WLS',
  ];
  const associations = new Map<string, Association>();
  for (const code of codes) {
    const displayName = getCountryNames(code)?.en;
    const override = associationNames[code];
    if (!displayName && !override?.slug) continue;
    const slug = override?.slug ?? slugify(displayName!);
    const names = (override?.names ?? [displayName!]).map(slugify);
    associations.set(code, { slug, names });
  }
  return associations;
}

function profileCategory(profile: Profile) {
  const title = profile.heading ?? '';
  const byline = profile.byline ?? '';
  const ages = [...title.matchAll(ageMarker)].map((match) => Number(match[1]));
  const women = [...title.matchAll(womenMarker)].length > 0 || /^women\b/i.test(byline);
  const men = /^men\b/i.test(byline);
  if (ages.length > 1 || (ages.length === 1 && (ages[0] < 13 || ages[0] > 23))) return null;
  const label = slugify(title.replace(ageMarker, ' ').replace(womenMarker, ' '));
  const gender = women ? 'women' : men ? 'men' : null;
  if (!label || !gender) return null;
  return { label, squad: ages.length ? `${gender}-u${ages[0]}` : gender };
}

function addRoute(registry: Registry, country: string, squad: string, id: number) {
  if (
    !cleanSegment.test(country) ||
    !cleanSegment.test(squad) ||
    !Number.isSafeInteger(id) ||
    id <= 0
  ) {
    throw new Error(`Invalid route: /team/${country}/${squad} (${id})`);
  }
  if (!Object.hasOwn(registry, country)) registry[country] = Object.create(null);
  const squads = registry[country];
  if (Object.hasOwn(squads, squad) && squads[squad] !== id) {
    throw new Error(`Protected route would change ID: /team/${country}/${squad}`);
  }
  squads[squad] = id;
}

function existingRegistry() {
  const registry: Registry = structuredClone(pinnedRoutes);
  if (existsSync(outputPath)) {
    const saved: Registry = JSON.parse(readFileSync(outputPath, 'utf8'));
    for (const [country, squads] of Object.entries(saved)) {
      for (const [squad, id] of Object.entries(squads)) addRoute(registry, country, squad, id);
    }
  }
  return registry;
}

function flatten(registry: Registry): [number, string][] {
  return Object.entries(registry).flatMap(([country, squads]) =>
    Object.entries(squads).map<[number, string]>(([squad, id]) => [
      id,
      `/team/${country}/${squad}`,
    ]),
  );
}

function formatRegistry(registry: Registry): string {
  const lines = Object.entries(registry)
    .sort(([left], [right]) => left.localeCompare(right, 'en'))
    .map(([country, squads]) => {
      const sorted = Object.fromEntries(Object.entries(squads).sort());
      return `  ${JSON.stringify(country)}: ${JSON.stringify(sorted)}`;
    });
  return `{\n${lines.join(',\n')}\n}\n`;
}

function generate(snapshot: Snapshot) {
  if (snapshot.expected_count !== snapshot.profiles.length || !snapshot.expected_count) {
    throw new Error(
      `Incomplete snapshot: ${snapshot.profiles.length}/${snapshot.expected_count} profiles`,
    );
  }
  const registry = existingRegistry();
  const before = new Map(flatten(registry));
  const associations = knownAssociations();
  const uncertain: { path: string; reason: string; heading: string | null; codes: string[] }[] = [];
  const pending: { id: number; country: string; squad: string }[] = [];
  const seen = new Set<number>();

  for (const profile of snapshot.profiles) {
    const { path, team_id: id, heading, flag_codes: flags } = profile;
    if (
      !profile.rendered_ok ||
      profile.status !== 200 ||
      profile.lang !== 'en' ||
      !profile.national ||
      !heading
    ) {
      uncertain.push({
        path,
        reason: 'Profile did not render successfully in English',
        heading,
        codes: flags,
      });
      continue;
    }
    if (id == null) {
      const route = path.match(/^\/en\/team\/([a-z0-9-]+)\/([a-z0-9-]+)$/);
      const known = route ? registry[route[1]]?.[route[2]] : undefined;
      if (known && !seen.has(known)) seen.add(known);
      else
        uncertain.push({
          path,
          reason: 'Unknown or duplicate existing scoped route',
          heading,
          codes: flags,
        });
      continue;
    }
    if (!path.endsWith(`-${id}`) || seen.has(id)) {
      uncertain.push({ path, reason: 'Missing or duplicate team ID', heading, codes: flags });
      continue;
    }
    seen.add(id);
    if (before.has(id)) continue;

    const category = profileCategory(profile);
    const codes = [
      ...new Set(flags.length ? flags : [profile.hydration_country_code ?? ''].filter(Boolean)),
    ];
    const matches = [...associations.values()].filter(
      (association) => category && association.names.includes(category.label),
    );
    const observed =
      codes.length === 1 && countryCode.test(codes[0]) ? associations.get(codes[0]) : null;
    const association = codes.length === 0 && matches.length === 1 ? matches[0] : observed;
    // CAF's match rounds identify the provider's "Congo Women" team as DR Congo.
    // https://www.cafonline.com/womens-football/news/women-s-football-second-round-of-olympic-qualifiers-gets-underway/
    const verifiedDrCongoWomen =
      id === 22716 &&
      codes[0] === 'CD' &&
      category?.label === 'congo' &&
      category.squad === 'women';
    if (
      !category ||
      !association ||
      (!association.names.includes(category.label) && !verifiedDrCongoWomen)
    ) {
      uncertain.push({ path, reason: 'Country or squad identity is ambiguous', heading, codes });
      continue;
    }
    pending.push({ id, country: association.slug, squad: category.squad });
  }

  const duplicates: { path: string; id: number; incumbent: number }[] = [];
  for (const { id, country, squad } of pending.sort((a, b) => a.id - b.id)) {
    const incumbent = registry[country]?.[squad];
    const leaf = incumbent ? `${squad}-${id}` : squad;
    addRoute(registry, country, leaf, id);
    if (incumbent) duplicates.push({ id, incumbent, path: `/team/${country}/${leaf}` });
  }

  const routes = flatten(registry);
  if (new Set(routes.map(([id]) => id)).size !== routes.length) {
    throw new Error('The generated registry assigns an ID more than once');
  }
  return {
    registry,
    report: {
      profiles: snapshot.profiles.length,
      paths: routes.length,
      countries: Object.keys(registry).length,
      duplicates,
      uncertain,
    },
  };
}

const [snapshotFile, mode] = process.argv.slice(2);
if (!snapshotFile || (mode !== undefined && mode !== '--report-only')) {
  throw new Error(
    'Usage: tsx scripts/generate-national-squad-routes.ts <profile-snapshot.json> [--report-only]',
  );
}
const snapshot: Snapshot = JSON.parse(readFileSync(snapshotFile, 'utf8'));
const { registry, report } = generate(snapshot);
console.log(JSON.stringify(report, null, 2));
if (report.uncertain.length) process.exitCode = 1;
else if (mode !== '--report-only') writeFileSync(outputPath, formatRegistry(registry));
