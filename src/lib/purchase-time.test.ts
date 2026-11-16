import { test } from "node:test";
import assert from "node:assert/strict";
import { brDay, isDayOnly, purchaseTime, realInstant } from "./purchase-time.ts";

test("compra só com o dia (meio-dia UTC) não tem horário", () => {
  assert.equal(isDayOnly(new Date("2026-11-08T12:00:00.000Z")), true);
  assert.equal(purchaseTime(new Date("2026-11-08T12:00:00.000Z")), null);
  assert.equal(purchaseTime(null), null);
});

test("horário real aparece no fuso de Brasília", () => {
  assert.equal(purchaseTime(new Date("2026-11-08T17:32:10.123Z")), "14:32");
  // 23h em Brasília já é o dia seguinte em UTC
  assert.equal(purchaseTime(new Date("2026-11-09T02:05:00.000Z")), "23:05");
  assert.equal(brDay(new Date("2026-11-09T02:05:00.000Z")), "2026-11-08");
});

test("Pluggy: meia-noite e meio-dia são só o dia", () => {
  assert.equal(realInstant("2026-11-08", "2026-11-08"), null);
  assert.equal(realInstant("2026-11-08T00:00:00.000Z", "2026-11-08"), null);
  assert.equal(realInstant("2026-11-08T03:00:00.000Z", "2026-11-08"), null);
  assert.equal(realInstant("2026-11-08T12:00:00.000Z", "2026-11-08"), null);
});

test("Pluggy: horário real é mantido quando cai no dia da compra", () => {
  assert.equal(realInstant("2026-11-08T17:32:00.000Z", "2026-11-08")?.toISOString(), "2026-11-08T17:32:00.000Z");
  assert.equal(realInstant("2026-11-08T17:32:00.000Z", "2026-11-07"), null);
});
