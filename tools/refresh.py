"""Discover N64 projects via GitHub and recomp.fyi and refresh GitHub metadata."""
import argparse
import json
import re
import subprocess
import time
import unicodedata
from collections import defaultdict
from datetime import datetime, timezone
from http.client import IncompleteRead
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
SITE = ROOT / "site"
LAUNCHED = "2026-12-12T04:57:39Z"
KINDS = ("recomp", "decomp", "port")
REPO = re.compile(r"[A-Za-z0-9][A-Za-z0-9-]{0,38}/(?!\.{1,2}$)[A-Za-z0-9_.-]{1,100}")
BOARD_URL = "https://recomp.fyi/data/projects.json"
BOARD_PAGE = re.compile(r"/game/[a-z0-9-]+-n64(?:-q[0-9]+)?")
PROJECT_TERMS = {"recomp": r"recomp(?!ress|ut)", "decomp": r"decomp(?!ress)|disassembl|reconstructed source",
                 "port": r"\bports?\b|(?:pc|source)port"}
NON_PROJECT = re.compile(r"\b(?:recipe|template|romhacks?|no code at all|level editor|randomizer for|"
                         r"binutils|tools? for|mod for|base for making|build scripts for)\b", re.I)
QUERIES = ("N64 recomp", "N64 decomp", "N64Recomp", "N64 decompilation", "N64 recompilation",
           '"Nintendo 64" recompilation', '"Nintendo 64" decompilation', "N64 native port",
           "N64 source port", "topic:n64recomp", "N64 recompiled")
ASSET_REV = "ff0badea277f2d2d15e9008b04f1a0fd6abc40a3"


def load_inventory():
    games = json.loads((DATA / "games.json").read_text(encoding="utf8"))
    covers = json.loads((DATA / "covers.json").read_text(encoding="utf8"))
    if len(games) != 388 or len({g["title"] for g in games}) != 388 or len(set(covers.values())) != 388:
        raise ValueError("Inventory or cover list is incomplete")
    for idx, game in enumerate(games, 1):
        if game["id"] != idx or game["region"] not in ("NA", "JP", "PAL") or not 1996 <= game["year"] <= 2002:
            raise ValueError(f"Invalid N64 inventory row {idx}")
        game["cover"] = covers[str(idx)]
        game["projects"] = []
    return games


def registry():
    result = defaultdict(list)
    for line in (DATA / "projects.txt").read_text(encoding="utf8").splitlines():
        if not line or line.startswith("#"):
            continue
        idx, kind, *repos = line.split()
        if kind not in KINDS or not 1 <= int(idx) <= 388 or not repos:
            raise ValueError(line)
        for name in repos:
            if not REPO.fullmatch(name) or (int(idx), kind) in result[name]:
                raise ValueError(name)
            result[name].append((int(idx), kind))
    return result


def api(endpoint, optional=False):
    for attempt in range(3):
        result = subprocess.run(["gh", "api", "--method", "GET", endpoint], capture_output=True, timeout=60)
        if not result.returncode:
            return json.loads(result.stdout)
        if optional and b"HTTP 404" in result.stderr:
            return None
        if attempt < 2:
            time.sleep(15 * (attempt + 1))
    raise RuntimeError(f"GitHub request failed for {endpoint}: {result.stderr.decode()[:180]}")


def discover():
    repos = {}
    page_count = 0
    for term in QUERIES:
        for page in range(1, 5):
            if page_count:
                time.sleep(2.2)
            page_count += 1
            params = urlencode(dict(q=term + " is:public", per_page=100, page=page, sort="updated"))
            response = api("search/repositories?" + params)
            if response.get("incomplete_results"):
                raise ValueError("GitHub returned partial search results")
            for repo in response["items"]:
                if repo["private"] is False:
                    repos[repo["full_name"].lower()] = repo
            if page * 100 >= response["total_count"]:
                break
    if len(repos) < 100:
        raise ValueError("Unexpected drop in N64 search coverage")
    print(f"Inspected {len(repos)} GitHub search results")
    return repos


def fold(title):
    text = unicodedata.normalize("NFKD", title.lower().replace("⅓", "13"))
    return re.sub(r"[^a-z0-9]", "", text)


def board_candidates(games, doc):
    """Use the board as a directory. Only look up public GitHub repository roots."""
    if not isinstance(doc, dict) or not isinstance(doc.get("projects"), list):
        raise ValueError("Invalid recomp.fyi project index")
    titles = {fold(g["title"]): g["id"] for g in games}
    candidates = defaultdict(set)
    pages = defaultdict(set)
    for row in doc["projects"]:
        if not isinstance(row, dict) or row.get("system") != "N64" or row.get("repoStatus") != "ok":
            continue
        kind, title, url = row.get("type"), row.get("game"), row.get("repo")
        if kind not in KINDS or not isinstance(title, str) or not isinstance(url, str):
            continue
        idx = titles.get(fold(title))
        if not idx or not url.startswith("https://github.com/"):
            continue
        name = url.removeprefix("https://github.com/").removesuffix("/").removesuffix(".git")
        if not REPO.fullmatch(name):
            continue
        candidates[name.lower()].add((idx, kind))
        page = row.get("page")
        if isinstance(page, str) and BOARD_PAGE.fullmatch(page):
            pages[idx].add(page)
    # Never guess between two different board pages with the same title.
    return candidates, {idx: next(iter(paths)) for idx, paths in pages.items() if len(paths) == 1}


def discover_board(games):
    request = Request(BOARD_URL, headers={"User-Agent": "Recomp64/1.0 (+https://github.com/TK22-26/recomp64)"})
    for attempt in range(3):
        try:
            with urlopen(request, timeout=30) as response:
                doc = json.loads(response.read(32 * 1024 * 1024))
            candidates, pages = board_candidates(games, doc)
            count = len({idx for roles in candidates.values() for idx, _ in roles})
            if count < 100:
                raise ValueError(f"Unexpected drop in recomp.fyi coverage ({count} retail titles)")
            for idx, page in pages.items():
                games[idx - 1]["board"] = page
            print(f"Checked recomp.fyi for {count} retail titles, {len(candidates)} GitHub repositories")
            return candidates
        except (OSError, IncompleteRead, ValueError) as error:
            if attempt == 2:
                raise RuntimeError(f"Could not read recomp.fyi: {error}") from error
            time.sleep(5 * (attempt + 1))


def title_phrase(text):
    # Keep word boundaries in prose. The compact form is useful for repository names.
    return " " + " ".join(fold(word) for word in re.findall(r"[^\W_]+", text)) + " "


def matching_titles(text, titles):
    # Snowboard Kids 2 alone isn't evidence for the original Snowboard Kids.
    hits = [title for title in titles if title in text]
    return [titles[t] for t in hits if not any(t != other and t in other for other in hits)]


def board_review_reason(repo, idx, kind, titles):
    """The board supplies the platform. Check the title and type on GitHub itself."""
    name, desc = repo["name"], repo.get("description") or ""
    if NON_PROJECT.search(desc):
        return "Possible guide, tool or mod"
    if not any(idx in matching_titles(fold(field), titles) for field in (name, desc)):
        return "Check the game title"
    text = " ".join([name, desc, *repo.get("topics", [])]).lower()
    if not re.search(PROJECT_TERMS[kind], text):
        return "Project type unclear"
    return None


def description_matches(repo, titles):
    """Review only. A description can also refer to a tool or mod for a game."""
    desc = (repo.get("description") or "").lower()
    if (repo["private"] or repo["fork"] or repo["archived"] or NON_PROJECT.search(desc) or
            not re.search(r"\b(?:n64|nintendo[ -]?64)\b", desc) or
            not any(re.search(pattern, desc) for pattern in PROJECT_TERMS.values())):
        return []
    return matching_titles(title_phrase(desc), titles)


def possible_match(repo, titles):
    # Only a whole game title in the repo name with an explicit N64 signal.
    # A match is always a lead. It never becomes a reviewed mapping automatically.
    if repo["private"] or repo["fork"] or repo["archived"]:
        return None
    name = repo["name"]
    desc = " ".join([name, repo.get("description") or "", *repo.get("topics", [])]).lower()
    if not re.search(r"n64|nintendo[ -]?64", desc):
        return None
    if re.search(r"\b(?:ps[12x]|gamecube|dreamcast version|arcade version|romhack|template)\b", desc):
        return None
    slug = re.sub(r"^(?:n64|nintendo64)", "", fold(name))
    match = re.fullmatch(r"(.{4,}?)(recomp|decomp|recompiled|decompiled|recompilation|decompilation|pcport|sourceport)(?:n64)?", slug)
    if not match:
        return None
    title, suffix = match.groups()
    # Try the exact name first. The last three characters of Bomberman64 also spell n64.
    if title not in titles:
        title = re.sub(r"(n64|nintendo64)$", "", title)
    if title not in titles:
        return None
    kind = "port" if suffix.endswith("port") else suffix[:6]
    return titles[title], kind


def metadata(repo):
    name = repo["full_name"]
    if repo["private"] is not False or not REPO.fullmatch(name):
        raise ValueError("Repository must be public and have a valid name")
    pushed = repo["pushed_at"]
    if pushed:
        datetime.fromisoformat(pushed)
    return {"repo": name, "repoId": int(repo["id"]), "pushed": pushed, "stars": int(repo["stargazers_count"]),
            "archived": bool(repo["archived"]), "issues": bool(repo["has_issues"])}


def add_project(games, project, roles):
    """Keep one listing (and one set of stars, tasks and dates) per game/repository."""
    for idx, kind in roles:
        projects = games[idx - 1]["projects"]
        existing = next((p for p in projects if p["repo"].lower() == project["repo"].lower() or
                         ("repoId" in project and p.get("repoId") == project["repoId"])), None)
        if not existing:
            projects.append(dict(project, kind=kind))
            continue
        kinds = {existing["kind"], *existing.get("additionalKinds", []), kind}
        if len(kinds) > 1:
            ordered = sorted(kinds, key=KINDS.index)
            existing.update(kind=ordered[0], additionalKinds=ordered[1:])


def report_candidates(games, pending, review_path):
    """Keep uncertain matches out of the site and give maintainers links to check."""
    lines = ["## Project candidates", ""]
    if pending:
        total = sum(len(names) for names in pending.values())
        lines.extend([f"{total} possible matches need review. Check the game and project type in each "
                      "repository before adding it to `data/projects.txt`.",
                      "", "| Game | Source | Why review | GitHub repositories |", "| --- | --- | --- | --- |"])
    else:
        lines.append("No unconfirmed matches this refresh.")
    for (idx, source, reason), names in sorted(pending.items()):
        game = games[idx - 1]
        print(f"Review game {idx} ({source}, {reason})", *sorted(names))
        if source == "recomp.fyi":
            source = f"[recomp.fyi](https://recomp.fyi{game.get('board', '/games/n64')})"
        links = ", ".join(f"[{name}](https://github.com/{name})" for name in sorted(names))
        lines.append(f"| {idx} · {game['title']} | {source} | {reason} | {links} |")
    if review_path:
        review_path.parent.mkdir(parents=True, exist_ok=True)
        review_path.write_text("\n".join(lines) + "\n", encoding="utf8")


def build(games, known, results, lookup, board=None, review_path=None):
    registered = {name.lower() for name in known}
    registered_ids = set()
    missing = []
    for name, roles in known.items():
        record = results.get(name.lower()) or lookup(name)
        if record and record["private"] is False:
            project = metadata(record)
            registered.add(project["repo"].lower())
            registered_ids.add(project["repoId"])
        else:
            # Never label a game open just because a project is no longer reachable.
            missing.append(name)
            project = dict(repo=name, unavailable=True)
        add_project(games, project, roles)
    if len(missing) > len(known) * .05 or len(registered_ids) < 275:
        raise ValueError("Unexpected loss of public repository coverage. Keeping the previous site.")

    # A board entry can have a nickname, no N64 signal or no GitHub search hit.
    # Preserve the registry's game and type decisions even after a transfer.
    board = board or {}
    titles = {fold(g["title"]): g["id"] for g in games}
    pending = defaultdict(set)
    board_ids = set()
    for name, roles in sorted(board.items()):
        if name in registered:
            continue
        record = results.get(name) or lookup(name)
        if (not record or record["private"] or record["archived"] or record["fork"] or
                record["id"] in registered_ids):
            continue
        project = metadata(record)
        confirmed = []
        for idx, kind in roles:
            reason = board_review_reason(record, idx, kind, titles)
            if reason:
                pending[idx, "recomp.fyi", reason].add(project["repo"])
            else:
                confirmed.append((idx, kind))
        if confirmed:
            board_ids.add(project["repoId"])
            add_project(games, dict(project, lead=True, source="recomp.fyi"), confirmed)
    print(f"Found {len(board_ids)} additional repositories via recomp.fyi")

    phrases = {title_phrase(g["title"]): g["id"] for g in games}
    for name, record in results.items():
        if name in registered or record["id"] in registered_ids or record["id"] in board_ids:
            continue
        match = possible_match(record, titles)
        if match:
            add_project(games, dict(metadata(record), lead=True), [match])
        elif name not in board:
            for idx in description_matches(record, phrases):
                pending[idx, "GitHub", "Description only"].add(metadata(record)["repo"])
    report_candidates(games, pending, review_path)
    for game in games:
        game["projects"].sort(key=lambda p: (bool(p.get("unavailable")), bool(p.get("lead")), -p.get("stars", 0)))
    print(f"{len(registered_ids)} public registered repositories, {len(missing)} unavailable, "
          f"{sum(bool(g['projects']) for g in games)} games linked")
    if missing:
        print("Review unavailable repositories:", ", ".join(missing))
    return {"checked": datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z"),
            "artRevision": ASSET_REV, "games": games}


def help_wanted(games, search=api, pause=2.2):
    """Fetch only unassigned, explicitly invited work. Deduplicate shared repositories."""
    repos = defaultdict(list)
    for game in games:
        for p in game["projects"]:
            if p.get("issues") and not p.get("archived") and not p.get("lead"):
                repos[p["repo"].lower()].append(p)
    names = sorted(repos)
    found = set()
    for offset in range(0, len(names), 24):
        batch = names[offset:offset + 24]
        query = 'is:issue is:open no:assignee label:"help wanted","good first issue" '
        query += " ".join("repo:" + n for n in batch)
        for page in range(1, 11):
            time.sleep(pause)
            result = search("search/issues?" + urlencode(dict(q=query, per_page=100, page=page, sort="updated")))
            if result["incomplete_results"] or result["total_count"] > 1000:
                raise ValueError("Incomplete issue results. Reduce the repository batch size.")
            for item in result["items"]:
                repo = item["repository_url"].removeprefix("https://api.github.com/repos/").lower()
                labels = {x["name"].casefold() for x in item["labels"]}
                number = int(item["number"])
                if (repo not in batch or (repo, number) in found or item["state"] != "open" or
                        item["assignees"] or "pull_request" in item or item.get("locked") or
                        not labels.intersection({"help wanted", "good first issue"})):
                    continue
                found.add((repo, number))
                for project in repos[repo]:
                    project.setdefault("tasks", []).append({"number": number, "title": item["title"][:200]})
            if page * 100 >= result["total_count"]:
                break
    print(f"{len(found)} unassigned help wanted or good first issues")


def read_snapshot(path):
    text = path.read_text(encoding="utf8").strip()
    if not text.startswith("window.CATALOG=") or not text.endswith(";"):
        raise ValueError("Invalid catalog wrapper")
    doc = json.loads(text[15:-1])
    if len(doc["games"]) != 388:
        raise ValueError("Partial catalog")
    return doc


def history(doc):
    """Only carry forward validated dates, including entries that have since disappeared."""
    seen = doc["firstSeen"]
    if doc["launched"] != LAUNCHED or not isinstance(seen, dict):
        raise ValueError("Invalid listing history")
    for key, stamp in seen.items():
        if (not re.fullmatch(r"[1-9]\d{0,2}:[1-9]\d*", key) or int(key.split(":")[0]) > 388 or
                not re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ", stamp) or
                not LAUNCHED <= stamp <= doc["checked"]):
            raise ValueError("Invalid first listing date")
        datetime.fromisoformat(stamp)
    for g in doc["games"]:
        for p in g["projects"]:
            if not p.get("unavailable") and f"{g['id']}:{p['repoId']}" not in seen:
                raise ValueError("Missing project history")
    return seen.copy()


def track_listings(data, seen):
    # The same repository may cover multiple games or move between owners.
    for g in data["games"]:
        for p in g["projects"]:
            if not p.get("unavailable"):
                seen.setdefault(f"{g['id']}:{p['repoId']}", data["checked"])
    data.update(launched=LAUNCHED, firstSeen=seen)


def prior_history(previous, seed_path):
    if "firstSeen" in previous or "launched" in previous:
        return history(previous)
    # The legacy site did not have repository IDs. Migrate only its verified listings.
    seed = read_snapshot(seed_path)
    def listings(doc):
        return {(g["id"], p["repo"].casefold()) for g in doc["games"] for p in g["projects"]}
    if (any("repoId" in p for g in previous["games"] for p in g["projects"]) or
            listings(previous) != listings(seed)):
        raise ValueError("Check legacy listings before importing their first dates")
    return history(seed)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--previous", type=Path, help="Previous published catalog.js for listing history")
    parser.add_argument("--review", type=Path, help="Write unconfirmed candidates to a Markdown report")
    args = parser.parse_args()
    path = SITE / "catalog.js"
    previous = read_snapshot(args.previous or path)
    seen = prior_history(previous, path)
    games, known = load_inventory(), registry()
    board = discover_board(games)
    results = discover()
    data = build(games, known, results, lambda name: api("repos/" + name, optional=True), board, args.review)
    help_wanted(games)
    data["checked"] = datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    track_listings(data, seen)
    blob = json.dumps(data, ensure_ascii=True, separators=(",", ":")).replace("<", "\\u003c")
    temporary = path.with_suffix(".tmp")
    temporary.write_text("window.CATALOG=" + blob + ";\n", encoding="utf8", newline="\n")
    temporary.replace(path)


if __name__ == "__main__":
    main()
