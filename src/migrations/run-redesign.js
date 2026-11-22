/*
 *   npm run migrate:redesign                 dry run (default): prints what would change
 *   npm run migrate:redesign -- --apply      applies the changes
 *
 * Applying against a non-local database also needs --confirm-host=<host>,
 * so it can never run against production by accident.
 */
import fs from "node:fs/promises";
import mongoose from "mongoose";
import { env } from "../config/env.js";
import { databaseHost, isLocalDatabase } from "../utils/database.js";
import { runRedesignMigration } from "./redesign.js";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const confirmHost = args.find((arg) => arg.startsWith("--confirm-host="))?.split("=")[1];

const host = databaseHost(env.MONGODB_URI);
const isLocal = isLocalDatabase(env.MONGODB_URI);

console.log(`Target database host: ${host}`);
console.log(apply ? "Mode: APPLY" : "Mode: dry run (no changes). Use --apply to write.");

if (apply && !isLocal && confirmHost !== host) {
  console.error(
    `Refusing to apply to a non-local database. Take a backup first, then re-run with --confirm-host=${host}`
  );
  process.exit(1);
}

// Connecting must write nothing. Indexes are created explicitly, and only by --apply.
mongoose.set("autoIndex", false);
mongoose.set("autoCreate", false);
await mongoose.connect(env.MONGODB_URI, {
  autoIndex: false,
  autoCreate: false,
  serverSelectionTimeoutMS: 8000,
});

try {
  const report = await runRedesignMigration({ apply });
  const print = (title, list) => {
    console.log(`\n${title} (${list.length})`);
    list.forEach((line) => console.log(`  - ${line}`));
  };
  print(apply ? "Changes applied" : "Changes that would be applied", report.changes);
  print("Warnings", report.warnings);
  print("Not mapped / needs attention", report.unmapped);

  await fs.mkdir("migration-reports", { recursive: true });
  const file = `migration-reports/redesign-${apply ? "apply" : "dry-run"}-${Date.now()}.json`;
  await fs.writeFile(file, JSON.stringify({ host, ...report }, null, 2));
  console.log(`\nReport saved to ${file}`);
} finally {
  await mongoose.disconnect();
}
