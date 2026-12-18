# Recomp64 issue index

This index records issues affecting the catalog, data refresh and published site.

The [first release](https://github.com/TK22-26/recomp64/commit/e9e2afe4df78a5396b2508242f3b3d0122f514bb) reached [GitHub Pages](https://tk22-26.github.io/recomp64/) on December 12, 2026 UTC. The [first workflow run](https://github.com/TK22-26/recomp64/actions/runs/48933378656) refreshed the live data and deployed a validated snapshot. Browser checks on the public URL covered 388 detail views and covers, 344 repository links across the game pages, and 15 screen widths. The checks confirmed link destinations in the page markup. They do not establish project completeness or playability.

| Issue | Impact | Status |
| --- | --- | --- |
| [Controller cable and dot pattern](#controller-cable) | Visible header defect | Released and visually verified on Pages |
| [Matching and search](#title-matching) | Missed or ambiguous project links | Released and tested |
| [Discovery from recomp.fyi](#discovery-from-recompfyi) | Nicknames, missing platform tags and repositories with two project types | Implemented and tested locally |
| [Coverage and update limits](#coverage) | Possible false openings and stale data | Ongoing limitation |
| [Project classification](#project-classification) | Mismatched project types | Released and checked on all 388 game pages |
| [Automatic project types](#automatic-project-types) | Misleading badge on game cards | Released and checked on Pages |
| [Dashboard counts and listing dates](#dashboard-counts-and-listing-dates) | Incomplete candidate count and misleading dates | Released and checked on Pages |
| [Published asset check](#published-asset-check) | Single HTTP 503 during verification | Passed on repeat, cause unknown |
| [Finder eligibility](#finder-eligibility) | Games with work shown as suggestions | Released and verified on Pages |
| [Search focus after closing details](#search-focus-after-closing-details) | Keyboard navigation interrupted | Released and verified on Pages |

The [dashboard release](https://github.com/TK22-26/recomp64/commit/4900678a0ea7beb04a536ff36574a09cc0264f52) reached [Pages](https://github.com/TK22-26/recomp64/actions/runs/49137332767) on December 13, 2026. The published snapshot retained the 344 launch listings and the first addition. Live checks covered the type, owner and repository on [A Bug's Life](https://tk22-26.github.io/recomp64/#game/a-bugs-life), the chart filters, recently added navigation, 388 game dialogs and images, 345 repository links in the page markup, 13 dashboard widths and 15 catalog widths. Additional listing navigation used isolated browser data because only one addition had been published.

The [finder release](https://github.com/TK22-26/recomp64/commit/c9bccb130928d7efcd77d0b59d36a4118e4450fe) was [published on December 13, 2026](https://github.com/TK22-26/recomp64/actions/runs/49139226680). On [Pages](https://tk22-26.github.io/recomp64/#find), the full finder list and one complete Shuffle cycle each matched the 208 games with no listed project. The regional charts showed 163 of 296 North American titles with reported work, 17 of 85 Japan-only and zero of seven PAL titles without a North American release. These counts measure listings at that refresh. Project completion remains unknown. All 15 immediate shortcut checks retained search focus. Browser checks covered all 388 details, images, and 345 links in the markup. The removal of a newly listed game during an open finder session was verified using a [simulated refresh](../../../tests/hosted.cjs).

## Finder eligibility

On [the first dashboard](https://github.com/TK22-26/recomp64/commit/4900678a0ea7beb04a536ff36574a09cc0264f52), searching for A Bug's Life could suggest a game with a registered decompilation. This was a medium-impact discovery issue. The picker allowed decompilations and ports if it found no recompilation. The year chart included 48 titles with other work alongside 208 with no project. The new rule requires an empty project list, including when an entry is archived, unavailable or matched by title. The general catalog still needs to show all 388 games.

Local [finder checks](../../../tests/finder.cjs) compare every game ID with the games that have no project records. The [dashboard tests](../../../tests/dashboard.cjs) check A Bug's Life, status groups, regional counts, years and Shuffle. An initial regional test read an entire button instead of its numeric child. Targeting the individual labels fixed the test. In the checked snapshot, 133 North American, 68 Japan-only and seven PAL games without a North American release qualified. Private and undiscovered work can still be missed.

## Search focus after closing details

During Chromium checks of the new dashboard, pressing / just after closing a game intermittently lost focus. This was a low-severity keyboard defect. The [previous hosted version](https://github.com/TK22-26/recomp64/commit/4900678a0ea7beb04a536ff36574a09cc0264f52) lost focus on all 15 attempts when the shortcut was dispatched during the history change. The asynchronous dialog close listener restored the previous link even when the user had already moved focus. [The listener](../../../site/app.js) now restores focus only if the dialog is closed and focus is on the body. All 15 local attempts retained search focus. The sequence is covered by the [browser checks](../../../tests/browser.cjs).

## Published asset check

The first Chromium run of the dashboard checks immediately after deployment recorded one HTTP 503 in the console. The assertions for the charts and listings succeeded. The console entry did not identify a URL. The repeat run with HTTP status and URL logging passed alongside the full catalog checks. The published HTML, CSS and application script matched the release. No repeatable asset failure was identified. A temporary hosting or network response is possible. The impact observed was limited to a single failed check. Keep the request URL if the error returns.

## Automatic project types

On the [December 13 site](https://github.com/TK22-26/recomp64/actions/runs/49066818006), searching for A Bug's Life returned “Needs review”. This was a medium-impact display defect. The listing already carried the decomp type, but the badge logic replaced every automatically matched project's type with a prompt. Visitors had no review action. The [game cards](../../../site/app.js) now show the type and the detail view identifies automatic discovery. The [RetroReversing project](https://github.com/RetroReversing/a-bugs-life-n64-decomp) is also in the [registry](../../../data/projects.txt) so it persists across searches. The [dashboard checks](../../../tests/dashboard.cjs) cover a registered decomp and a synthetic automatic match. Automatic matches can still be incorrect.

## Dashboard counts and listing dates

On the same deployment the “No known recomp” tab showed just the 48 games with other work. A visitor looking for all games without a recompilation could miss 208 with no listing. This was a medium-impact navigation issue. The new label describes the subset. The dashboard and filter combine both groups, giving 256 of 388 in that snapshot. Browser checks compare each group, chart year and resulting list against the underlying records.

The initial snapshots had no first listing dates. Comparing repository names alone would label MoAttic/RageWarsDecomp as new when AbuN64/RageWarsDecomp changed owners. Both GitHub endpoints identified repository 1384524711. The [refresh](../../../tools/refresh.py) retains listing dates by game and repository ID. The launch comparison found 344 existing game and project pairs and one addition, A Bug's Life. [Tests](../../../tests/test_refresh.py) cover transfers, reappearance, incomplete history and shared repositories. The date is accurate to a catalog refresh. Work can exist before it is discovered.

## Controller cable

A visible step appeared in the upper-right cable in the first desktop preview. The screenshot showed an offset at the edge of the controller photo. The first layout layered a curved SVG extension on a rotated raster image. Separate positions depended on the rendered width, and the multiply blend left the background pattern visible through the shell.

[The header](../../../site/index.html) now places the photographed shell and one continuous cable curve in a shared coordinate system. The shell has its own clipping path. [The stylesheet](../../../site/style.css) positions the entire illustration together. Desktop inspection at double resolution and mobile inspection confirmed the clean connection and clear shell. Keep the shared geometry when changing responsive widths.

## Title matching

The initial discovery test for Bomberman 64 returned no match. The matcher consumed the final three characters of the normalized title as a platform suffix. [The backend](../../../tools/refresh.py) now checks a complete title before removing a console suffix. Keep the 1997 and Japan-only 2001 games separate. A second test found four results for the exact phrase “Bomberman 64” because separate search tokens could match a project name for Bomberman Hero. [Browser search](../../../site/app.js) now gives matching title phrases priority. The expected three matching titles pass. A test that expected eight priority games was corrected after checking all ten entries against the catalog.

The local preview also logged a failed cross-origin font preload under the file protocol. Removing that redundant preload retained local font loading and cleared the console. See [backend tests](../../../tests/test_refresh.py) and [browser checks](../../../tests/browser.cjs).

## Discovery from recomp.fyi

The [previous refresh](https://github.com/TK22-26/recomp64/blob/70aeba3529b68bd16f6888474f9abd82e41a4f5f/tools/refresh.py) could finish successfully and miss a project. GitHub search had to return the repository, its name had to contain the full title and a recognized suffix, and the metadata had to identify the platform. The link to recomp.fyi was only for visitors.

The [refresh](../../../tools/refresh.py) now checks the board's project index on every build. Its recent feed rotates too quickly for backfilling older projects. The index supplies the N64 game and project type. The refresh checks GitHub for repository identity, availability and supporting evidence. The [workflow summary](../../../.github/workflows/catalog.yml) separates uncertain suggestions from public listings. An unreadable or unexpectedly small index stops publication.

Three checks illustrate why both the board and the registry matter.

- [Caper64's manifest](https://github.com/TK22-26/Caper64/blob/HEAD/.recomp.json) confirms both a decompilation and a port. The catalog shows both badges with a single repository link and a single first listing date.
- [Damo's Yoshi's Story](https://github.com/damobeanrod/yoshis-story-recomp#readme) has a matching name but no platform in the GitHub description or topics at the time of review. [Its board page](https://recomp.fyi/game/yoshis-story-n64) supplies the N64 association.
- [PetalPact64's build notes](https://github.com/TK22-26/PetalPact64#build-from-source) describe the game-specific compiler. The board had no matching entry during review. The [registry](../../../data/projects.txt) preserves all three independently checked projects.

[Backend tests](../../../tests/test_refresh.py) exercise discovery of Caper64 and Damo's project without registry entries or GitHub search hits. [Browser checks](../../../tests/browser.cjs) verify links, labels and project types. A repository with several roles contributes one set of stars and tasks per game and appears once per game in the list of recent additions.

## Coverage

A missing tracker entry can make a game look unclaimed. The initial inventory identified 221 candidates. Additional public repositories were found, including Chopper Attack, Shadow Man and Wheel of Fortune. The catalog preserves a distinction between a possible opening and an unassigned task explicitly tagged by a repository. An owner account can represent multiple contributors. This is a discovery index, with no build or playability testing.

Discovery cannot establish absence. An automatically detected lead may disappear from later searches. Review and register it before treating it as permanent. If GitHub is unavailable or responds with a partial result, the workflow stops before deployment. The last site stays available and displays its check time. GitHub's inactivity policy and scheduling delays are described in the [operating notes](../../../README.md#refresh). The local data fetch and [simulated hosted refresh](../../../tests/hosted.cjs) have been exercised.

## Project classification

The first local build showed historical classification notes on game pages and combined older type labels with current projects. This could display a type with no corresponding project link. The notes and historical fields were removed from the site and source inventory. The catalog now derives types, search matches and availability directly from its current repository records. Keep the display and the linked records in sync when updating classifications.
