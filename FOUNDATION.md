# HMS development branch

Use synthetic data only. The checkpoints implement portions of each roadmap phase. They have not been accepted for clinical deployment.

## Fresh test installation

Run npm ci at the root. In backend, export DATABASE_URL for a disposable PostgreSQL database and a random JWT_SECRET in the process environment. Set FRONTEND_URL if the web origin differs from http://localhost:5173. Run these commands in backend.

    npx prisma generate
    npx prisma migrate deploy
    npx tsc
    node --test access.test.cjs validation.test.cjs visits.test.cjs billing.test.cjs

The separate integration.test.cjs suite requires a database named hms_test on 127.0.0.1. It creates synthetic records and leaves them in the database. Run with node --test integration.test.cjs only on an isolated test installation.

For a new installation supply ADMIN_EMAIL and ADMIN_PASSWORD to node bootstrap-admin.cjs through the environment. Remove both variables afterwards. Start both dev servers using the root README commands.

## Authenticator enrollment

Before setting NODE_ENV to production, provision an independent random Base32 TOTP key for each administrator through a secure enrollment channel. Configure the authenticator for six digits, SHA-1 and a 30 second period. Set HMS_TOTP_KEYS in the server secret store to a JSON object mapping user UUIDs to these Base32 strings. Never commit keys. Configured accounts require a code in all environments. Production administrators without a key cannot log in. Enrollment and recovery are manual. Rotate compromised keys and revoke existing sessions. Change password requires the current password and a fresh code for enrolled accounts. Successful changes revoke all existing sessions. Administrators can suspend non-admin sign-in and restore access on Users. Each action invalidates existing sessions. Review shifts, appointments and patient links separately. The browser clears the current view on token expiry and reacts to sign-out in another tab. Keep workstation clocks synchronized. Logout invalidates all sessions on the account when the server receives it.

## Upgrade rehearsal

Back up and restore to staging first. Check duplicate BOOKED rows for each doctor and timestamp. Reconcile decimal rounding and historical paid balances separately. Old balances do not create payment rows. Review account roles and rotate JWT_SECRET. Account linking requires staff to verify patient identity before confirming. Review linked accounts before enabling patient access. Adding and removing a link revoke existing sessions for that account and reset SMS consent. Removing access retains the underlying patient record and cannot recall previous downloads.

## Browser and database checks

Use a disposable database. From the backend directory run npm run test:foundation and npm run test:postgres. The latter requires the isolated hms_test database. Test users, visits, and transactions are retained in the test database.

In frontend run npx playwright test. The HMS verification workflow runs against a fresh PostgreSQL 16 database and bundled Chromium on GitHub Actions. Use HMS_BROWSER=chromium to select that browser locally after installing Playwright Chromium. The default configuration uses Microsoft Edge with Kampala time. The calendar tests use simulated API responses at 390 and 1366 pixels. Set HMS_E2E=1 and supply DATABASE_URL pointing to hms_test on 127.0.0.1 to include the live portal test. Compile the backend first. The browser test starts NestJS on an ephemeral loopback port and redirects API calls to it. It uses generated credentials.

## Operational scope

- Calendar entries default to 30 minutes, including migrated bookings. Scheduling checks both patient and doctor overlap. When a doctor has future shifts, bookings must fit one of them. Check old bookings and shift coverage before scheduling.
- Patient numbers are generated locally. Age is derived from the birth date in patient lists, with recorded age retained for unknown birth dates. Registration checks matching name, birth date and contact where available. It does not merge records.
- Create ward, room and bed codes before admission. Triage and ward rounds accept structured observations. Diagnostic result entry requires another operator for verification. The reviewer can return a result with a reason. Original results remain on the timeline. Replacement results require fresh independent verification. The assigned doctor releases a separate patient-facing summary after review. A visit supports one active diagnostic request at a time.
- Stock batch receipts increment total inventory. Receive an ordered purchase into stock with its lot and expiry in Purchases. This records the full quantity as one batch. Do not re-enter the lot in Stock batches. The legacy API status transition alone does not change stock. Dispensing decrements a valid matching batch, inventory, and the open prescription quantity in one transaction. An authoring doctor may stop future dispensing on an open prescription with a reason. Earlier fills remain recorded and the patient sees the stopped status. Pharmacists and administrators can permanently recall a lot. This excludes it from dispensing and the stock outlook while retaining physical stock and prior fill counts. Recall follow-up lists prior fills by ticket for pharmacy review. The final review outcome is recorded once per fill. Contact and physical disposal remain manual. After removal, record the full balance of an expired or recalled lot as a write-off. The ledger keeps the reason, actor, timestamp and unit count. Manual inventory changes require the displayed stock count and an adjustment reason. They cannot reduce inventory below recorded lot balances. Legacy manual inventory quantities are not automatically assigned to lots.
- Payment references are manually recorded. Reversals post negative entries. Claim status changes have no payment side effects. The claims CSV includes net insurance payments and invoice balances for all payers. Admins can compare up to 500 mobile money statement lines on Receipts. Paste method, reference and positive amount in the ledger currency without a header. Comparison is local and checks only supplied lines against the loaded ledger. It does not verify provider settlement. Cashbook totals use UTC. Exported CSV and printed data require local protection.
- The portal shows appointments, reminders, payments, released summaries and prescriptions. FHIR R4 downloads offer demographics alone or a collection containing the patient and released laboratory, imaging and discharge summaries as DocumentReference resources. Attachments contain base64-encoded plain text. Protect these unencrypted files. It has not been certified against a hospital profile.
- Request and outcome audit events are separate. Outcome logging is best effort. Access rules and retention policy require local review.

## Branch deployments

Use a separate database, database login, JWT_SECRET, origin and application deployment for each branch. Set HMS_BRANCH before the first startup, including upgrades. Use 1 to 48 lowercase letters, digits or hyphens starting with a letter. Production requires this setting. Development defaults to local. The first startup records the code in the database. A different code will prevent startup, including after restoring an archive. Existing users must sign in again because tokens now require a branch issuer. Administrators can download monthly aggregate counts under Reports and combine up to 100 trusted files locally. Each file must represent one distinct branch and the same UTC month. Counts reflect visits created, admissions and discharges during the period, not unique patients. Imports are unsigned. Verify provenance separately. There is no live connection between branch databases.

## Medical record files

Administrators and the record's doctor may attach trusted PDF, JPEG and PNG files up to 5 MiB. New files are in PostgreSQL and included in database backups. The server checks signature bytes and verifies SHA-256 before download. This does not scan for malware or validate medical content. Use synthetic trusted files until scanning and retention controls are in place. Existing external attachments require separate migration.

## Imaging and discharge

Radiology staff may record the numeric Study Instance UID with the report. Set VITE_IMAGING_VIEWER_URL at frontend build time to a trusted HTTPS viewer that accepts StudyInstanceUIDs as a query parameter. Omit it to disable links. Opening the link shares the UID with that viewer. Configure authentication separately and never embed credentials. There is no image upload, archive lookup or verification of study ownership.

The assigned doctor can release separate discharge instructions to the linked patient from a discharge event. Internal notes are excluded. The assigned doctor can correct a released summary with a reason. Prior text and reasons remain internal. The portal and new exports show the latest version. Previous downloads cannot be recalled. Contact patients separately about material changes.

## Optional mobile money verification

By default staff record references manually. To require a read-only settlement lookup for MTN and Airtel, configure all four backend variables HMS_PAYMENT_LOOKUP_URL, HMS_PAYMENT_TOKEN, HMS_PAYMENT_MERCHANT and HMS_PAYMENT_CURRENCY. Partial configuration blocks these entries. Use a trusted HTTPS adapter with a dedicated read-only token. The server posts method and reference as JSON with bearer authentication. A successful JSON response must match method, reference, merchant, currency, billId and amount as a decimal string, with status SETTLED. The bill UUID must already be associated with the provider transaction. Receipts show the verification timestamp. No collections or refunds are initiated. Validate the adapter in a sandbox before deployment.

## Insurer status checks

For a trusted read-only claims adapter set HMS_CLAIMS_LOOKUP_URL and HMS_CLAIMS_TOKEN on the backend. An administrator can explicitly check submitted claims. The HTTPS endpoint receives a bearer-authenticated JSON POST containing insurer and reference. Return both values unchanged and a status of PENDING, APPROVED or REJECTED. Check results are advisory. The lookup does not change claims, submit invoices or post payments. Test each provider adapter separately before enabling it.

## Workflow limits

- Patient booking suggestions show up to 24 open half-hour times within published shifts in the next 14 days. The server rechecks availability at booking. Patients can move or cancel their own future bookings after confirmation. A change of appointment time invalidates a pending cancellation.

- Staff can explicitly save one encrypted new booking per account and branch on a trusted browser using HTTPS or localhost. Use a separate strong passphrase. Losing it makes the draft unrecoverable. Data remains after logout until deleted or successfully submitted from the restored form. Reconnect and reload the calendar before restoring. Review the schedule and patient before saving. For a new booking during a connection loss, Submit on reconnect explicitly queues one automatic attempt in the open tab after schedule refresh. Cancel before reconnecting to prevent it. Closing the page loses this queue. Encrypted drafts remain separate and require manual restoration. Retry protection uses the same request UUID for unchanged submissions in the open form. Use HTTPS or localhost.
- Clinical corrections preserve previous versions, reasons and editors. Cash closeouts track expected and counted funds by cashier.
- Staff can view their upcoming shifts, submit leave requests and see their own approved pay statements in My work. Admins can record leave, monthly payroll and supplier invoices with partial settlements. Payroll uses entered allowances and deductions. Tax calculation, transfers and automated reconciliation remain outside this workflow.
- SMS consent can be withdrawn and resets after contact or ownership changes. SMS defaults to preview only. To permit explicit admin dispatch, configure HMS_SMS_ENABLED=true, HMS_SMS_URL for a trusted HTTPS JSON gateway without query parameters and HMS_SMS_TOKEN in the server secret store. The gateway must accept bearer authorization, an Idempotency-Key header and JSON fields to and message. Numbers require international + format. A 2xx response records gateway acceptance only. Each booking allows one attempt, including after a schedule change. Review interrupted or uncertain attempts with the provider. Never enable live delivery in tests.
- Live payment, insurer, SMS provider validation and imaging archive integrations, clinical AI and production recovery validation remain outstanding. Use synthetic data only. Demand estimates use historical averages.

## PostgreSQL archive utility

Run from the repository root. Use PostgreSQL client utilities matching your server. Supply PGHOST, PGPORT, PGUSER, PGDATABASE and a protected password file. Set PG_BIN if the tools are outside PATH. Inject HMS_BACKUP_KEY as a random 32-byte key encoded in hexadecimal from a secret store. Keep a separate recoverable copy of the key. Never commit it.

    node backend/archive.cjs backup /protected/unique-name.hmsbackup
    node backend/archive.cjs verify /protected/unique-name.hmsbackup
    node backend/archive.cjs restore /protected/unique-name.hmsbackup hms_restore_rehearsal

Use fresh file and database names. Verification authenticates the encrypted bytes. Restore verifies first and then uses a new database and a single transaction. A failed restore can leave an empty database. Only restore archives from trusted sources. This covers the database, excluding ownership, grants and external attachment files. Restore to a separate test environment and check permissions and application data before considering a cutover. Scheduling, off-site storage, retention and key rotation remain operator responsibilities.

## Wardline tools that work without a provider

- In Audit log, use From date and Through date for inclusive UTC calendar days. Filters apply to subsequent pages. Clear audit filters returns to the newest entries.
- In My care, download one future booked appointment as an iCalendar file. In My shifts, download the current and upcoming shift times. These files are unencrypted and omit personal names, departments and clinical notes. Imports are snapshots. Remove an old copy before importing a changed schedule to avoid duplicates.
- The lab and imaging worklists show elapsed time from the latest matching order when that event is visible. Returning a result for correction does not restart the timer. The browser clock drives the elapsed time. Refresh the queue to fetch changes. This indicator does not set clinical priority.
- On Receipts, administrators can narrow a local statement comparison to exceptions and download them as CSV. The file contains references and statement amounts. Protect it like the original statement. An exception reflects the loaded ledger and does not confirm provider status.
- Ward occupancy lists available room and bed codes at the time of refresh. An entry does not reserve the bed. Admission and transfer still check availability.
- The seven-day forecast lists visits one to four weeks before each forecast date, relative to UTC midnight. Days with visits counts nonzero observations. A zero can indicate either no activity or missing records.
