# Recomp64 issue index

This index records issues affecting the catalog, data refresh and published site.

The [first release](https://github.com/TK22-26/recomp64/commit/e9e2afe4df78a5396b2508242f3b3d0122f514bb) reached [GitHub Pages](https://tk22-26.github.io/recomp64/) on December 12, 2026 UTC. The [first workflow run](https://github.com/TK22-26/recomp64/actions/runs/48933378656) refreshed the live data and deployed a validated snapshot. Browser checks on the public URL covered 388 detail views and covers, 344 repository links across the game pages, and 15 screen widths. The checks confirmed link destinations in the page markup. They do not establish project completeness or playability.

| Issue | Impact | Status |
| --- | --- | --- |
| [Controller cable and dot pattern](#controller-cable) | Visible header defect | Released and visually verified on Pages |
| [Matching and search](#title-matching) | Missed or ambiguous project links | Released and tested |
| [Coverage and update limits](#coverage) | Possible false openings and stale data | Ongoing limitation |
| [Project classification](#project-classification) | Mismatched project types | Released and checked on all 388 game pages |
| [Automatic project types](#automatic-project-types) | Misleading badge on game cards | Released and checked on Pages |
| [Dashboard counts and listing dates](#dashboard-counts-and-listing-dates) | Incomplete candidate count and misleading dates | Released and checked on Pages |
| [Published asset check](#published-asset-check) | Single HTTP 503 during verification | Passed on repeat, cause unknown |

The [dashboard release](https://github.com/TK22-26/recomp64/commit/4900678a0ea7beb04a536ff36574a09cc0264f52) reached [Pages](https://github.com/TK22-26/recomp64/actions/runs/49137332767) on December 13, 2026. The published snapshot retained the 344 launch listings and the first addition. Live checks covered the type, owner and repository on [A Bug's Life](https://tk22-26.github.io/recomp64/#game/a-bugs-life), the chart filters, recently added navigation, 388 game dialogs and images, 345 repository links in the page markup, 13 dashboard widths and 15 catalog widths. Additional listing navigation used isolated browser data because only one addition had been published.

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

## Coverage

A missing tracker entry can make a game look unclaimed. The initial inventory identified 221 candidates. Additional public repositories were found, including Chopper Attack, Shadow Man and Wheel of Fortune. The catalog preserves a distinction between a possible opening and an unassigned task explicitly tagged by a repository. An owner account can represent multiple contributors. This is a discovery index, with no build or playability testing.

GitHub search cannot establish absence. An automatically detected lead may disappear from later searches. Review and register it before treating it as permanent. If GitHub is unavailable or responds with a partial result, the workflow stops before deployment. The last site stays available and displays its check time. GitHub's inactivity policy and scheduling delays are described in the [operating notes](../../../README.md#refresh). The local data fetch and [simulated hosted refresh](../../../tests/hosted.cjs) have been exercised.

## Project classification

The first local build showed historical classification notes on game pages and combined older type labels with current projects. This could display a type with no corresponding project link. The notes and historical fields were removed from the site and source inventory. The catalog now derives types, search matches and availability directly from its current repository records. Keep the display and the linked records in sync when updating classifications.
