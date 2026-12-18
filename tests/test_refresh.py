from collections import Counter
from io import BytesIO
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock, patch
from tools import refresh


def repo(name, **extra):
    data = dict(id=123, name=name, full_name="team/"+name, description="For N64", topics=[],
                private=False, fork=False, archived=False, stargazers_count=0,
                has_issues=True, pushed_at="2026-12-12T00:00:00Z")
    return dict(data, **extra)


class RefreshTests(unittest.TestCase):
    def test_inventory_and_registry(self):
        games = refresh.load_inventory()
        self.assertEqual(Counter(g["region"] for g in games), {"JP":85, "NA":296, "PAL":7})
        self.assertEqual(sorted(g["priority"] for g in games if "priority" in g), list(range(1,11)))
        self.assertEqual(len({refresh.fold(g["title"]) for g in games}), 388)
        self.assertTrue(all(set(g) <= {"id","title","region","year","priority","cover","projects"} for g in games))
        known = refresh.registry()
        self.assertGreater(len(known),300)
        self.assertEqual(known["TK22-26/JetForceGemini-Recomp"], [(150,"recomp")])
        self.assertEqual(known["TK22-26/PetalPact64"], [(3,"recomp")])
        self.assertEqual(known["TK22-26/Caper64"], [(292,"decomp"), (292,"port")])
        self.assertEqual(known["damobeanrod/yoshis-story-recomp"], [(387,"recomp")])
        self.assertNotIn(40, {idx for roles in known.values() for idx, _ in roles})
        self.assertNotIn("Dinosaur Planet", [g["title"] for g in games])

    def test_discovery_requires_whole_title_and_n64_signal(self):
        titles = {refresh.fold(g["title"]):g["id"] for g in refresh.load_inventory()}
        for name, expected in [
            ("Bomberman64-Recomp", (39,"recomp")), ("64-Ozumo-2-decomp", (6,"decomp")),
            ("PokémonSnap-N64-Decompilation", (253,"decomp")), ("Hydro-Thunder-PC-Port",(132,"port")),
            ("Mario-Party-3-Recompiled",(185,"recomp")),("NFL-Blitz-2001-recomp",(223,"recomp")),
            ("Animal-Forest-Recomp",None),("Bomberman64-Recomp-Syms",None),("MarioParty4-Recomp",None),
            ("Dinosaur-Planet-Recomp",None),("40-winks-recomp",None),("Super-Mario-64-recomp-mod",None)]:
            self.assertEqual(refresh.possible_match(repo(name),titles),expected,name)
        for extras in [dict(private=True),dict(fork=True),dict(archived=True),
                       dict(description="arcade version, not N64"),dict(description="Sega Dreamcast")]:
            self.assertIsNone(refresh.possible_match(repo("Hydro-Thunder-Recomp",**extras),titles))

    def test_bad_links_and_private_metadata(self):
        for r in [repo("evil",private=True),repo("../bad"),repo('hello"'),repo(".")]:
            with self.assertRaises(ValueError):
                refresh.metadata(r)

    def test_first_seen_uses_game_and_stable_repo_id(self):
        early = "2026-12-13T00:00:00Z"
        later = "2026-12-13T12:00:00Z"
        seen = {"1:123": refresh.LAUNCHED, "2:123": early, "5:432": early}
        project = refresh.metadata(repo("moved-and-renamed"))
        data = {"checked": later, "games": [
            {"id": 1, "projects": [project,dict(project,repoId=124,lead=True)]},
            {"id": 2, "projects": [project]},
            {"id": 3, "projects": [project]},
            {"id": 4, "projects": [dict(repo="gone/private",unavailable=True)]},
        ]}
        refresh.track_listings(data, seen)
        self.assertEqual(refresh.history(data), {
            "1:123": refresh.LAUNCHED, "1:124": later, "2:123": early, "3:123": later, "5:432": early
        })
        data["games"].append({"id":5,"projects":[dict(project,repoId=432)]})
        refresh.track_listings(data, refresh.history(data))
        self.assertEqual(data["firstSeen"]["5:432"], early)

    def test_first_deployment_uses_only_matching_legacy_listings(self):
        seed = dict(launched=refresh.LAUNCHED, checked="2026-12-14T00:00:00Z",
                    firstSeen={"1:123":refresh.LAUNCHED},
                    games=[dict(id=1,projects=[dict(repoId=123, repo="Team/project")])])
        legacy = dict(games=[dict(id=1,projects=[dict(repo="team/project")])])
        with patch.object(refresh, "read_snapshot", return_value=seed):
            self.assertEqual(refresh.prior_history(legacy, None), seed["firstSeen"])
            legacy["games"][0]["projects"][0]["repo"]="another/project"
            with self.assertRaises(ValueError):
                refresh.prior_history(legacy, None)

    def test_invalid_listing_history_fails_closed(self):
        doc = dict(launched=refresh.LAUNCHED, checked="2026-12-14T00:00:00Z",
                   games=[dict(id=1, projects=[dict(repoId=123)])])
        for mapping in ({}, {"1:123":"2026-12-15T00:00:00Z"}, {"1:123":"bad"},
                        {"1:123":refresh.LAUNCHED,"bad":refresh.LAUNCHED}):
            with self.assertRaises(ValueError):
                refresh.history(dict(doc,firstSeen=mapping))

    def test_drop_blocks_generation(self):
        with self.assertRaises(ValueError):
            refresh.build(refresh.load_inventory(), refresh.registry(), {}, lambda _:None)

    def test_renames_leads_and_missing_projects(self):
        known = {"team/g"+str(i):[(i,"recomp")] for i in range(1,300)}
        def lookup(key):
            if key=="team/g1":
                return None
            return repo("new"+key.split("/")[1], id=1000+int(key.split("/g")[1]))
        games = refresh.load_inventory()
        match = repo("Hydro-Thunder-N64-Recomp")
        refresh.build(games, known, {"team/hydro-thunder-n64-recomp":match}, lookup)
        self.assertTrue(games[0]["projects"][0]["unavailable"])
        self.assertEqual(games[1]["projects"][0]["repo"],"team/newg2")
        self.assertTrue(games[131]["projects"][-1]["lead"])

    def test_only_open_unassigned_labeled_tasks(self):
        initial = dict(repository_url="https://api.github.com/repos/team/game",number=7,state="open",
                       title="Test controller",assignees=[],labels=[dict(name="Help Wanted")])
        other = [dict(initial,number=n+8,**change) for n,change in enumerate([
            dict(assignees=["owner"]),dict(labels=[]),dict(state="closed"),
            dict(locked=True),dict(pull_request={}),dict(repository_url="https://api.github.com/repos/team/other")])]
        projects = [refresh.metadata(repo("game")),refresh.metadata(repo("archive",archived=True))]
        def lookup(_):
            return dict(items=[initial,initial,*other],incomplete_results=False,total_count=8)
        refresh.help_wanted([dict(projects=projects)],lookup,0)
        self.assertEqual([t["number"] for t in projects[0]["tasks"]],[7])
        self.assertNotIn("tasks",projects[1])

    def test_incomplete_search_aborts(self):
        with patch.object(refresh,"api",return_value={"incomplete_results":True}):
            with self.assertRaises(ValueError):
                refresh.discover()


class BoardTests(unittest.TestCase):
    def setUp(self):
        self.games = refresh.load_inventory()
        self.caper = dict(system="N64", game="Scooby-Doo! Classic Creep Capers", type="decomp",
                          repo="https://github.com/TK22-26/Caper64", repoStatus="ok",
                          page="/game/scooby-doo-classic-creep-capers-n64")
        self.yoshi = dict(system="N64", game="Yoshi’s Story", type="recomp", repoStatus="ok",
                          repo="https://github.com/damobeanrod/yoshis-story-recomp", page="/game/yoshis-story-n64")
        # Distinct registered projects keep the production coverage guard enabled.
        self.known = {f"team/g{i}": [(i,"recomp")] for i in range(1, 281)}
        self.results = {name: repo(name.split("/")[1], id=idx+1000)
                        for idx,name in enumerate(self.known)}

    def candidates(self, *rows):
        candidates, self.pages = refresh.board_candidates(self.games, {"projects": list(rows)})
        return candidates

    def test_exact_retail_platform_title_and_safe_github_roots_only(self):
        bad = [dict(self.caper, repo=link) for link in (
            "https://github.com.evil.test/team/name", "https://github.com@evil.test/team/name",
            "https://gitlab.com/team/name", "http://github.com/team/name", "team/name",
            "https://github.com/team/..", "https://github.com/team/.", "https://github.com/team/%2e",
            "https://github.com/team/name/issues", "https://github.com/team/name?query",
            "https://github.com/team/name#link", "", None)]
        bad += [dict(self.caper, **update) for update in (
            dict(system="PS1"), dict(game="Scooby-Doo"), dict(game="Dinosaur Planet"),
            dict(game="40 Winks"), dict(game=None), dict(repoStatus="missing"),
            dict(repoStatus="unreachable"), dict(type="mod"), dict(type=["decomp"]))]
        self.assertEqual(self.candidates({}, None, *bad), {})
        row = dict(self.caper, game="Bomberman 64", page="//evil.test", repo="https://github.com/Team/game.git/")
        self.assertEqual(self.candidates(row), {"team/game": {(39,"decomp")}})
        self.assertNotIn(39, self.pages)
        self.assertNotIn(40, self.pages)
        self.candidates(self.yoshi, dict(self.yoshi, page="/game/another-n64"))
        self.assertNotIn(387, self.pages)

    def test_board_works_without_search_hits_and_merges_dual_roles(self):
        board = self.candidates(self.caper, self.yoshi, dict(self.caper, type="port"),
                                dict(self.caper, repo=self.caper["repo"].lower()))
        caper = repo("Caper64", id=50, full_name="TK22-26/Caper64", stargazers_count=7,
                     description="Native port of Scooby-Doo! Classic Creep Capers with a matching decompilation.")
        yoshi = repo("yoshis-story-recomp", id=51, full_name="damobeanrod/yoshis-story-recomp", description=None)
        titles = {refresh.fold(g["title"]):g["id"] for g in self.games}
        self.assertIsNone(refresh.possible_match(caper, titles))
        self.assertIsNone(refresh.possible_match(yoshi, titles))
        lookup = Mock(side_effect={p["full_name"].lower():p for p in [caper, yoshi]}.__getitem__)
        data = refresh.build(self.games, self.known, self.results, lookup, board)
        self.assertEqual(lookup.call_count, 2)
        self.assertEqual(self.games[291]["projects"], [
            dict(refresh.metadata(caper), kind="decomp", additionalKinds=["port"], lead=True, source="recomp.fyi")])
        self.assertEqual(self.games[386]["projects"], [
            dict(refresh.metadata(yoshi), kind="recomp", lead=True, source="recomp.fyi")])
        self.assertEqual(self.pages[387], "/game/yoshis-story-n64")
        refresh.track_listings(data, {"292:50":refresh.LAUNCHED})
        self.assertEqual(refresh.history(data)["292:50"], refresh.LAUNCHED)
        self.assertEqual(len(data["firstSeen"]), len(self.known)+2)

    def test_registry_wins_over_reclassification_renames_and_search(self):
        self.known["old/alias"] = [(292, "port")]
        moved = repo("yoshis-story-recomp", id=9, full_name="team/yoshis-story-recomp")
        self.results["team/yoshis-story-recomp"] = moved
        board = self.candidates(dict(self.yoshi, repo="https://github.com/team/yoshis-story-recomp"),
                                dict(self.yoshi, repo="https://github.com/old/alias"),
                                dict(self.yoshi, repo="https://github.com/other/name"))
        lookup = Mock(return_value=moved)
        refresh.build(self.games, self.known, self.results, lookup, board)
        self.assertEqual(lookup.call_count, 2)
        self.assertEqual(self.games[291]["projects"], [dict(refresh.metadata(moved), kind="port")])
        self.assertEqual(self.games[386]["projects"], [])

    def test_search_metadata_reused_and_board_takes_priority_over_name_guess(self):
        project = repo("yoshis-story-recomp", full_name="team/yoshis-story-recomp")
        self.results[project["full_name"]] = project
        board = self.candidates(dict(self.yoshi, repo="https://github.com/team/yoshis-story-recomp"))
        lookup = Mock(side_effect=AssertionError("unnecessary request"))
        refresh.build(self.games, self.known, self.results, lookup, board)
        self.assertEqual(self.games[386]["projects"], [
            dict(refresh.metadata(project), kind="recomp", lead=True, source="recomp.fyi")])

    def test_unsafe_or_unconfirmed_board_mappings_are_not_published(self):
        records = [None, repo("Caper64", private=True), repo("Caper64", fork=True),
                   repo("Caper64", archived=True), repo("Caper64", description="Unrelated decompilation"),
                   repo("Caper64", description="Tools for Scooby-Doo! Classic Creep Capers"),
                   repo("Caper64", description="Recipe for the Scooby-Doo! Classic Creep Capers decompilation")]
        board = self.candidates(*(dict(self.caper, repo=f"https://github.com/team/game{i}")
                                  for i in range(len(records))))
        lookup = Mock(side_effect=records)
        refresh.build(self.games, self.known, self.results, lookup, board)
        self.assertEqual(lookup.call_count, len(records))
        self.assertEqual(self.games[291]["projects"], [])

    def test_description_is_only_for_review_and_requires_explicit_signals(self):
        titles = {refresh.title_phrase(g["title"]):g["id"] for g in self.games}
        self.assertEqual(len(titles), 388)
        for text, expected in [
            ("Nintendo 64 port of Scooby-Doo! Classic Creep Capers.", [292]),
            ("Gex 3: Deep Cover Gecko and Gex 64: Enter the Gecko (N64 recompilation)", [115,116]),
            ("N64 decomp of Snowboard Kids 2.", [302]),
            ("N64 port of Glovercraft", []), ("N64 port of Scooby-Doo", []),
            ("Yoshi's Story recomp", []), ("Yoshi's Story for N64", []),
            ("N64 level editor for the Perfect Dark decompilation", []),
            ("N64 decompression and recompression of Glover graphics", []),
            ("Super Mario 64 N64 controller support", []), ("Unrelated N64 port", [])]:
            self.assertEqual(refresh.description_matches(repo("nickname",description=text), titles),expected,text)
        for flag in ("private","archived","fork"):
            description="Super Mario 64 decompilation for N64"
            self.assertFalse(refresh.description_matches(repo("nickname",description=description,**{flag:True}),titles))

    def test_board_title_cannot_use_only_a_sequel_as_evidence_for_the_base_game(self):
        titles = {refresh.fold(g["title"]):g["id"] for g in self.games}
        project = repo("SnowboardKids2-Recompiled",description=None)
        self.assertIsNotNone(refresh.board_review_reason(project, 301, "recomp", titles))
        self.assertIsNone(refresh.board_review_reason(project, 302, "recomp", titles))
        self.assertIsNotNone(refresh.board_review_reason(project, 302, "port", titles))

    def test_review_report_is_separate_from_public_coverage(self):
        board = self.candidates(self.caper)
        self.games[291]["board"] = self.pages[292]
        unconfirmed = repo("Caper64", id=17, description=None, full_name="TK22-26/Caper64")
        github = repo("alternate", id=18, description="Nintendo 64 recompilation of Yoshi's Story")
        self.results[github["full_name"]] = github
        with TemporaryDirectory() as tmp:
            report = Path(tmp) / "new" / "review.md"
            data = refresh.build(self.games, self.known, self.results, lambda _:unconfirmed, board, report)
            text = report.read_text(encoding="utf8")
            refresh.report_candidates(self.games, {}, report)
            self.assertNotIn("TK22-26/Caper64", report.read_text(encoding="utf8"))
        self.assertIn("https://github.com/team/alternate", text)
        self.assertIn("https://github.com/TK22-26/Caper64", text)
        self.assertIn("https://recomp.fyi/game/scooby-doo-classic-creep-capers-n64", text)
        self.assertIn("Description only", text)
        self.assertIn("Check the game title", text)
        self.assertIn("2 possible matches", text)
        self.assertNotIn("team/alternate", json.dumps(data))
        self.assertEqual(self.games[291]["projects"], [])
        self.assertEqual(self.games[386]["projects"], [])

    def test_shared_repo_is_one_project_per_game_and_fetches_issues_once(self):
        project = refresh.metadata(repo("shared"))
        refresh.add_project(self.games, project, [(292,"port"),(292,"decomp"),(292,"port"),(387,"recomp")])
        refresh.add_project(self.games, dict(project,repo="renamed/repo"), [(292,"decomp")])
        self.assertEqual(self.games[291]["projects"], [dict(project, kind="decomp", additionalKinds=["port"])])
        self.assertEqual(self.games[386]["projects"], [dict(project, kind="recomp")])
        search = Mock(return_value=dict(items=[], incomplete_results=False, total_count=0))
        refresh.help_wanted(self.games, search, 0)
        self.assertEqual(search.call_args.args[0].count("team%2Fshared"), 1)

    @patch.object(refresh.time, "sleep")
    @patch.object(refresh, "urlopen")
    def test_board_retries_and_rejects_missing_or_partial_source(self, fetch, pause):
        for invalid in (None, {}, {"projects":{}}, {"projects":[self.caper]*300}):
            fetch.side_effect = lambda *a, **kw: BytesIO(json.dumps(invalid).encode())
            with self.assertRaisesRegex(RuntimeError, "recomp.fyi"):
                refresh.discover_board(self.games)
        self.assertNotIn("board", self.games[291])
        rows = [dict(self.yoshi, game=g["title"], repo=f"https://github.com/team/game{g['id']}")
                for g in self.games[:105]]
        fetch.side_effect = [TimeoutError(), BytesIO(b"bad JSON"), BytesIO(json.dumps({"projects":rows}).encode())]
        self.assertEqual(len(refresh.discover_board(self.games)), 105)
        self.assertEqual(self.games[0]["board"], self.yoshi["page"])
        self.assertEqual(fetch.call_args.args[0].full_url, "https://recomp.fyi/data/projects.json")
        self.assertNotIn("Authorization", fetch.call_args.args[0].headers)
        self.assertGreater(fetch.call_args.kwargs["timeout"], 0)

    def test_board_failure_preserves_snapshot_and_does_not_start_github_search(self):
        with TemporaryDirectory() as tmp:
            snapshot = Path(tmp) / "catalog.js"
            original = (refresh.SITE / "catalog.js").read_bytes()
            snapshot.write_bytes(original)
            with patch.object(refresh, "SITE", snapshot.parent), patch("sys.argv", ["refresh.py"]), \
                    patch.object(refresh, "discover_board", side_effect=RuntimeError("offline")), \
                    patch.object(refresh, "discover") as search:
                with self.assertRaisesRegex(RuntimeError, "offline"):
                    refresh.main()
            search.assert_not_called()
            self.assertEqual(snapshot.read_bytes(), original)
            self.assertFalse(snapshot.with_suffix(".tmp").exists())


if __name__=="__main__":
    unittest.main()
