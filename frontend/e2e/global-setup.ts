import { execFileSync } from "node:child_process";
import { seedVisualData } from "./visual-data.ts";

const rails = (args: string[]) =>
  execFileSync("bin/rails", args, {
    cwd: "../backend",
    env: {
      ...process.env,
      RAILS_ENV: "test",
      DATABASE_URL: "sqlite3:storage/e2e.sqlite3",
    },
    stdio: "inherit",
  });

// Children go first: recipes, lists and meal plans reference the group's users
// (created_by), so destroying the group outright trips foreign keys.
const RESET_VISUAL_GROUP = `
  group = Group.find_by(name: "Visual Baseline")
  if group
    %i[mealplans shoppinglists recipes ingredients aisles storage_locations].each do |assoc|
      group.public_send(assoc).find_each(&:destroy!)
    end
    group.destroy!
  end
  Group.create!(name: "Visual Baseline").users.create!(email: "visual@example.com", name: "Visual")
`;

// Create/migrate the e2e database and load the seed users (felipe@, charlotte@).
// Both commands are idempotent, so repeated runs reuse the same file.
//
// The "Visual Baseline" group is rebuilt from scratch on every run so the
// screenshot and aria baselines always see exactly the same data.
export default async function globalSetup() {
  rails(["db:prepare", "db:seed"]);
  rails(["runner", RESET_VISUAL_GROUP]);
  await seedVisualData();
}
