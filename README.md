# Base Auth — Writer and Admin Blog Management

This project keeps the existing Next.js, Auth.js, Express, and PostgreSQL authentication architecture while providing a complete `writer`/`admin` blog workflow.

## Roles

- **Writer:** Register normally, create and edit drafts, submit or resubmit blogs, view feedback, and view published work.
- **Admin:** Use one fixed, automatically seeded PostgreSQL account. The Admin views every submitted blog, publishes or rejects pending blogs, and views all previous reviews.

Public registration always creates a Writer. It never accepts or creates an Admin role. The shared login page offers Writer Login and Admin Login; the selected role is verified against PostgreSQL after credential verification.

## Fixed Admin account

The backend automatically creates or verifies the Admin account during database initialization:

```text
Admin Email: admin@baseauth.com
Admin Password: Admin@BaseAuth2026
```

The credentials are read from `ADMIN_EMAIL` and `ADMIN_PASSWORD`. They must not be placed in frontend code or `NEXT_PUBLIC_*` variables.

- If the account does not exist, it is created with a bcrypt hash.
- If the account already exists, its existing password hash is preserved.
- Existing accounts with that email have their role set to `admin`.
- The account is not reset or its password changed on every restart.

Do not register the Admin through `/register`; that email is reserved. To change the Admin password safely later, update it explicitly with an administrator-only procedure or use a separate password-update script—do not rely on backend restarts.

## Database migration

Existing database setup migrations are:

- [`backend/migrations/001_writer_reviewer_blogs.sql`](backend/migrations/001_writer_reviewer_blogs.sql)
- [`backend/migrations/002_reviewer_to_admin.sql`](backend/migrations/002_reviewer_to_admin.sql)

The migration safely adds the role column, migrates old `reviewer` values to `admin`, installs the `writer`/`admin` constraint, adds the `blogs` table and reviewed timestamp, and creates indexes. It does not drop tables or users and does not delete records.

Apply the migration separately in Neon SQL Editor before testing. It has not been applied to the production or remote database automatically.

```sql
BEGIN;
```

Execute the complete contents of `backend/migrations/002_reviewer_to_admin.sql` for an existing database that already has the earlier schema. For a completely fresh database, run `001_writer_reviewer_blogs.sql`, then `002_reviewer_to_admin.sql`.

The backend initialization performs the same idempotent role migration and creates/verifies the configured Admin account. It is not a substitute for reviewing and applying the SQL migration when the database is deployed or migrated manually.

## Environment variables

Copy the examples:

```powershell
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env.local
```

### Backend `.env`

- `DATABASE_URL`
- `PORT=5000`
- `FRONTEND_URL=http://localhost:3000`
- `INTERNAL_API_SECRET`
- `ADMIN_EMAIL=admin@baseauth.com`
- `ADMIN_PASSWORD=Admin@BaseAuth2026`

### Frontend `.env.local`

- `AUTH_SECRET`
- `AUTH_URL=http://localhost:3000`
- `EXPRESS_API_URL=http://localhost:5000`
- `INTERNAL_API_SECRET`

Generate independent secrets locally:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Set `INTERNAL_API_SECRET` to the exact same private value in both services. It must never appear in a `NEXT_PUBLIC_*` variable or browser code.

## Run locally

Terminal 1:

```powershell
cd backend
npm install
npm run dev
```

Terminal 2:

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`.

## Writer workflow

1. Register normally at `/register`.
2. Sign in using Writer Login.
3. Open `/dashboard` or `/writer/dashboard`.
4. Create a blog and save it as a draft.
5. Edit the draft or a rejected blog.
6. Submit it for review.
7. View status and rejection feedback.
8. Resubmit rejected work for another Admin review.

## Admin workflow

1. Sign in at `/login` using **Admin Login**.
2. Use `admin@baseauth.com` and `Admin@BaseAuth2026` locally.
3. Open `/admin/dashboard`.
4. Open a pending blog.
5. Publish it or reject it with a mandatory reason.

## Public blog pages

- `/blogs` lists published blogs only.
- `/blogs/[id]` displays one published blog only.

Draft, pending, and rejected records are excluded by the public Express SQL queries.

## API endpoints

Protected endpoints require the private server-to-server secret and authenticated user ID headers from Next.js server code. Express reloads the role and account from PostgreSQL.

### Writer

- `POST /api/blogs`
- `GET /api/blogs/my`
- `GET /api/blogs/my/stats`
- `GET /api/blogs/:id`
- `PATCH /api/blogs/:id`
- `POST /api/blogs/:id/submit`

### Admin

- `GET /api/blogs/admin/stats`
- `GET /api/blogs/pending`
- `GET /api/blogs/reviewed`
- `POST /api/blogs/:id/publish`
- `POST /api/blogs/:id/reject`

### Public

- `GET /api/blogs/published`
- `GET /api/blogs/published/:id`

## Checks

Backend:

```powershell
cd backend
npm run typecheck
npm run build
```

Frontend:

```powershell
cd frontend
npm run typecheck
npm run lint
npm run build
```

Live database testing requires a reachable `DATABASE_URL`, applied migration, and working backend/frontend servers. Production migration and deployment must be performed separately.
