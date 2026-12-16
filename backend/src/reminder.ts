import { ConflictException } from "@nestjs/common";
import { PrismaService } from "./prisma/prisma.service";
export const message =
  "Reminder: you have an upcoming appointment. Check your portal for details.";
export function gateway() {
  const {
    HMS_SMS_URL: url,
    HMS_SMS_TOKEN: token,
    HMS_SMS_ENABLED: enabled,
  } = process.env;
  if (enabled !== "true" || !url || !token) return;
  try {
    const endpoint = new URL(url);
    if (
      endpoint.protocol !== "https:" ||
      endpoint.username ||
      endpoint.password ||
      endpoint.search ||
      endpoint.hash
    )
      return;
    return async (to: string, id: string) => {
      const response = await fetch(endpoint, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(8000),
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
          "Idempotency-Key": id,
        },
        body: JSON.stringify({ to, message }),
      });
      await response.body?.cancel();
      return response.ok;
    };
  } catch {
    return;
  }
}
export async function dispatch(
  db: PrismaService,
  id: string,
  actorId: string,
  date: Date,
  send = gateway(),
) {
  if (!send) throw new ConflictException("SMS disabled");
  const now = new Date();
  const candidate = await db.appointment.findFirst({
    where: {
      id,
      status: "BOOKED",
      date: { equals: date, gt: now, lte: new Date(+now + 86400000) },
      patient: { smsOptIn: true, accountId: { not: null } },
    },
    select: { patient: { select: { contact: true, accountId: true } } },
  });
  if (!candidate || !/^\+[1-9][0-9]{7,14}$/.test(candidate.patient.contact))
    throw new ConflictException(
      "Review booking, consent and international phone number",
    );
  const claimed = await db.reminderAttempt.createMany({
    data: [{ appointmentId: id, actorId, state: "Pending review" }],
    skipDuplicates: true,
  });
  if (!claimed.count) throw new ConflictException("Reminder already attempted");
  const eligible = await db.appointment.findFirst({
    where: {
      id,
      status: "BOOKED",
      date: { equals: date, gt: new Date() },
      patient: {
        smsOptIn: true,
        contact: candidate.patient.contact,
        accountId: candidate.patient.accountId,
      },
    },
    select: { id: true },
  });
  let state = "Skipped";
  if (eligible) {
    try {
      state = (await send(candidate.patient.contact, id))
        ? "Gateway accepted"
        : "Check gateway";
    } catch {
      state = "Check gateway";
    }
  }
  return db.reminderAttempt.update({
    where: { appointmentId: id },
    data: { state },
    select: { state: true },
  });
}
