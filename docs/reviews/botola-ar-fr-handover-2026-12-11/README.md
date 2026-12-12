# Botola Pro Arabic and French review

## Baseline and recommendation evidence

The review starts at deployed DimaScore source `9533e1155e2c829a517d5a51e57a8e148b3177e1`. Its production checks covered the Arabic season calendar and legacy URL behavior. The tracker release preceding it was `920e2cdb`. The GitHub default branch diverges from the deployed source. The PR uses a separate review base at the deployed commit so its diff isolates this handover.

The [recommendations register](recommendations.csv) preserves all 62 original rows and their 19 fields, including all 46 older task IDs, titles and statuses. The additional review columns identify implementation, baseline evidence, validation gaps and conditional work. The master handover archive remains the source of the complete research evidence, including the keyword-to-page mapping, 41 link rules, 39 anchor templates, 30 acceptance checks, 249 proposed AI prompts and three observed tests. Public retrieval occurrences and historical keyword reports retain their original dates and purposes.

The saved GSC baseline was collected on 10 December 2026 from `sc-domain:dimascore.ma` for Web search, 8 September to 7 December 2026. It includes a Morocco-filtered Arabic programme query and a query/page report. The baseline supports preserving the season programme intent. Refresh the query/page join on the same property and filters before interpreting an outcome. Raw query metrics remain in the supplied research evidence.

A fresh read-only URL Inspection on 11 December confirmed that Google indexed and selected the current Arabic calendar as its canonical. Its last reported crawl was the same day by Googlebot smartphone. Google reported the current Arabic and French season Tracker URLs and the former localized French alias as unknown. The property’s two existing sitemap index records reported success. The Pages report includes redirect, duplicate-canonical, discovered and crawled exclusions. Those property-wide categories do not establish individual Botola causes. Core Web Vitals had insufficient field data on mobile and desktop. The separate Web performance baseline for 10 September through 9 December used a page path containing `/morocco/botola-pro` across countries. That filter differs from the earlier Morocco-filtered query report.

## Page ownership and URL behavior

| User intent | Owner beneath `/{locale}/football/morocco/botola-pro` |
| --- | --- |
| League identity and participating clubs | Overview and its localized Teams fragment |
| Weekly fixtures, results and unconfirmed kickoffs | `/fixtures` and existing `matchweek` selector state |
| Dates for the 2026/27 season | `/2026/calendar` |
| A specific round with real fixtures | `/{year}/round/{round}` |
| Current standings and player rankings | `/standings` and `/stats` |
| Rank comparison | `/tracker?season={year}`, with comparison parameters treated as state |
| A historical edition | `/{year}` and data-backed edition services |

The Arabic and French programme shows the published date index and its own season copy. Its main round links open the applicable season’s Fixtures view with the round selected. A separate ordinary link exposes each published exact-round URL. The Fixtures view owns the live match list. A calendar link appears below it for the supported edition. The revised calendar retains the Arabic title, description and visible copy. French retains its calendar metadata and uses current, concise visible copy.

Botola inherits the six-tab layout and existing match, team, player and TV service contracts. The football namespace covers all three existing Botola competition locales so the alternates and legacy routes remain coherent. The two former localized Tracker paths remain redirect inputs. Rankings with unpublished data stay unavailable, and the statistical headings describe supported metrics.

The [route inventory](route-inventory-audit.json) supplies 253 source/target pairs from the handover. The route-only resolver check evaluated those pairs with a fixture-backed inventory substitute. It confirmed direct redirects and target admission for that test input. It does not attest to live HTTP availability of every historical row. The four 2025 round 37 fixtures are the 2025/26 first-division promotion and retention playoffs. The existing round documents use مباريات السد in Arabic and Barrages d’accession et de maintien in French. The archive URL and legacy redirects remain in place. [Federation first-leg programme](https://prod-media.frmf.ma/media/Programme-actualis%C3%A9-6a57f4ee8eee2835909652.pdf) · [Federation return-leg programme](https://prod-media.frmf.ma/media/Programme-des-matchs-barrages-retour-6a5e57405b83e721273655.pdf)

## Tracker chart and sharing

- The rank chart starts with the top four clubs from the latest standings snapshot of the selected season. Bottom four and custom picks from the season’s roster are available in Arabic, French and English. The chart uses right-to-left chronology in Arabic.
- On the Arabic and French Tracker, the selected round determines the chart endpoint, optional table and exact-round link. The table includes matches played, points and rank movement. First-round deltas and deltas without a consecutive earlier snapshot display an em dash.
- Arabic and French comparison links restore supported clubs, round and the visible range. Older points-chart links open the same clubs and round in the rank chart. The season document owns the canonical and language alternatives.
- Arabic and French exports capture the page’s light or dark theme when the share dialog opens. Portrait, square, story and landscape use the same chart composition, crest-only legend and theme in PNG and SVG. Native file sharing uses the generated PNG. Copying a comparison link retains the displayed selection. Hosted social images and immutable public snapshots need a separate storage decision.

## Localized paths and English coverage

The English Botola Pro root stays `/en/football/morocco/botola-pro`. The French root is `/fr/football/maroc/botola-pro` and the Arabic root is `/ar/كرة-القدم/المغرب/البطولة-الاحترافية`. The localized path map covers fixture, standings, statistics, Tracker, calendar, exact round and archived service URLs. It supplies the same destinations to navigation, redirects, canonicals, hreflang and sitemap generation. Numeric seasons and rounds and shared Tracker comparison parameters retain their existing meanings. The new Tracker slugs prevent a redirect loop for visitors whose browsers cached the former localized Tracker redirects.

The English pages use the handover's search-intent owners. Overview describes Morocco's top division and links its teams, Fixtures covers matches and results, Standings covers the league table, and Stats covers scorers and assists. The season calendar and matchweek pages use the same data and round navigation in all three languages. Tracker retains its existing English title and copy. English terminology is based on the translated research intents and public examples from FotMob and Score.ma. The Arabic and French research findings and observed SERPs remain in the original register. Comparable English rankings and query performance still require a separate measurement.

## Verification and release

The four-club update passed 1,649 unit tests and a production-mode webpack build. The read-only local preview returned 42 successful documents across Arabic, French and English. Eleven legacy URLs reached their destinations in one hop. Ten used 301 responses and the seasonless round alias kept its 307. The preview verified raw titles, descriptions, H1s, robots, season canonicals, reciprocal hreflang with Arabic as `x-default`, query preservation, and the calendar and round links.

The browser checked Top four, Bottom four and custom selection in each language. The Arabic and French previews preserved round navigation, range settings, existing comparison links and copying the current comparison. All 32 Arabic and French PNG/SVG downloads covered the two page themes and four image formats. A browser test intercepted native sharing and verified that its PNG matched the download. The English preview retained its standings and results layout.

### Earlier preview evidence

Run the normal unit and TypeScript checks from this checkout. Provider API calls in the unit suite are mocked.

```sh
CF_BUILD_NO_DB=1 API_FOOTBALL_KEY=unit-test-only npm test
node_modules/.bin/tsc --noEmit --incremental false
git diff --check
```

The integrated suite passed 1,644 tests, TypeScript and the Next.js webpack build. [Preview HTTP evidence](preview-http-audit.json) covers 25 Arabic, French and English documents and seven one-hop legacy 301s with 200 destinations. Raw head fields, season canonicals, reciprocal language alternatives and the two contextual calendar links were checked. The seasonless legacy round alias retains its temporary current-season redirect and reached the 2026 round in one hop. The preview static sitemap contained 258 unique Botola URLs and no sampled legacy competition or French Tracker URLs. The current Stats page remains discoverable through ordinary links. Its sitemap listing still requires stored nonzero leaderboard data.

The route-only inventory audit passed 253 resolver cases. The local browser rendered the Arabic and French chart exports in all eight locale-format combinations at the expected pixel dimensions and generated both PNG and SVG links. The French browser showed the comparison link success message. The Arabic chart restored its points, club and selected-round state and exposed three matching table rows. At 390px the Arabic viewport and document widths both measured 390px. The Arabic calendar round 9 link opened Fixtures with four match rows. An earlier fresh load briefly showed the calendar’s no-data fallback, so include a cold-cache check in the release preview. The preview browser restricted saving the generated data URL, so browser download persistence and native system sharing remain release QA.

Before production approval, verify the final server response and raw HTML for each locale and representative current and historical services. Follow old hrefs once to their final target, check direct redirect status and query preservation, and compare canonical, reciprocal hreflang, robots and sitemap paths. Include Arabic mobile, French desktop, historical rank charts and PNG/SVG downloads. Test Teams language switching in a new tab, and verify a season calendar link opens the intended round’s match list.

After an approved release, compare a bounded crawl to the baseline, then review canonical selection, indexing, search performance and real user paths. Use equivalent periods, consistent property dimensions and comparable matchday context. Log AI observations separately. Use free tools and leave sitemap submission and indexing requests outside this review.

Rollback is a deployment of the prior tested Worker source. Restore the previous serving build, then verify canonical, redirect, sitemap, locale-switch and shared Tracker behavior before invalidating only the affected cached HTML. Since clients can cache permanent redirects, include a check of the affected legacy entry points during rollback rehearsal.

## Initial Tracker V3 preview screenshots

[Arabic mobile sharing](tracker-ar-mobile-share.jpg) · [French desktop chart](tracker-fr-chart.jpg)

![French desktop Tracker chart with three clubs](tracker-fr-chart.jpg)

## Decisions still open

The task register retains unsettled GSC coverage and current controlled SERP verification, independent documents for postponed matches and TV rights, wider country rollout, editorial capacity, and optional hosted sharing infrastructure. They require the evidence or product decision named in their rows. The review branch adds no production deployment, indexing request or GSC sitemap submission.
