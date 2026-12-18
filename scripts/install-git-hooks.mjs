import { existsSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const gitPath = resolve(process.cwd(), ".git");

if (!existsSync(gitPath) || !statSync(gitPath).isDirectory()) {
  process.exit(0);
}

const result = spawnSync("git", ["config", "core.hooksPath", ".githooks"], {
  cwd: process.cwd(),
  stdio: "inherit",
});

if (result.error) {
  console.error(`Unable to configure Git hooks: ${result.error.message}`);
  process.exit(1);
}

if (result.status !== 0) {
  process.exit(result.status ?? 1);
}
