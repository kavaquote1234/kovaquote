import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  normalizeCashApp,
  normalizePayLinks,
  normalizePaypal,
  normalizeVenmo,
  normalizeZelle,
  paymentMethodsFromInput,
} from "../src/lib/payments.js";

describe("payment method validation", () => {
  test("accepts simple names and https links", () => {
    assert.equal(normalizeVenmo("@PayShop"), "PayShop");
    assert.equal(normalizeCashApp("$PayShop"), "PayShop");
    assert.equal(normalizePaypal("payshop"), "https://www.paypal.com/paypalme/payshop");
    assert.equal(normalizePaypal("https://paypal.me/payshop"), "https://paypal.me/payshop");
    assert.equal(normalizeZelle("pay@example.com"), "pay@example.com");
    assert.deepEqual(normalizePayLinks("https://pay.example.com/a\nhttps://pay.example.com/b"), [
      "https://pay.example.com/a",
      "https://pay.example.com/b",
    ]);
  });

  test("rejects unsafe schemes and non-https links", () => {
    assert.throws(() => normalizeVenmo("javascript:alert(1)"));
    assert.throws(() => normalizePaypal("javascript:alert(1)"));
    assert.throws(() => normalizePaypal("http://paypal.me/payshop"));
    assert.throws(() => normalizePayLinks("javascript:alert(1)"));
    assert.throws(() => normalizePayLinks("http://pay.example.com"));
    assert.throws(() => paymentMethodsFromInput({ pay_links: "https://user:pass@pay.example.com" }));
  });
});
