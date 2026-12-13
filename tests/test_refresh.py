from collections import Counter
import unittest
from unittest.mock import patch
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
            return repo("new"+key.split("/")[1])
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


if __name__=="__main__":
    unittest.main()
