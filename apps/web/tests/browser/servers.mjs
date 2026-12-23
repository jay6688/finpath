/* Starts the two servers the browser tests need:
     1. the real API with fixture data (apps/api/tests/browser_server.py);
     2. the production web build (`next start`).
   In production mode the web app only accepts an HTTPS API, and the tests keep
   that check. So the API gets a throwaway certificate for 127.0.0.1, made for
   this run in a temp folder, and only this web process is told to trust it. */

import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import https from "node:https";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { API_PORT, WEB_PORT } from "./ports.mjs";

const webRoot = fileURLToPath(new URL("../..", import.meta.url));
const repoRoot = path.resolve(webRoot, "../..");
const windows = process.platform === "win32";

if (!existsSync(path.join(webRoot, ".next", "BUILD_ID"))) {
  console.error("No production build found. Run `corepack pnpm build:web` first.");
  process.exit(1);
}

const localPython = path.join(repoRoot, ".venv", windows ? "Scripts/python.exe" : "bin/python");
const python = existsSync(localPython) ? localPython : "python";
const gitOpenssl = "C:/Program Files/Git/usr/bin/openssl.exe";
const openssl = windows && existsSync(gitOpenssl) ? gitOpenssl : "openssl";

const certs = mkdtempSync(path.join(tmpdir(), "finpath-browser-"));
const key = path.join(certs, "key.pem");
const cert = path.join(certs, "cert.pem");
const children = [];

function stop(code) {
  for (const child of children) child.kill();
  rmSync(certs, { recursive: true, force: true });
  process.exit(code);
}
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));

const made = spawnSync(
  openssl,
  [
    "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
    "-subj", "/CN=127.0.0.1", "-addext", "subjectAltName=IP:127.0.0.1",
    "-keyout", key, "-out", cert,
  ],
  // Git Bash would otherwise rewrite "/CN=…" into a Windows path.
  { encoding: "utf8", env: { ...process.env, MSYS_NO_PATHCONV: "1" } },
);
if (made.status !== 0) {
  console.error("Could not make the test certificate.", made.error ?? made.stderr);
  stop(1);
}

function start(command, args, options) {
  const child = spawn(command, args, { stdio: "inherit", ...options });
  child.on("error", (error) => {
    console.error(error);
    stop(1);
  });
  // Neither server should ever stop by itself during a run.
  child.on("exit", (code) => stop(code ?? 1));
  children.push(child);
}

start(
  python,
  [
    "-m", "uvicorn", "tests.browser_server:app", "--app-dir", "apps/api",
    "--host", "127.0.0.1", "--port", String(API_PORT),
    "--ssl-keyfile", key, "--ssl-certfile", cert, "--log-level", "warning",
  ],
  { cwd: repoRoot },
);

// The web server starts only once the API answers, so no page is tested without its data.
const apiAnswers = () =>
  new Promise((resolve) => {
    https
      .get(`https://127.0.0.1:${API_PORT}/health`, { ca: readFileSync(cert) }, (response) => {
        response.resume();
        resolve(response.statusCode === 200);
      })
      .on("error", () => resolve(false));
  });
while (!(await apiAnswers())) await new Promise((resolve) => setTimeout(resolve, 100));

start(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(WEB_PORT)],
  {
    cwd: webRoot,
    env: {
      ...process.env,
      FINPATH_API_BASE_URL: `https://127.0.0.1:${API_PORT}`,
      NODE_EXTRA_CA_CERTS: cert,
    },
  },
);
