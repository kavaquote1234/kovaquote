import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { expiryTimeZone, validUntilHasPassed } from "../src/lib/dates.js";

const PUBLISHED_004 = `
ALTER TABLE users ADD COLUMN IF NOT EXISTS timezone_confirmed BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE users SET timezone_confirmed = TRUE WHERE timezone IS NOT NULL AND timezone <> '' AND timezone <> 'America/New_York';
`;

async function applyFiles(db, files) {
  for (const file of files) {
    await db.exec(await readFile(new URL(`../migrations/${file}`, import.meta.url), "utf8"));
  }
}

async function usersByEmail(db) {
  const rows = (await db.query("SELECT email, timezone, timezone_confirmed FROM users ORDER BY email")).rows;
  return Object.fromEntries(rows.map((row) => [row.email, row]));
}

describe("timezone confirmation migrations", () => {
  test("published migration 004 leaves every America/New_York row unconfirmed", async () => {
    const db = new PGlite();
    await applyFiles(db, ["001_init.sql", "002_unpaid_deposit_approval.sql", "003_business_timezone.sql"]);
    await db.query(
      `INSERT INTO users (email, password_hash, business_name, timezone) VALUES
        ('default-east@example.com', 'x', 'Default East', 'America/New_York'),
        ('chosen-east@example.com', 'x', 'Chosen East', 'America/New_York'),
        ('chosen-pacific@example.com', 'x', 'Chosen Pacific', 'America/Los_Angeles')`,
    );
    await db.exec(PUBLISHED_004);
    const before = await usersByEmail(db);
    assert.equal(before["chosen-pacific@example.com"].timezone_confirmed, true);
    assert.equal(before["default-east@example.com"].timezone_confirmed, false);
    assert.equal(before["chosen-east@example.com"].timezone_confirmed, false);
    await applyFiles(db, ["005_keep_chosen_timezone.sql"]);
    const after = await usersByEmail(db);
    assert.equal(after["chosen-pacific@example.com"].timezone_confirmed, true);
    assert.equal(after["default-east@example.com"].timezone, "America/New_York");
    assert.equal(after["chosen-east@example.com"].timezone, "America/New_York");
    assert.equal(after["default-east@example.com"].timezone_confirmed, false);
    assert.equal(after["chosen-east@example.com"].timezone_confirmed, false);
    await db.close();
  });

  test("a confirmed Eastern zone stays confirmed and is not treated as unset", async () => {
    const db = new PGlite();
    await applyFiles(db, [
      "001_init.sql",
      "002_unpaid_deposit_approval.sql",
      "003_business_timezone.sql",
      "004_timezone_confirmed.sql",
    ]);
    await db.query(
      `INSERT INTO users (email, password_hash, business_name, timezone, timezone_confirmed) VALUES
        ('chosen-east@example.com', 'x', 'Chosen East', 'America/New_York', TRUE),
        ('unset-east@example.com', 'x', 'Unset East', 'America/New_York', FALSE),
        ('pacific@example.com', 'x', 'Pacific', 'America/Los_Angeles', FALSE)`,
    );
    await applyFiles(db, ["005_keep_chosen_timezone.sql"]);
    const rows = await usersByEmail(db);
    assert.equal(rows["chosen-east@example.com"].timezone_confirmed, true);
    assert.equal(rows["chosen-east@example.com"].timezone, "America/New_York");
    assert.equal(rows["pacific@example.com"].timezone_confirmed, true);
    assert.equal(rows["unset-east@example.com"].timezone_confirmed, false);

    const chosenEast = rows["chosen-east@example.com"];
    const unset = rows["unset-east@example.com"];
    const easternMidnight = new Date("2026-12-24T05:01:00.000Z");
    assert.equal(expiryTimeZone(chosenEast), "America/New_York");
    assert.equal(validUntilHasPassed("2026-12-23", easternMidnight, expiryTimeZone(chosenEast)), true);
    assert.equal(validUntilHasPassed("2026-12-23", new Date("2026-12-24T04:59:00.000Z"), expiryTimeZone(chosenEast)), false);
    assert.equal(expiryTimeZone(unset), "Pacific/Honolulu");
    assert.equal(validUntilHasPassed("2026-12-23", easternMidnight, expiryTimeZone(unset)), false);
    assert.equal(validUntilHasPassed("2026-12-23", new Date("2026-12-24T10:00:00.000Z"), expiryTimeZone(unset)), true);
    await db.close();
  });
});

describe("payment and decline migration", () => {
  test("existing users, estimates, and invoices survive migration 006", async () => {
    const db = new PGlite();
    await applyFiles(db, [
      "001_init.sql",
      "002_unpaid_deposit_approval.sql",
      "003_business_timezone.sql",
      "004_timezone_confirmed.sql",
      "005_keep_chosen_timezone.sql",
    ]);
    await db.query(
      `INSERT INTO users (email, password_hash, business_name, payment_instructions, timezone, timezone_confirmed)
       VALUES ('legacy@example.com', 'x', 'Legacy Co', 'Check or cash.', 'America/Chicago', TRUE)`,
    );
    const user = (await db.query("SELECT id FROM users WHERE email = 'legacy@example.com'")).rows[0];
    await db.query(
      `INSERT INTO estimates (owner_id, doc_number, share_token, customer_name, job_title, status, total_cents)
       VALUES ($1, 1001, 'legacytokenlegacytoken12', 'Legacy Customer', 'Visit', 'accepted', 4000)`,
      [user.id],
    );
    const estimate = (await db.query("SELECT id FROM estimates WHERE owner_id = $1", [user.id])).rows[0];
    await db.query(
      `INSERT INTO invoices (owner_id, estimate_id, doc_number, share_token, customer_name, payment_instructions, total_cents)
       VALUES ($1, $2, 1001, 'legacyinvoicetoken1234', 'Legacy Customer', 'Check or cash.', 4000)`,
      [user.id, estimate.id],
    );

    await applyFiles(db, ["006_payments_and_decline.sql"]);

    const migratedUser = (await db.query("SELECT pay_venmo, pay_cashapp, pay_paypal, pay_zelle, pay_links, payment_instructions FROM users WHERE id = $1", [user.id])).rows[0];
    assert.equal(migratedUser.pay_venmo, "");
    assert.equal(migratedUser.pay_links, "[]");
    assert.equal(migratedUser.payment_instructions, "Check or cash.");

    const migratedInvoice = (await db.query("SELECT payment_methods_json, payment_instructions FROM invoices WHERE owner_id = $1", [user.id])).rows[0];
    assert.equal(migratedInvoice.payment_methods_json, "{}");
    assert.equal(migratedInvoice.payment_instructions, "Check or cash.");

    await db.query("UPDATE estimates SET status = 'declined', decline_note = 'No thanks' WHERE id = $1", [estimate.id]);
    const declined = (await db.query("SELECT status, decline_note FROM estimates WHERE id = $1", [estimate.id])).rows[0];
    assert.equal(declined.status, "declined");
    assert.equal(declined.decline_note, "No thanks");
    await db.close();
  });
});

