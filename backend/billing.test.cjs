const test = require("node:test");
const assert = require("node:assert/strict");
const { BillingService } = require("./dist/billing/billing.service");
const { Prisma } = require("@prisma/client");
test("partial payment, settlement and duplicate rejection", async () => {
  const bill = {
    paidAmount: new Prisma.Decimal(0),
    totalAmount: new Prisma.Decimal("0.30"),
    status: "PENDING",
  };
  const payments = [];
  const service = new BillingService({
    $transaction: (fn) =>
      fn({
        bill: {
          findUniqueOrThrow: async () => bill,
          updateMany: async ({ data }) => {
            Object.assign(bill, data);
            return { count: 1 };
          },
        },
        payment: { create: async ({ data }) => payments.push(data) },
      }),
  });
  await service.recordPayment("b", 0.1, "c");
  assert.equal(bill.status, "PENDING");
  await assert.rejects(service.recordPayment("b", 1, "c"));
  await service.recordPayment("b", 0.2, "c");
  assert.equal(bill.status, "PAID");
  await assert.rejects(service.recordPayment("b", 0.2, "c"));
  assert.equal(payments.length, 2);
});

test("report excludes cancelled balances", async () => {
  const { Summary } = require("./dist/access");
  const db = {
    $transaction: (items) => Promise.all(items),
    visit: { groupBy: () => [] },
    inventoryItem: { fields: {}, findMany: () => [] },
    bill: {
      groupBy: () =>
        ["PENDING", "CANCELLED"].map((status) => ({
          status,
          _count: 1,
          _sum: { totalAmount: new Prisma.Decimal("12.40"), paidAmount: 2 },
        })),
    },
  };
  const rows = await new Summary(db, {}).operations();
  assert.deepEqual(
    rows.map((r) => r.balance),
    ["10.40", null],
  );
});
