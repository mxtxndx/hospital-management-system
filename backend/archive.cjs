// Uses standard libpq environment variables. Never pass a database password on the command line.
const fs = require("node:fs");
const { pipeline } = require("node:stream/promises");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const {
  randomBytes,
  createCipheriv,
  createDecipheriv,
} = require("node:crypto");
const { Writable } = require("node:stream");
const path = require("node:path");

function tool(name, args, stdin = false) {
  const command = process.env.PG_BIN
    ? path.join(process.env.PG_BIN, name)
    : name;
  const proc = spawn(command, args, {
    stdio: stdin
      ? ["pipe", "ignore", "inherit"]
      : ["ignore", "pipe", "inherit"],
    windowsHide: true,
  });
  const done = once(proc, "close").then(([status]) => {
    if (status !== 0) throw Error(name + " failed");
  });
  return { proc, done };
}
async function run() {
  const [mode, file, target] = process.argv.slice(2);
  if (!/^[a-f0-9]{64}$/i.test(process.env.HMS_BACKUP_KEY || ""))
    throw Error("Set HMS_BACKUP_KEY to 32 random bytes encoded as hex");
  const key = Buffer.from(process.env.HMS_BACKUP_KEY, "hex");
  if (!file || !["backup", "verify", "restore"].includes(mode))
    throw Error("Expected backup|verify|restore archive [new_database]");
  if (mode === "backup") {
    if (!/^[a-zA-Z0-9_]+$/.test(process.env.PGDATABASE || ""))
      throw Error("Set PGDATABASE");
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    const handle = await fs.promises.open(file, "wx", 0o600);
    try {
      await handle.write(Buffer.concat([Buffer.from("HMS1"), iv]));
      const { proc, done } = tool("pg_dump", [
        "-w",
        "-Fc",
        "--no-owner",
        "--no-acl",
      ]);
      await Promise.all([
        pipeline(
          proc.stdout,
          cipher,
          fs.createWriteStream(file, { fd: handle.fd, autoClose: false }),
        ),
        done,
      ]);
      await handle.write(cipher.getAuthTag());
      await handle.sync();
    } finally {
      await handle.close();
    }
    return;
  }
  const src = await fs.promises.open(file, "r");
  try {
    const { size } = await src.stat();
    if (size <= 32) throw Error("Truncated archive");
    const header = Buffer.alloc(16),
      tag = Buffer.alloc(16);
    await src.read(header, 0, 16, 0);
    await src.read(tag, 0, 16, size - 16);
    if (header.toString("ascii", 0, 4) !== "HMS1")
      throw Error("Invalid format");
    function decrypt(out) {
      const decipher = createDecipheriv("aes-256-gcm", key, header.subarray(4));
      decipher.setAuthTag(tag);
      return pipeline(
        fs.createReadStream(file, {
          fd: src.fd,
          start: 16,
          end: size - 17,
          autoClose: false,
        }),
        decipher,
        out,
      );
    }
    await decrypt(
      new Writable({
        write(chunk, enc, cb) {
          cb();
        },
      }),
    );
    if (mode === "verify") return;
    if (
      !/^hms_restore_[a-z0-9_]{1,48}$/.test(target || "") ||
      target === process.env.PGDATABASE
    )
      throw Error("Use a fresh hms_restore_ target");
    await tool("createdb", ["-w", "--maintenance-db=postgres", target]).done;
    const { proc, done } = tool(
      "pg_restore",
      [
        "-w",
        "--exit-on-error",
        "--single-transaction",
        "--no-owner",
        "--no-acl",
        "-d",
        target,
      ],
      true,
    );
    await Promise.all([decrypt(proc.stdin), done]);
  } finally {
    await src.close();
  }
}
run()
  .then(() => console.log("Completed " + process.argv[2]))
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
