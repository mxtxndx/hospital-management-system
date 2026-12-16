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

Before setting NODE_ENV to production, provision an independent random Base32 TOTP key for each administrator through a secure enrollment channel. Configure the authenticator for six digits, SHA-1 and a 30 second period. Set HMS_TOTP_KEYS in the server secret store to a JSON object mapping user UUIDs to these Base32 strings. Never commit keys. Configured accounts require a code in all environments. Production administrators without a key cannot log in. Enrollment and recovery are manual. Rotate compromised keys and revoke existing sessions. Logout invalidates all sessions on the account when the server receives it.

## Upgrade rehearsal

Back up and restore to staging first. Check duplicate BOOKED rows for each doctor and timestamp. Reconcile decimal rounding and historical paid balances separately. Old balances do not create payment rows. Review account roles and rotate JWT_SECRET. Account linking requires staff to verify patient identity before confirming. Review linked accounts before enabling patient access.

## Browser and database checks

Use a disposable database. From the backend directory run npm run test:foundation and npm run test:postgres. The latter requires the isolated hms_test database. Test users, visits, and transactions are retained in the test database.

In frontend run npx playwright test. The default configuration uses Microsoft Edge with Kampala time. The calendar tests use simulated API responses at 390 and 1366 pixels. Set HMS_E2E=1 and supply DATABASE_URL pointing to hms_test on 127.0.0.1 to include the live portal test. Compile the backend first. The browser test starts NestJS on an ephemeral loopback port and redirects API calls to it. It uses generated credentials.

## Operational scope

- Calendar entries default to 30 minutes, including migrated bookings. Scheduling checks both patient and doctor overlap. When a doctor has future shifts, bookings must fit one of them. Check old bookings and shift coverage before scheduling.
- Patient numbers are generated locally. Age is derived from the birth date in patient lists, with recorded age retained for unknown birth dates. Registration checks matching name, birth date and contact where available. It does not merge records.
- Create ward, room and bed codes before admission. Triage and ward rounds accept structured observations. Diagnostic result entry requires another operator for verification. The assigned doctor releases a separate patient-facing summary after review. A visit supports one active diagnostic request at a time.
- Stock batch receipts increment total inventory. Marking a purchase received records its workflow state only. Enter inventory through the batch receipt screen. Dispensing decrements a valid matching batch, inventory, and the open prescription quantity in one transaction. Legacy manual inventory quantities are not automatically assigned to lots.
- Payment references are manually recorded. Reversals post negative entries. Claim status changes have no payment side effects. Cashbook totals use UTC. Exported CSV and printed data require local protection.
- The portal shows appointments, reminders, payments, released summaries and prescriptions. Its FHIR R4 export contains patient demographics only. It has not been certified against a hospital profile.
- Request and outcome audit events are separate. Outcome logging is best effort. Access rules and retention policy require local review.

## Outstanding work

Live mobile money, SMS, insurer exchange, imaging archives, multi-site isolation, offline synchronization and clinical AI are not connected. No credentials or patient data should be sent to external providers during local tests. Forecasts use historical averages. Full payroll, leave, supplier accounting, cash drawer closeout, clinical amendments, consent management and production recovery validation remain outside this checkpoint.

## PostgreSQL archive utility

Run from the repository root. Use PostgreSQL client utilities matching your server. Supply PGHOST, PGPORT, PGUSER, PGDATABASE and a protected password file. Set PG_BIN if the tools are outside PATH. Inject HMS_BACKUP_KEY as a random 32-byte key encoded in hexadecimal from a secret store. Keep a separate recoverable copy of the key. Never commit it.

    node backend/archive.cjs backup /protected/unique-name.hmsbackup
    node backend/archive.cjs verify /protected/unique-name.hmsbackup
    node backend/archive.cjs restore /protected/unique-name.hmsbackup hms_restore_rehearsal

Use fresh file and database names. Verification authenticates the encrypted bytes. Restore verifies first and then uses a new database and a single transaction. A failed restore can leave an empty database. Only restore archives from trusted sources. This covers the database, excluding ownership, grants and external attachment files. Restore to a separate test environment and check permissions and application data before considering a cutover. Scheduling, off-site storage, retention and key rotation remain operator responsibilities.
