require("reflect-metadata");
const test = require("node:test");
const assert = require("node:assert/strict");
const { ValidationPipe } = require("@nestjs/common");
const { CreateBilling, CreatePatients, Payment } = require("./dist/inputs");
const pipe = new ValidationPipe({
  transform: true,
  whitelist: true,
  forbidNonWhitelisted: true,
});
const check = (metatype, value) =>
  pipe.transform(value, { type: "body", metatype });
test("reject invalid payments", async () => {
  for (const amount of [-1, 0, 1.123, "5"])
    await assert.rejects(check(Payment, { amount }));
  assert.equal((await check(Payment, { amount: 4.25 })).amount, 4.25);
});
test("reject nested negative prices", async () => {
  await assert.rejects(
    check(CreateBilling, {
      patientId: "6c5c6f36-30e0-49ae-9310-9ad720503cdd",
      items: [{ description: "Visit", amount: -5 }],
    }),
  );
});
test("reject extra fields", async () => {
  const patient = { name: "Example", age: 27, gender: "F", contact: "000" };
  await check(CreatePatients, patient);
  await assert.rejects(
    check(CreatePatients, { ...patient, records: { create: [] } }),
  );
});
