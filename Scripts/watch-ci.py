#!/usr/bin/env python3
"""Watch one exact GitHub CI run, with opt-in retries for hosted runner failures."""

import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import time


REPO = "ixiehao/Any2WebP"
VERIFY_PATH = ".github/workflows/ci.yml"
WEBSITE_PATH = ".github/workflows/pages.yml"
CLASSIFY_JOB = "Classify and check maintenance metadata"
DESKTOP_JOB = "Full Apple Silicon build and tests"
REQUIRED_JOB = "Build and test on Apple Silicon"
GATE_STEP = "Require selected checks"
RUNNER_FAILURE = "The job was not acquired by Runner of type hosted even after multiple attempts"


class WatchError(Exception):
    pass


def now():
    return datetime.now(timezone.utc).isoformat()


def latest_jobs(response, attempt):
    jobs = response["jobs"]
    if not jobs or len(jobs) != response["total_count"]:
        raise WatchError("Incomplete job history.")
    latest = {}
    for job in jobs:
        number = job["run_attempt"]
        if not 1 <= number <= attempt:
            raise WatchError("Unexpected job attempt.")
        earlier = latest.get(job["name"])
        if earlier and earlier["run_attempt"] == number:
            raise WatchError("Ambiguous job names.")
        if not earlier or earlier["run_attempt"] < number:
            latest[job["name"]] = job
    if any(job["status"] != "completed" for job in latest.values()):
        raise WatchError("Completed run has unfinished job records.")
    return latest


def gate_failed_after_desktop(job):
    if job["conclusion"] in ("skipped", "cancelled") and job["steps"] == []:
        return True
    steps = {step["name"]: step["conclusion"] for step in job["steps"]}
    return (job["conclusion"] == "failure"
            and steps.get(GATE_STEP) == "failure"
            and all(result in ("success", "skipped") for name, result in steps.items()
                    if name != GATE_STEP))


def runner_failure_job(run, jobs):
    """Return the sole expected desktop job eligible for annotation inspection."""
    if run["path"] != VERIFY_PATH or run["conclusion"] != "failure":
        return None
    if set(jobs) == {REQUIRED_JOB}:
        desktop = jobs[REQUIRED_JOB]  # Historical, single-job Verify.
    elif set(jobs) == {CLASSIFY_JOB, DESKTOP_JOB, REQUIRED_JOB}:
        if jobs[CLASSIFY_JOB]["conclusion"] != "success" or not gate_failed_after_desktop(jobs[REQUIRED_JOB]):
            return None
        desktop = jobs[DESKTOP_JOB]
    else:
        return None
    if (desktop["run_attempt"] == run["run_attempt"]
            and desktop["conclusion"] in ("failure", "cancelled")
            and desktop["steps"] == []):
        return desktop
    return None


def confirmed_runner_failure(annotations):
    failures = [a for a in annotations if a.get("annotation_level") == "failure"]
    return bool(failures) and all(a.get("message") == RUNNER_FAILURE for a in failures)


def job_summary(job):
    return {key: job[key] for key in (
        "id", "name", "run_attempt", "status", "conclusion", "started_at", "completed_at",
    )} | {"steps": [{key: step.get(key) for key in ("name", "status", "conclusion")}
                    for step in job["steps"]]}


class GitHub:
    def get(self, path):
        for attempt in range(3):
            try:
                result = subprocess.run(["gh", "api", "--method", "GET", f"repos/{REPO}/{path}"],
                                        check=True, capture_output=True, text=True, timeout=45)
                return json.loads(result.stdout)
            except (subprocess.CalledProcessError, subprocess.TimeoutExpired, OSError, ValueError) as error:
                if attempt == 2:
                    raise WatchError(f"GitHub status request failed: {path}") from error
                time.sleep(2 ** (attempt + 1))

    def run(self, run_id):
        return self.get(f"actions/runs/{run_id}")

    def jobs(self, run_id, attempt):
        return latest_jobs(self.get(f"actions/runs/{run_id}/jobs?filter=all&per_page=100"), attempt)

    def annotations(self, job_id):
        return self.get(f"check-runs/{job_id}/annotations?per_page=100")

    def rerun(self, run_id):
        try:
            subprocess.run(["gh", "run", "rerun", str(run_id), "--repo", REPO, "--failed"],
                           check=True, timeout=45)
        except (subprocess.CalledProcessError, subprocess.TimeoutExpired, OSError) as error:
            raise WatchError("Retry request failed or its outcome is uncertain. Inspect the run before retrying.") from error


def checked_run(client, run_id, sha):
    run = client.run(run_id)
    if (run["id"] != run_id or run["head_sha"] != sha
            or run["repository"]["full_name"].lower() != REPO.lower()
            or run["path"] not in (VERIFY_PATH, WEBSITE_PATH)):
        raise WatchError("Run repository, workflow, or commit differs from the requested identity.")
    return run


def save_report(path, report):
    if path is None:
        return
    temp = tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False)
    staged = Path(temp.name)
    try:
        with temp:
            json.dump(report, temp, ensure_ascii=False, indent=2)
            temp.write("\n")
        staged.replace(path)
    finally:
        staged.unlink(missing_ok=True)


def wait_for_attempt(client, run_id, sha, previous, poll, sleep=time.sleep):
    # The API can still show the old completed attempt immediately after a rerun.
    for _ in range(12):
        run = checked_run(client, run_id, sha)
        if run["run_attempt"] > previous:
            return run["run_attempt"]
        sleep(min(poll, 10))
    raise WatchError("No new attempt was observed after the retry request.")


def watch(client, args, report, sleep=time.sleep):
    last_status = None
    minimum_attempt = 1
    while True:
        run = checked_run(client, args.run_id, args.sha)
        attempt = run["run_attempt"]
        if attempt < minimum_attempt:
            # A delayed API response must not trigger a second retry of an older attempt.
            sleep(args.poll_seconds)
            continue
        minimum_attempt = attempt
        status = (attempt, run["status"], run["conclusion"])
        if status != last_status:
            print(f"Attempt {attempt}: {status[1]} {status[2] or ''}", flush=True)
            last_status = status
            report["current"] = {"attempt": attempt, "status": status[1], "conclusion": status[2],
                                 "observed_at": now()}
            save_report(args.report, report)
        if run["status"] != "completed":
            sleep(args.poll_seconds)
            continue

        jobs = client.jobs(args.run_id, attempt)
        record = {"attempt": attempt, "conclusion": run["conclusion"], "observed_at": now(),
                  "jobs": [job_summary(job) for job in jobs.values()]}
        report["attempts"].append(record)
        if run["conclusion"] == "success":
            report["result"] = "success"
            return 0

        desktop = runner_failure_job(run, jobs)
        if desktop is not None:
            annotations = client.annotations(desktop["id"])
            record["runner_annotations"] = [
                {key: annotation.get(key) for key in ("annotation_level", "title", "message")}
                for annotation in annotations
            ]
            record["runner_allocation_failure"] = confirmed_runner_failure(annotations)
        retry = args.retry_infra and attempt < args.max_attempts and record.get("runner_allocation_failure")
        if not retry:
            report["result"] = "failure"
            print("Run failed or was cancelled; no authorized infrastructure retry remains.", flush=True)
            return 1

        record["retry"] = "planned"
        save_report(args.report, report)
        delay = args.retry_delay * (2 ** min(attempt - 1, 2))
        print(f"Confirmed hosted runner allocation failure. Retry after {delay}s.", flush=True)
        sleep(delay)
        current = checked_run(client, args.run_id, args.sha)
        if current["run_attempt"] != attempt or current["status"] != "completed" or current["conclusion"] != "failure":
            record["retry"] = "superseded"
            minimum_attempt = max(minimum_attempt, current["run_attempt"])
            save_report(args.report, report)
            continue
        client.rerun(args.run_id)
        record["retry"] = "requested"
        save_report(args.report, report)
        minimum_attempt = wait_for_attempt(client, args.run_id, args.sha, attempt, args.poll_seconds, sleep)


def positive(value):
    number = int(value)
    if number < 1:
        raise argparse.ArgumentTypeError("Expected a positive integer.")
    return number


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("run_id", type=positive)
    parser.add_argument("--sha", required=True, help="Expected full Git commit SHA for this run.")
    parser.add_argument("--retry-infra", action="store_true", help="Authorize retry of confirmed runner allocation failures.")
    parser.add_argument("--max-attempts", type=positive, default=4, help="Maximum cumulative run attempt number.")
    parser.add_argument("--poll-seconds", type=positive, default=30)
    parser.add_argument("--retry-delay", type=positive, default=60, help="Base delay in seconds, capped at 4x.")
    parser.add_argument("--report", type=Path, help="New JSON evidence file (optional).")
    args = parser.parse_args()
    if not re.fullmatch(r"[0-9a-f]{40}", args.sha):
        parser.error("--sha must be the full lowercase commit SHA.")
    if args.report:
        try:
            # Exclusively reserve the report path so an existing record is never overwritten.
            args.report.touch(exist_ok=False)
        except OSError as error:
            parser.error(f"Cannot create report: {error}")

    report = {"repository": REPO, "run_id": args.run_id, "expected_sha": args.sha,
              "started_at": now(), "attempts": [], "result": "monitoring"}
    try:
        return watch(GitHub(), args, report)
    except (WatchError, KeyError, ValueError, TypeError, OSError) as error:
        report["result"] = "error"
        print(str(error), file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        report["result"] = "interrupted"
        return 130
    finally:
        report["finished_at"] = now()
        save_report(args.report, report)


if __name__ == "__main__":
    sys.exit(main())
