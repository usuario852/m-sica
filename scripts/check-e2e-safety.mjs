import assert from "node:assert/strict";
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { createServer } from "node:net";

const script = fs.readFileSync(new URL("./run-e2e.sh", import.meta.url), "utf8");
assert.match(script, /MUSICA_ALLOW_E2E_RESET/);
assert.match(script, /if \[\[ -n "\$\{DATABASE_URL:-\}" \]\]/);
assert.match(script, /E2E_PG_ADMIN_URL debe apuntar a 127\.0\.0\.1 o localhost/);
assert.match(script, /DROP DATABASE IF EXISTS \$E2E_DB/);
assert.doesNotMatch(script, /rm -rf \.data\/pglite/);
assert.doesNotMatch(script, /pgrep|kill\s+\$\(/, "E2E must not kill arbitrary app processes");
assert.match(script, /Port 3100 is already in use/);
assert.match(script, /trap cleanup EXIT INT TERM/);
assert.match(script, /APP_PID=\$!/);
assert.match(script, /curl --silent --fail http:\/\/127\.0\.0\.1:3100\/login/);

// Guard tests must stop before deletion, seeding, or builds.
const noOptIn = spawnSync("bash", ["scripts/run-e2e.sh"], {
  encoding: "utf8",
  env: { ...process.env, MUSICA_ALLOW_E2E_RESET: "", DATABASE_URL: "" },
});
assert.equal(noOptIn.status, 2);
assert.match(noOptIn.stderr, /Refusing to reset E2E data/);
const remoteDb = spawnSync("bash", ["scripts/run-e2e.sh"], {
  encoding: "utf8",
  env: { ...process.env, MUSICA_ALLOW_E2E_RESET: "1", DATABASE_URL: "postgres:\/\/example.invalid\/prod" },
});
assert.equal(remoteDb.status, 2);
assert.match(remoteDb.stderr, /must never touch remote PostgreSQL\/Supabase/);

const remoteAdmin = spawnSync("bash", ["scripts/run-e2e.sh"], {
  encoding: "utf8",
  env: { ...process.env, MUSICA_ALLOW_E2E_RESET: "1", DATABASE_URL: "", E2E_PG_ADMIN_URL: "postgres://u@db.supabase.co:5432/postgres" },
});
assert.equal(remoteAdmin.status, 2);
assert.match(remoteAdmin.stderr, /127\.0\.0\.1 o localhost/);

// A busy E2E port must be rejected before the script can delete fixtures or seed data.
const server = createServer();
await new Promise((resolve, reject) => {
  server.once("error", reject);
  server.listen(3100, "127.0.0.1", resolve);
});
try {
  const portBusy = spawnSync("bash", ["scripts/run-e2e.sh"], {
    encoding: "utf8",
    env: { ...process.env, MUSICA_ALLOW_E2E_RESET: "1", DATABASE_URL: "" },
  });
  assert.equal(portBusy.status, 2);
  assert.match(portBusy.stderr, /Port 3100 is already in use/);
} finally {
  await new Promise((resolve) => server.close(resolve));
}

console.log("PASS E2E safety: opt-in required, remote DB rejected, disposable local PostgreSQL only, no broad process kill, busy port rejected, owned process cleanup configured.");
