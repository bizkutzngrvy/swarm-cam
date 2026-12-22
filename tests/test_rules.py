import pathlib, sys, unittest
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "rules"))
import commit_format


class CommitFormat(unittest.TestCase):
    def test_good(self):
        self.assertIsNone(commit_format.problem("feat(show): open the work behind a change"))

    def test_titles_do_not_use_local_commit_exemptions(self):
        for prefix in ("fixup! ", "Merge ", "squash! "):
            self.assertIsNone(commit_format.problem(prefix + "local"))
            self.assertIsNotNone(commit_format.problem(prefix + "local", title=True))
        self.assertIsNotNone(commit_format.problem("fix: one\ntwo", title=True))

    def test_bad(self):
        for s in ("Update stuff", "feat: ends with a stop.", "fix: " + "x" * 80):
            self.assertIsNotNone(commit_format.problem(s), s)


if __name__ == "__main__":
    unittest.main()
