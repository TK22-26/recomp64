"""Reject incomplete or stale deployment artifacts."""
import json
from datetime import datetime, timezone
from pathlib import Path
from refresh import SITE, KINDS, REPO, load_inventory


def require(ok, message):
    if not ok:
        raise ValueError(message)


def validate():
    content = (SITE / "catalog.js").read_text(encoding="utf8")
    require(content.startswith("window.CATALOG=") and content.rstrip().endswith(";"), "Invalid wrapper")
    doc = json.loads(content.rstrip()[15:-1])
    age = (datetime.now(timezone.utc) - datetime.fromisoformat(doc["checked"])).total_seconds()
    require(-300 <= age < 3600, "Run the refresh before validating a deployment")
    games = doc["games"]
    require(len(games) == 388, "Partial catalog")
    public = set()
    for item, g in zip(load_inventory(), games, strict=True):
        require(item.pop("projects") == [] and item == {k:v for k,v in g.items() if k != "projects"}, "Inventory drift")
        art = SITE / "assets" / "covers" / (str(g["id"]) + ".webp")
        require(art.read_bytes()[8:12] == b"WEBP", str(art))
        names = set()
        for p in g["projects"]:
            name = p["repo"].lower()
            require(REPO.fullmatch(name) and name not in names and p["kind"] in KINDS, name)
            names.add(name)
            if not p.get("unavailable"):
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
