"""Reject incomplete or stale deployment artifacts."""
from datetime import datetime, timezone
from refresh import BOARD_PAGE, SITE, KINDS, REPO, load_inventory, history, read_snapshot


def require(ok, message):
    if not ok:
        raise ValueError(message)


def validate():
    doc = read_snapshot(SITE / "catalog.js")
    history(doc)
    age = (datetime.now(timezone.utc) - datetime.fromisoformat(doc["checked"])).total_seconds()
    require(-300 <= age < 3600, "Run the refresh before validating a deployment")
    games = doc["games"]
    require(len(games) == 388, "Partial catalog")
    public = set()
    for item, g in zip(load_inventory(), games, strict=True):
        require(item.pop("projects") == [] and item == {k:v for k,v in g.items() if k not in ("projects", "board")},
                "Inventory drift")
        if "board" in g:
            require(BOARD_PAGE.fullmatch(g["board"]), "Invalid recomp.fyi game link")
        art = SITE / "assets" / "covers" / (str(g["id"]) + ".webp")
        require(art.read_bytes()[8:12] == b"WEBP", str(art))
        names = set()
        ids = set()
        for p in g["projects"]:
            name = p["repo"].lower()
            require(REPO.fullmatch(name) and name not in names, name)
            kinds = [p["kind"], *p.get("additionalKinds", [])]
            require(kinds == [k for k in KINDS if k in kinds], f"Invalid project types for {name}")
            if "source" in p:
                require(p["source"] == "recomp.fyi" and p.get("lead") and not p.get("unavailable"), name)
            names.add(name)
            if not p.get("unavailable"):
                require(p["repoId"] not in ids, f"Duplicate GitHub identity for {name}")
                ids.add(p["repoId"])
                public.add(name)
            for t in p.get("tasks", []):
                require(t["number"] > 0 and t["title"], name)
    require(len(public) >= 275, "Project data incomplete")
    for f in SITE.rglob("*"):
        require(not f.is_symlink() and (f.is_dir() or f.suffix in
                {".js", ".html", ".svg", ".css", ".txt", ".woff2", ".webp"}), f"Unexpected asset {f}")
    print(f"Validated 388 games and {len(public)} distinct public repositories")


if __name__ == "__main__":
    validate()
