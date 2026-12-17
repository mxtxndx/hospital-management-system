import { ReactNode, useState, useEffect } from "react";
import { NavLink, Navigate, useLocation } from "react-router-dom";
import { WardlineLogo, ThemeToggle } from "./Brand";
import {
  FiGrid,
  FiUsers,
  FiCalendar,
  FiClipboard,
  FiPackage,
  FiFileText,
  FiTrendingUp,
  FiSettings,
  FiMenu,
  FiLogOut,
  FiX,
  FiActivity,
  FiHome,
  FiClock,
  FiDollarSign,
  FiArchive,
  FiCreditCard,
  FiTruck,
  FiMessageSquare,
  FiBarChart2,
  FiUserCheck,
  FiShield,
  FiHeart,
  FiBell,
  FiPhone,
  FiAlertTriangle,
  FiShoppingCart,
  FiBriefcase,
  FiList,
  FiLayers,
  FiUser,
  FiKey,
} from "react-icons/fi";
import api from "../services/api";
import Calendar from "../pages/Calendar";
const sections = [
  [
    "Workspace",
    [
      "",
      "appointments",
      "visits",
      "visits/beds",
      "patients",
      "doctors",
      "medical-records",
      "dashboard/portal",
      "dashboard/contact",
      "dashboard/medicines",
      "dashboard/reports",
      "dashboard/reminders",
      "dashboard/receipts",
    ],
  ],
  [
    "Operations",
    [
      "inventory",
      "inventory/adjustments",
      "pharmacy/batches",
      "pharmacy/prescriptions",
      "pharmacy/dispensing",
      "pharmacy/recalls",
      "operations/claims",
      "operations/leave",
      "operations/payroll",
      "operations/payables",
      "operations/settlements",
      "operations/closeouts",
      "operations/shifts",
      "operations/purchases",
      "billing",
      "billing/receipts",
      "dashboard/operations",
      "dashboard/previews",
      "dashboard/cashbook",
      "dashboard/occupancy",
      "dashboard/stock-outlook",
      "dashboard/forecast",
    ],
  ],
  [
    "My work",
    ["operations/my-shifts", "operations/my-leave", "operations/my-pay"],
  ],
  ["Administration", ["users", "dashboard/links", "dashboard/audit"]],
] as const;
const titles: Record<string, string> = {
  "operations/my-shifts": "My shifts",
  "operations/my-leave": "My leave",
  "operations/my-pay": "My pay",
  "": "Overview",
  appointments: "Appointments",
  visits: "Visit queue",
  "visits/beds": "Wards and beds",
  patients: "Patients",
  doctors: "Doctors",
  "medical-records": "Clinical records",
  "inventory/adjustments": "Stock adjustments",
  inventory: "Inventory",
  "pharmacy/batches": "Stock batches",
  "pharmacy/prescriptions": "Prescriptions",
  "pharmacy/dispensing": "Dispensing",
  "pharmacy/recalls": "Recall follow-up",
  "operations/claims": "Insurance claims",
  "operations/leave": "Staff leave",
  "operations/payroll": "Payroll",
  "operations/payables": "Supplier invoices",
  "operations/settlements": "Supplier payments",
  "operations/closeouts": "Cash drawer",
  "operations/shifts": "Staff shifts",
  "operations/purchases": "Purchase orders",
  billing: "Invoices",
  "billing/receipts": "Receipts",
  "dashboard/operations": "Reports",
  "dashboard/previews": "SMS previews",
  "dashboard/cashbook": "Cashbook",
  "dashboard/occupancy": "Ward occupancy",
  "dashboard/stock-outlook": "Stock outlook",
  "dashboard/forecast": "Forecast",
  users: "Staff accounts",
  "dashboard/links": "Patient accounts",
  "dashboard/audit": "Audit log",
  "dashboard/portal": "My care",
  "dashboard/contact": "My contact",
  "dashboard/medicines": "My prescriptions",
  "dashboard/reports": "My results",
  "dashboard/reminders": "Next seven days",
  "dashboard/receipts": "My payments",
};
const roles: Record<string, string[]> = {
  DOCTOR: [
    "visits/beds",
    "pharmacy/prescriptions",
    "appointments",
    "visits",
    "patients",
    "doctors",
    "medical-records",
  ],
  RECEPTIONIST: ["patients", "doctors", "visits", "appointments"],
  CASHIER: ["operations/closeouts", "billing", "billing/receipts"],
  LAB: ["visits"],
  RADIOLOGY: ["visits"],
  NURSE: ["visits", "visits/beds"],
  PHARMACIST: [
    "inventory",
    "inventory/adjustments",
    "pharmacy/batches",
    "pharmacy/prescriptions",
    "pharmacy/dispensing",
    "pharmacy/recalls",
  ],
  PATIENT: [
    "dashboard/portal",
    "dashboard/contact",
    "dashboard/medicines",
    "dashboard/reports",
    "dashboard/reminders",
    "dashboard/receipts",
  ],
};
const icons: Record<string, typeof FiGrid> = {
  "": FiGrid,
  appointments: FiCalendar,
  patients: FiUsers,
  visits: FiClipboard,
  doctors: FiActivity,
  inventory: FiPackage,
  billing: FiFileText,
  "visits/beds": FiHome,
  "inventory/adjustments": FiList,
  "pharmacy/batches": FiLayers,
  "pharmacy/prescriptions": FiClipboard,
  "pharmacy/dispensing": FiPackage,
  "pharmacy/recalls": FiAlertTriangle,
  "operations/claims": FiShield,
  "operations/leave": FiClock,
  "operations/payroll": FiDollarSign,
  "operations/payables": FiArchive,
  "operations/settlements": FiCreditCard,
  "operations/closeouts": FiBriefcase,
  "operations/purchases": FiShoppingCart,
  "operations/suppliers": FiTruck,
  "operations/shifts": FiCalendar,
  "operations/my-shifts": FiClock,
  "operations/my-leave": FiCalendar,
  "operations/my-pay": FiDollarSign,
  "billing/receipts": FiCreditCard,
  "dashboard/stock-outlook": FiTrendingUp,
  "dashboard/forecast": FiTrendingUp,
  "dashboard/operations": FiBarChart2,
  "dashboard/occupancy": FiHome,
  "dashboard/cashbook": FiDollarSign,
  "dashboard/previews": FiMessageSquare,
  "medical-records": FiFileText,
  users: FiUserCheck,
  "dashboard/links": FiUser,
  "dashboard/audit": FiShield,
  "dashboard/portal": FiHeart,
  "dashboard/contact": FiPhone,
  "dashboard/medicines": FiPackage,
  "dashboard/reports": FiFileText,
  "dashboard/reminders": FiBell,
  "dashboard/receipts": FiCreditCard,
};
export default function Layout({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const token = localStorage.getItem("access_token");
    let expires = Infinity;
    try {
      const payload = JSON.parse(
        atob((token || "").split(".")[1].replace(/-/g, "+").replace(/_/g, "/")),
      );
      if (Number.isFinite(payload.exp)) expires = payload.exp * 1000;
    } catch {
      /* opaque test tokens still require server authentication */
    }
    function check() {
      if (localStorage.getItem("access_token") !== token) {
        window.location.replace("/login");
        return;
      }
      if (Date.now() >= expires) {
        localStorage.removeItem("access_token");
        localStorage.removeItem("user");
        window.location.replace("/login");
      }
    }
    const timer = Number.isFinite(expires)
      ? window.setTimeout(check, Math.max(0, expires - Date.now() + 50))
      : undefined;
    window.addEventListener("storage", check);
    window.addEventListener("pageshow", check);
    document.addEventListener("visibilitychange", check);
    check();
    return () => {
      clearTimeout(timer);
      window.removeEventListener("storage", check);
      window.removeEventListener("pageshow", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  const path = useLocation().pathname.slice(1);
  const user = JSON.parse(localStorage.getItem("user") || "{}");
  const display: Record<string, string> = {
    ...titles,
    visits:
      user.role === "LAB"
        ? "Lab worklist"
        : user.role === "RADIOLOGY"
          ? "Imaging worklist"
          : titles.visits,
  };
  const allowed = (p: string) =>
    p === "" ||
    (user.role !== "PATIENT" && p.startsWith("operations/my-")) ||
    (user.role === "ADMIN" &&
      ![
        "dashboard/portal",
        "dashboard/contact",
        "dashboard/medicines",
        "dashboard/reports",
        "dashboard/reminders",
        "dashboard/receipts",
      ].includes(p)) ||
    roles[user.role]?.includes(p);
  if (!Object.hasOwnProperty.call(titles, path) || !allowed(path))
    return <Navigate to="/" replace />;
  if (!path && user.role === "CASHIER")
    return <Navigate to="/billing" replace />;
  if (!path && ["LAB", "RADIOLOGY", "NURSE"].includes(user.role))
    return <Navigate to="/visits" replace />;
  if (!path && user.role === "PATIENT")
    return <Navigate to="/dashboard/portal" replace />;
  async function logout() {
    try {
      await api.post("/dashboard/logout", {}, { timeout: 4000 });
    } catch {
      window.alert(
        "Server logout unavailable. This browser will sign out locally.",
      );
    }
    localStorage.removeItem("user");
    localStorage.removeItem("access_token");
    window.location.replace("/login");
  }
  return (
    <div className="shell">
      {open && (
        <button
          aria-label="Close navigation"
          className="veil"
          onClick={() => setOpen(false)}
        />
      )}
      <aside className={open ? "wl-glass expanded" : "wl-glass"}>
        <WardlineLogo />
        {sections.map(
          ([section, links]) =>
            links.some(allowed) && (
              <section key={section}>
                <small>{section}</small>
                {links.filter(allowed).map((p) => {
                  const Icon = icons[p] || FiSettings;
                  return (
                    <NavLink
                      end
                      onClick={() => setOpen(false)}
                      key={p}
                      to={"/" + p}
                    >
                      <Icon />
                      {display[p]}
                    </NavLink>
                  );
                })}
              </section>
            ),
        )}
        <PasswordChange />
        <button onClick={logout}>
          <FiLogOut />
          Sign out
        </button>
      </aside>
      <main>
        <header className="wl-glass">
          <button
            className="menu"
            aria-label="Navigation"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? <FiX /> : <FiMenu />}
          </button>
          <b>{display[path]}</b>
          <span>
            {user.branch && <b>{user.branch} · </b>}
            {user.name} · {user.role}
          </span>
          <ThemeToggle />
        </header>
        <article>
          {path === "appointments" ? (
            <Calendar canBook={user.role !== "DOCTOR"} />
          ) : (
            <>
              {children}
              {!path && allowed("appointments") && (
                <Calendar compact canBook={user.role !== "DOCTOR"} />
              )}
            </>
          )}
        </article>
      </main>
    </div>
  );
}

function PasswordChange() {
  const [error, fail] = useState("");
  const [busy, lock] = useState(false);
  return (
    <>
      <button
        onClick={() => {
          fail("");
          (
            document.getElementById("password-change") as HTMLDialogElement
          ).showModal();
        }}
      >
        <FiKey />
        Change password
      </button>
      <dialog
        id="password-change"

        onClose={(e) => e.currentTarget.querySelector("form")?.reset()}
      >
        <form
          style={{ display: "grid", gap: 12 }}
          onSubmit={async (e) => {
            e.preventDefault();
            const { current, next, repeat, otp } = Object.fromEntries(
              new FormData(e.currentTarget),
            );
            if (next !== repeat) return fail("Passwords do not match.");
            if (
              next === current ||
              new TextEncoder().encode(String(next)).length > 72
            )
              return fail("Use a different password up to 72 bytes.");
            lock(true);
            fail("");
            try {
              await api.post("/auth/password", {
                current,
                next,
                ...(otp ? { otp } : {}),
              });
              localStorage.removeItem("access_token");
              localStorage.removeItem("user");
              window.location.replace("/login");
            } catch {
              fail("Check your current password and authenticator code.");
            } finally {
              lock(false);
            }
          }}
        >
          <b>Change password and sign out everywhere</b>
          {["current", "next", "repeat", "otp"].map((name, i) => (
            <label key={name} style={{ display: "grid" }}>
              {
                [
                  "Current password",
                  "New password (12+ characters)",
                  "Repeat new password",
                  "Authenticator code if enabled",
                ][i]
              }
              <input
                name={name}
                type="password"
                autoComplete={
                  [
                    "current-password",
                    "new-password",
                    "new-password",
                    "one-time-code",
                  ][i]
                }
                required={i !== 3}
                maxLength={i === 3 ? 6 : 72}
                minLength={i === 1 ? 12 : 1}
              />
            </label>
          ))}
          {error && <p role="alert">{error}</p>}
          <button disabled={busy}>Update password</button>
          <button
            type="button"
            disabled={busy}
            onClick={(e) => e.currentTarget.closest("dialog")?.close()}
          >
            Cancel
          </button>
        </form>
      </dialog>
    </>
  );
}
