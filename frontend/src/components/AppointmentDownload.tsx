import { Button } from "@chakra-ui/react";

function utc(date: Date) {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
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
    const contents = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Wardline//Appointment//EN",
      "BEGIN:VEVENT",
      "UID:" + crypto.randomUUID() + "@wardline.invalid",
      "DTSTAMP:" + utc(new Date()),
      "DTSTART:" + utc(start),
      "SUMMARY:Appointment",
      "CLASS:PRIVATE",
      "END:VEVENT",
      "END:VCALENDAR",
      "",
    ].join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([contents], { type: "text/calendar;charset=utf-8" }));
    link.download = "appointment.ics";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return <Button type="button" onClick={download}>Download calendar file</Button>;
}
