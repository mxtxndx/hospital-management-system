const test = require("node:test");
const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { execFileSync } = require("node:child_process");

test("encrypted archive restores synthetic rows and rejects tampering", () => {
  assert.equal(process.env.PGHOST, "127.0.0.1");
  assert.equal(process.env.PGDATABASE, "hms_test");
  const suffix = randomBytes(10).toString("hex");
  const source = "hms_fixture_" + suffix;
  const target = "hms_restore_" + suffix;
  const env = {
    ...process.env,
    PGDATABASE: source,
    PGHOSTADDR: "127.0.0.1",
    HMS_BACKUP_KEY: randomBytes(32).toString("hex"),
  };
  const run = (name, args) => execFileSync(name, args, {
    env, encoding: "utf8", stdio: "pipe", windowsHide: true,
  }).trim();
  const pg = (tool, ...args) => run(path.join(env.PG_BIN || "", tool), ["-w", ...args]);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wardline-"));
  const file = path.join(dir, "test.hmsbackup");
  const archive = (mode, ...args) => run(process.execPath, [
    path.join(__dirname, "archive.cjs"), mode, file, ...args,
  ]);
  const created = [];
  try {
    pg("createdb", "--maintenance-db=postgres", source);
    created.push(source);
    pg("psql", "-X", "-v", "ON_ERROR_STOP=1", "-d", source, "-c",
      "CREATE TABLE tickets(id int PRIMARY KEY, state text); INSERT INTO tickets VALUES (41,'WAITING'),(42,'CLOSED');");
    archive("backup");
    archive("verify");
    archive("restore", target);
    created.push(target);
    assert.equal(pg("psql", "-XAt", "-d", target, "-c",
      "SELECT string_agg(id || '-' || state, ',' ORDER BY id) FROM tickets;"),
      "41-WAITING,42-CLOSED");
    const bytes = fs.readFileSync(file);
    bytes[20] ^= 1;
    fs.writeFileSync(file, bytes);
    assert.throws(() => archive("verify"), /authenticat/i);
  } finally {
    if (fs.existsSync(file)) fs.unlinkSync(file);
    fs.rmdirSync(dir);
    for (const db of created.reverse()) pg("dropdb", "--maintenance-db=postgres", db);
  }
});
