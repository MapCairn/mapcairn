// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_TIMEOUT_SECONDS,
  INTERVAL_SECONDS,
  MAX_TIMEOUT_SECONDS,
  main,
  parseArguments,
  readChecks,
  summarise,
  wait,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/agents/waitForChecks.mjs";

const SCRIPT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../../scripts/agents/waitForChecks.mjs",
);
const CHILD_TIMEOUT_MS = 30_000;
const MS_PER_SECOND = 1000;

interface Check {
  name: string;
  bucket: string;
}

interface Answer {
  status: number;
  stdout: string;
  stderr?: string;
}

const checks = (...buckets: string[]): Check[] =>
  buckets.map((bucket, index) => ({ name: `check-${index}`, bucket }));
const answer = (list: Check[], status = 0): Answer => ({
  status,
  stdout: JSON.stringify(list),
});

/** A clock that only moves when the code under test sleeps. */
function fakeClock() {
  let milliseconds = 0;
  return {
    now: () => milliseconds,
    sleep: async (ms: number) => {
      milliseconds += ms;
    },
  };
}

/** Answers from a list, one for each poll, and repeats the last one. */
function runner(answers: Answer[]) {
  const calls: string[][] = [];
  const run = (args: string[]) => {
    calls.push(args);
    return answers[Math.min(calls.length - 1, answers.length - 1)] as Answer;
  };
  return { run, calls };
}

describe("parseArguments", () => {
  it("takes a pull request number alone, with the default timeout", () => {
    expect(parseArguments(["12"])).toEqual({
      number: 12,
      timeoutSeconds: DEFAULT_TIMEOUT_SECONDS,
    });
  });

  it("takes --timeout and a whole number of seconds", () => {
    expect(parseArguments(["12", "--timeout", "90"])).toEqual({
      number: 12,
      timeoutSeconds: 90,
    });
  });

  it.each([
    [[]],
    [["0"]],
    [["01"]],
    [["abc"]],
    [["1.5"]],
    [["-3"]],
    [["12", "--timeout"]],
    [["12", "--timeout", "0"]],
    [["12", "--timeout", "-1"]],
    [["12", "--timeout", "abc"]],
    [["12", "--timeout", "1.5"]],
    [["12", "--timeout", String(MAX_TIMEOUT_SECONDS + 1)]],
    [["12", "--timeout=90"]],
    [["12", "--timeout", "90", "--timeout", "90"]],
    [["12", "--repo", "other/repo"]],
    [["12", "extra"]],
    [["--timeout", "90", "12"]],
    [["12;ls"]],
  ])("refuses %j", (args) => {
    expect(parseArguments(args)).toBeUndefined();
  });
});

describe("summarise", () => {
  it("reads no checks as pending, because none has started", () => {
    expect(summarise([]).result).toBe("pending");
  });

  it("reads passes and skips as a pass", () => {
    expect(summarise(checks("pass", "skipping", "pass")).result).toBe("pass");
  });

  it("reads a pending check as pending", () => {
    expect(summarise(checks("pass", "pending")).result).toBe("pending");
  });

  it("reads a failed or cancelled check as a failure, even while others run", () => {
    expect(summarise(checks("pending", "fail")).result).toBe("fail");
    expect(summarise(checks("pass", "cancel")).result).toBe("fail");
  });

  it("counts each bucket", () => {
    expect(summarise(checks("pass", "pass", "pending", "fail"))).toEqual({
      result: "fail",
      passed: 2,
      pending: 1,
      failed: 1,
    });
  });
});

describe("readChecks", () => {
  it("asks gh for the required checks of one pull request, read-only", () => {
    const { run, calls } = runner([answer(checks("pass"))]);
    expect(readChecks(12, run)).toEqual(checks("pass"));
    expect(calls).toEqual([
      [
        "pr",
        "checks",
        "12",
        "--repo",
        "MapCairn/mapcairn",
        "--required",
        "--json",
        "name,bucket",
      ],
    ]);
  });

  it("reads the list when gh exits 8 for a pending check or 1 for a failure", () => {
    expect(readChecks(1, () => answer(checks("pending"), 8))).toEqual(
      checks("pending"),
    );
    expect(readChecks(1, () => answer(checks("fail"), 1))).toEqual(
      checks("fail"),
    );
  });

  it("reads gh's 'no checks reported' answer as an empty list", () => {
    const none = {
      status: 1,
      stdout: "",
      stderr: "no required checks reported on the 'x' branch",
    };
    expect(readChecks(1, () => none)).toEqual([]);
  });

  it("throws on any other gh failure, without the output", () => {
    const broken = {
      status: 4,
      stdout: "",
      stderr: "authentication token abc",
    };
    expect(() => readChecks(1, () => broken)).toThrow(
      "gh pr checks failed with exit code 4",
    );
    expect(() => readChecks(1, () => broken)).not.toThrow(/abc/);
  });

  it("throws when gh could not start", () => {
    const missing = { status: null, stdout: "", stderr: "" };
    expect(() => readChecks(1, () => missing)).toThrow(
      "gh pr checks did not run",
    );
  });

  it("throws on output that is not a list of checks", () => {
    expect(() => readChecks(1, () => ({ status: 0, stdout: "{}" }))).toThrow(
      "gh pr checks gave output that is not a list",
    );
    expect(() => readChecks(1, () => ({ status: 0, stdout: "nope" }))).toThrow(
      "gh pr checks gave output that is not a list",
    );
  });
});

describe("wait", () => {
  const lines: string[] = [];
  const log = (line: string) => lines.push(line);

  it("returns at once when every check has passed", async () => {
    lines.length = 0;
    const clock = fakeClock();
    const { run, calls } = runner([answer(checks("pass", "pass"))]);
    const code = await wait(12, 600, { run, log, ...clock });
    expect(code).toBe(0);
    expect(calls).toHaveLength(1);
    expect(clock.now()).toBe(0);
    expect(lines).toEqual(["#12: 2 passed, 0 pending, 0 failed", "pass"]);
  });

  it("polls at the interval until the checks pass", async () => {
    lines.length = 0;
    const clock = fakeClock();
    const { run, calls } = runner([
      answer([]),
      answer(checks("pass", "pending")),
      answer(checks("pass", "pass")),
    ]);
    const code = await wait(12, 600, { run, log, ...clock });
    expect(code).toBe(0);
    expect(calls).toHaveLength(3);
    expect(clock.now()).toBe(2 * INTERVAL_SECONDS * MS_PER_SECOND);
    expect(lines.at(-1)).toBe("pass");
    expect(lines).toHaveLength(4);
  });

  it("stops at the first failure and exits 1", async () => {
    lines.length = 0;
    const clock = fakeClock();
    const { run, calls } = runner([
      answer(checks("pending", "pending")),
      answer(checks("fail", "pending"), 1),
    ]);
    const code = await wait(12, 600, { run, log, ...clock });
    expect(code).toBe(1);
    expect(calls).toHaveLength(2);
    expect(lines.at(-1)).toBe("fail");
  });

  it("gives up with exit 3 and 'pending' once the timeout would pass", async () => {
    lines.length = 0;
    const clock = fakeClock();
    const { run, calls } = runner([answer(checks("pending"), 8)]);
    const timeout = 3 * INTERVAL_SECONDS;
    const code = await wait(12, timeout, { run, log, ...clock });
    expect(code).toBe(3);
    expect(calls).toHaveLength(4);
    expect(clock.now()).toBe(timeout * MS_PER_SECOND);
    expect(lines.at(-1)).toBe("pending: timed out after 180 seconds");
  });

  it("polls once when the timeout is shorter than the interval", async () => {
    lines.length = 0;
    const clock = fakeClock();
    const { run, calls } = runner([answer(checks("pending"), 8)]);
    expect(await wait(12, 5, { run, log, ...clock })).toBe(3);
    expect(calls).toHaveLength(1);
    expect(clock.now()).toBe(0);
  });

  it("never sleeps for real", async () => {
    lines.length = 0;
    const started = Date.now();
    const clock = fakeClock();
    const { run } = runner([answer(checks("pending"), 8)]);
    await wait(12, MAX_TIMEOUT_SECONDS, { run, log, ...clock });
    expect(Date.now() - started).toBeLessThan(CHILD_TIMEOUT_MS);
  });
});

describe("main", () => {
  it("prints usage and exits 2 for arguments it does not accept", async () => {
    const errors: string[] = [];
    const code = await main(["12", "--repo", "x/y"], {
      error: (line: string) => errors.push(line),
    });
    expect(code).toBe(2);
    expect(errors[0]).toContain("usage: node scripts/agents/waitForChecks.mjs");
  });

  it("exits 2 with the error message when gh cannot be read", async () => {
    const errors: string[] = [];
    const clock = fakeClock();
    const code = await main(["12"], {
      run: () => ({ status: 4, stdout: "", stderr: "" }),
      error: (line: string) => errors.push(line),
      log: () => undefined,
      ...clock,
    });
    expect(code).toBe(2);
    expect(errors).toEqual(["gh pr checks failed with exit code 4"]);
  });

  it("returns the wait's exit code", async () => {
    const clock = fakeClock();
    const code = await main(["12", "--timeout", "60"], {
      run: () => answer(checks("pass")),
      log: () => undefined,
      ...clock,
    });
    expect(code).toBe(0);
  });
});

describe("the command line", () => {
  it("prints usage and exits 2 for a bad number, without running gh", () => {
    const result = spawnSync(process.execPath, [SCRIPT, "abc"], {
      encoding: "utf8",
      timeout: CHILD_TIMEOUT_MS,
    });
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("usage:");
  });
});
