# VentrixCarros Admin — production dashboard

This is the standalone admin dashboard for the VentrixCarros job portal.
It has a React frontend and a separate Express/Prisma API, and reads/writes the
same MySQL database as the main project.

## Features

- Dashboard analytics
- User, job and application management
- Interview management
- Admin account settings
- Email + password login only (no admin signup and no OTP)
- Separate admin JWT secret and backend authorization checks

## 1. Backend local setup

```bash
cd backend
cp .env.example .env
npm install
```

Set these values in `backend/.env`:

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Same MySQL connection string used by the main project's backend |
| `ADMIN_JWT_SECRET` | A new random secret, at least 32 characters |
| `ADMIN_ORIGINS` | Admin frontend origin(s), comma-separated |
| `ADMIN_NAME` | Display name for the initial admin |
| `ADMIN_EMAIL` | Admin login email |
| `ADMIN_PASSWORD` | Strong initial admin password (12–72 characters) |

Generate the JWT secret with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Generate the Prisma client and create the admin account:

```bash
npm run create-admin
```

The script creates the admin user in the shared database, or updates the password
for an existing ADMIN account. It refuses to promote an existing non-admin account.
Run it again whenever you intentionally change the initial admin credentials in
your deployment environment.

Start the API:

```bash
npm run dev
```

Health check: `http://localhost:5001/health`.

## 2. Frontend local setup

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Open `http://localhost:3001`.

Set `VITE_API_ORIGIN=http://localhost:5001` in the frontend `.env`.

## Ventrix Hire (HR) data

The switch at the top of the sidebar flips between **Job Portal** and **Ventrix Hire**.
The Hire side shows companies, HR users, subscriptions, Razorpay payments, plans and
support tickets. The admin server reads them from Hire's own admin API; it never
connects to Hire's database.

1. Create one random key:
   `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
2. On the **Hire** backend (Render), set `ADMIN_SERVICE_KEY` to that key.
3. On the **admin** backend, set `HIRE_ADMIN_KEY` to the same key and
   `HIRE_API_URL=https://ventrix-hire.onrender.com/api` (it must end in `/api`).

Changes made from the admin panel are saved in Hire's activity log as
"Admin panel: <your name>".

## Run with Docker

The admin has no database of its own: it uses the job portal's database.

```bash
cp backend/.env.example backend/.env   # fill in DATABASE_URL, ADMIN_JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD
                                       # and add http://localhost:3001 to ADMIN_ORIGINS
docker compose up -d --build
docker compose exec backend node create-admin.js   # first time only
```

Admin panel: `http://localhost:3001`. Admin API: `http://localhost:5002/health`
(port 5002 on your PC, so it doesn't clash with Ventrix Hire's Docker backend on 5001).

The backend image runs `scripts/setup-db.js` on every start. It only creates the
admin's `Interview` table when it is missing, and never changes the portal's tables.

On Render you can deploy the backend as a **Docker** service instead of Node:
root directory `backend`, runtime Docker, the same environment variables as below.

## 3. Render backend deployment

Create a Render **Web Service** for this project:

- Root directory: `backend`
- Build command: `npm install`
- Start command: `npm start`

Add these environment variables in Render:

- `DATABASE_URL` — same database URL as the main portal
- `ADMIN_JWT_SECRET` — newly generated random secret; do not reuse the main site's JWT secret
- `ADMIN_ORIGINS` — exact deployed admin frontend URL, e.g. `https://your-admin.vercel.app`
- `ADMIN_NAME`
- `ADMIN_EMAIL`
- `ADMIN_PASSWORD`
- `NODE_ENV=production`

After the first deploy, open the Render service Shell and run:

```bash
npm run create-admin
```

This writes the administrator account to the shared MySQL database using a bcrypt password hash.
The environment variables are used to provision/reset that account; the plaintext password
is not stored in the database. Keep the Render environment values private.

## 4. Frontend deployment

Deploy `frontend` to Vercel or another static host:

- Root directory: `frontend`
- Build command: `npm run build`
- Output directory: `dist`
- `VITE_API_ORIGIN=https://YOUR-ADMIN-API.onrender.com`
- `VITE_WEBSITE_URL=https://www.ventrixcareeros.com`

Then update the backend Render `ADMIN_ORIGINS` to the exact frontend deployment URL and redeploy.

## Security notes

- There is no admin signup route or OTP verification route.
- Login accepts only an active, verified `ADMIN` database user.
- Passwords are bcrypt-hashed; login is rate-limited.
- Admin JWTs use `ADMIN_JWT_SECRET`, separate from the public site's token secret.
- Admin API routes independently verify the token and active ADMIN role.
- Do not commit `.env` files or put secrets in Vite frontend variables.
- The admin backend Prisma schema is a limited view of shared tables; the main project owns
  the database schema. Keep shared model fields in sync if the main project changes them.
