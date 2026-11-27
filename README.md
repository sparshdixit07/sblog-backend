# Base Auth

A focused authentication system built with Next.js 16, Tailwind CSS, Express, Auth.js v5 Credentials, and Neon PostgreSQL.

## Project structure

```text
backend/
  src/
    routes/auth.ts
    db.ts
    server.ts
  .env.example
frontend/
  src/
    app/
      api/auth/[...nextauth]/route.ts
      dashboard/page.tsx
      login/page.tsx
      register/actions.ts
      register/page.tsx
      globals.css
    auth.ts
    components/auth/password-field.tsx
    types/next-auth.d.ts
  .env.example
```

## Configure environment

Copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env.local`. Keep the actual env files private; they are ignored by Git.

Set:

- Backend: `DATABASE_URL` to your Neon PostgreSQL connection string; `PORT` defaults to `5000`. `FRONTEND_URL` is optional and defaults to `http://localhost:3000`.
- Frontend: `AUTH_SECRET` to a long, random secret; `EXPRESS_API_URL` to the backend URL. `AUTH_URL` is optional for the default local URL and should match the frontend port if you change it.

Generate a secret locally with:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

The backend creates the `users` table if absent. Its `password` column contains only bcrypt hashes. Existing user rows are retained.

## Run locally

Open two PowerShell terminals from the project directory.

```powershell
Set-Location 'backend'
npm run dev
```

```powershell
Set-Location 'frontend'
npm run dev
```

If Next.js selects another port because `3000` is occupied, set `AUTH_URL` in `frontend/.env.local` to the printed frontend URL and restart the frontend.

## Routes

- Landing: `http://localhost:3000`
- Register: `http://localhost:3000/register`
- Sign in: `http://localhost:3000/login`
- Protected dashboard: `http://localhost:3000/dashboard`
- Backend/database health: `http://localhost:5000/api/health`

The Express API exposes `POST /api/auth/register` and `POST /api/auth/login`. Auth.js verifies credentials through the login endpoint and uses JWT sessions. The dashboard checks the session on the server. Login responses never include password hashes.

## Checks

```powershell
Set-Location 'backend'
npm run typecheck
npm run build
```

```powershell
Set-Location 'frontend'
npm run typecheck
npm run lint
npm run build
```
