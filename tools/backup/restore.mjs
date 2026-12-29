// Checks a backup, or puts one into a NEW, EMPTY Supabase project.
//   node tools/backup/restore.mjs check
//   node tools/backup/restore.mjs into https://your-new-project.supabase.co
// It uses the newest backup. It refuses the live project, and any project
// that already has data in it.
import os from "node:os";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { LIVE_URL, TABLES, checkBackup, connect, fileAddress, fingerprint, inside, readKey } from "./shared.mjs";

const BACKUPS = path.join(os.homedir(), "Grommet Backups");

function newestBackup() {
  const names = existsSync(BACKUPS) ? readdirSync(BACKUPS) : [];
  const newest = names.filter((name) => /^\d{4}-\d\d-\d\d at \d\d\.\d\d\.\d\d$/.test(name)).sort().pop();
  if (!newest) throw new Error("No finished backups in " + BACKUPS);
  return path.join(BACKUPS, newest);
}

async function restoreInto(address, folder, data) {
  const url = new URL(address);
  if (url.hostname === new URL(LIVE_URL).hostname) throw new Error("That's the live project. Restore into a new, empty one.");
  if (url.protocol !== "https:" && url.hostname !== "localhost") throw new Error("The address must start with https://");
  const target = connect(url.origin, readKey("grommet-restore"));

  // Look before touching anything.
  if ((await target.readAccounts()).length > 0) throw new Error("That project already has accounts. Use a new, empty one.");
  for (const [table, uniqueColumn] of TABLES) {
    if ((await target.readTable(table, uniqueColumn)).length > 0) throw new Error(`That project already has rows in ${table}. Use a new, empty one.`);
  }
  if ((await target.listFiles()).length > 0) throw new Error("That project already has receipt files. Use a new, empty one.");

  console.log("Adding accounts…");
  for (const account of data.accounts) {
    await target.send("POST", "/auth/v1/admin/users", {
      json: {
        id: account.id, email: account.email, email_confirm: Boolean(account.email_confirmed_at),
        user_metadata: account.user_metadata || {},
      },
    });
  }

  for (const [table] of TABLES) {
    const rows = data.tables[table];
    console.log(`Adding ${rows.length} rows to ${table}…`);
    for (let i = 0; i < rows.length; i += 500) {
      await target.send("POST", "/rest/v1/" + table, { json: rows.slice(i, i + 500), headers: { Prefer: "return=minimal" } });
    }
  }
  // Adding a record can raise its car's mileage (sql/006), so set it back.
  for (const asset of data.tables.assets.filter((a) => a.type === "vehicle")) {
    await target.send("PATCH", "/rest/v1/assets?id=eq." + asset.id, { json: { mileage_km: asset.mileage_km } });
  }

  console.log(`Adding ${data.files.length} receipt files…`);
  for (const file of data.files) {
    await target.send("POST", fileAddress(file.name), {
      bytes: readFileSync(inside(path.join(folder, "receipts"), file.name)), headers: { "Content-Type": file.type },
    });
  }

  // Read everything back and compare it with the backup.
  console.log("Comparing with the backup…");
  const different = [];
  for (const [table, uniqueColumn] of TABLES) {
    const byId = (rows) => new Map(rows.map((row) => [row[uniqueColumn], row]));
    if (!isDeepStrictEqual(byId(await target.readTable(table, uniqueColumn)), byId(data.tables[table]))) different.push(table);
  }
  const who = (accounts) => accounts.map((a) => a.id + " " + a.email).sort();
  if (!isDeepStrictEqual(who(await target.readAccounts()), who(data.accounts))) different.push("accounts");
  for (const file of data.files) {
    const { body } = await target.read(fileAddress(file.name));
    const saved = readFileSync(inside(path.join(folder, "receipts"), file.name));
    if (fingerprint(body) !== fingerprint(saved)) different.push("receipt " + file.name);
  }
  if (different.length > 0) throw new Error("These don't match the backup: " + different.join(", "));
}

async function main() {
  const [command, address] = process.argv.slice(2);
  if (command !== "check" && !(command === "into" && address)) {
    throw new Error("Say what to do:\n  node tools/backup/restore.mjs check\n  node tools/backup/restore.mjs into https://your-new-project.supabase.co");
  }
  const folder = newestBackup();
  console.log("Checking " + folder);
  const { manifest, data, problems } = checkBackup(folder);
  if (problems.length > 0) throw new Error("This backup has problems:\n  " + problems.join("\n  "));
  console.log(`The backup is complete: ${manifest.counts.maintenance_records} records, ${manifest.accounts} accounts, ${manifest.files} receipt files.`);

  if (command === "into") {
    await restoreInto(address, folder, data);
    console.log("\nRestored. Everything in the new project matches the backup.\nPasswords aren't in backups: people use \"Forgot password?\" or Google to sign in.");
  }
}

main().catch((error) => {
  console.error("\nStopped. " + error.message);
  process.exitCode = 1;
});
