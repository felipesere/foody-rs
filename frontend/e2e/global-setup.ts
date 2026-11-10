import { execFileSync } from "node:child_process";

// Create/migrate the e2e database and load the seed users (felipe@, charlotte@).
// Both commands are idempotent, so repeated runs reuse the same file.
export default function globalSetup() {
  execFileSync("bin/rails", ["db:prepare", "db:seed"], {
    cwd: "../backend",
    env: {
      ...process.env,
      RAILS_ENV: "test",
      DATABASE_URL: "sqlite3:storage/e2e.sqlite3",
    },
    stdio: "inherit",
  });
}
