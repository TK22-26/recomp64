"""Refresh public GitHub metadata and discover possible N64 projects. Python 3.11+ and gh."""
import argparse
import json
import re
import subprocess
import time
import unicodedata
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
SITE = ROOT / "site"
LAUNCHED = "2026-12-12T04:57:39Z"
KINDS = ("recomp", "decomp", "port")
REPO = re.compile(r"[A-Za-z0-9][A-Za-z0-9-]{0,38}/[A-Za-z0-9_.-]{1,100}")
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
            if not REPO.fullmatch(name) or any(i == int(idx) for i, _ in result[name]):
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
    if repo["private"] is not False or not REPO.fullmatch(name) or name.split("/")[1] in {".", ".."}:
        raise ValueError("Repository must be public and have a valid name")
    pushed = repo["pushed_at"]
    if pushed:
        datetime.fromisoformat(pushed)
    return {"repo": name, "repoId": int(repo["id"]), "pushed": pushed, "stars": int(repo["stargazers_count"]),
            "archived": bool(repo["archived"]), "issues": bool(repo["has_issues"])}


def build(games, known, results, lookup):
    mapped = set()
    missing = []
    def add(idx, project):
        projects = games[idx - 1]["projects"]
        if not any(p["repo"].lower() == project["repo"].lower() for p in projects):
            projects.append(project)
    for name, roles in known.items():
        record = results.get(name.lower()) or lookup(name)
        if record and record["private"] is False:
            project = metadata(record)
            mapped.add(project["repo"].lower())
        else:
            # Never label a game open just because a project is no longer reachable.
            missing.append(name)
            project = dict(repo=name, unavailable=True)
        for idx, kind in roles:
            add(idx, dict(project, kind=kind))
    if len(missing) > len(known) * .05 or len(mapped) < 275:
        raise ValueError("Unexpected loss of public repository coverage. Keeping the previous site.")
    titles = {fold(g["title"]): g["id"] for g in games}
    for name, record in results.items():
        if name in mapped:
            continue
        match = possible_match(record, titles)
        if match:
            idx, kind = match
            add(idx, dict(metadata(record), kind=kind, lead=True))
    for game in games:
        game["projects"].sort(key=lambda p: (bool(p.get("unavailable")), bool(p.get("lead")), -p.get("stars", 0)))
    print(f"{len(mapped)} public repositories, {len(missing)} unavailable, "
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
    args = parser.parse_args()
    path = SITE / "catalog.js"
    previous = read_snapshot(args.previous or path)
    seen = prior_history(previous, path)
    games, known = load_inventory(), registry()
    results = discover()
    data = build(games, known, results, lambda name: api("repos/" + name, optional=True))
    help_wanted(games)
    data["checked"] = datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    track_listings(data, seen)
    blob = json.dumps(data, ensure_ascii=True, separators=(",", ":")).replace("<", "\\u003c")
    temporary = path.with_suffix(".tmp")
    temporary.write_text("window.CATALOG=" + blob + ";\n", encoding="utf8")
    temporary.replace(path)


if __name__ == "__main__":
    main()
