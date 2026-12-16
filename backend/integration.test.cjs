const test = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { NestFactory } = require("@nestjs/core");
const { ValidationPipe } = require("@nestjs/common");
const bcrypt = require("bcrypt");
const { AppModule } = require("./dist/app.module");
const { PrismaService } = require("./dist/prisma/prisma.service");
test("clinical access and revocation", async (t) => {
  const url = new URL(process.env.DATABASE_URL);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/hms_test");
  const app = await NestFactory.create(AppModule, {
    logger: false,
    abortOnError: false,
  });
  t.after(() => app.close());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  await app.listen(0, "127.0.0.1");
  const db = app.get(PrismaService);
  const password = randomUUID();
  const email = password + "@example.org";
  const doc = await db.doctor.create({
    data: {
      specialization: "Test",
      user: {
        create: {
          role: "DOCTOR",
          name: "Sample",
          email,
          passwordHash: await bcrypt.hash(password, 4),
        },
      },
    },
  });
  const patient = () =>
    db.patient.create({
      data: { age: 21, name: "Sample", gender: "F", contact: "000" },
    });
  const mine = await patient(),
    other = await patient();
  await db.appointment.create({
    data: { doctorId: doc.id, patientId: mine.id, date: new Date() },
  });
  let token = "";
  async function api(path, status, body) {
    const response = await fetch((await app.getUrl()) + path, {
      method: body ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify(body),
    });
    const result = await response.json();
    assert.equal(response.status, status, JSON.stringify(result));
    return result;
  }
  await api("/patients", 401);
  token = (await api("/auth/login", 201, { email, password })).access_token;
  assert.deepEqual(
    (await api("/patients", 200)).map((p) => p.id),
    [mine.id],
  );
  await api("/patients/" + other.id, 403);
  await api("/auth/register", 403, {});
  await api("/medical-records", 403, { patientId: other.id, doctorId: doc.id });
  await api("/medical-records", 201, {
    patientId: mine.id,
    doctorId: doc.id,
    diagnosis: "Sample",
    prescription: "Sample",
  });
  const visit = await db.visit.create({
    data: { patientId: mine.id, doctorId: doc.id },
  });
  assert.equal((await api("/visits", 200))[0].id, visit.id);
  const action = async (kind, expected = 200) => {
    const response = await fetch(
      (await app.getUrl()) + "/visits/" + visit.id + "/event",
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify({ kind, note: "Test", bed: doc.id }),
      },
    );
    assert.equal(response.status, expected, await response.text());
  };
  await action("CLOSE", 409);
  for (const kind of [
    "TRIAGE",
    "CONSULT",
    "LAB_ORDER",
    "LAB_RESULT",
    "LAB_REVIEW",
    "ADMIT",
    "DISCHARGE",
    "CLOSE",
  ])
    await action(kind);
  const closed = await db.visit.findUnique({ where: { id: visit.id } });
  assert.equal(closed.status, "CLOSED");
  assert.equal(closed.bed, null);
  await api("/dashboard/logout", 201, {});
  await api("/patients", 401);
});
