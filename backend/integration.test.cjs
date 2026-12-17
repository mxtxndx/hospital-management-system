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
    assert.match(response.headers.get("cache-control") || "", /no-store/);
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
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
  const testBed = await db.bed.create({
    data: { code: doc.id.toUpperCase(), room: "101", ward: doc.id },
  });
  const action = async (kind, expected = 200) => {
    const response = await fetch(
      (await app.getUrl()) + "/visits/" + visit.id + "/event",
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify({
          kind,
          observations: kind === "TRIAGE" ? { pulseBpm: 72 } : undefined,
          note: "Test",
          bed: doc.id,
        }),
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
    "IMAGING_ORDER",
    "IMAGING_REPORT",
    "IMAGING_REVIEW",
    "ADMIT",
    "DISCHARGE",
    "CLOSE",
  ])
    if (kind === "LAB_RESULT" || kind === "IMAGING_REPORT") {
      const imaging = kind === "IMAGING_REPORT";
      const svc = app.get(require("./dist/visits").VisitsController);
      const technician = async () => ({
        user: await db.user.create({
          data: {
            name: "Lab",
            role: imaging ? "RADIOLOGY" : "LAB",
            email: randomUUID() + "@example.org",
            passwordHash: await bcrypt.hash(password, 4),
          },
        }),
      });
      const lab = await technician();
      assert.ok((await svc.queue(lab)).some((row) => row.id === visit.id));
      if (imaging)
        await assert.rejects(async () =>
          svc.event(lab, visit.id, {
            kind,
            note: "Synthetic",
            studyUid: "https://invalid.example",
          }),
        );
      const initial = await svc.event(lab, visit.id, {
        kind,
        note: "Synthetic",
        ...(imaging ? { studyUid: "2.25.123" } : {}),
      });
      if (imaging) {
        const events = async (user) =>
          (await svc.queue({ user })).find((row) => row.id === visit.id).events;
        assert.equal(
          (await events({ role: "DOCTOR", id: doc.userId })).at(-1).studyUid,
          "2.25.123",
        );
        assert.equal(
          (await events({ role: "NURSE" })).at(-1).studyUid,
          undefined,
        );
      }
      const verification = {
        resultId: initial.id,
        kind: imaging ? "IMAGING_VERIFY" : "LAB_VERIFY",
        note: "Verified",
      };
      await assert.rejects(svc.event(lab, visit.id, verification));
      const reviewer = await technician();
      const correction = {
        resultId: initial.id,
        kind: imaging ? "IMAGING_RETURN" : "LAB_RETURN",
        note: "Check source",
      };
      await assert.rejects(svc.event(lab, visit.id, correction));
      await svc.event(reviewer, visit.id, correction);
      await assert.rejects(svc.event(reviewer, visit.id, verification));
      const revised = await svc.event(lab, visit.id, {
        kind,
        note: "Corrected",
        ...(imaging ? { studyUid: "2.25.124" } : {}),
      });
      await assert.rejects(svc.event(lab, visit.id, verification));
      for (const stale of [
        verification,
        correction,
        { ...verification, resultId: undefined },
      ])
        await assert.rejects(
          svc.event(reviewer, visit.id, stale),
          /Result changed/,
        );
      await svc.event(reviewer, visit.id, {
        ...verification,
        resultId: revised.id,
      });
      assert.equal(
        await db.visitEvent.count({ where: { visitId: visit.id, kind } }),
        2,
      );
    } else if (kind === "ADMIT") {
      const service = app.get(require("./dist/visits").VisitsController);
      const change = (serviceable, role = "ADMIN") =>
        service.changeBed({ user: { role } }, testBed.id, { serviceable });
      await assert.rejects(change(false, "NURSE"));
      const wardCounts = async () =>
        (await app.get(require("./dist/access").Summary).occupancy()).find(
          (r) => r.ward === testBed.ward,
        );
      await change(false);
      assert.equal((await wardCounts()).occupancyPercent, null);
      assert.deepEqual((await wardCounts()).availableBeds, []);
      await action("ADMIT", 409);
      await change(true);
      assert.deepEqual((await wardCounts()).availableBeds, [
        { room: testBed.room, code: testBed.code },
      ]);
      await action("ADMIT");
      assert.deepEqual((await wardCounts()).availableBeds, []);
      await action("TRANSFER", 409);
      const second = await db.visit.create({
        data: {
          patientId: (await patient()).id,
          doctorId: doc.id,
          status: "CONSULTED",
        },
      });
      await assert.rejects(
        service.event({ user: { role: "DOCTOR", id: doc.userId } }, second.id, {
          kind: "ADMIT",
          bed: testBed.code,
          note: "Test",
        }),
        /Bed occupied/,
      );
      assert.equal(
        (await db.visit.findUniqueOrThrow({ where: { id: second.id } })).status,
        "CONSULTED",
      );
      assert.equal(
        await db.visitEvent.count({ where: { visitId: second.id } }),
        0,
      );
      await db.visit.delete({ where: { id: second.id } });
      assert.equal((await wardCounts()).occupancyPercent, 100);
      await assert.rejects(change(false), /occupied/);
      assert.equal(
        (await db.bed.findUniqueOrThrow({ where: { id: testBed.id } }))
          .serviceable,
        true,
      );
    } else await action(kind);
  const closed = await db.visit.findUnique({ where: { id: visit.id } });
  assert.equal(closed.status, "CLOSED");
  assert.equal(closed.bed, null);
  const catalogue = await app
    .get(require("./dist/visits").VisitsController)
    .beds({ user: { role: "NURSE" } });
  assert.equal(
    catalogue.find((b) => b.code === doc.id.toUpperCase()).status,
    "Available",
  );
  assert.equal(
    (
      await db.visitEvent.findFirstOrThrow({
        where: { visitId: visit.id, kind: "TRIAGE" },
      })
    ).observations.pulseBpm,
    72,
  );
  const { BillingService } = require("./dist/billing/billing.service");
  const { InventoryService } = require("./dist/inventory/inventory.service");
  const billing = app.get(BillingService);
  const inventory = app.get(InventoryService);
  const bill = await billing.create({
    patientId: mine.id,
    items: [{ description: "Synthetic", amount: 10 }],
  });
  const item = await inventory.create({ name: randomUUID(), stock: 1 });
  async function oneWinner(run) {
    const results = await Promise.allSettled([run(), run()]);
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  }
  await oneWinner(() => billing.recordPayment(bill.id, 10, doc.userId));
  assert.equal(await db.payment.count({ where: { billId: bill.id } }), 1);
  await oneWinner(() =>
    inventory.updateStock(item.id, -1, doc.userId, "Test count", 1),
  );
  assert.equal((await inventory.findOne(item.id)).stock, 0);
  const pharmacy = app.get(require("./dist/pharmacy").PharmacyController);
  const staff = { user: { id: doc.userId, role: "PHARMACIST" } };
  const episode = await db.visit.create({
    data: { patientId: mine.id, doctorId: doc.id, status: "CONSULTED" },
  });
  const order = await pharmacy.prescribe(
    {
      visitId: episode.id,
      itemId: item.id,
      directions: "Synthetic",
      quantity: 3,
    },
    { user: { id: doc.userId, role: "DOCTOR" } },
  );
  const batch = await pharmacy.receive(
    { itemId: item.id, lot: "T", quantity: 4, expiry: "2099-01-01" },
    staff,
  );
  const fill = (quantity) =>
    pharmacy.dispense(
      { batchId: batch.id, prescriptionId: order.id, quantity },
      staff,
    );
  await fill(1);
  const outlook = async () =>
    (await app.get(require("./dist/access").Summary).stockOutlook()).find(
      (row) => row.name === item.name,
    );
  assert.deepEqual(await outlook(), {
    name: item.name,
    usableNow: 3,
    expiringWithinWeek: 0,
    dispensed28Days: 1,
    estimatedWeeklyUse: 1,
    weeklyGapBeforeExpiry: 0,
  });
  await db.batch.update({
    where: { id: batch.id },
    data: { expiry: new Date(0) },
  });
  assert.equal((await outlook()).weeklyGapBeforeExpiry, 1);
  await db.batch.update({
    where: { id: batch.id },
    data: { expiry: batch.expiry },
  });
  await assert.rejects(fill(3));
  assert.equal((await inventory.findOne(item.id)).stock, 3);
  assert.equal(
    (await db.batch.findUniqueOrThrow({ where: { id: batch.id } })).quantity,
    3,
  );
  assert.equal(
    (await db.prescription.findUniqueOrThrow({ where: { id: order.id } }))
      .remaining,
    2,
  );
  const ops = app.get(require("./dist/operations").OperationsController);
  const shift = {
    userId: doc.userId,
    department: "Test",
    starts: "2020-01-01T09:00:00Z",
    ends: "2020-01-01T17:00:00Z",
  };
  await ops.shift(shift);
  await assert.rejects(ops.shift(shift));
  const pending = await billing.create({
    patientId: other.id,
    items: [{ description: "Test", amount: 50 }],
  });
  const claim = await ops.claim({
    billId: pending.id,
    reference: randomUUID(),
    insurer: "Test",
  });
  await assert.rejects(ops.decide(claim.id, { status: "APPROVED" }));
  await ops.decide(claim.id, { status: "SUBMITTED" });
  await ops.decide(claim.id, { status: "APPROVED" });
  assert.equal((await billing.findOne(pending.id)).status, "PENDING");
  const claimRow = async () =>
    (await ops.claims()).find((r) => r.id === claim.id);
  const remittance = await billing.recordPayment(
    pending.id,
    12.35,
    doc.userId,
    "INSURANCE",
    randomUUID(),
  );
  await assert.rejects(
    billing.recordPayment(
      pending.id,
      12.35,
      doc.userId,
      "INSURANCE",
      " " + remittance.reference + " ",
    ),
    (e) =>
      e.getStatus?.() === 409 && /reference already recorded/.test(e.message),
  );
  assert.equal((await claimRow()).insurerNet, "12.35");
  assert.equal((await claimRow()).invoiceOutstanding, "37.65");
  await billing.reverse(remittance.id, "Synthetic test", doc.userId);
  assert.equal((await claimRow()).insurerNet, "0.00");
  assert.equal((await claimRow()).invoiceOutstanding, "50.00");
  const purchase = await ops.order({
    supplier: "Test",
    itemId: item.id,
    quantity: 3,
  });
  await ops.advance(purchase.id, { status: "ORDERED" });
  await ops.advance(purchase.id, { status: "RECEIVED" });
  const slot = new Date(Date.now() + 600000);
  await oneWinner(() =>
    db.appointment.create({
      data: { doctorId: doc.id, patientId: mine.id, date: slot },
    }),
  );
  const booking = await db.appointment.findFirstOrThrow({
    where: { doctorId: doc.id, date: slot },
  });
  const occupied = await db.appointment.findFirstOrThrow({
    where: { doctorId: doc.id, id: { not: booking.id } },
  });
  const move = (date) =>
    fetch(base + "/appointments/" + booking.id + "/reschedule", {
      method: "PATCH",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ date, expectedUpdate: booking.updatedAt }),
    });
  const base = await app.getUrl();
  assert.equal((await move(occupied.date)).status, 409);
  assert.deepEqual(
    (await db.appointment.findUnique({ where: { id: booking.id } })).date,
    slot,
  );
  assert.equal((await move(new Date(+slot + 3600000))).status, 200);
  assert.equal((await move(new Date(+slot + 7200000))).status, 409);
  const appointmentService = app.get(
    require("./dist/appointments/appointments.service").AppointmentsService,
  );
  await assert.rejects(
    appointmentService.updateStatus(
      booking.id,
      "NO_SHOW",
      booking.updatedAt.toISOString(),
    ),
    /Refresh/,
  );
  const { Summary } = require("./dist/access");
  const summary = app.get(Summary);
  assert.ok(
    (await summary.operations()).some((row) => row.category === "Visits"),
  );
  assert.equal((await summary.forecast()).length, 7);
  const user = await db.user.create({
    data: {
      name: "Patient",
      email: randomUUID() + "@example.org",
      role: "PATIENT",
      passwordHash: await bcrypt.hash(password, 4),
    },
  });
  await summary.link({ patientId: mine.id, userId: user.id });
  await summary.contact({ user }, { contact: "12345" });
  assert.equal((await summary.details({ user }))[0].contact, "12345");
  assert.equal((await summary.medicines({ user })).length, 1);
  assert.equal((await summary.receipts({ user })).length, 1);
  await assert.rejects(
    summary.book({ user }, { doctorId: doc.id, date: "2000-01-01T12:30:00Z" }),
  );
  const appointment = await summary.book(
    { user },
    { doctorId: doc.id, date: "2099-01-01T12:30:00Z" },
  );
  assert.equal(
    (await db.appointment.findUniqueOrThrow({ where: { id: appointment.id } }))
      .patientId,
    mine.id,
  );
  const reviewed = await db.visitEvent.findFirstOrThrow({
    where: { visitId: visit.id, kind: "LAB_REVIEW" },
  });
  const visits = app.get(require("./dist/visits").VisitsController);
  assert.deepEqual(await summary.reports({ user }), []);
  await assert.rejects(
    visits.release({ user }, reviewed.id, { summary: "Invalid" }),
  );
  await visits.release(
    { user: { role: "DOCTOR", id: doc.userId } },
    reviewed.id,
    { summary: "Patient copy" },
  );
  assert.equal((await summary.reports({ user }))[0].summary, "Patient copy");
  assert.equal((await summary.reports({ user: { id: other.id } })).length, 0);
  assert.ok(
    (await summary.reminders({ user })).some((a) => a.id === booking.id),
  );
  const exported = await summary.demographics({ user });
  assert.equal(exported.resourceType, "Patient");
  assert.equal(exported.id, mine.id);
  assert.equal(exported.telecom[0].value, "12345");
  assert.equal(exported.birthDate, undefined);
  await assert.rejects(summary.demographics({ user: { id: other.id } }));
  await assert.rejects(
    summary.book({ user }, { doctorId: doc.id, date: "2099-01-01T12:45:00Z" }),
  );
  await summary.book(
    { user },
    { doctorId: doc.id, date: "2099-01-01T13:00:00Z" },
  );
  const patients = app.get(
    require("./dist/patients/patients.service").PatientsService,
  );
  const registration = {
    name: randomUUID(),
    birthDate: "2001-04-05",
    gender: "F",
    contact: "1234",
  };
  const registered = await patients.create({ ...registration });
  await assert.rejects(patients.create({ ...registration }));
  const concurrent = { ...registration, name: randomUUID() };
  await oneWinner(() => patients.create({ ...concurrent }));
  const second = await patients.create({ ...registration, contact: "8877" });
  await assert.rejects(
    patients.update(second.id, { contact: " 1234 " }),
    /Matching patient/,
  );
  assert.equal((await patients.findById(second.id)).contact, "8877");
  await assert.rejects(
    patients.create({ ...concurrent, name: "   " }),
    /Enter name/,
  );
  await patients.update(second.id, { contact: "8877" });
  const found = await patients.findAll(
    undefined,
    0,
    100,
    String(registered.recordNumber),
  );
  assert.ok(
    found.some((r) => r.id === registered.id && r.birthDate === "2001-04-05"),
  );
  const portal = await summary.portal({ user });
  assert.equal(portal.filter((entry) => entry.type === "Invoice").length, 1);
  assert.equal(
    await db.auditLog.count({
      where: {
        userId: doc.userId,
        targetId: booking.id,
        action: "SUCCESS AppointmentsController.reschedule",
      },
    }),
    1,
  );
  assert.equal(
    await db.auditLog.count({
      where: {
        userId: doc.userId,
        targetId: booking.id,
        action: "FAILED AppointmentsController.reschedule",
      },
    }),
    2,
  );
  const receipt = await db.payment.findFirstOrThrow({
    where: { billId: bill.id },
  });
  await oneWinner(() =>
    billing.reverse(receipt.id, "Synthetic correction", doc.userId),
  );
  assert.equal((await billing.findOne(bill.id)).paidAmount.toString(), "0");
  assert.equal(await db.payment.count({ where: { billId: bill.id } }), 2);
  assert.ok(
    (await summary.cashbook()).some(
      (row) => row.entries === 2 && Number(row.net) === 0,
    ),
  );
  const absence = {
    userId: doc.userId,
    category: "Annual",
    starts: "2099-02-02T09:00:00Z",
    ends: "2099-02-02T17:00:00Z",
  };
  const request = await ops.requestLeave(absence);
  await ops.leaveDecision(request.id, { status: "APPROVED" });
  await assert.rejects(
    ops.shift({ ...shift, starts: absence.starts, ends: absence.ends }),
    /leave/,
  );
  await assert.rejects(
    summary.book({ user }, { doctorId: doc.id, date: absence.starts }),
    /leave/,
  );
  const blocked = await ops.requestLeave({
    ...absence,
    starts: "2099-01-01T12:40:00Z",
    ends: "2099-01-01T12:50:00Z",
  });
  await assert.rejects(
    ops.leaveDecision(blocked.id, { status: "APPROVED" }),
    /Reschedule/,
  );
  const pay = {
    userId: doc.userId,
    period: "2031-01",
    base: 100.25,
    allowances: 0.15,
    deductions: 0.3,
  };
  const salary = await ops.salary(pay);
  assert.equal(salary.net.toFixed(2), "100.10");
  await assert.rejects(ops.salary(pay), /already recorded/);
  await assert.rejects(
    ops.salary({ ...pay, period: "2031-02", deductions: 101 }),
    /exceed/,
  );
  assert.deepEqual(await api("/operations/my-pay", 200), []);
  await ops.reviewSalary(salary.id, { status: "APPROVED" });
  assert.equal((await api("/operations/my-pay", 200))[0].id, salary.id);
  await api("/operations/payroll", 403);
  const self = {
    category: "Personal",
    starts: "2099-03-02T00:00:00Z",
    ends: "2099-03-03T00:00:00Z",
  };
  await api("/operations/my-leave", 400, { ...self, userId: other.id });
  const applied = await api("/operations/my-leave", 201, self);
  assert.equal(applied.userId, doc.userId);
  assert.ok(
    (await api("/operations/my-leave", 200)).some((r) => r.id === applied.id),
  );
  await api("/operations/my-shifts", 200);
  await assert.rejects(ops.reviewSalary(salary.id, { status: "REJECTED" }));
  const invoice = await ops.invoice({
    purchaseId: purchase.id,
    reference: randomUUID(),
    amount: 43.25,
    due: "2030-01-01",
  });
  const payment = {
    invoiceId: invoice.id,
    reference: randomUUID(),
    amount: 10,
  };
  await ops.settle(payment);
  await assert.rejects(ops.settle(payment), /already recorded/);
  await oneWinner(() =>
    ops.settle({ ...payment, reference: randomUUID(), amount: 33.25 }),
  );
  assert.equal(
    (await ops.payables()).find((r) => r.id === invoice.id).status,
    "SETTLED",
  );
  assert.equal(
    await db.supplierPayment.count({ where: { invoiceId: invoice.id } }),
    2,
  );
  const drawerUser = { user: { id: doc.userId, role: "CASHIER" } };
  await oneWinner(() =>
    ops.close(drawerUser, { opening: 100, counted: 99.95 }),
  );
  const drawers = await ops.closeouts(drawerUser);
  assert.equal(drawers.length, 1);
  assert.equal(drawers[0].variance.toFixed(2), "-0.05");
  await assert.rejects(
    ops.close(drawerUser, { opening: 100, counted: 100 }),
    /unreconciled/,
  );
  const records = app.get(
    require("./dist/medical-records/medical-records.service")
      .MedicalRecordsService,
  );
  const original = await db.medicalRecord.findFirstOrThrow({
    where: { patientId: mine.id },
  });
  await oneWinner(() =>
    records.update(
      original.id,
      {
        diagnosis: "Correction " + randomUUID(),
        reason: "Test correction",
        revision: 0,
      },
      doc.userId,
    ),
  );
  const corrected = await records.findOne(original.id);
  assert.equal(corrected.revision, 1);
  assert.equal(corrected.amendments.length, 1);
  assert.equal(corrected.amendments[0].diagnosis, original.diagnosis);
  assert.equal(corrected.amendments[0].actorId, doc.userId);
  const patientReq = { user };
  assert.equal((await summary.details(patientReq))[0].smsOptIn, false);
  const { dispatch } = require("./dist/reminder");
  await summary.contact(patientReq, { contact: "+256700000000" });
  const sent = [];
  const sendTest = () =>
    dispatch(
      db,
      booking.id,
      doc.userId,
      new Date(+slot + 3600000),
      async (to, id) => {
        sent.push([to, id]);
        return true;
      },
    );
  await assert.rejects(sendTest());
  await summary.setConsent(patientReq, { enabled: true });
  await oneWinner(sendTest);
  assert.deepEqual(sent, [["+256700000000", booking.id]]);
  assert.equal(
    (await summary.previews()).find((p) => p.id === booking.id).delivery,
    "Gateway accepted",
  );
  assert.ok((await summary.previews()).some((p) => p.id === booking.id));
  await summary.setConsent(patientReq, { enabled: false });
  assert.ok(!(await summary.previews()).some((p) => p.id === booking.id));
  await summary.setConsent(patientReq, { enabled: true });
  await summary.contact(patientReq, { contact: "234567" });
  assert.equal((await summary.details(patientReq))[0].smsOptIn, false);
  assert.equal(
    await db.consentEvent.count({ where: { patientId: mine.id } }),
    3,
  );
  await db.consentEvent.create({
    data: { patientId: mine.id, actorId: doc.userId, enabled: false },
  });
  const history = (await summary.details(patientReq))[0].consentEvents;
  assert.deepEqual(
    history.map((event) => event.enabled),
    [true, false, true],
  );
  assert.deepEqual(Object.keys(history[0]).sort(), ["createdAt", "enabled"]);
  const retryBill = await billing.create({
    patientId: mine.id,
    items: [{ description: "Retry test", amount: 50 }],
  });
  const key = randomUUID();
  const charge = (amount = 10, actor = doc.userId) =>
    billing.recordPayment(retryBill.id, amount, actor, "CASH", undefined, key);
  const receipts = await Promise.all([charge(), charge()]);
  assert.deepEqual(
    receipts.map((row) => row.id),
    [key, key],
  );
  assert.equal((await charge()).id, key);
  await assert.rejects(charge(11), /changed or reversed/);
  await assert.rejects(charge(10, randomUUID()), /changed or reversed/);
  assert.equal(
    (await billing.findOne(retryBill.id)).paidAmount.toString(),
    "10",
  );
  await billing.reverse(key, "Test reversal", doc.userId);
  await assert.rejects(charge(), /changed or reversed/);
  assert.equal(
    (await billing.findOne(retryBill.id)).paidAmount.toString(),
    "0",
  );
  await db.bindBranch(process.env.HMS_BRANCH || "local");
  await assert.rejects(db.bindBranch("unrelated-site"), /different branch/);
  const jwt = app.get(require("@nestjs/jwt").JwtService);
  assert.equal(
    jwt.verify(token).iss,
    "hms:" + (process.env.HMS_BRANCH || "local"),
  );
  assert.throws(() => jwt.verify(token, { issuer: "hms:unrelated-site" }));
  const discharge = await db.visitEvent.findFirstOrThrow({
    where: { visitId: visit.id, kind: "DISCHARGE" },
  });
  const publish = (id) =>
    visits.release({ user: { id, role: "DOCTOR" } }, discharge.id, {
      summary: "Synthetic discharge instructions",
    });
  await assert.rejects(publish(other.id));
  await oneWinner(() => publish(doc.userId));
  const instructions = (await summary.reports({ user })).find(
    (r) => r.department === "Discharge",
  );
  assert.equal(instructions.summary, "Synthetic discharge instructions");
  assert.equal(instructions.note, undefined);
  assert.equal((await summary.reports({ user: { id: other.id } })).length, 0);
  const cancelOwn = (id, date) =>
    summary.cancelBooking({ user: { id, role: "PATIENT" } }, booking.id, {
      date: date.toISOString(),
    });
  await assert.rejects(cancelOwn(other.id, booking.date));
  await assert.rejects(cancelOwn(user.id, booking.date));
  await oneWinner(() => cancelOwn(user.id, new Date(+slot + 3600000)));
  const monthly = await summary.activity(
    discharge.createdAt.toISOString().slice(0, 7),
  );
  assert.ok(monthly.discharges >= 1);
  assert.deepEqual(Object.keys(monthly).sort(), [
    "admissions",
    "branch",
    "discharges",
    "month",
    "visits",
  ]);
  await assert.rejects(summary.activity("2026-13"));
  const recallLot = () =>
    pharmacy.recall(staff, batch.id, { reason: "Synthetic recall" });
  await oneWinner(recallLot);
  assert.equal((await outlook()).usableNow, 0);
  await assert.rejects(fill(1));
  const recalled = (await pharmacy.batches()).find(
    (row) => row.id === batch.id,
  );
  assert.equal(recalled.state, "Recalled");
  assert.equal(recalled.quantity, 3);
  assert.equal(recalled.priorFills, 1);
  assert.equal(
    (await db.prescription.findUniqueOrThrow({ where: { id: order.id } }))
      .remaining,
    2,
  );
  const trace = async () =>
    (await pharmacy.trace(staff)).find((r) => r.ticket === episode.ticket);
  const affected = await trace();
  assert.equal(affected.lot, "T");
  assert.equal(affected.review, null);
  await assert.rejects(pharmacy.trace({ user: { role: "DOCTOR" } }));
  await oneWinner(() =>
    pharmacy.reviewRecall(staff, affected.id, {
      reason: "Synthetic follow up",
    }),
  );
  assert.equal((await trace()).review, "Synthetic follow up");
  const bundle = await summary.bundle({
    user: { id: user.id, role: "PATIENT" },
  });
  assert.equal(bundle.entry.length, 3);
  assert.equal(bundle.entry[0].resource.id, mine.id);
  const texts = bundle.entry.slice(1).map(({ resource }) => {
    assert.equal(resource.subject.reference, bundle.entry[0].fullUrl);
    return Buffer.from(
      resource.content[0].attachment.data,
      "base64",
    ).toString();
  });
  assert.deepEqual(texts.sort(), [
    "Patient copy",
    "Synthetic discharge instructions",
  ]);
  await assert.rejects(
    summary.bundle({ user: { role: "DOCTOR", id: user.id } }),
  );
  const incoming = await ops.order({
    supplier: "Test",
    itemId: item.id,
    quantity: 7,
  });
  await ops.advance(incoming.id, { status: "ORDERED" });
  const receiveLot = (lot) =>
    ops.receiveOrder(staff, incoming.id, { lot, expiry: "2099-10-01" });
  await assert.rejects(receiveLot("T"), /Duplicate lot/);
  assert.equal((await inventory.findOne(item.id)).stock, 3);
  await oneWinner(() => receiveLot("T2"));
  assert.equal((await inventory.findOne(item.id)).stock, 10);
  assert.equal(
    (await db.batch.findUniqueOrThrow({ where: { purchaseId: incoming.id } }))
      .quantity,
    7,
  );
  const { verifyMobile } = require("./dist/billing/billing.service");
  const settings = {
    HMS_PAYMENT_LOOKUP_URL: "https://payments.invalid/lookup",
    HMS_PAYMENT_TOKEN: "test",
    HMS_PAYMENT_MERCHANT: "merchant",
    HMS_PAYMENT_CURRENCY: "UGX",
  };
  const check = (patch) =>
    verifyMobile(
      "invoice",
      "MTN",
      "reference",
      20,
      settings,
      async (url, options) => {
        assert.deepEqual(JSON.parse(options.body), {
          method: "MTN",
          reference: "reference",
        });
        return {
          ok: true,
          json: async () => ({
            method: "MTN",
            reference: "reference",
            status: "SETTLED",
            merchant: "merchant",
            billId: "invoice",
            currency: "UGX",
            amount: "20.00",
            ...patch,
          }),
        };
      },
    );
  assert.ok((await check({})) instanceof Date);
  for (const patch of [
    { method: "AIRTEL" },
    { status: "PENDING" },
    { currency: "USD" },
    { amount: "20.01" },
    { merchant: "other" },
    { billId: "other" },
    { reference: "other" },
  ])
    await assert.rejects(check(patch), /verified/);
  await assert.rejects(
    verifyMobile("invoice", "MTN", "reference", 20, {
      HMS_PAYMENT_TOKEN: "test",
    }),
  );
  const { lookupClaim } = require("./dist/operations");
  const lookup = (patch) =>
    lookupClaim(
      "Example",
      "ref",
      {
        HMS_CLAIMS_LOOKUP_URL: "https://claims.invalid/status",
        HMS_CLAIMS_TOKEN: "test",
      },
      async (url, options) => {
        assert.deepEqual(JSON.parse(options.body), {
          insurer: "Example",
          reference: "ref",
        });
        return {
          ok: true,
          json: async () => ({
            insurer: "Example",
            reference: "ref",
            status: "APPROVED",
            note: "private",
            ...patch,
          }),
        };
      },
    );
  const result = await lookup({});
  assert.equal(result.status, "APPROVED");
  assert.equal(result.note, undefined);
  for (const patch of [
    { reference: "invalid" },
    { insurer: "other" },
    { status: "UNKNOWN" },
  ])
    await assert.rejects(lookup(patch));
  await assert.rejects(ops.checkClaim(claim.id), /Submit/);
  const replacement = randomUUID();
  await api("/auth/password", 201, { current: password, next: replacement });
  await api("/patients", 401);
  token = (await api("/auth/login", 201, { email, password: replacement }))
    .access_token;
  const failures = await summary.logs({
    actor: doc.userId,
    target: booking.id,
    outcome: "FAILED",
  });
  assert.equal(failures.length, 2);
  assert.equal(failures[0].actorId, doc.userId);
  assert.equal(
    (
      await summary.logs({
        target: booking.id,
        outcome: "FAILED",
        cursor: failures[0].id,
      })
    )[0].id,
    failures[1].id,
  );
  const retryInput = {
    patientId: mine.id,
    doctorId: doc.id,
    requestId: randomUUID(),
    date: new Date(+slot + 3600000),
  };
  const retried = await appointmentService.create(retryInput);
  assert.equal((await appointmentService.create(retryInput)).id, retried.id);
  await assert.rejects(
    appointmentService.create({ ...retryInput, duration: 60 }),
  );
  await appointmentService.updateStatus(retried.id, "CANCELLED");
  await assert.rejects(appointmentService.create(retryInput));
  assert.equal(
    await db.appointment.count({ where: { requestId: retryInput.requestId } }),
    1,
  );
  const emptyWard = (await summary.occupancy()).find(
    (r) => r.ward === testBed.ward,
  );
  assert.equal(emptyWard.available, 1);
  assert.equal(emptyWard.occupancyPercent, 0);
  const fileBody = new FormData();
  const imageBytes = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    "base64",
  );
  fileBody.append("file", new Blob([imageBytes]), "example.png");
  const filesUrl = base + "/medical-records/" + original.id + "/files";
  const headers = { Authorization: "Bearer " + token };
  const added = await fetch(filesUrl, {
    headers,
    method: "POST",
    body: fileBody,
  });
  assert.equal(added.status, 201);
  const attachment = await added.json();
  const retrieved = await fetch(filesUrl + "/" + attachment.id, { headers });
  assert.equal(retrieved.status, 200);
  assert.deepEqual(Buffer.from(await retrieved.arrayBuffer()), imageBytes);
  await assert.rejects(records.download(randomUUID(), attachment.id));
  await assert.rejects(
    records.attach(original.id, doc.userId, {
      originalname: "bad.jpg",
      buffer: Buffer.from("invalid"),
    }),
  );
  await db.attachment.update({
    where: { id: attachment.id },
    data: { payload: Buffer.from("corrupt") },
  });
  await assert.rejects(
    records.download(original.id, attachment.id),
    /integrity/,
  );
  await db.attachment.update({
    where: { id: attachment.id },
    data: { payload: imageBytes },
  });
  const adminActor = { user: { id: randomUUID(), role: "ADMIN" } };
  await api("/dashboard/account/" + doc.userId, 403, { suspended: true });
  await summary.accountState(adminActor, doc.userId, { suspended: true });
  await api("/patients", 401);
  await api("/auth/login", 401, { email, password: replacement });
  await summary.accountState(adminActor, doc.userId, { suspended: false });
  await api("/patients", 401);
  token = (await api("/auth/login", 201, { email, password: replacement }))
    .access_token;
  const startSlot = new Date(
    Math.ceil((Date.now() + 3 * 86400000) / 1800000) * 1800000,
  );
  await ops.shift({
    ...shift,
    starts: startSlot.toISOString(),
    ends: new Date(+startSlot + 3600000).toISOString(),
  });
  const free = () =>
    summary.availability({ user: { id: user.id, role: "PATIENT" } }, doc.id);
  assert.deepEqual(await free(), [
    startSlot.toISOString(),
    new Date(+startSlot + 1800000).toISOString(),
  ]);
  await db.appointment.create({
    data: {
      patientId: other.id,
      doctorId: doc.id,
      date: startSlot,
      duration: 40,
    },
  });
  assert.deepEqual(await free(), []);
  const portalCandidate = await db.appointment.findFirstOrThrow({
    where: {
      doctorId: doc.id,
      patientId: mine.id,
      status: "BOOKED",
      date: { gt: new Date() },
    },
  });
  const patientMove = (id, previous) =>
    summary.moveBooking({ user: { role: "PATIENT", id } }, portalCandidate.id, {
      previous: previous.toISOString(),
      date: startSlot.toISOString(),
    });
  await assert.rejects(patientMove(other.id, portalCandidate.date));
  await assert.rejects(
    patientMove(user.id, new Date(+portalCandidate.date + 1)),
  );
  await assert.rejects(patientMove(user.id, portalCandidate.date), /overlaps/);
  assert.deepEqual(
    (
      await db.appointment.findUniqueOrThrow({
        where: { id: portalCandidate.id },
      })
    ).date,
    portalCandidate.date,
  );
  const fixReport = (id) =>
    visits.correctReport({ user: { role: "DOCTOR", id } }, instructions.id, {
      revision: 0,
      summary: "Updated instructions",
      reason: "Internal review",
    });
  await assert.rejects(fixReport(other.id));
  await oneWinner(() => fixReport(doc.userId));
  assert.equal(
    await db.reportRevision.count({ where: { reportId: instructions.id } }),
    1,
  );
  const publicCopy = await summary.reports({ user });
  assert.equal(
    publicCopy.find((r) => r.id === instructions.id).summary,
    "Updated instructions",
  );
  assert.ok(!JSON.stringify(publicCopy).includes("Internal review"));
  const stopOrder = (id) =>
    pharmacy.stopOrder({ user: { role: "DOCTOR", id } }, order.id, {
      reason: "Synthetic reason",
    });
  await assert.rejects(stopOrder(other.id));
  await oneWinner(() => stopOrder(doc.userId));
  const activeLot = await db.batch.findUniqueOrThrow({
    where: { purchaseId: incoming.id },
  });
  await assert.rejects(
    pharmacy.dispense(
      { batchId: activeLot.id, prescriptionId: order.id, quantity: 1 },
      staff,
    ),
  );
  assert.equal(
    (await db.batch.findUniqueOrThrow({ where: { id: activeLot.id } }))
      .quantity,
    7,
  );
  const stopped = (await summary.medicines({ user }))[0];
  assert.equal(stopped.status, "Stopped");
  assert.equal(stopped.remaining, 0);
  assert.equal(stopped.stopReason, undefined);
  const removeLot = (id, quantity) =>
    pharmacy.writeOff(staff, id, { quantity, reason: "Synthetic disposal" });
  await assert.rejects(removeLot(activeLot.id, 7));
  await assert.rejects(removeLot(batch.id, 1));
  await oneWinner(() => removeLot(batch.id, 3));
  assert.equal((await inventory.findOne(item.id)).stock, 7);
  assert.equal(
    (await db.batch.findUniqueOrThrow({ where: { id: batch.id } }))
      .writtenOffUnits,
    3,
  );
  assert.equal((await trace()).review, "Synthetic follow up");
  await assert.rejects(
    inventory.updateStock(item.id, -1, doc.userId, "Adjustment", 7),
    /recorded lots/,
  );
  assert.equal((await inventory.findOne(item.id)).stock, 7);
  const movements = (await inventory.adjustments()).filter(
    (m) => m.item.name === item.name,
  );
  assert.equal(movements.length, 1);
  assert.equal(movements[0].before, 1);
  assert.equal(movements[0].after, 0);
  await summary.setConsent(patientReq, { enabled: true });
  const versionBefore = (
    await db.user.findUniqueOrThrow({ where: { id: user.id } })
  ).sessionVersion;
  await assert.rejects(summary.unlink(other.id, { userId: user.id }));
  assert.equal(
    (await db.user.findUniqueOrThrow({ where: { id: user.id } }))
      .sessionVersion,
    versionBefore,
  );
  await oneWinner(() => summary.unlink(mine.id, { userId: user.id }));
  assert.equal(
    (await db.user.findUniqueOrThrow({ where: { id: user.id } }))
      .sessionVersion,
    versionBefore + 1,
  );
  assert.equal(
    (await db.patient.findUniqueOrThrow({ where: { id: mine.id } })).smsOptIn,
    false,
  );
  assert.deepEqual(await summary.portal(patientReq), []);
  assert.deepEqual(await summary.reports(patientReq), []);
  await api("/dashboard/logout", 201, {});
  await api("/patients", 401);
});
