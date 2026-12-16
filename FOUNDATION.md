# Foundation checkpoint

Development only. Use synthetic data. This branch changes registration to administrator-only and blocks hard deletes. Roles are department-wide. Doctors can still see all records. Patient accounts have no chart access. Audit entries indicate requests, not completion. The patient picker currently loads only the most recent 100 people.

## Test setup

Run npm ci at the repository root. In backend, export DATABASE_URL for a disposable PostgreSQL database and a random JWT_SECRET in the process environment. Set FRONTEND_URL if the web origin differs from http://localhost:5173. Run the following commands in backend.

    npx prisma generate
    npx prisma migrate deploy
    npx tsc
    node --test validation.test.cjs

For an empty installation, supply ADMIN_EMAIL and ADMIN_PASSWORD through the environment to node bootstrap-admin.cjs once. Remove those two variables afterwards. Start both dev servers using the root README commands.

Before upgrading an existing database, rehearse backup and restore. Check duplicate BOOKED rows for each doctor and timestamp. Reconcile decimal rounding and historical paid balances separately. Old balances do not create payment rows. Review account roles and rotate JWT_SECRET before testing. Do not deploy to real patients.

## Verification still needed

Exercise registration, record visibility by role, audit persistence, parallel payments, stock contention and simultaneous bookings against PostgreSQL. Add assignment-level permissions, revocation, MFA and retention controls before clinical rollout.
