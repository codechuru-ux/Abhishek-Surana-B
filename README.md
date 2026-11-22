# Abhishek Surana, IAS — API

Express + MongoDB + Cloudinary API for the personal website.

Full documentation (running locally, migration, deployment, decisions) lives in the
frontend repository: `docs/HANDOFF.md`, `docs/DECISIONS.md`.

```bash
npm install
npm test               # in-memory MongoDB, Cloudinary mocked
npm run lint
npm run seed:dev       # LOCAL sample data only (refuses production / remote databases)
npm run migrate:redesign             # dry run
npm run migrate:redesign -- --apply  # apply (remote databases also need --confirm-host=<host>)
```
