import { test } from "node:test";
import assert from "node:assert/strict";
import { alertDays, alertDueLabel, pendingAlerts } from "./alerts.ts";

const noon = (d: string) => new Date(`${d}T12:00:00.000Z`);
const today = new Date(2026, 10, 11, 9, 0); // 11/11/2026, horário local

test("dias até a data limite contam vencidos como negativos", () => {
  assert.equal(alertDays(null, today), null);
  assert.equal(alertDays(noon("2026-11-11"), today), 0);
  assert.equal(alertDays(noon("2026-11-14"), today), 3);
  assert.equal(alertDays(noon("2026-11-09"), today), -2);
});

test("texto do prazo", () => {
  assert.equal(alertDueLabel(null), "Sem data limite");
  assert.equal(alertDueLabel(0), "Vence hoje");
  assert.equal(alertDueLabel(5), "Vence em 5 dia(s)");
  assert.equal(alertDueLabel(-1), "Vencido há 1 dia(s)");
});

test("pendentes: resolvidos somem, vencidos não somem e vêm primeiro, sem data por último", () => {
  const base = { amount: 100, resolvedAt: null };
  const r = pendingAlerts(
    [
      { ...base, id: "sem", message: "IPVA", dueDate: null },
      { ...base, id: "futuro", message: "Dentista", dueDate: noon("2026-11-20") },
      { ...base, id: "vencido", message: "Presente", dueDate: noon("2026-11-01") },
      { ...base, id: "ok", message: "Pago", dueDate: noon("2026-11-12"), resolvedAt: new Date() },
    ],
    today,
  );
  assert.deepEqual(r.map((a) => a.id), ["vencido", "futuro", "sem"]);
  assert.equal(r[0].days, -10);
});
