"""Replay runner allocation failures and unrelated CI outcomes without network calls."""

import importlib.util
from pathlib import Path
from types import SimpleNamespace
import unittest


ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("watch_ci", ROOT / "Scripts/watch-ci.py")
watcher = importlib.util.module_from_spec(spec)
spec.loader.exec_module(watcher)
SHA = "a" * 40
ANNOTATIONS = [
    {"annotation_level": "failure", "message": watcher.RUNNER_FAILURE},
    {"annotation_level": "notice",
     "message": "Due to capacity constraints, jobs targeting macOS arm64 runners may experience longer queue times."},
]


def job(name, conclusion, steps, attempt=1, job_id=10):
    return {"id": job_id, "name": name, "conclusion": conclusion, "run_attempt": attempt,
            "status": "completed", "steps": steps, "started_at": None, "completed_at": None}


def run(attempt=1, conclusion="failure", sha=SHA, path=watcher.VERIFY_PATH):
    return {"id": 123, "run_attempt": attempt, "conclusion": conclusion, "status": "completed",
            "head_sha": sha, "repository": {"full_name": watcher.REPO}, "path": path}


def combined_jobs(attempt):
    classify = job(watcher.CLASSIFY_JOB, "success", [{"name": "Metadata", "conclusion": "success"}])
    desktop = job(watcher.DESKTOP_JOB, "cancelled", [], attempt, 11)
    gate = job(watcher.REQUIRED_JOB, "failure",
               [{"name": watcher.GATE_STEP, "conclusion": "failure"}], attempt, 12)
    return {item["name"]: item for item in (classify, desktop, gate)}


class FakeGitHub:
    def __init__(self, runs, jobs, annotations=ANNOTATIONS):
        self.runs = iter(runs)
        self.run_calls = 0
        self.job_history = jobs
        self.notes = annotations
        self.retries = []
        self.annotation_calls = []

    def run(self, run_id):
        self.run_calls += 1
        return next(self.runs)

    def jobs(self, run_id, attempt):
        return self.job_history[attempt]

    def annotations(self, job_id):
        self.annotation_calls.append(job_id)
        return self.notes

    def rerun(self, run_id):
        self.retries.append(run_id)


class WatchTests(unittest.TestCase):
    def args(self, retry=True, max_attempts=4):
        return SimpleNamespace(run_id=123, sha=SHA, retry_infra=retry,
                               max_attempts=max_attempts, retry_delay=1, poll_seconds=1, report=None)

    def test_eligible_historical_and_current_runner_failures(self):
        old = job(watcher.REQUIRED_JOB, "cancelled", [])
        self.assertEqual(watcher.runner_failure_job(run(), {old["name"]: old}), old)
        self.assertEqual(watcher.runner_failure_job(run(2), combined_jobs(2))["id"], 11)
        self.assertTrue(watcher.confirmed_runner_failure(ANNOTATIONS))
        self.assertFalse(watcher.confirmed_runner_failure(ANNOTATIONS[1:]))
        self.assertFalse(watcher.confirmed_runner_failure(
            ANNOTATIONS + [{"annotation_level": "failure", "message": "Other failure"}]))

    def test_user_cancellation_and_other_workflows_are_ineligible(self):
        self.assertIsNone(watcher.runner_failure_job(run(conclusion="cancelled"), combined_jobs(1)))
        self.assertIsNone(watcher.runner_failure_job(run(path=watcher.WEBSITE_PATH), combined_jobs(1)))

    def test_reject_actual_test_or_independent_gate_failure(self):
        jobs = combined_jobs(1)
        jobs[watcher.DESKTOP_JOB]["steps"] = [{"name": "Tests", "conclusion": "failure"}]
        self.assertIsNone(watcher.runner_failure_job(run(), jobs))
        jobs = combined_jobs(1)
        jobs[watcher.CLASSIFY_JOB]["conclusion"] = "failure"
        self.assertIsNone(watcher.runner_failure_job(run(), jobs))
        jobs = combined_jobs(1)
        jobs[watcher.REQUIRED_JOB]["steps"] = [{"name": "Checkout", "conclusion": "failure"}]
        self.assertIsNone(watcher.runner_failure_job(run(), jobs))

    def test_latest_jobs_keep_prior_successful_dependencies(self):
        jobs = list(combined_jobs(1).values()) + [
            job(watcher.DESKTOP_JOB, "cancelled", [], 2, 21),
            job(watcher.REQUIRED_JOB, "failure", [{"name": watcher.GATE_STEP, "conclusion": "failure"}], 2, 22),
        ]
        latest = watcher.latest_jobs({"total_count": len(jobs), "jobs": jobs}, 2)
        self.assertEqual(latest[watcher.CLASSIFY_JOB]["run_attempt"], 1)
        self.assertEqual(watcher.runner_failure_job(run(2), latest)["id"], 21)
        with self.assertRaises(watcher.WatchError):
            watcher.latest_jobs({"total_count": 99, "jobs": jobs}, 2)

    def test_retries_only_known_failure_and_waits_for_new_attempt(self):
        first = combined_jobs(1)
        second = combined_jobs(2)
        for item in second.values():
            item["conclusion"] = "success"
        # The same completed response is briefly returned after the retry.
        api = FakeGitHub([run(), run(), run(), run(2, "success"), run(2, "success")],
                         {1: first, 2: second})
        report = {"attempts": []}
        self.assertEqual(watcher.watch(api, self.args(), report, sleep=lambda seconds: None), 0)
        self.assertEqual(api.retries, [123])
        self.assertEqual(report["result"], "success")
        self.assertEqual([item["attempt"] for item in report["attempts"]], [1, 2])

    def test_no_retry_without_opt_in_or_when_limit_reached(self):
        for args in (self.args(retry=False), self.args(max_attempts=1)):
            api = FakeGitHub([run()], {1: combined_jobs(1)})
            self.assertEqual(watcher.watch(api, args, {"attempts": []}, sleep=lambda seconds: None), 1)
            self.assertEqual(api.retries, [])

    def test_old_api_response_after_retry_is_not_retried_again(self):
        first = combined_jobs(1)
        second = combined_jobs(2)
        api = FakeGitHub([run(), run(), run(2, "success"), run(), run(2, "success")],
                         {1: first, 2: second})
        report = {"attempts": []}
        self.assertEqual(watcher.watch(api, self.args(), report, sleep=lambda seconds: None), 0)
        self.assertEqual(api.retries, [123])

    def test_no_retry_on_unknown_annotation(self):
        api = FakeGitHub([run()], {1: combined_jobs(1)}, annotations=[])
        self.assertEqual(watcher.watch(api, self.args(), {"attempts": []}, sleep=lambda seconds: None), 1)
        self.assertEqual(api.retries, [])

    def test_no_retry_for_changed_identity(self):
        api = FakeGitHub([run(sha="b" * 40)], {})
        with self.assertRaises(watcher.WatchError):
            watcher.watch(api, self.args(), {"attempts": []}, sleep=lambda seconds: None)
        self.assertEqual(api.retries, [])

    def test_external_retry_during_backoff_is_not_duplicated(self):
        first = combined_jobs(1)
        second = combined_jobs(2)
        api = FakeGitHub([run(), run(2, "success"), run(2, "success")], {1: first, 2: second})
        report = {"attempts": []}
        self.assertEqual(watcher.watch(api, self.args(), report, sleep=lambda seconds: None), 0)
        self.assertEqual(api.retries, [])
        self.assertEqual(report["attempts"][0]["retry"], "superseded")


if __name__ == "__main__":
    unittest.main()
