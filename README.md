# Recomp64

[Browse Recomp64](https://tk22-26.github.io/recomp64/) to find recompilations, decompilations, ports and open tasks for all 388 retail Nintendo 64 games.

For offline browsing, download the repository and open [site/index.html](site/index.html) directly. The local copy includes a snapshot and all display assets. The hosted catalog receives new data twice a day.

## Reading the catalog

- **Open candidates** have no listed project in this catalog. Verify alternate names, private work and community announcements before starting.
- **Other work only** covers games with a decompilation or port and no listed recompilation. **No recomp listed** combines this group and open candidates.
- **Help wanted** links open, unlocked, unassigned GitHub issues tagged “help wanted” or “good first issue” on non-archived repositories. Check availability with the maintainers. Broader unassigned-issue searches are available per repository.
- **With projects** counts games with public repositories. More than one project can share an owner. One repository can serve multiple games. Stars are summed by game. Recent activity uses the GitHub push time. Neither is a playability rating.

[Find a game](https://tk22-26.github.io/recomp64/#find) shows every game with zero listed projects. Any known work, including a port, decompilation, archived project, unavailable repository or automatic match, excludes a title. Use the regional bars, release year, priority picks and title search to narrow the list. The URL retains those filters and the selected sort order. **Shuffle** opens a random game from those results.

The dashboard uses the same zero-project rule for the year chart and suggested game. Select a status, region or year to replace the current catalog filters. The regional bars show the share of all games in each release group with and without reported work. Work reported includes projects at any stage. Completion is not tracked. Collapse the dashboard to return to the original layout.

**Recently added** shows up to ten public projects first listed since launch, newest first. Each entry opens the game and its repositories. A repository that contains both a decompilation and a port shows both badges. Its project count, stars, tasks and listing date count once per game.

**Found via recomp.fyi** and **Matched by title** identify automatic listings from the N64 board and GitHub search respectively. Game details link to the matching board page when there is a single unambiguous link.

The list view shows owners and last push dates. Open a title to see each team and repository by type. Saved games and view preferences are stored locally in that browser. The local preview copies titles. Hosted pages copy shareable game links.

## Refresh

[The workflow](.github/workflows/catalog.yml) requests a fresh snapshot at 00:17 and 12:17 UTC. GitHub Actions can delay scheduled jobs. GitHub disables schedules on public repositories after 60 days of inactivity. See [scheduled event behavior](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule). Keep the repository maintained and check the timestamp on the site. After 36 hours the page flags stale data.

Python 3.11+ and GitHub CLI refresh repository identities, stars, dates, archive status and issue links. Discovery runs during the build. Visitors do not need to connect to GitHub or recomp.fyi to browse the snapshot.

1. The reviewed [registry](data/projects.txt) takes priority, including after a repository changes owners. A missing registered repository stays listed as unavailable.
2. The refresh reads the [project index](https://recomp.fyi/data/projects.json) behind [recomp.board](https://recomp.fyi/games/n64). It checks N64 listings with a full, normalized retail title, a supported project type and a GitHub repository link. It looks up repositories directly when GitHub search missed them. An automatic listing needs the title in the GitHub name or description and evidence of the type in the name, description or topics. The board supplies the platform, so a nickname or missing N64 tag can still work. The catalog stores GitHub metadata and links back to the board. See the [board's terms](https://recomp.fyi/#terms).
3. GitHub search still requires a full title and project suffix in the repository name plus an N64 signal. It checks up to four pages per query, sorted by update time. Both automatic paths skip private, archived and forked repositories.

The Actions run summary lists unconfirmed board matches and GitHub descriptions with a full game title, an explicit N64 reference and a project type. These suggestions stay out of the published data until verified. The refresh does not scan READMEs. To keep an independently checked project, add its game ID, type and GitHub owner/repository to the registry. Repeat the repository under each applicable type or game. Automatic listings can disappear if their source changes.

Game IDs are stable across refreshes. [data/games.json](data/games.json) stores the editable inventory. [data/covers.json](data/covers.json) maps the same IDs to the source artwork. [tools/refresh.py](tools/refresh.py) replaces the browser snapshot only after gathering the data. It retries the board request and stops if the index is unreadable or covers fewer than 100 retail titles. A failed build or validation leaves the previous deployment in place. Only the site folder is included in the Pages artifact. Browsers on the hosted site check for a fresh deployment every 15 minutes once their snapshot is 11 hours old. The local file stays offline.

Each hosted refresh reads the previously published snapshot and carries forward the first listing date for each game ID and GitHub repository ID. This preserves dates through transfers, renames and temporary absences. The initial history comes from the [launch](https://github.com/TK22-26/recomp64/actions/runs/48933378656) and the [next published snapshot](https://github.com/TK22-26/recomp64/actions/runs/49066818006). An unavailable or malformed history blocks deployment. Local refreshes default to the included snapshot. Use `--previous PATH` with a downloaded copy of the published `catalog.js` to bring in the latest history.

Run the checks and refresh from this folder with a signed-in GitHub CLI.

```powershell
python -m unittest discover -s tests -v
python tools/refresh.py --review .review/candidates.md
python tools/validate.py
node --check site/app.js
```

The optional `--review PATH` writes a Markdown report for maintainers. Browser tests use Node, Playwright 1.61.1 and Chromium.

```powershell
npm install --no-save --package-lock=false playwright@1.61.1
npx playwright install chromium
node tests/browser.cjs
node tests/dashboard.cjs
node tests/finder.cjs
node tests/hosted.cjs
```

## Deployment

GitHub Pages serves the validated site artifact. The [Actions dashboard](https://github.com/TK22-26/recomp64/actions/workflows/catalog.yml) shows the latest refresh and deployment. The workflow runs on the default branch with the repository variable `PUBLISH_CATALOG` set to `true` and GitHub Actions selected as the Pages source. Manual dispatch is also available. Only the deployment job gets Pages and identity permissions. The hosted site uses no visitor credentials or analytics.

## Credits

The catalog groups 296 North American releases, seven other PAL releases and 85 Japan-only games. The retail scope excludes prototypes and later aftermarket titles. Project discovery uses public GitHub records and [recomp.board](https://recomp.fyi/games/n64) by neurocontrarian. For further reading, see [Recompendium](https://recompendium.com/en/consola/n64/) and [RecompLauncher](https://recomplauncher.com/).

The [controller photograph](https://commons.wikimedia.org/wiki/File:N64-Controller-Gray.jpg) is by Evan-Amos. Box thumbnails come from the [Libretro N64 box art archive](https://github.com/libretro-thumbnails/Nintendo_-_Nintendo_64/tree/ff0badea277f2d2d15e9008b04f1a0fd6abc40a3/Named_Boxarts). Game artwork and trademarks remain with their respective owners. No game binaries or save files are included. The Geist, Geist Mono and Space Grotesk font licenses are alongside the fonts.

See [development issues and limitations](docs/development/issues/README.md) and [design notes](docs/design.md).
