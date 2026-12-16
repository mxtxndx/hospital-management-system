require("reflect-metadata");
const { VisitsController } = require("./dist/visits");
const assert = require("node:assert/strict");
const test = require("node:test");
test("queue restrictions and transition ordering", async () => {
  let status = "WAITING";
  const events = [];
  const visits = new VisitsController({
    $transaction: (fn) =>
      fn({
        bed: { updateMany: async () => ({ count: 1 }) },
        visit: {
          findUnique: async () => null,
          updateMany: async ({ where, data }) => {
            if (
              where.status !== status ||
              (where.doctor?.userId ?? "d") !== "d"
            )
              return { count: 0 };
            status = data.status;
            return { count: 1 };
          },
        },
        visitEvent: {
          findFirst: async () => ({ id: "result", actorId: "second" }),
          create: ({ data }) => events.push(data),
        },
      }),
  });
  const act = (kind) =>
    visits.event({ user: { role: "ADMIN", id: "d" } }, "v", {
      kind,
      resultId: "result",
      note: "Test",
      bed: "A/1",
    });
  assert.throws(() =>
    visits.event({ user: { role: "RECEPTIONIST" } }, "v", {}),
  );
  await assert.rejects(act("CLOSE"));
  await act("TRIAGE");
  await assert.rejects(act("TRIAGE"));
  await act("CONSULT");
  await act("LAB_ORDER");
  await act("LAB_RESULT");
  await act("LAB_VERIFY");
  await act("LAB_REVIEW");
  await act("IMAGING_ORDER");
  await act("IMAGING_REPORT");
  await act("IMAGING_VERIFY");
  await act("IMAGING_REVIEW");
  await act("ADMIT");
  await act("WARD_ROUND");
  await act("TRANSFER");
  await act("DISCHARGE");
  await act("CLOSE");
  assert.equal(status, "CLOSED");
  assert.equal(events.length, 15);
});

test("weekday baseline uses aggregate demand only", async () => {
  const { Summary } = require("./dist/access");
  const db = {
    visit: {
      findMany: async ({ select, where }) => {
        assert.deepEqual(select, { createdAt: true });
        return Array.from({ length: 8 }, () => ({
          createdAt: where.createdAt.gte,
        }));
      },
    },
  };
  const result = await new Summary(db, {}).forecast();
  assert.deepEqual(
    result.map((r) => r.expectedVisits),
    [2, 0, 0, 0, 0, 0, 0],
  );
});
