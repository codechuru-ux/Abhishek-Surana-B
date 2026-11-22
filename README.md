# Abhishek Surana, IAS — API

Express + MongoDB + Cloudinary API for the personal website.

Full documentation (running locally, migration, deployment, decisions) lives in the
frontend repository: `docs/HANDOFF.md`, `docs/DECISIONS.md`.

```bash
npm install
npm test               # in-memory MongoDB, Cloudinary mocked
npm run lint
npm run seed:dev       # LOCAL sample data only (refuses production / remote databases)
npm run migrate:redesign             # dry run: writes nothing to the database
npm run migrate:redesign -- --apply  # apply (remote databases also need --confirm-host=<host>)
```

## Production environment

- `JWT_SECRET`: at least 32 random characters (`openssl rand -hex 48`).
- `FRONTEND_URL`: one origin, or several separated by commas.
- `TRUST_PROXY`: not used on Render, where proxies are recognised by address. Required elsewhere. The number of reverse proxies in front of the API: `0` for none,
  `1` for a single nginx. Check the value for your host after deploying: requests sent with
  different forged `X-Forwarded-For` headers must share one `RateLimit-Remaining` countdown,
  and two different networks must have separate countdowns.
- Admin requests use a Bearer token only; no auth cookie is set or read.
- The server does not create indexes on a remote database. Run the migration (after a backup)
  or they will be missing, including the unique ones.
