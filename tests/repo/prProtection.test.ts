// @ts-expect-error Node types are not part of this browser-focused project's TypeScript config.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const runtimeProcess = (globalThis as { process?: { cwd?: () => string } }).process;
const root = runtimeProcess?.cwd?.() ?? ".";
const read = (path: string): string => readFileSync(resolve(root, path), "utf8");

describe("repository pull request protection", () => {
  it("includes ownership, a PR template, and strict main protection for verify", () => {
    expect(read(".github/CODEOWNERS").trim()).toBe("* @AshuArmada");
    expect(read(".github/PULL_REQUEST_TEMPLATE.md")).toMatch(/## Summary/);
    expect(read(".github/PULL_REQUEST_TEMPLATE.md")).toMatch(/Codex stage\/review notes/);
    expect(read(".github/PULL_REQUEST_TEMPLATE.md")).toContain("sync-global-events.mjs --check");

    const protection = JSON.parse(read(".github/branch-protection-main.json")) as {
      required_status_checks: { strict: boolean; contexts: string[] };
      enforce_admins: boolean;
      required_pull_request_reviews: {
        required_approving_review_count: number;
        dismiss_stale_reviews: boolean;
        require_code_owner_reviews: boolean;
      };
      allow_force_pushes: boolean;
      allow_deletions: boolean;
      restrictions: null;
    };
    expect(protection.required_status_checks).toEqual({ strict: true, contexts: ["verify"] });
    expect(protection.required_pull_request_reviews).toEqual({
      dismiss_stale_reviews: true,
      required_approving_review_count: 0,
      require_code_owner_reviews: false,
    });
    expect(protection.enforce_admins).toBe(true);
    expect(protection.allow_force_pushes).toBe(false);
    expect(protection.allow_deletions).toBe(false);
    expect(protection.restrictions).toBeNull();
  });

  it("opens a pull request for automated global events catalog updates", () => {
    const workflow = read(".github/workflows/sync-global-events.yml");
    expect(workflow).toContain("pull-requests: write");
    expect(workflow).toContain("git checkout -B chore/sync-global-events");
    expect(workflow).toContain("git push --force-with-lease origin chore/sync-global-events");
    expect(workflow).toContain("gh pr list --head chore/sync-global-events --base main --state open --json number -q '.[0].number'");
    expect(workflow).toContain("gh pr create --base main --head chore/sync-global-events");
    expect(workflow).toContain("GH_TOKEN: ${{ github.token }}");
    expect(workflow).not.toContain("git push origin main");
  });

  it("blocks pushes to main and allows other refs", () => {
    const hook = resolve(root, ".githooks/pre-push");
    const runHook = (remoteRef: string) => spawnSync("sh", [hook], {
      cwd: root,
      encoding: "utf8",
      input: `refs/heads/topic abc ${remoteRef} 000\n`,
    });
    const mainPush = runHook("refs/heads/main");

    if (mainPush.error?.code === "ENOENT") {
      expect(read(".githooks/pre-push")).toContain('[ "$remote_ref" = "refs/heads/main" ]');
      expect(read(".githooks/pre-push")).toContain("exit 1");
    } else {
      expect(mainPush.status).toBe(1);
      expect(mainPush.stderr).toContain("Error: direct pushes to 'main' are blocked.");
      expect(runHook("refs/heads/topic").status).toBe(0);
    }

    const packageJson = JSON.parse(read("package.json")) as { scripts: Record<string, string> };
    expect(packageJson.scripts.prepare).toBe("node scripts/install-git-hooks.mjs");
    expect(read("scripts/install-git-hooks.mjs")).toContain('"core.hooksPath", ".githooks"');
  });
});
