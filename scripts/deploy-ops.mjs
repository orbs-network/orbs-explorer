import { execFileSync, spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { parseEnv } from "node:util";

const [target, project, version] = process.argv.slice(2);
const production = target === "production";
const file = production ? "apps/ops/.env.local" : "apps/ops/.env.preview.local";
const read = (path) => readFileSync(path, "utf8");
const scope = process.env.VERCEL_SCOPE
  ? ["--scope", process.env.VERCEL_SCOPE]
  : [];

function settings() {
  if (!existsSync(file))
    throw Error(`Create ${file} from apps/ops/.env.example first.`);
  const local = parseEnv(read(file));
  const keys = Object.keys(parseEnv(read("apps/ops/.env.example")));
  const values = Object.fromEntries(
    keys.filter((key) => local[key]?.trim()).map((key) => [key, local[key]]),
  );
  if (
    !values.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.endsWith(
      ".apps.googleusercontent.com",
    )
  )
    throw Error(`Check NEXT_PUBLIC_GOOGLE_CLIENT_ID in ${file}.`);
  if (Buffer.byteLength(values.OPS_SESSION_SECRET ?? "") < 32)
    throw Error(`OPS_SESSION_SECRET must be at least 32 bytes in ${file}.`);
  if (
    (production || values.PARTNER_PORTAL_ADMIN_TOKEN) &&
    (values.PARTNER_PORTAL_ADMIN_TOKEN?.length ?? 0) < 32
  )
    throw Error(
      `PARTNER_PORTAL_ADMIN_TOKEN must be at least 32 characters in ${file}.`,
    );
  // Local development often points at 127.0.0.1. Never send the admin token there.
  const url = new URL(
    values.PARTNER_PORTAL_URL || "https://launch.orbs.network",
  );
  if (["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    values.PARTNER_PORTAL_URL = "https://launch.orbs.network";
  else if (url.protocol !== "https:" || url.username || url.password)
    throw Error("Use an HTTPS origin for PARTNER_PORTAL_URL.");
  return values;
}

function stageSources(stage) {
  const paths = execFileSync(
    "git",
    [
      "ls-files",
      "--cached",
      "--others",
      "--exclude-standard",
      "-z",
      "--",
      "apps/ops",
      "apps/explorer/package.json",
      "packages",
      "package.json",
      "pnpm-lock.yaml",
      "pnpm-workspace.yaml",
      "tsconfig.base.json",
      "tsconfig.json",
    ],
    { encoding: "utf8" },
  );
  for (const path of paths.split("\0")) {
    if (
      !path ||
      !existsSync(path) ||
      basename(path).startsWith(".env") ||
      /(^|\/)(node_modules|\.next|\.vercel)\/|\.(pem|tsbuildinfo)$/.test(path)
    )
      continue;
    const destination = join(stage, path);
    mkdirSync(dirname(destination), { recursive: true });
    copyFileSync(path, destination);
  }
}

function publish(stage, values) {
  const env = { ...process.env };
  for (const key of Object.keys(parseEnv(read("apps/ops/.env.example"))))
    delete env[key];
  delete env.VERCEL_PROJECT_ID;
  delete env.VERCEL_ORG_ID;
  function vercel(args, cwd, childEnv = env) {
    const run = spawnSync(
      "npx",
      ["--yes", `vercel@${version}`, ...args, ...scope, "--non-interactive"],
      { cwd, env: childEnv, stdio: "inherit" },
    );
    if (run.error) throw run.error;
    if (run.status !== 0) {
      process.exitCode = run.status ?? 1;
      throw Error(`Vercel ${args[0]} failed.`);
    }
  }
  stageSources(stage);
  vercel(
    [
      "api",
      `/v9/projects/${project}`,
      "--method",
      "PATCH",
      "--input",
      join(process.cwd(), "apps/ops/vercel-project.json"),
      "--silent",
    ],
    process.cwd(),
  );
  vercel(
    ["pull", "--project", project, "--environment", target, "--yes"],
    stage,
  );
  const linked = JSON.parse(read(join(stage, ".vercel/project.json")));
  if (
    linked.projectId !== project ||
    linked.settings?.rootDirectory !== "apps/ops"
  )
    throw Error("The pulled Vercel project does not match the Ops target.");
  // Use pull for project settings only. Keep runtime secrets out of the build.
  writeFileSync(join(stage, ".vercel", `.env.${target}.local`), "");
  const buildEnv = { ...env };
  delete buildEnv.VERCEL_TOKEN;
  delete buildEnv.VERCEL_AUTH_TOKEN;
  for (const [key, value] of Object.entries(values))
    if (key.startsWith("NEXT_PUBLIC_")) buildEnv[key] = value;
  const flags = production ? ["--prod"] : ["--target", "preview"];
  vercel(["build", ...flags], stage, buildEnv);
  const output = JSON.parse(read(join(stage, ".vercel/output/config.json")));
  if (
    output.version !== 3 ||
    !existsSync(join(stage, ".vercel/output/functions"))
  )
    throw Error("Expected a Vercel build with Ops server functions.");
  const runtime = Object.keys(values).filter(
    (key) => !key.startsWith("NEXT_PUBLIC_"),
  );
  vercel(
    [
      "deploy",
      "--prebuilt",
      "--project",
      project,
      ...flags,
      "--archive=tgz",
      "--yes",
      ...runtime.flatMap((key) => ["--env", key]),
    ],
    stage,
    { ...env, ...values },
  );
}

const stage = mkdtempSync(join(tmpdir(), "orbs-ops-"));
try {
  publish(stage, settings());
} catch (error) {
  console.error(
    error instanceof TypeError
      ? "Invalid Ops deployment configuration."
      : error.message,
  );
  process.exitCode ||= 1;
} finally {
  rmSync(stage, { recursive: true, force: true });
}
