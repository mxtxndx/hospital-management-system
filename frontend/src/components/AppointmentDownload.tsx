import { Button } from "@chakra-ui/react";

function utc(date: Date) {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

type EventTime = { start: Date; end?: Date };

function saveCalendar(events: EventTime[], title: "Appointment" | "Shift") {
  const stamp = utc(new Date());
  const contents = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Wardline//Calendar//EN",
    ...events.flatMap(({ start, end }) => [
      "BEGIN:VEVENT",
      "UID:" + crypto.randomUUID() + "@wardline.invalid",
      "DTSTAMP:" + stamp,
      "DTSTART:" + utc(start),
      ...(end ? ["DTEND:" + utc(end)] : []),
      "SUMMARY:" + title,
      "CLASS:PRIVATE",
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
    "",
  ].join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([contents], { type: "text/calendar;charset=utf-8" }));
  link.download = title === "Shift" ? "shifts.ics" : "appointment.ics";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function ShiftDownload({ shifts }: {
  shifts: { starts: string; ends: string }[];
}) {
  function download() {
    const now = Date.now();
    const events = shifts.map(s => ({
      start: new Date(s.starts), end: new Date(s.ends),
    })).filter(({ start, end }) => +end > now && +end > +start);
    if (!events.length) {
      window.alert("No current or upcoming shifts. Refresh your schedule.");
      return;
    }
    if (window.confirm(
      "Save " + events.length + " shift times? Anyone with calendar access can see them. This copy will not update when the schedule changes.",
    )) saveCalendar(events, "Shift");
  }
  return <Button onClick={download}>Download shift calendar</Button>;
}

export function AppointmentDownload({ date }: { date: string }) {
  function download() {
    const start = new Date(date);
    if (!(start.getTime() > Date.now())) {
      window.alert("This appointment time has passed. Refresh your bookings.");
      return;
    }
    if (!window.confirm(
      "Download this appointment time? Anyone with access to the calendar can see it. This is a one-time copy. Update it manually if you move or cancel the booking.",
    )) return;
    saveCalendar([{ start }], "Appointment");
  }
  return <Button type="button" onClick={download}>Download calendar file</Button>;
}
