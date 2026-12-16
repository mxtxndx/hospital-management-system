import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";
type Doctor = { id: string; user: { name: string } };
type Patient = { id: string; name: string; contact: string };
type Slot = {
  duration: number;
  id: string;
  patient: Patient;
  doctor: Doctor;
  status: string;
  date: string;
};
const pad = (n: number) => String(n).padStart(2, "0");
const key = (d: Date) =>
  [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join("-");
const time = (d: Date) => pad(d.getHours()) + ":" + pad(d.getMinutes());
export default function Calendar({
  compact = false,
  canBook,
}: {
  compact?: boolean;
  canBook: boolean;
}) {
  const [day, select] = useState(new Date());
  const [slots, setSlots] = useState<Slot[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [doctor, filter] = useState("");
  const [editing, edit] = useState<Slot | null>();
  const [patients, setPatients] = useState<Patient[]>([]);
  const [search, query] = useState("");
  const [error, fail] = useState("");
  const [busy, lock] = useState(false);
  const [revision, reload] = useState(0);
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    function disconnect() {
      setOnline(false);
      setReady(false);
    }
    function reconnect() {
      setOnline(true);
      setReady(false);
      reload((n) => n + 1);
    }
    window.addEventListener("offline", disconnect);
    window.addEventListener("online", reconnect);
    return () => {
      window.removeEventListener("offline", disconnect);
      window.removeEventListener("online", reconnect);
    };
  }, []);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    if (!online) return;
    Promise.all([api.get("/appointments"), api.get("/doctors")])
      .then(([a, d]) => {
        if (live) {
          fail((old) =>
            old.startsWith("Cannot load the schedule") ? "" : old,
          );
          setSlots(a.data);
          setDoctors(d.data);
          setReady(true);
        }
      })
      .catch(() => {
        if (live) fail("Cannot load the schedule. Retry before saving.");
      });
    return () => {
      live = false;
    };
  }, [revision, online]);
  useEffect(() => {
    if (editing !== null) return;
    let live = true;
    setPatients([]);
    const timeout = setTimeout(
      () =>
        api
          .get("/patients", { params: { search, take: 40 } })
          .then((r) => {
            if (live) setPatients(r.data);
          })
          .catch(() => {
            if (live) fail("Patient search failed");
          }),
      200,
    );
    return () => {
      live = false;
      clearTimeout(timeout);
    };
  }, [editing, search]);
  const month = day.getMonth(),
    year = day.getFullYear();
  const start = (new Date(year, month, 1).getDay() + 6) % 7;
  const calendar = Array.from(
    { length: 42 },
    (_, i) => new Date(year, month, i - start + 1),
  );
  const filtered = slots.filter((s) => !doctor || s.doctor.id === doctor);
  const today = filtered
    .filter((s) => key(new Date(s.date)) === key(day))
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  async function save(url: string, body: object, date?: Date) {
    if (!online || !ready || busy || !navigator.onLine) return;
    lock(true);
    fail("");
    try {
      await api.request({
        url,
        method: url === "/appointments" ? "POST" : "PATCH",
        data: body,
      });
      if (date) select(date);
      edit(undefined);
      query("");
      reload((n) => n + 1);
    } catch (e: any) {
      fail(
        e.response?.status === 409
          ? "Check for overlapping appointments or a time outside the doctor’s shifts."
          : "Could not save. Check your selection and try again.",
      );
    } finally {
      lock(false);
    }
  }
  const agenda = (
    <section className="agenda">
      <div className="bar">
        <h2>
          {day.toLocaleDateString("en-GB", {
            weekday: "short",
            day: "numeric",
            month: "short",
          })}
        </h2>
        {compact ? (
          <Link to="/appointments">Open calendar →</Link>
        ) : (
          canBook && (
            <button className="primary" onClick={() => edit(null)}>
              + Book appointment
            </button>
          )
        )}
      </div>
      <small>
        {Intl.DateTimeFormat().resolvedOptions().timeZone} ·{" "}
        {ready ? today.length + " appointments" : "Loading"}
      </small>
      {!online && (
        <p role="status">
          Offline. Schedule may be outdated. Unsaved changes stay only in this
          open form. Review before saving after reconnecting.
        </p>
      )}
      {online && !ready && error && (
        <button
          onClick={() => {
            fail("");
            reload((n) => n + 1);
          }}
        >
          Retry schedule
        </button>
      )}
      {editing !== undefined && !compact && (
        <form
          className="booking"
          key={editing?.id || "new"}
          onSubmit={(e) => {
            e.preventDefault();
            const values = new FormData(e.currentTarget);
            const date = new Date(String(values.get("date")));
            if (editing)
              save(
                "/appointments/" + editing.id + "/reschedule",
                {
                  duration: Number(values.get("duration")),
                  date: date.toISOString(),
                },
                date,
              );
            else
              save(
                "/appointments",
                {
                  patientId: values.get("patient"),
                  doctorId: values.get("doctor"),
                  duration: Number(values.get("duration")),
                  date: date.toISOString(),
                },
                date,
              );
          }}
        >
          {editing ? (
            <b>Reschedule {editing.patient.name}</b>
          ) : (
            <>
              <label>
                Find patient
                <input
                  disabled={!online}
                  value={search}
                  onChange={(e) => query(e.target.value)}
                  placeholder="Name or phone"
                />
              </label>
              <label>
                Patient
                <select name="patient" required defaultValue="">
                  <option value="">Select patient</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · {p.contact}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Clinician
                <select required name="doctor" defaultValue={doctor}>
                  <option value="">Select doctor</option>
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.user.name}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          <label>
            Duration (minutes)
            <input
              type="number"
              required
              min={1}
              max={1440}
              name="duration"
              defaultValue={editing?.duration ?? 30}
            />
          </label>
          <label>
            Start time
            <input
              required
              name="date"
              type="datetime-local"
              defaultValue={
                key(day) +
                "T" +
                (editing ? time(new Date(editing.date)) : "09:00")
              }
            />
          </label>
          <button className="primary" disabled={busy || !online || !ready}>
            Save appointment
          </button>{" "}
          <button type="button" onClick={() => edit(undefined)}>
            Dismiss
          </button>
        </form>
      )}
      {ready && !today.length && !error && <p>No appointments for this day.</p>}
      {today.map((s) => (
        <div className="slot" key={s.id}>
          <time>
            {time(new Date(s.date))}
            <small>{s.duration ?? 30} min</small>
          </time>
          <div>
            <b>{s.patient.name}</b>
            <small>{s.doctor.user.name}</small>
          </div>
          {!compact && s.status === "BOOKED" ? (
            <div>
              <select
                aria-label={"Status for " + s.patient.name}
                disabled={busy || !online || !ready}
                value={s.status}
                onChange={(e) => {
                  if (confirm("Change appointment to " + e.target.value + "?"))
                    save("/appointments/" + s.id + "/status", {
                      status: e.target.value,
                    });
                }}
              >
                {["BOOKED", "COMPLETED", "CANCELLED", "NO_SHOW"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
              {canBook && <button onClick={() => edit(s)}>Reschedule</button>}
            </div>
          ) : (
            <small>{s.status}</small>
          )}
        </div>
      ))}
    </section>
  );
  return (
    <div className="schedule">
      {error && <p role="alert">{error}</p>}
      {!compact && (
        <div className="bar">
          <h1>Appointments</h1>
          <select
            aria-label="Filter by doctor"
            value={doctor}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">All doctors</option>
            {doctors.map((d) => (
              <option value={d.id} key={d.id}>
                {d.user.name}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className={compact ? "" : "split"}>
        {!compact && (
          <section>
            <div className="bar">
              <h2>
                {day.toLocaleDateString("en-GB", {
                  month: "long",
                  year: "numeric",
                })}
              </h2>
              <div>
                <button
                  aria-label="Previous month"
                  onClick={() => select(new Date(year, month - 1, 1))}
                >
                  ‹
                </button>
                <button onClick={() => select(new Date())}>Today</button>
                <button
                  aria-label="Next month"
                  onClick={() => select(new Date(year, month + 1, 1))}
                >
                  ›
                </button>
              </div>
            </div>
            <div className="month">
              {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => (
                <small key={d}>{d}</small>
              ))}
              {calendar.map((d) => {
                const n = filtered.filter(
                  (s) =>
                    key(new Date(s.date)) === key(d) && s.status === "BOOKED",
                ).length;
                return (
                  <button
                    key={key(d)}
                    aria-label={key(d)}
                    aria-pressed={key(d) === key(day)}
                    className={d.getMonth() !== month ? "muted" : ""}
                    onClick={() => {
                      select(d);
                      edit(undefined);
                      fail("");
                    }}
                  >
                    {d.getDate()}
                    {n > 0 && <span>{n}</span>}
                  </button>
                );
              })}
            </div>
            <small>Counts show booked appointments</small>
          </section>
        )}
        {agenda}
      </div>
    </div>
  );
}
