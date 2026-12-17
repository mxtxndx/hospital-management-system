import { OrderTime } from "../components/OrderTime";
import { AppointmentDownload, ShiftDownload } from "../components/AppointmentDownload";
import { useEffect, useState } from "react";
import {
  Box,
  Button,
  Heading,
  Input,
  Select,
  SimpleGrid,
  Stack,
  Text,
  Table,
  Thead,
  Tbody,
  Tr,
  Th,
  Td,
  TableContainer,
} from "@chakra-ui/react";
import { useLocation } from "react-router-dom";
import api from "../services/api";

function downloadCsv(filename: string, cells: unknown[][]) {
  const escapeCell = (v: unknown) => {
    const text = String(v ?? "");
    return (
      '"' +
      (/^[\s]*[=+@-]/.test(text) && !/^[-]?[0-9.]+$/.test(text)
        ? "'"
        : "") +
      text.split('"').join('""') +
      '"'
    );
  };
  const csv = cells
    .map((row) => row.map(escapeCell).join(","))
    .join("\r\n");
  const anchor = document.createElement("a");
  anchor.href = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8" }),
  );
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(anchor.href), 1000);
}

const forms: Record<string, string[]> = {
  "operations/my-leave": ["category", "starts", "ends"],
  "operations/my-shifts": [],
  "operations/my-pay": [],
  "billing/receipts": [],
  "dashboard/operations": [],
  "dashboard/occupancy": [],
  "dashboard/stock-outlook": [],
  "dashboard/forecast": [],
  "dashboard/links": ["patientId", "userId"],
  "operations/claims": ["billId", "insurer", "reference"],
  "operations/leave": ["userId", "category", "starts", "ends"],
  "operations/payroll": [
    "userId",
    "period",
    "base",
    "allowances",
    "deductions",
  ],
  "operations/payables": ["purchaseId", "reference", "amount", "due"],
  "operations/settlements": ["invoiceId", "reference", "amount"],
  "operations/closeouts": ["opening", "counted"],
  "operations/shifts": ["userId", "department", "starts", "ends"],
  "operations/purchases": ["itemId", "supplier", "quantity"],
  "dashboard/portal": ["doctorId", "date"],
  "dashboard/contact": ["contact"],
  "visits/beds": ["ward", "room", "code"],
  visits: ["patientId", "doctorId"],
  patients: [
    "name",
    "birthDate",
    "age",
    "gender",
    "contact",
    "emergencyContact",
  ],
  doctors: ["userId", "specialization"],
  appointments: ["patientId", "doctorId", "date"],
  "medical-records": ["patientId", "doctorId", "diagnosis", "prescription"],
  "pharmacy/recalls": [],
  "pharmacy/batches": ["itemId", "lot", "expiry", "quantity"],
  "pharmacy/prescriptions": ["visitId", "itemId", "quantity", "directions"],
  "pharmacy/dispensing": ["prescriptionId", "batchId", "quantity"],
  inventory: ["name", "stock", "lowStockAlert"],
  billing: ["patientId"],
  users: ["name", "email", "password", "role"],
  "dashboard/audit": [],
};
const label = (key: string) =>
  key
    .replace(/Id$/, "")
    .replace(/([A-Z])/g, " $1")
    .replace(/[-/]/g, " ");
const types: Record<string, string> = {
  birthDate: "date",
  opening: "number",
  counted: "number",
  period: "month",
  base: "number",
  allowances: "number",
  deductions: "number",
  starts: "datetime-local",
  ends: "datetime-local",
  due: "date",
  expiry: "date",
  quantity: "number",
  age: "number",
  stock: "number",
  amount: "number",
  lowStockAlert: "number",
  date: "datetime-local",
  password: "password",
  email: "email",
};
export default function Dashboard() {
  return <View key={useLocation().pathname} />;
}
function View() {
  const page = useLocation().pathname.slice(1) || "dashboard";
  const role = JSON.parse(localStorage.getItem("user") || "{}").role;
  const admin = role === "ADMIN";
  const [data, setData] = useState<any>(null);
  const [beds, setBeds] = useState<any[]>([]);
  const [options, setOptions] = useState<Record<string, any[]>>({});
  const [error, setError] = useState("");
  const [revision, reload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [auditFilter, applyAudit] = useState({});
  const [cursorHistory, setHistory] = useState<string[]>([]);
  const [offset, setOffset] = useState(0);
  const [selectedDoctor, chooseDoctor] = useState("");
  const [available, showSlots] = useState<string[]>();
  useEffect(() => {
    let live = true;
    showSlots(undefined);
    if (selectedDoctor)
      api
        .get("/dashboard/availability/" + selectedDoctor)
        .then((r) => {
          if (live) showSlots(r.data);
        })
        .catch(() => {
          if (live) setError("Could not load available appointment times.");
        });
    return () => {
      live = false;
    };
  }, [selectedDoctor, revision]);
  const [patientSearch, setPatientSearch] = useState("");
  const [editing, setEditing] = useState<any>(null);
  const blankItem = () => ({ description: "", amount: "" });
  const [charges, setCharges] = useState([blankItem()]);
  const totalCents = charges.reduce(
    (sum, row) => sum + Math.round(Number(row.amount) * 100),
    0,
  );
  const fields =
    page === "visits/beds" && !admin
      ? []
      : (page !== "operations/my-leave" &&
            ["LAB", "RADIOLOGY", "NURSE"].includes(role)) ||
          (role === "PHARMACIST" && page === "pharmacy/prescriptions")
        ? []
        : forms[page] || [];
  useEffect(() => {
    let live = true;
    setData(null);
    setError("");
    if (page === "visits" && ["ADMIN", "DOCTOR"].includes(role))
      api
        .get("/visits/beds")
        .then((r) => {
          if (live)
            setBeds(r.data.filter((b: any) => b.status === "Available"));
        })
        .catch(() => {
          if (live) setError("Cannot load bed catalogue");
        });
    const requests = fields.filter((f) => f.endsWith("Id"));
    Promise.all([
      api.get("/" + page, {
        params:
          page === "dashboard/audit"
            ? {
                ...auditFilter,
                cursor: cursorHistory[cursorHistory.length - 1],
              }
            : page === "patients"
              ? { skip: offset, take: 25, search }
              : undefined,
      }),
      ...requests.map((f) =>
        api.get(
          f === "purchaseId"
            ? "/operations/received"
            : f === "invoiceId"
              ? "/operations/payables"
              : page === "dashboard/portal"
                ? "/dashboard/directory"
                : (f === "billId"
                    ? "/operations/"
                    : f === "itemId" || page.startsWith("pharmacy/")
                      ? "/pharmacy/"
                      : "/") +
                  (f === "batchId" ? "batches" : f.replace("Id", "s")),
          {
            params: {
              take: 100,
              search: f === "patientId" ? patientSearch : undefined,
            },
          },
        ),
      ),
    ])
      .then(([res, ...refs]) => {
        if (live) {
          setData(res.data);
          setOptions(
            Object.fromEntries(requests.map((f, i) => [f, refs[i].data])),
          );
        }
      })
      .catch(() => {
        if (live)
          setError(
            "Unable to load this view. Check your session and permissions.",
          );
      });
    return () => {
      live = false;
    };
  }, [
    page,
    revision,
    offset,
    search,
    patientSearch,
    auditFilter,
    cursorHistory,
  ]);
  async function save(form: HTMLFormElement, url: string, patch = false) {
    if (
      url.endsWith("/reverse") &&
      !confirm(
        "Reverse this entire payment in the ledger? This does not issue an external refund.",
      )
    )
      return;
    if (
      page === "dashboard/links" &&
      !window.confirm(
        "Have you verified this account and patient identity? This grants access to appointments and bills.",
      )
    )
      return;
    if (
      page === "operations/closeouts" &&
      !confirm("Finalize cash drawer count?")
    )
      return;
    setBusy(true);
    setError("");
    const body: any = Object.fromEntries(new FormData(form));
    if (body.before !== undefined) body.before = Number(body.before);
    if (page === "patients") {
      if (!body.birthDate) delete body.birthDate;
      if (body.birthDate || body.age === "") delete body.age;
    }
    for (const k in body)
      if (types[k] === "number" || k === "quantity") body[k] = Number(body[k]);
    if (page === "visits") {
      if (body.revision !== undefined) body.revision = Number(body.revision);
      if (body.studyUid === "") delete body.studyUid;
      const observations: Record<string, number> = {};
      for (const k of [
        "temperatureC",
        "pulseBpm",
        "systolicMmHg",
        "diastolicMmHg",
        "weightKg",
      ]) {
        if (body[k]) observations[k] = Number(body[k]);
        delete body[k];
      }
      if (Object.keys(observations).length) body.observations = observations;
    }
    if (body.starts && body.ends) {
      body.starts = new Date(body.starts).toISOString();
      body.ends = new Date(body.ends).toISOString();
    }
    if (body.reference === "") delete body.reference;
    if (body.date) body.date = new Date(body.date).toISOString();
    if (page === "billing" && !patch) {
      body.items = charges.map(({ description, amount }) => ({
        description: description.trim(),
        amount: Number(amount),
      }));
    }
    try {
      if (url.endsWith("/payment")) {
        form.dataset.requestId ||= crypto.randomUUID();
        body.requestId = form.dataset.requestId;
      }
      await api.request({
        url,
        method: editing ? "PUT" : patch ? "PATCH" : "POST",
        data: body,
      });
      setEditing(null);
      if (page === "billing" && !patch) setCharges([blankItem()]);
      delete form.dataset.requestId;
      form.reset();
      chooseDoctor("");
      reload((x) => x + 1);
    } catch (e: any) {
      if (e.response?.status === 409) {
        setError(e.response.data.message);
        return;
      }
      setError(
        url.endsWith("/payment")
          ? "Payment not confirmed. Retry unchanged in this form, or check receipts before starting another payment."
          : "Unable to save. Check the values and refresh before retrying.",
      );
    } finally {
      setBusy(false);
    }
  }
  const [accountQuery, setAccountQuery] = useState("");
  const [accountRole, setAccountRole] = useState("");
  const [accountState, setAccountState] = useState("");
  function clearAccounts() {
    setAccountQuery("");
    setAccountRole("");
    setAccountState("");
  }
  useEffect(clearAccounts, [page]);
  const records = Array.isArray(data) ? data : [];
  const query = accountQuery.trim().toLowerCase();
  const rows = page !== "users" ? records : records.filter((account) =>
    (!accountRole || account.role === accountRole) &&
    (!accountState || account.suspended === (accountState === "suspended")) &&
    [account.name, account.email].some(value =>
      String(value ?? "").toLowerCase().includes(query)),
  );
  const [queueTime, setQueueTime] = useState(Date.now);
  useEffect(() => {
    if (page !== "visits") return;
    setQueueTime(Date.now());
    const timer = window.setInterval(() => setQueueTime(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, [page]);
  const [visitStage, stage] = useState("OPEN");
  const [term, findVisit] = useState("");
  const [clinicianName, setClinicianName] = useState("");
  useEffect(() => setClinicianName(""), [page]);
  const visits =
    page === "visits"
      ? rows.filter((v) => {
          const matches =
            visitStage === "ALL" ||
            (visitStage === "OPEN"
              ? v.status !== "CLOSED"
              : v.status === visitStage);
          const query = term.trim().toLowerCase();
          return (
            matches &&
            (!clinicianName || v.doctor.user.name === clinicianName) &&
            (query.startsWith("#")
              ? query === "#" + v.ticket
              : [
                  v.patient.name,
                  v.doctor.user.name,
                  v.bed || "",
                  String(v.ticket),
                ].some((value) => value.toLowerCase().includes(query)))
          );
        })
      : [];
  const waiting = visits.filter(v => v.status === "WAITING");
  const longestWait = waiting.reduce((max, v) => {
    const minutes = Math.floor((queueTime - Date.parse(v.createdAt)) / 60000);
    return Number.isFinite(minutes) ? Math.max(max, minutes, 0) : max;
  }, -1);
  const cellText = (value: any, empty = "") => {
    if (value == null) return empty;
    if (typeof value !== "object") return String(value);
    return value.email || value.user?.name || value.name || empty;
  };
  const cols = Object.keys(records[0] || {}).filter(
    (k) =>
      ![
        "id",
        "updatedAt",
        "items",
        "consentEvents",
        "availableBeds",
        "attachments",
        "amendments",
        "patientId",
        "doctorId",
        "userId",
      ].includes(k),
  );
  const [tableSearch, setTableSearch] = useState("");
  useEffect(() => setTableSearch(""), [page]);
  const searchable = [
    "billing", "billing/receipts", "medical-records", "visits/beds",
    "pharmacy/batches", "inventory", "operations/claims", "operations/payroll",
    "operations/purchases", "dashboard/reports", "dashboard/receipts",
    "dashboard/medicines", "dashboard/forecast", "dashboard/stock-outlook",
  ].includes(page);
  const tableQuery = searchable ? tableSearch.trim().toLowerCase() : "";
  const displayCell = (record: any, column: string) =>
    ["date", "starts", "ends", "createdAt"].includes(column) && record[column]
      ? new Date(record[column]).toLocaleString()
      : cellText(record[column], "—");
  const tableRows = tableQuery
    ? rows.filter(row => cols.some(column =>
        displayCell(row, column).toLowerCase().includes(tableQuery)))
    : rows;
  const next: Record<string, string[]> = {
    DRAFT: ["SUBMITTED"],
    SUBMITTED: ["APPROVED", "REJECTED"],
    REQUESTED: ["ORDERED", "CANCELLED"],
    ORDERED: ["RECEIVED"],
  };
  const action =
    page === "billing/receipts" && admin
      ? "reverse"
      : [
            "operations/claims",
            "operations/purchases",
            "operations/leave",
            "operations/payroll",
          ].includes(page)
        ? "status"
        : page === "appointments"
          ? "status"
          : page === "billing"
            ? "payment"
            : page === "inventory"
              ? "stock"
              : "";
  return (
    <Stack spacing={6}>
      <Heading as="h1" textTransform="capitalize">
        {page.startsWith("operations/my-")
          ? label(page.split("/").pop()!.replace("-", " "))
          : role === "LAB"
            ? "Lab worklist"
            : role === "RADIOLOGY"
              ? "Imaging worklist"
              : page === "dashboard"
                ? "Hospital overview"
                : label(page.split("/").pop()!)}
      </Heading>
      {[
        "operations/my-pay",
        "operations/my-shifts",
        "operations/payroll",
        "operations/payables",
        "operations/settlements",
        "operations/claims",
        "dashboard/cashbook",
        "dashboard/operations",
        "dashboard/reports",
        "dashboard/receipts",
        "dashboard/medicines",
      ].includes(page) && (
        <Button onClick={() => window.print()}>Print report</Button>
      )}
      {page === "operations/my-shifts" && rows.length > 0 && (
        <ShiftDownload shifts={rows} />
      )}
      {page === "dashboard/audit" && (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const fields = new FormData(e.currentTarget);
              const from = String(fields.get("from"));
              const through = String(fields.get("through"));
              if (from && through && from > through) {
                setError("Choose an end date on or after the start date.");
                return;
              }
              setHistory([]);
              applyAudit(
                Object.fromEntries(
                  Array.from(fields).filter(
                    ([, value]) => value,
                  ),
                ),
              );
            }}
          >
            <label>
              Outcome
              <Select name="outcome">
                <option value="">All outcomes</option>
                {["SUCCESS", "DENIED", "REQUEST", "FAILED"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </Select>
            </label>
            <Input
              name="actor"
              placeholder="Exact actor UUID"
              aria-label="Actor UUID"
            />
            <Input
              name="target"
              placeholder="Exact target ID"
              aria-label="Target ID"
            />
            <SimpleGrid minChildWidth="180px" spacing={4} my={4}>
              <label>From date (UTC)<Input type="date" min="1000-01-01" max="9999-12-31" name="from" /></label>
              <label>Through date (UTC)<Input type="date" min="1000-01-01" max="9999-12-31" name="through" /></label>
            </SimpleGrid>
            <Button type="submit">Search audit log</Button>
            <Button type="reset" onClick={() => {
              setHistory([]);
              applyAudit({});
            }}>Clear audit filters</Button>
          </form>
          <Box>
            <Button
              isDisabled={!cursorHistory.length}
              onClick={() => setHistory(cursorHistory.slice(0, -1))}
            >
              Newer
            </Button>
            <Button
              isDisabled={rows.length !== 100}
              onClick={() => setHistory([...cursorHistory, rows[99].id])}
            >
              Older
            </Button>
          </Box>
        </>
      )}
      {page === "operations/my-pay" && (
        <Text>
          Approved pay statements only. Approval does not confirm transfer.
        </Text>
      )}
      {page === "operations/payroll" && (
        <Text>
          Enter monthly pay and all deductions in the same currency. Approval
          records a review only. No taxes are calculated or funds transferred.
        </Text>
      )}
      {page === "operations/closeouts" && (
        <Text>
          Close your drawer against all your unreconciled cash transactions,
          including reversals. Enter your opening float and the physical cash
          counted.
        </Text>
      )}
      {page === "dashboard/previews" && (
        <Text>
          Consenting patients with bookings in the next 24 hours. Sending
          requires an enabled SMS gateway. Check uncertain outcomes with the
          provider.
        </Text>
      )}
      {page === "dashboard/contact" && rows.length === 1 && (
        <Box>
          <Text>
            Optional appointment reminders by SMS. Changing your contact resets
            this choice. Delivery depends on the hospital gateway.
          </Text>
          <Button
            isDisabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await api.post("/dashboard/sms", {
                  enabled: !rows[0].smsOptIn,
                });
                reload((x) => x + 1);
              } catch {
                setError("Unable to update reminder choice");
              } finally {
                setBusy(false);
              }
            }}
          >
            {rows[0].smsOptIn ? "Withdraw SMS consent" : "Allow SMS reminders"}
          </Button>
          <Text mt={2}>
            SMS reminders are currently {rows[0].smsOptIn ? "enabled" : "off"}.
          </Text>
          <details>
            <summary>Your last 20 SMS choices</summary>
            <Text fontSize="sm">
              Automatic resets after contact changes are excluded.
            </Text>
            {rows[0].consentEvents?.length ? (
              rows[0].consentEvents.map(
                (
                  choice: { createdAt: string; enabled: boolean },
                  index: number,
                ) => (
                  <Text key={index}>
                    {choice.enabled ? "Allowed reminders" : "Withdrew consent"}{" "}
                    · {new Date(choice.createdAt).toLocaleString()}
                  </Text>
                ),
              )
            ) : (
              <Text>No choices recorded yet.</Text>
            )}
          </details>
        </Box>
      )}
      {page === "dashboard/operations" && admin && <BranchActivity />}
      {page === "billing/receipts" && admin && Array.isArray(data) && (
        <Reconciliation rows={rows} />
      )}
      {page === "operations/claims" && (
        <Text>
          Insurer net includes insurance payments and reversals on the linked
          invoice. Outstanding amounts include all payers and do not establish
          insurer liability.
        </Text>
      )}
      {page === "dashboard/cashbook" && (
        <Text>
          Net collections by UTC day, cashier and payment method. Reversals are
          recorded on their posting day.
        </Text>
      )}
      {[
        "operations/payroll",
        "operations/payables",
        "operations/settlements",
        "operations/claims",
        "dashboard/cashbook",
        "dashboard/operations",
        "dashboard/occupancy",
        "dashboard/stock-outlook",
        "dashboard/forecast",
      ].includes(page) &&
        rows.length > 0 && (
          <Button
            onClick={() => {
              downloadCsv(page.split("/").pop() + ".csv", [
                cols,
                ...rows.map(row => cols.map(k => cellText(row[k]))),
              ]);
            }}
          >
            Export CSV
          </Button>
        )}
      {page === "dashboard/occupancy" && (
        <Box>
          <Text>
            Occupied beds as a share of occupied and available beds. Maintenance
            beds are excluded. Refresh to see new assignments.
          </Text>
          <Button onClick={() => reload((n) => n + 1)}>
            Refresh occupancy
          </Button>
          <SimpleGrid minChildWidth="180px" spacing={3}>
            {rows.map((r) => (
              <Box key={r.ward} p={3} borderWidth="1px" className="clinical-card">
                <b>{r.ward}</b>
                <Text>
                  {r.available} available · {r.occupied} occupied
                </Text>
                <Text>{r.maintenance} under maintenance</Text>
                {r.availableBeds?.length > 0 && (
                  <details>
                    <summary className="bed-list-toggle">View available beds</summary>
                    {r.availableBeds.map((bed: { room: string; code: string }) => (
                      <Text key={bed.code} overflowWrap="anywhere">
                        Room {bed.room} · Bed {bed.code}
                      </Text>
                    ))}
                  </details>
                )}
                {r.occupancyPercent !== null && (
                  <progress
                    style={{ width: "100%" }}
                    aria-label={r.ward + " occupancy"}
                    value={r.occupancyPercent}
                    max={100}
                  />
                )}
              </Box>
            ))}
          </SimpleGrid>
        </Box>
      )}
      {page === "dashboard/stock-outlook" && (
        <Text>
          Weekly use is the last 28 days of dispensing divided by four, rounded
          up. The gap uses current unexpired batches. Review upcoming expiries
          and incomplete history before ordering.
        </Text>
      )}
      {page === "dashboard/forecast" && (
        <Box className="clinical-card">
          <Heading size="sm">How to read the forecast</Heading>
          <Text mt={2}>
            Expected visits are the rounded average of the last four matching
            weekdays in UTC. Each weekly count is relative to the date in that row.
            Days with visits counts how many of those four days recorded any visits.
            A zero may mean missing data. Incomplete history can underestimate demand.
          </Text>
        </Box>
      )}
      {page === "dashboard/portal" &&
        ["demographics", "bundle"].map((kind) => (
          <Button
            key={kind}
            onClick={async () => {
              if (
                kind === "bundle" &&
                !confirm(
                  "Save your details and all released reports on this device? Keep this file private.",
                )
              )
                return;
              try {
                const { data } = await api.get("/dashboard/" + kind);
                const download = document.createElement("a");
                download.href = URL.createObjectURL(
                  new Blob([JSON.stringify(data, null, 2)], {
                    type: "application/fhir+json",
                  }),
                );
                download.download =
                  kind === "bundle" ? "reports.fhir.json" : "patient.fhir.json";
                download.click();
                setTimeout(() => URL.revokeObjectURL(download.href), 1000);
              } catch {
                setError("Cannot download linked patient details");
              }
            }}
          >
            {kind === "bundle"
              ? "Download released reports (FHIR R4)"
              : "Download my details (FHIR R4)"}
          </Button>
        ))}
      {error && (
        <Text role="alert" color="var(--wl-danger)">
          {error} <Button onClick={() => reload((x) => x + 1)}>Refresh</Button>
        </Text>
      )}
      {!data && !error && <Text>Loading…</Text>}
      {data && page === "dashboard" && (
        <SimpleGrid minChildWidth="200px" spacing={4}>
          {Object.entries(data).map(([k, v]) => (
            <Box key={k} borderWidth="1px" className="metric wl-glass" p={5}>
              <Text>{label(k)}</Text>
              <Heading>{Number(v).toLocaleString()}</Heading>
            </Box>
          ))}
        </SimpleGrid>
      )}
      {fields.includes("patientId") && (
        <Input
          value={patientSearch}
          placeholder="Find patient by name or contact"
          onChange={(e) => setPatientSearch(e.target.value)}
        />
      )}
      {data &&
        !(role === "DOCTOR" && ["appointments", "visits"].includes(page)) &&
        fields.length > 0 &&
        (admin ||
          (page !== "doctors" &&
            (page !== "patients" || role === "RECEPTIONIST"))) && (
          <form
            key={editing?.id || "new"}
            onSubmit={(e) => {
              e.preventDefault();
              save(
                e.currentTarget,
                editing
                  ? "/patients/" + editing.id
                  : page === "users"
                    ? "/auth/register"
                    : "/" + page,
              );
            }}
          >
            <SimpleGrid minChildWidth="175px" spacing={3} alignItems="end">
              {fields.map((f) => (
                <label key={f} style={{ textTransform: "capitalize" }}>
                  {f === "age" ? "Age if DOB unknown" : label(f)}
                  {options[f] ? (
                    <Select
                      required
                      name={f}
                      placeholder="Choose"
                      onChange={
                        page === "dashboard/portal" && f === "doctorId"
                          ? (e) => chooseDoctor(e.target.value)
                          : undefined
                      }
                    >
                      {options[f]
                        .filter((o) =>
                          f === "invoiceId"
                            ? o.status !== "SETTLED"
                            : f === "batchId"
                              ? o.state !== "Recalled" &&
                                o.state !== "Expired" &&
                                o.quantity > 0
                              : f === "prescriptionId"
                                ? o.status === "Open" && o.remaining > 0
                                : [
                                      "operations/shifts",
                                      "operations/leave",
                                      "operations/payroll",
                                    ].includes(page)
                                  ? o.role !== "PATIENT"
                                  : f !== "userId" ||
                                    o.role ===
                                      (page === "dashboard/links"
                                        ? "PATIENT"
                                        : "DOCTOR"),
                        )
                        .map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.name || o.user?.name}{" "}
                            {o.contact ||
                              o.specialization ||
                              o.email ||
                              o.directions ||
                              o.expiry}{" "}
                            {o.remaining ?? o.quantity ?? o.balance}
                          </option>
                        ))}
                    </Select>
                  ) : f === "role" ? (
                    <Select name={f}>
                      {[
                        "DOCTOR",
                        "RECEPTIONIST",
                        "CASHIER",
                        "LAB",
                        "RADIOLOGY",
                        "NURSE",
                        "PHARMACIST",
                        "ADMIN",
                        "PATIENT",
                      ].map((r) => (
                        <option key={r}>{r}</option>
                      ))}
                    </Select>
                  ) : (
                    <Input
                      required={
                        !(
                          page === "patients" &&
                          ["birthDate", "age", "emergencyContact"].includes(f)
                        )
                      }
                      name={f}
                      defaultValue={editing?.[f]}
                      type={types[f] || "text"}
                      step={
                        [
                          "opening",
                          "counted",
                          "base",
                          "deductions",
                          "allowances",
                          "amount",
                        ].includes(f)
                          ? ".01"
                          : undefined
                      }
                    />
                  )}
                </label>
              ))}
              {page === "billing" && (
                <Box gridColumn="1 / -1">
                  {charges.map((item, i) => (
                    <SimpleGrid
                      key={i}
                      minChildWidth="150px"
                      alignItems="end"
                      spacing={2}
                      mb={2}
                    >
                      <label>
                        Description {i + 1}
                        <Input
                          required
                          pattern=".*\S.*"
                          maxLength={200}
                          value={item.description}
                          onChange={(e) =>
                            setCharges(
                              charges.map((v, j) =>
                                i === j
                                  ? { ...v, description: e.target.value }
                                  : v,
                              ),
                            )
                          }
                        />
                      </label>
                      <label>
                        Amount {i + 1}
                        <Input
                          required
                          type="number"
                          step="0.01"
                          min="0.01"
                          value={item.amount}
                          onChange={(e) =>
                            setCharges(
                              charges.map((v, j) =>
                                i === j ? { ...v, amount: e.target.value } : v,
                              ),
                            )
                          }
                        />
                      </label>
                      {charges.length > 1 && (
                        <Button
                          type="button"
                          onClick={() =>
                            setCharges(charges.filter((_, j) => i !== j))
                          }
                        >
                          Remove item {i + 1}
                        </Button>
                      )}
                    </SimpleGrid>
                  ))}
                  <Button
                    type="button"
                    onClick={() => setCharges([...charges, blankItem()])}
                  >
                    Add item
                  </Button>
                  <Text as="output" ml={3} fontWeight="bold">
                    Invoice total {(totalCents / 100).toFixed(2)}
                  </Text>
                </Box>
              )}
              <Button type="submit" className="primary" isDisabled={busy}>
                {editing
                  ? "Save changes"
                  : page === "dashboard/portal"
                    ? "Book appointment"
                    : page === "dashboard/contact"
                      ? "Update contact"
                      : "Create"}
              </Button>
            </SimpleGrid>
            {page === "dashboard/portal" && selectedDoctor && available && (
              <Box py={3}>
                <Text>
                  {available.length
                    ? "Next 30-minute openings during scheduled shifts. Times are local. Select one and confirm with Book appointment."
                    : "No published openings in the next 14 days. Contact reception for availability."}
                </Text>
                {available.map((iso) => (
                  <Button
                    key={iso}
                    aria-label={
                      "Choose opening " + new Date(iso).toLocaleString()
                    }
                    type="button"
                    size="sm"
                    m={1}
                    onClick={(e) => {
                      const d = new Date(iso);
                      const field = e.currentTarget
                        .closest("form")!
                        .elements.namedItem("date") as HTMLInputElement;
                      field.value = new Date(+d - d.getTimezoneOffset() * 60000)
                        .toISOString()
                        .slice(0, 16);
                    }}
                  >
                    {new Date(iso).toLocaleString()}
                  </Button>
                ))}
              </Box>
            )}
            {editing && (
              <Button onClick={() => setEditing(null)}>Cancel edit</Button>
            )}
          </form>
        )}
      {page === "patients" && (
        <Input
          placeholder="Search record number, name or contact"
          value={search}
          onChange={(e) => {
            setOffset(0);
            setSearch(e.target.value);
          }}
        />
      )}
      {page === "visits" && data && (
        <Box className="clinical-card">
          <SimpleGrid spacing={3} minChildWidth="190px">
            <label>
              Visit status
              <Select
                value={visitStage}
                onChange={(e) => stage(e.target.value)}
              >
                <option value="OPEN">Open visits</option>
                <option value="ALL">All visits</option>
                {Array.from(
                  new Set<string>([...rows.map((v) => v.status), visitStage]),
                )
                  .filter((value) => !["ALL", "OPEN"].includes(value))
                  .sort()
                  .map((value) => (
                    <option key={value} value={value}>
                      {value.split("_").join(" ")} (
                      {rows.filter((r) => r.status === value).length})
                    </option>
                  ))}
              </Select>
            </label>
            <label>
              Clinician name
              <Select value={clinicianName} onChange={e => setClinicianName(e.target.value)}>
                <option value="">All clinician names</option>
                {Array.from(new Set<string>([...rows.map(v => v.doctor.user.name), clinicianName]))
                  .filter(Boolean).sort().map(name => (
                    <option key={name} value={name}>{name}</option>
                  ))}
              </Select>
            </label>
            <label>
              Search visits
              <Input
                value={term}
                onChange={(e) => findVisit(e.target.value)}
                placeholder="#ticket, name or bed"
              />
            </label>
          </SimpleGrid>
          <Text role="status">
            Showing {visits.length} of {rows.length} visits
            {waiting.length > 0 && <> · {waiting.length} waiting</>}
            {longestWait >= 0 && <> · Longest wait {longestWait} min</>}
          </Text>
          <Button
            onClick={() => {
              stage("OPEN");
              findVisit("");
              setClinicianName("");
            }}
          >
            Reset filters
          </Button>
          <Button isDisabled={busy} onClick={() => reload((n) => n + 1)}>
            Refresh queue
          </Button>
        </Box>
      )}
      {page === "visits" &&
        visits.map((v) => (
          <Box key={v.id} p={4} borderWidth="1px" className="clinical-card">
            <Heading size="sm">
              #{v.ticket} · {v.patient.name} · {v.doctor.user.name} · {v.status}{" "}
              {v.bed}
            </Heading>
            <OrderTime status={v.status} events={v.events} now={queueTime} />
            {v.createdAt && (
              <Text fontSize="sm" mt={1}>
                Checked in{" "}
                <time dateTime={v.createdAt}>
                  {new Date(v.createdAt).toLocaleString()}
                </time>
                {v.status === "WAITING" && (
                  <strong>
                    {" "}
                    · Waiting{" "}
                    {Math.max(
                      0,
                      Math.floor((queueTime - Date.parse(v.createdAt)) / 60000),
                    )}{" "}
                    min
                  </strong>
                )}
              </Text>
            )}
            {v.events?.map((event: any) => (
              <Box key={event.id}>
                {new Date(event.createdAt).toLocaleString()} · {event.kind} —{" "}
                {event.note}{" "}
                {event.studyUid && (
                  <Text>
                    Study UID {event.studyUid}{" "}
                    {viewer(event.studyUid) && (
                      <a
                        href={viewer(event.studyUid)}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Open study
                      </a>
                    )}
                  </Text>
                )}
                {Object.entries(event.observations || {})
                  .map(([k, v]) => label(k) + " " + v)
                  .join(" · ")}
                {role === "DOCTOR" &&
                  ["LAB_REVIEW", "IMAGING_REVIEW", "DISCHARGE"].includes(
                    event.kind,
                  ) &&
                  (event.report ? (
                    <details>
                      <summary>
                        Released summary · revision {event.report.revision}
                      </summary>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (
                            confirm(
                              "Replace the patient-facing text? Prior downloads cannot be recalled.",
                            )
                          )
                            save(
                              e.currentTarget,
                              "/visits/reports/" + event.report.id,
                              true,
                            );
                        }}
                      >
                        <input
                          type="hidden"
                          name="revision"
                          value={event.report.revision}
                        />
                        <textarea
                          rows={4}
                          aria-label="Corrected summary"
                          name="summary"
                          maxLength={4000}
                          required
                          defaultValue={event.report.summary}
                        />
                        <Input
                          required
                          name="reason"
                          minLength={3}
                          placeholder="Internal correction reason"
                        />
                        <Button isDisabled={busy} type="submit">
                          Publish correction
                        </Button>
                      </form>
                      {event.report.history.map((entry: any) => (
                        <Text key={entry.id}>
                          Revision {entry.revision} · {entry.previous} ·{" "}
                          {entry.reason}
                        </Text>
                      ))}
                    </details>
                  ) : (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (
                          confirm("Share this summary with the linked patient?")
                        )
                          save(
                            e.currentTarget,
                            "/visits/" + event.id + "/release",
                          );
                      }}
                    >
                      <textarea
                        rows={4}
                        style={{ width: "100%", border: "1px solid var(--wl-muted)" }}
                        required
                        name="summary"
                        placeholder={
                          event.kind === "DISCHARGE"
                            ? "Discharge instructions and follow-up for the patient"
                            : "Patient-facing summary"
                        }
                      />
                      <Button type="submit" isDisabled={busy}>
                        Release summary
                      </Button>
                    </form>
                  ))}
              </Box>
            ))}
            {role !== "RECEPTIONIST" &&
              !(
                role === "DOCTOR" &&
                [
                  "LAB_PENDING",
                  "LAB_VERIFY",
                  "IMAGING_PENDING",
                  "IMAGING_VERIFY",
                ].includes(v.status)
              ) &&
              (role !== "NURSE" ||
                ["WAITING", "INPATIENT"].includes(v.status)) &&
              v.status !== "CLOSED" && (
                <form
                  key={v.events?.at(-1)?.id}
                  onSubmit={(e) => {
                    e.preventDefault();
                    save(e.currentTarget, "/visits/" + v.id + "/event", true);
                  }}
                >
                  {v.status.endsWith("_VERIFY") && (
                    <input
                      type="hidden"
                      name="resultId"
                      value={v.events.at(-1)?.id ?? ""}
                    />
                  )}
                  {role === "RADIOLOGY" && v.status === "IMAGING_PENDING" && (
                    <Input
                      name="studyUid"
                      maxLength={64}
                      placeholder="DICOM study UID (optional)"
                    />
                  )}
                  <Select name="kind">
                    {Object.entries({
                      ADMIT: "CONSULTED",
                      WARD_ROUND: "INPATIENT",
                      TRANSFER: "INPATIENT",
                      DISCHARGE: "INPATIENT",
                      LAB_ORDER: "CONSULTED",
                      LAB_RESULT: "LAB_PENDING",
                      LAB_VERIFY: "LAB_VERIFY",
                      LAB_RETURN: "LAB_VERIFY",
                      LAB_REVIEW: "LAB_REVIEW",
                      IMAGING_ORDER: "CONSULTED",
                      IMAGING_REPORT: "IMAGING_PENDING",
                      IMAGING_VERIFY: "IMAGING_VERIFY",
                      IMAGING_RETURN: "IMAGING_VERIFY",
                      IMAGING_REVIEW: "IMAGING_REVIEW",
                      TRIAGE: "WAITING",
                      CONSULT: "TRIAGED",
                      CLOSE: "CONSULTED",
                    })
                      .filter(
                        ([kind, status]) =>
                          status === v.status &&
                          (role !== "NURSE" ||
                            ["TRIAGE", "WARD_ROUND"].includes(kind)),
                      )
                      .map(([kind]) => (
                        <option key={kind} value={kind}>
                          {kind.endsWith("_RETURN")
                            ? "Return for correction"
                            : kind}
                        </option>
                      ))}
                  </Select>
                  {["CONSULTED", "INPATIENT"].includes(v.status) && (
                    <Select
                      name="bed"
                      placeholder="Select a bed for admission or transfer"
                    >
                      {beds.map((b) => (
                        <option key={b.id} value={b.code}>
                          {b.ward} / {b.room} · {b.code}
                        </option>
                      ))}
                    </Select>
                  )}
                  {["WAITING", "INPATIENT"].includes(v.status) && (
                    <SimpleGrid minChildWidth="125px" spacing={2}>
                      {Object.entries({
                        temperatureC: "Temp (°C)",
                        pulseBpm: "Pulse (bpm)",
                        systolicMmHg: "Systolic (mmHg)",
                        diastolicMmHg: "Diastolic (mmHg)",
                        weightKg: "Weight (kg)",
                      }).map(([k, title]) => (
                        <label key={k}>
                          {title}
                          <Input type="number" step="any" name={k} />
                        </label>
                      ))}
                    </SimpleGrid>
                  )}
                  <Input required name="note" placeholder="Visit note" />
                  <Button type="submit" isDisabled={busy}>
                    Record
                  </Button>
                </form>
              )}
          </Box>
        ))}
      {admin && page === "users" && Array.isArray(data) && (
        <Box className="clinical-card" as="section" aria-label="Account filters">
          <SimpleGrid minChildWidth="180px" spacing={4} alignItems="end">
            <label>Find by name or email
              <Input type="search" value={accountQuery}
                onChange={e => setAccountQuery(e.target.value)} />
            </label>
            <label>Filter by role
              <Select value={accountRole} onChange={e => setAccountRole(e.target.value)}>
                <option value="">All roles</option>
                {Array.from(new Set<string>(records.map(r => r.role))).sort().map(role =>
                  <option key={role} value={role}>{role}</option>)}
              </Select>
            </label>
            <label>Account status
              <Select value={accountState} onChange={e => setAccountState(e.target.value)}>
                <option value="">All accounts</option>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
              </Select>
            </label>
            <Button onClick={clearAccounts}>Clear filters</Button>
          </SimpleGrid>
          <Text mt={4} role="status">Showing {rows.length} of {records.length} accounts</Text>
        </Box>
      )}
      {searchable && Array.isArray(data) && (
        <Box className="clinical-card">
          <label>Search loaded rows
            <Input type="search" value={tableSearch}
              onChange={event => setTableSearch(event.target.value)} />
          </label>
          <Text role="status" my={2}>
            Showing {tableRows.length} of {rows.length} rows
            {tableQuery && " · Filtered view. Totals and CSV exports remain unchanged."}
          </Text>
          {tableSearch && <Button onClick={() => setTableSearch("")}>Clear search</Button>}
        </Box>
      )}
      {page !== "visits" && Array.isArray(data) && (
        <TableContainer>
          <Table>
            <Thead>
              <Tr>
                {page === "patients" && role !== "DOCTOR" && <Th>Actions</Th>}
                {cols.map((k) => (
                  <Th key={k}>{label(k)}</Th>
                ))}
                {page === "medical-records" && <Th>Corrections</Th>}
                {page === "users" && <Th>Sessions</Th>}
                {page === "dashboard/portal" && <Th>Booking</Th>}
                {action && <Th>Update</Th>}
              </Tr>
            </Thead>
            <Tbody>
              {tableRows.map((r) => (
                <Tr key={r.id || r.receipt || JSON.stringify(r)}>
                  {page === "patients" && role !== "DOCTOR" && (
                    <Td>
                      <Button onClick={() => setEditing(r)}>Edit</Button>
                    </Td>
                  )}
                  {cols.map((k) => (
                    <Td key={k}>
                      {page === "billing" &&
                        k === "totalAmount" &&
                        r.items?.length > 0 && (
                          <details>
                            <summary>Line items ({r.items.length})</summary>
                            {r.items.map((item: any) => (
                              <Text key={item.id}>
                                {item.description} · {item.amount}
                              </Text>
                            ))}
                          </details>
                        )}
                      {page === "dashboard/links" && k === "account" && (
                        <Button
                          isDisabled={busy}
                          onClick={async () => {
                            if (
                              !confirm(
                                "Remove access for " +
                                  r.account.email +
                                  " to record " +
                                  r.recordNumber +
                                  " and end all account sessions?",
                              )
                            )
                              return;
                            setBusy(true);
                            try {
                              await api.post(
                                "/dashboard/links/" + r.id + "/remove",
                                { userId: r.accountId },
                              );
                              reload((n) => n + 1);
                            } catch {
                              setError("Check account and patient link.");
                            } finally {
                              setBusy(false);
                            }
                          }}
                        >
                          Remove access
                        </Button>
                      )}
                      {page === "pharmacy/batches" &&
                        k === "state" &&
                        ["Expired", "Recalled"].includes(r.state) &&
                        r.quantity > 0 && (
                          <Button
                            isDisabled={busy}
                            onClick={async () => {
                              const reason = prompt(
                                "Write-off reason or disposal record reference",
                              );
                              if (
                                !reason ||
                                !confirm(
                                  "Record removal of all " +
                                    r.quantity +
                                    " remaining units from " +
                                    r.name +
                                    "?",
                                )
                              )
                                return;
                              setBusy(true);
                              setError("");
                              try {
                                await api.patch(
                                  "/pharmacy/batches/" + r.id + "/write-off",
                                  { reason, quantity: r.quantity },
                                );
                                reload((n) => n + 1);
                              } catch {
                                setError(
                                  "Check quantity, stock balance and reason.",
                                );
                              } finally {
                                setBusy(false);
                              }
                            }}
                          >
                            Write off balance
                          </Button>
                        )}
                      {page === "pharmacy/prescriptions" &&
                        role === "DOCTOR" &&
                        k === "status" &&
                        r.status === "Open" && (
                          <Button
                            isDisabled={busy}
                            onClick={async () => {
                              const reason = prompt(
                                "Reason for stopping " + r.name,
                              );
                              if (
                                !reason ||
                                !confirm(
                                  "Block further dispensing on this order?",
                                )
                              )
                                return;
                              setBusy(true);
                              setError("");
                              try {
                                await api.patch(
                                  "/pharmacy/prescriptions/" + r.id + "/stop",
                                  { reason },
                                );
                                reload((n) => n + 1);
                              } catch {
                                setError("Review the order status and reason.");
                              } finally {
                                setBusy(false);
                              }
                            }}
                          >
                            Stop dispensing
                          </Button>
                        )}
                      {page === "operations/claims" &&
                        k === "status" &&
                        r.status === "SUBMITTED" && (
                          <Button
                            isDisabled={busy}
                            onClick={async () => {
                              if (
                                !confirm(
                                  "Check reference " +
                                    r.reference +
                                    " with the configured insurer gateway?",
                                )
                              )
                                return;
                              setBusy(true);
                              setError("");
                              try {
                                const { data } = await api.post(
                                  "/operations/claims/" + r.id + "/check",
                                );
                                alert(
                                  r.insurer +
                                    " · " +
                                    r.reference +
                                    " · " +
                                    data.status +
                                    " as of " +
                                    new Date(data.checkedAt).toLocaleString() +
                                    ". Local claim unchanged.",
                                );
                              } catch {
                                setError(
                                  "Insurer lookup unavailable. Check claim and gateway configuration.",
                                );
                              } finally {
                                setBusy(false);
                              }
                            }}
                          >
                            Check insurer
                          </Button>
                        )}
                      {page === "pharmacy/recalls" &&
                        k === "review" &&
                        !r.review && (
                          <Button
                            isDisabled={busy}
                            onClick={async () => {
                              const reason = prompt(
                                "Record the review outcome for ticket " +
                                  r.ticket +
                                  ". Omit personal identifiers.",
                              );
                              if (
                                !reason ||
                                !confirm(
                                  "Finalize review for " +
                                    r.medicine +
                                    " lot " +
                                    r.lot +
                                    "?",
                                )
                              )
                                return;
                              setBusy(true);
                              setError("");
                              try {
                                await api.patch("/pharmacy/recalls/" + r.id, {
                                  reason,
                                });
                              } catch {
                                setError("Check review status and outcome.");
                              } finally {
                                setBusy(false);
                                reload((n) => n + 1);
                              }
                            }}
                          >
                            Record review
                          </Button>
                        )}
                      {page === "pharmacy/batches" &&
                        k === "state" &&
                        r.state !== "Recalled" &&
                        !r.writtenOffAt &&
                        (admin || role === "PHARMACIST") && (
                          <Button
                            isDisabled={busy}
                            onClick={async () => {
                              const reason = prompt(
                                "Permanent recall reason for " + r.name,
                              );
                              if (
                                !reason ||
                                !confirm(
                                  "Block all future dispensing from " +
                                    r.name +
                                    "?",
                                )
                              )
                                return;
                              setBusy(true);
                              setError("");
                              try {
                                await api.patch(
                                  "/pharmacy/batches/" + r.id + "/recall",
                                  { reason },
                                );
                              } catch {
                                setError("Check reason and recall status.");
                              } finally {
                                setBusy(false);
                                reload((n) => n + 1);
                              }
                            }}
                          >
                            Recall lot
                          </Button>
                        )}
                      {page === "visits/beds" &&
                        admin &&
                        k === "status" &&
                        r.status !== "Occupied" && (
                          <Button
                            isDisabled={busy}
                            onClick={async () => {
                              const serviceable = r.status === "Maintenance";
                              if (
                                !confirm(
                                  (serviceable
                                    ? "Return to service "
                                    : "Place under maintenance ") +
                                    r.code +
                                    "?",
                                )
                              )
                                return;
                              setBusy(true);
                              setError("");
                              try {
                                await api.patch("/visits/beds/" + r.id, {
                                  serviceable,
                                });
                              } catch {
                                setError("Check bed availability and retry.");
                              } finally {
                                setBusy(false);
                                reload((n) => n + 1);
                              }
                            }}
                          >
                            {r.status === "Maintenance"
                              ? "Return to service"
                              : "Start maintenance"}
                          </Button>
                        )}
                      {page === "dashboard/previews" &&
                        k === "delivery" &&
                        r.delivery === "Ready" && (
                          <Button
                            isDisabled={busy}
                            onClick={async () => {
                              if (
                                !confirm(
                                  "Send this reminder to " +
                                    r.destination +
                                    "?",
                                )
                              )
                                return;
                              setBusy(true);
                              try {
                                await api.post(
                                  "/dashboard/previews/" + r.id + "/send",
                                  { date: r.date },
                                );
                              } catch {
                                setError(
                                  "Check reminder status and consent before proceeding.",
                                );
                              } finally {
                                setBusy(false);
                                reload((n) => n + 1);
                              }
                            }}
                          >
                            Send SMS
                          </Button>
                        )}
                      {displayCell(r, k)}
                    </Td>
                  ))}
                  {page === "dashboard/portal" && (
                    <Td>
                      {r.type === "Appointment" &&
                        r.status === "BOOKED" &&
                        Date.parse(r.date) > Date.now() && (
                          <>
                            <AppointmentDownload date={r.date} />
                            <form
                              onSubmit={async (e) => {
                                e.preventDefault();
                                const date = new Date(
                                  String(
                                    new FormData(e.currentTarget).get(
                                      "replacement",
                                    ),
                                  ),
                                );
                                if (
                                  !confirm(
                                    "Move appointment with " +
                                      r.doctor +
                                      " to " +
                                      date.toLocaleString() +
                                      "?",
                                  )
                                )
                                  return;
                                setBusy(true);
                                setError("");
                                try {
                                  await api.post(
                                    "/dashboard/portal/" + r.id + "/move",
                                    {
                                      date: date.toISOString(),
                                      previous: r.date,
                                    },
                                  );
                                  reload((n) => n + 1);
                                } catch {
                                  setError(
                                    "Move unconfirmed. Refresh to check the original time and availability.",
                                  );
                                } finally {
                                  setBusy(false);
                                }
                              }}
                            >
                              <Input
                                required
                                name="replacement"
                                type="datetime-local"
                                aria-label="New appointment time"
                              />
                              <Button type="submit" isDisabled={busy}>
                                Move appointment
                              </Button>
                            </form>
                            <Button
                              isDisabled={busy}
                              onClick={async () => {
                                if (
                                  !confirm(
                                    "Cancel appointment with " +
                                      r.doctor +
                                      " on " +
                                      new Date(r.date).toLocaleString() +
                                      "?",
                                  )
                                )
                                  return;
                                setBusy(true);
                                setError("");
                                try {
                                  await api.post(
                                    "/dashboard/portal/" + r.id + "/cancel",
                                    { date: r.date },
                                  );
                                  reload((n) => n + 1);
                                } catch {
                                  setError(
                                    "Cancellation unconfirmed. Refresh and check your bookings.",
                                  );
                                } finally {
                                  setBusy(false);
                                }
                              }}
                            >
                              Cancel appointment
                            </Button>
                          </>
                        )}
                    </Td>
                  )}
                  {page === "medical-records" && (
                    <Td>
                      <details>
                        <summary>Attachments ({r.attachments.length})</summary>
                        {r.attachments.map((file: any) => (
                          <div key={file.id}>
                            <Button
                              onClick={async () => {
                                try {
                                  const { data } = await api.get(
                                    "/medical-records/" +
                                      r.id +
                                      "/files/" +
                                      file.id,
                                    { responseType: "blob" },
                                  );
                                  const a = document.createElement("a");
                                  a.href = URL.createObjectURL(data);
                                  a.download =
                                    "record-" +
                                    file.id +
                                    (file.mimeType === "application/pdf"
                                      ? ".pdf"
                                      : file.mimeType === "image/png"
                                        ? ".png"
                                        : ".jpg");
                                  a.click();
                                  setTimeout(
                                    () => URL.revokeObjectURL(a.href),
                                    1000,
                                  );
                                } catch {
                                  setError(
                                    "Attachment unavailable or damaged.",
                                  );
                                }
                              }}
                            >
                              {file.originalName}
                            </Button>
                          </div>
                        ))}
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            const data = new FormData(e.currentTarget);
                            if (
                              !confirm(
                                "Attach this file to the selected record permanently?",
                              )
                            )
                              return;
                            setBusy(true);
                            try {
                              await api.post(
                                "/medical-records/" + r.id + "/files",
                                data,
                              );
                              reload((n) => n + 1);
                            } catch {
                              setError(
                                "Choose a PDF, JPEG or PNG up to 5 MiB.",
                              );
                            } finally {
                              setBusy(false);
                            }
                          }}
                        >
                          <input
                            name="file"
                            type="file"
                            required
                            accept="application/pdf,image/jpeg,image/png"
                          />
                          <Button type="submit" isDisabled={busy}>
                            Attach file
                          </Button>
                        </form>
                      </details>
                      <details>
                        <summary>
                          Amend or view history ({r.amendments.length})
                        </summary>
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            const body = Object.fromEntries(
                              new FormData(e.currentTarget),
                            );
                            setBusy(true);
                            try {
                              await api.put("/medical-records/" + r.id, {
                                ...body,
                                revision: r.revision,
                              });
                              reload((n) => n + 1);
                            } catch {
                              setError(
                                "Correction failed. Check the record version and reason.",
                              );
                            } finally {
                              setBusy(false);
                            }
                          }}
                        >
                          <label>
                            Diagnosis
                            <Input
                              required
                              name="diagnosis"
                              defaultValue={r.diagnosis}
                            />
                          </label>
                          <label>
                            Prescription
                            <Input
                              required
                              name="prescription"
                              defaultValue={r.prescription}
                            />
                          </label>
                          <label>
                            Reason
                            <Input required minLength={3} name="reason" />
                          </label>
                          <Button type="submit" isDisabled={busy}>
                            Save amendment
                          </Button>
                        </form>
                        {r.amendments.map((a: any) => (
                          <Box key={a.id} whiteSpace="normal">
                            <b>
                              Revision {a.revision} · {a.actor.name}
                            </b>
                            <p>
                              {new Date(a.createdAt).toLocaleString()} ·{" "}
                              {a.reason}
                            </p>
                            <p>Previous diagnosis: {a.diagnosis}</p>
                            <p>Previous prescription: {a.prescription}</p>
                          </Box>
                        ))}
                      </details>
                    </Td>
                  )}
                  {page === "users" && (
                    <Td>
                      <Button
                        onClick={async () => {
                          if (
                            !confirm(
                              "Sign out all sessions for " + r.name + "?",
                            )
                          )
                            return;
                          try {
                            await api.post("/dashboard/revoke/" + r.id);
                            window.alert("Sessions revoked");
                          } catch {
                            setError("Session revocation failed");
                          }
                        }}
                      >
                        Revoke sessions
                      </Button>
                      {r.role !== "ADMIN" && (
                        <Button
                          isDisabled={busy}
                          onClick={async () => {
                            if (
                              !confirm(
                                (r.suspended
                                  ? "Restore access for "
                                  : "Suspend and revoke sessions for ") +
                                  r.email +
                                  "?",
                              )
                            )
                              return;
                            setBusy(true);
                            setError("");
                            try {
                              await api.post("/dashboard/account/" + r.id, {
                                suspended: !r.suspended,
                              });
                              reload((n) => n + 1);
                            } catch {
                              setError(
                                "Account status changed. Refresh the list.",
                              );
                            } finally {
                              setBusy(false);
                            }
                          }}
                        >
                          {r.suspended ? "Restore access" : "Suspend access"}
                        </Button>
                      )}
                    </Td>
                  )}
                  {(action === "payment" && r.status !== "PENDING") ||
                  (action === "reverse" &&
                    (Number(r.amount) <= 0 ||
                      rows.some((other) => other.reversesId === r.id))) ||
                  (action === "status" && !next[r.status]) ? (
                    <Td>Final</Td>
                  ) : (
                    action && (
                      <Td>
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            save(
                              e.currentTarget,
                              "/" +
                                page +
                                "/" +
                                r.id +
                                "/" +
                                (page === "operations/purchases" &&
                                r.status === "ORDERED"
                                  ? "receive"
                                  : action),
                              true,
                            );
                          }}
                        >
                          {action === "payment" && (
                            <>
                              <Select name="method">
                                {[
                                  "CASH",
                                  "CARD",
                                  "BANK",
                                  "MTN",
                                  "AIRTEL",
                                  "INSURANCE",
                                ].map((m) => (
                                  <option key={m}>{m}</option>
                                ))}
                              </Select>
                              <Input
                                name="reference"
                                placeholder="External transaction ID"
                              />
                            </>
                          )}
                          {action === "stock" && (
                            <>
                              <input
                                type="hidden"
                                name="before"
                                value={r.stock}
                              />
                              <Input
                                required
                                name="reason"
                                minLength={3}
                                placeholder="Adjustment reason"
                              />
                            </>
                          )}
                          {action === "reverse" ? (
                            <Input
                              name="reason"
                              minLength={3}
                              required
                              placeholder="Reason for reversal"
                            />
                          ) : page === "operations/purchases" &&
                            r.status === "ORDERED" ? (
                            <>
                              <Input
                                name="lot"
                                required
                                placeholder="Full order lot"
                                maxLength={80}
                              />
                              <Input
                                name="expiry"
                                type="date"
                                required
                                aria-label="Lot expiry"
                              />
                            </>
                          ) : action === "status" ? (
                            <Select
                              key={r.status}
                              name="status"
                              required
                              defaultValue=""
                              aria-label="Next status"
                              placeholder="Choose action"
                            >
                              {(next[r.status] || []).map((s) => (
                                <option key={s}>{s}</option>
                              ))}
                            </Select>
                          ) : (
                            <Input
                              required
                              type="number"
                              step={action === "payment" ? ".01" : "1"}
                              placeholder={
                                action === "payment"
                                  ? "Payment"
                                  : "Stock change"
                              }
                              name={
                                action === "payment" ? "amount" : "quantity"
                              }
                            />
                          )}
                          <Button type="submit" isDisabled={busy}>
                            {page === "operations/purchases" &&
                            r.status === "ORDERED"
                              ? "Receive into stock"
                              : action === "reverse"
                                ? "Reverse payment"
                                : "Save"}
                          </Button>
                        </form>
                      </Td>
                    )
                  )}
                </Tr>
              ))}
            </Tbody>
          </Table>
          {rows.length > 0 && !tableRows.length && "No matching rows. Clear search to see all loaded rows."}
          {!rows.length && (page === "users" && records.length ? "No matching accounts. Clear filters to see all accounts." : "No entries")}
        </TableContainer>
      )}
      {page === "patients" && (
        <Stack direction="row">
          <Button isDisabled={!offset} onClick={() => setOffset(offset - 25)}>
            Previous
          </Button>
          <Button
            isDisabled={rows.length < 25}
            onClick={() => setOffset(offset + 25)}
          >
            Next
          </Button>
        </Stack>
      )}
    </Stack>
  );
}

function viewer(uid: string) {
  try {
    const url = new URL(import.meta.env.VITE_IMAGING_VIEWER_URL);
    if (url.protocol !== "https:" || url.username || url.password) return;
    url.searchParams.set("StudyInstanceUIDs", uid);
    return url.href;
  } catch {
    return;
  }
}

function BranchActivity() {
  const [month, choose] = useState(new Date().toISOString().slice(0, 7));
  const [message, show] = useState("");
  return (
    <Box borderWidth="1px" className="clinical-card" p={4}>
      <Heading size="sm">Monthly branch activity (UTC)</Heading>
      <label>
        Report month
        <Input
          type="month"
          value={month}
          onChange={(e) => {
            choose(e.target.value);
            show("");
          }}
        />
      </label>
      <Button
        isDisabled={!month}
        onClick={async () => {
          try {
            const { data } = await api.get("/dashboard/activity/" + month);
            const a = document.createElement("a");
            a.download = data.branch + "-" + month + ".json";
            a.href = URL.createObjectURL(
              new Blob([JSON.stringify(data)], { type: "application/json" }),
            );
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 1000);
          } catch {
            show("Branch export failed");
          }
        }}
      >
        Download branch counts
      </Button>
      <Text>
        Combine trusted files from distinct branches for the selected month.
        Files stay in this browser.
      </Text>
      <label>
        Combine branch reports
        <Input
          key={month}
          type="file"
          accept=".json"
          multiple
          onChange={async (e) => {
            const input = e.currentTarget,
              files = Array.from(input.files || []);
            input.value = "";
            show("");
            try {
              const seen = new Set<string>(),
                totals = [0, 0, 0];
              if (!files.length || files.length > 100) throw Error();
              for (const file of files) {
                if (file.size > 2048) throw Error();
                const row = JSON.parse(await file.text());
                if (
                  Object.keys(row).sort().join() !==
                    "admissions,branch,discharges,month,visits" ||
                  typeof row.branch !== "string" ||
                  !/^[a-z][a-z0-9-]{0,47}$/.test(row.branch) ||
                  seen.has(row.branch) ||
                  row.month !== month
                )
                  throw Error();
                seen.add(row.branch);
                [row.visits, row.admissions, row.discharges].forEach((n, i) => {
                  if (
                    !Number.isSafeInteger(n) ||
                    n < 0 ||
                    !Number.isSafeInteger(totals[i] + n)
                  )
                    throw Error();
                  totals[i] += n;
                });
              }
              if (input.isConnected)
                show(
                  Array.from(seen).sort().join(", ") +
                    " · Visits " +
                    totals[0] +
                    " · Admissions " +
                    totals[1] +
                    " · Discharges " +
                    totals[2],
                );
            } catch {
              if (input.isConnected)
                show(
                  "Check month, duplicate branches and report format. Select up to 100 files.",
                );
            }
          }}
        />
      </label>
      <Text role="status">{message}</Text>
    </Box>
  );
}

function Reconciliation({
  rows,
}: {
  rows: {
    id: string;
    reference: string | null;
    method: string;
    amount: string;
    reversesId: string | null;
  }[];
}) {
  const [input, setInput] = useState("");
  const [outcome, setOutcome] = useState<string[][]>([]);
  const [invalid, setInvalid] = useState(false);
  const [onlyIssues, setOnlyIssues] = useState(false);
  const issues = outcome.filter(row => row[3] !== "Matched");
  function resetComparison() {
    setOutcome([]);
    setInvalid(false);
    setOnlyIssues(false);
  }
  function compare() {
    const receipts = new Map(
      rows.filter((r) => r.reference).map((r) => [r.reference, r]),
    );
    const reversed = new Set(rows.map((r) => r.reversesId));
    const seen = new Set<string>();
    function cents(amount: string) {
      if (!/^[0-9]{1,14}(?:[.][0-9]{1,2})?$/.test(amount)) throw Error();
      const [whole, part = ""] = amount.split(".");
      return whole.replace(/^0+(?=[0-9])/, "") + part.padEnd(2, "0");
    }
    try {
      const lines = input.trim().split(/\r?\n/);
      if (lines.length > 500) throw Error();
      const results = lines.map((line) => {
        const fields = line.split(",").map((v) => v.trim());
        const [method, ref, value] = fields;
        if (
          fields.length !== 3 ||
          !["MTN", "AIRTEL"].includes(method) ||
          !ref ||
          seen.has(ref) ||
          cents(value) === "000"
        )
          throw Error();
        seen.add(ref);
        const receipt = receipts.get(ref);
        const result = !receipt
          ? "Missing receipt"
          : receipt.method !== method
            ? "Method mismatch"
            : reversed.has(receipt.id)
              ? "Reversed"
              : cents(String(receipt.amount)) !== cents(value)
                ? "Amount mismatch"
                : "Matched";
        return [method, ref, value, result];
      });
      setOutcome(results);
      setInvalid(false);
    } catch {
      resetComparison();
      setInvalid(true);
    }
  }
  return (
    <Box p={3} borderWidth="1px" className="clinical-card">
      <Heading size="sm">Mobile money comparison</Heading>
      <Text>
        Paste one payment per line in ledger currency, for example
        MTN,TX123,2500.00 or AIRTEL,TX124,500. Compares supplied entries against
        loaded receipts only. No payments are posted.
      </Text>
      <textarea
        aria-label="Statement entries"
        style={{ width: "100%", border: "1px solid var(--wl-muted)" }}
        rows={4}
        value={input}
        maxLength={65000}
        onChange={(e) => {
          setInput(e.target.value);
          resetComparison();
        }}
      />
      <Button onClick={compare}>Compare receipts</Button>
      <Button
        onClick={() => {
          setInput("");
          resetComparison();
        }}
      >
        Clear entries
      </Button>
      {invalid && <Text role="alert">
        Check the format, positive amounts and duplicate references. Maximum 500 lines.
      </Text>}
      {outcome.length > 0 && (
        <Stack spacing={3} mt={4}>
          <Text role="status">
            {outcome.length - issues.length} matched · {issues.length} exceptions · {outcome.length} total
          </Text>
          {issues.length > 0 && (
            <>
              <Button aria-pressed={onlyIssues} onClick={() => setOnlyIssues(!onlyIssues)}>
                {onlyIssues ? "Show all entries" : "Show exceptions only"}
              </Button>
              <Text>Exception files contain payment references. Store them securely.</Text>
              <Button onClick={() => downloadCsv("statement-exceptions.csv", [
                ["Method", "Reference", "Statement amount", "Result"], ...issues,
              ])}>Download exceptions CSV</Button>
            </>
          )}
          {(onlyIssues ? issues : outcome).map(([method, ref, amount, result]) => (
            <Text key={ref} overflowWrap="anywhere">{method} {ref} · {result} · {amount}</Text>
          ))}
        </Stack>
      )}
    </Box>
  );
}
