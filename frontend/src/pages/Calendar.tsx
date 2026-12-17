import { useEffect, useState, useRef } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";
type Doctor = { id: string; user: { name: string } };
type Patient = { id: string; name: string; contact: string };
type Slot = {
  updatedAt: string;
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
  const identity = JSON.parse(localStorage.getItem("user") || "{}");
  const storageKey = "hms.booking.v1." + identity.branch + "." + identity.id;
  const [saved, mark] = useState(() => !!localStorage.getItem(storageKey));
  const [draft, restore] = useState<{
    patient: Patient;
    doctor: string;
    date: string;
    duration: number;
  }>();
  type Pending = {
    requestId: string;
    patientId: string;
    doctorId: string;
    date: string;
    duration: number;
  };
  const [queued, queue] = useState<Pending>();
  const previous = useRef<Pending>();
  function booking(form: HTMLFormElement) {
    const fields = new FormData(form);
    const data = {
      patientId: String(fields.get("patient")),
      doctorId: String(fields.get("doctor")),
      date: new Date(String(fields.get("date"))).toISOString(),
      duration: Number(fields.get("duration")),
    };
    const old = previous.current;
    if (
      old &&
      old.patientId === data.patientId &&
      old.doctorId === data.doctorId &&
      old.duration === data.duration &&
      old.date === data.date
    )
      return old;
    return (previous.current = {
      ...data,
      requestId:
        typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : Array.from(
              crypto.getRandomValues(new Uint8Array(16)),
              (b, i) =>
                ([4, 6, 8, 10].includes(i) ? "-" : "") +
                (i === 6 ? (b & 15) | 64 : i === 8 ? (b & 63) | 128 : b)
                  .toString(16)
                  .padStart(2, "0"),
            ).join(""),
    });
  }
  const submitted = useRef<string>();
  function submitQueued() {
    if (!queued || !online || !ready || busy || !navigator.onLine) return;
    if (submitted.current === queued.requestId) return;
    submitted.current = queued.requestId;
    queue(undefined);
    if (
      Date.parse(queued.date) <= Date.now() ||
      !doctors.some((d) => d.id === queued.doctorId)
    ) {
      fail("Queued booking needs a new time or clinician. Review the form.");
      return;
    }
    save("/appointments", queued, new Date(queued.date));
  }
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
    if (editing === null && draft && !search) {
      setPatients([draft.patient]);
      return;
    }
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
  }, [editing, search, draft]);
  function discard() {
    localStorage.removeItem(storageKey);
    mark(false);
    restore(undefined);
  }
  async function protect(form?: HTMLFormElement) {
    const field = document.getElementById(
      "booking-passphrase",
    ) as HTMLInputElement;
    const password = field.value;
    field.value = "";
    if (password.length < 12) return fail("Use at least 12 characters.");
    lock(true);
    fail("");
    try {
      const encoder = new TextEncoder();
      const owner = JSON.parse(localStorage.getItem("user") || "{}");
      const additionalData = encoder.encode(
        JSON.stringify([storageKey, owner.branch, owner.id, owner.email]),
      );
      const bytes = form
        ? crypto.getRandomValues(new Uint8Array(28))
        : Uint8Array.from(atob(localStorage.getItem(storageKey)!), (c) =>
            c.charCodeAt(0),
          );
      const secret = await crypto.subtle.importKey(
        "raw",
        encoder.encode(password),
        "PBKDF2",
        false,
        ["deriveKey"],
      );
      const key = await crypto.subtle.deriveKey(
        {
          name: "PBKDF2",
          salt: bytes.slice(0, 16),
          iterations: 600000,
          hash: "SHA-256",
        },
        secret,
        { name: "AES-GCM", length: 256 },
        false,
        ["encrypt", "decrypt"],
      );
      const params = {
        name: "AES-GCM",
        iv: bytes.slice(16, 28),
        additionalData,
      };
      if (form) {
        const values = new FormData(form);
        const payload = JSON.stringify({
          patient: values.get("patient"),
          doctor: values.get("doctor"),
          duration: Number(values.get("duration")),
          date: new Date(String(values.get("date"))).toISOString(),
        });
        const cipher = await crypto.subtle.encrypt(
          params,
          key,
          encoder.encode(payload),
        );
        localStorage.setItem(
          storageKey,
          btoa(String.fromCharCode(...bytes, ...new Uint8Array(cipher))),
        );
        mark(true);
        edit(undefined);
        restore(undefined);
        query("");
      } else {
        const data = JSON.parse(
          new TextDecoder().decode(
            await crypto.subtle.decrypt(params, key, bytes.slice(28)),
          ),
        );
        if (
          !doctors.some((d) => d.id === data.doctor) ||
          !/^[a-zA-Z0-9-]+$/.test(data.patient)
        )
          throw Error();
        const patient = (await api.get("/patients/" + data.patient)).data;
        if (patient.id !== data.patient) throw Error();
        const when = new Date(data.date);
        setPatients([patient]);
        restore({
          ...data,
          patient,
          date:
            when.getFullYear() +
            "-" +
            pad(when.getMonth() + 1) +
            "-" +
            pad(when.getDate()) +
            "T" +
            time(when),
        });
        select(when);
        query("");
        edit(null);
      }
    } catch {
      fail(
        "Draft unavailable. Check your passphrase, account, connection and browser storage.",
      );
    } finally {
      lock(false);
    }
  }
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
      if (url === "/appointments") previous.current = undefined;
      if (url === "/appointments" && draft) discard();
      if (date) select(date);
      edit(undefined);
      query("");
      reload((n) => n + 1);
    } catch (e: any) {
      fail(
        e.response?.status === 409
          ? "Refresh and check for changes, overlapping appointments or unavailable shifts."
          : "Could not save. Check your selection and try again.",
      );
    } finally {
      lock(false);
    }
  }
  useEffect(submitQueued, [queued, online, ready, busy]);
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
            <button
              className="primary"
              disabled={busy || !!queued}
              onClick={() => {
                restore(undefined);
                edit(null);
              }}
            >
              + Book appointment
            </button>
          )
        )}
      </div>
      <small>
        {Intl.DateTimeFormat().resolvedOptions().timeZone} ·{" "}
        {ready ? today.length + " appointments" : "Loading"}
      </small>
      {!compact &&
        canBook &&
        (editing === null || (saved && editing === undefined)) && (
          <label style={{ display: "block" }}>
            Draft passphrase (12+ characters, separate from login)
            <input
              id="booking-passphrase"
              type="password"
              autoComplete="new-password"
            />
          </label>
        )}
      {!online && (
        <p role="status">
          Offline. The schedule may be outdated. Keep this tab open or save an
          encrypted draft.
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
      {saved && canBook && !compact && editing === undefined && (
        <div>
          <p>
            Encrypted draft on this device. Review the schedule before
            submitting.
          </p>
          <button
            disabled={busy || !!queued || !online || !ready}
            onClick={() => protect()}
          >
            Restore draft
          </button>
          <button
            disabled={busy}
            onClick={() => {
              if (confirm("Delete the saved draft?")) discard();
            }}
          >
            Delete draft
          </button>
        </div>
      )}
      {editing !== undefined && !compact && (
        <form
          className="booking"
          key={editing?.id || "new"}
          onSubmit={(e) => {
            e.preventDefault();
            if (queued) return;
            const values = new FormData(e.currentTarget);
            const date = new Date(String(values.get("date")));
            if (editing)
              save(
                "/appointments/" + editing.id + "/reschedule",
                {
                  expectedUpdate: editing.updatedAt,
                  duration: Number(values.get("duration")),
                  date: date.toISOString(),
                },
                date,
              );
            else save("/appointments", booking(e.currentTarget), date);
          }}
        >
          <fieldset disabled={!!queued} style={{ display: "contents" }}>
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
                  <select
                    name="patient"
                    required
                    defaultValue={draft?.patient.id || ""}
                  >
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
                  <select
                    required
                    name="doctor"
                    defaultValue={draft?.doctor ?? doctor}
                  >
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
                defaultValue={editing?.duration ?? draft?.duration ?? 30}
              />
            </label>
            <label>
              Start time
              <input
                required
                name="date"
                type="datetime-local"
                defaultValue={
                  (!editing && draft?.date) ||
                  key(day) +
                    "T" +
                    (editing ? time(new Date(editing.date)) : "09:00")
                }
              />
            </label>
            <button className="primary" disabled={busy || !online || !ready}>
              Save appointment
            </button>{" "}
            {!editing && (
              <button
                type="button"
                disabled={busy}
                onClick={(e) => {
                  const form = e.currentTarget.form!;
                  if (
                    form.reportValidity() &&
                    (!saved ||
                      confirm("Replace the saved draft on this device?"))
                  )
                    protect(form);
                }}
              >
                Keep encrypted draft
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                restore(undefined);
                edit(undefined);
              }}
            >
              Dismiss
            </button>
            {!editing && !online && typeof crypto.randomUUID === "function" && (
              <button
                type="button"
                onClick={(e) => {
                  const form = e.currentTarget.form!;
                  if (
                    form.reportValidity() &&
                    confirm(
                      "Submit this booking once automatically when the connection returns? Keep this tab open.",
                    )
                  ) {
                    submitted.current = undefined;
                    queue(booking(form));
                  }
                }}
              >
                Submit on reconnect
              </button>
            )}
          </fieldset>
          {queued && (
            <div role="status">
              Queued in this tab. Leaving cancels automatic submission.
              <button type="button" onClick={() => queue(undefined)}>
                Cancel queued submission
              </button>
            </div>
          )}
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
                      expectedUpdate: s.updatedAt,
                    });
                }}
              >
                {["BOOKED", "COMPLETED", "CANCELLED", "NO_SHOW"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
              {canBook && (
                <button disabled={busy || !!queued} onClick={() => edit(s)}>
                  Reschedule
                </button>
              )}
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
            <form
              className="bar date-jump"
              key={key(day)}
              onSubmit={(event) => {
                event.preventDefault();
                const value = new FormData(event.currentTarget).get("jump");
                if (!value || busy || queued || editing !== undefined) return;
                const target = new Date(String(value) + "T12:00:00");
                if (key(target) !== value) return;
                select(target);
                fail("");
              }}
            >
              <label>
                Jump to date
                <input
                  type="date"
                  name="jump"
                  min="1000-01-01"
                  max="9999-12-31"
                  defaultValue={key(day)}
                  required
                />
              </label>
              <button
                type="submit"
                disabled={busy || !!queued || editing !== undefined}
              >
                Go to date
              </button>
            </form>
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
