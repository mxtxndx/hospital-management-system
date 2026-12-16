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

## Limits

- Assignment checks use appointment and visit relationships. Audit entries describe requests. There is no full consent, retention or correction workflow.
- The patient picker shows up to 100 matching results. Calendar scheduling, comprehensive settings, accessibility and mobile usability need more work.
- The visit queue uses free-text notes. Dedicated nursing, lab verification, imaging integration, ward and structured prescribing workflows are pending. Bed codes are unique while occupied but have no room catalogue.
- Receipts cover new payments. Refunds, batch dispensing, insurer claims, procurement, HR and cashier reconciliation remain incomplete.
- The portal covers linked appointments and bills only. Mobile money, SMS, branch isolation and interoperability are pending. The forecast is a historical average. No clinical AI service is connected.
