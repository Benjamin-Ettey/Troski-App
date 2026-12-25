# Troski Authentication API — Frontend Integration Guide

Complete reference for integrating **Passenger App**, **Driver App**, and **Admin Panel** authentication with the Troski backend.

> **Source of truth:** Every path, payload, validation rule, status code, cookie attribute, and response shape in this document matches the current backend implementation (`src/routes/auth.routes.ts`, `src/validators/auth.validator.ts`, `src/controllers/auth.controller.ts`, `src/middleware/auth.middleware.ts`, `src/services/auth/**`, `src/utils/tokenUtils.ts`, `src/routes/user.routes.ts`, and `src/routes/driver.routes.ts`).

---

## 1. Quick Endpoint Reference

All auth routes are mounted at **`/api/v1/auth`**. Two related authenticated routes live under `/api/v1/users` and `/api/v1/driver` and are included below because auth flows depend on them.

| Area      | Method   | Path                                                  | Access                         | Rate Limiter                | Purpose                                        |
| :-------- | :------- | :---------------------------------------------------- | :----------------------------- | :-------------------------- | :--------------------------------------------- |
| Passenger | `POST`   | `/api/v1/auth/passenger/request-otp`                  | Public                         | `otpRequestLimiter` (3/15m) | Send signup SMS OTP                            |
| Passenger | `POST`   | `/api/v1/auth/passenger/request-email-otp`            | Public                         | `otpRequestLimiter` (3/15m) | Send signup email OTP (fallback)               |
| Passenger | `POST`   | `/api/v1/auth/passenger/register`                     | Public                         | `apiLimiter` (15/15m)       | Verify OTP + create passenger + login          |
| Passenger | `POST`   | `/api/v1/auth/passenger/login`                        | Public                         | `apiLimiter` (15/15m)       | Passenger phone + PIN login                    |
| Passenger | `POST`   | `/api/v1/auth/passenger/forgot-pin/request-otp`       | Public                         | `otpRequestLimiter` (3/15m) | Send forgot-PIN SMS OTP                        |
| Passenger | `POST`   | `/api/v1/auth/passenger/forgot-pin/request-email-otp` | Public                         | `otpRequestLimiter` (3/15m) | Send forgot-PIN email OTP                      |
| Passenger | `POST`   | `/api/v1/auth/passenger/forgot-pin`                   | Public                         | `apiLimiter` (15/15m)       | Verify OTP + reset passenger PIN               |
| Driver    | `POST`   | `/api/v1/auth/driver/request-otp`                     | Public                         | `otpRequestLimiter` (3/15m) | Send signup SMS OTP                            |
| Driver    | `POST`   | `/api/v1/auth/driver/request-email-otp`               | Public                         | `otpRequestLimiter` (3/15m) | Send signup email OTP (fallback)               |
| Driver    | `POST`   | `/api/v1/auth/driver/register`                        | Public                         | `apiLimiter` (15/15m)       | Verify OTP + create driver + profile + login   |
| Driver    | `POST`   | `/api/v1/auth/driver/login`                           | Public                         | `apiLimiter` (15/15m)       | Driver phone + PIN login                       |
| Driver    | `POST`   | `/api/v1/auth/driver/forgot-pin/request-otp`          | Public                         | `otpRequestLimiter` (3/15m) | Send forgot-PIN SMS OTP                        |
| Driver    | `POST`   | `/api/v1/auth/driver/forgot-pin/request-email-otp`    | Public                         | `otpRequestLimiter` (3/15m) | Send forgot-PIN email OTP                      |
| Driver    | `POST`   | `/api/v1/auth/driver/forgot-pin`                      | Public                         | `apiLimiter` (15/15m)       | Verify OTP + reset driver PIN                  |
| Driver    | `GET`    | `/api/v1/driver/status`                               | Auth (`driver`)                | `globalLimiter` (200/15m)   | Get KYC/vehicle approval & dispatchable status |
| Admin     | `POST`   | `/api/v1/auth/admin/register`                         | Auth (`admin` + `SUPER_ADMIN`) | `apiLimiter` (15/15m)       | Invite a new admin (sends email)               |
| Admin     | `POST`   | `/api/v1/auth/admin/accept-invitation`                | Public (invite token)          | `apiLimiter` (15/15m)       | Set password + activate invited admin          |
| Admin     | `POST`   | `/api/v1/auth/admin/login`                            | Public                         | `apiLimiter` (15/15m)       | Admin email + password login                   |
| Admin     | `POST`   | `/api/v1/auth/admin/forgot-password`                  | Public                         | `apiLimiter` (15/15m)       | Request password reset email                   |
| Admin     | `POST`   | `/api/v1/auth/admin/reset-password`                   | Public (reset token)           | `apiLimiter` (15/15m)       | Set new password + revoke all sessions         |
| Shared    | `POST`   | `/api/v1/auth/google`                                 | Public                         | `apiLimiter` (15/15m)       | Google OAuth login/signup (passenger/driver)   |
| Shared    | `POST`   | `/api/v1/auth/refresh`                                | Public (refresh token)         | `apiLimiter` (15/15m)       | Rotate refresh token & issue new tokens        |
| Shared    | `DELETE` | `/api/v1/auth/logout`                                 | Auth (any role)                | `globalLimiter` (200/15m)   | Revoke DB session tokens & clear cookies       |
| Shared    | `PATCH`  | `/api/v1/auth/change-pin`                             | Auth (any user w/ PIN)         | `apiLimiter` (15/15m)       | Change PIN & revoke all sessions               |
| Shared    | `GET`    | `/api/v1/users/me`                                    | Auth (any role)                | `globalLimiter` (200/15m)   | Fetch current authenticated user profile       |

> **Note on `/api/v1/auth/admin/me`:** This endpoint does **not** exist in the current router. Use **`GET /api/v1/users/me`** to load the current authenticated passenger, driver, or admin profile.

---

## 2. Architecture, Sessions, Cookies & Tokens

### Role Isolation

- General account roles (`role`): `"passenger"`, `"driver"`, `"admin"`.
- Admin sub-roles (`adminRole`, required when `role === "admin"`): `"SUPER_ADMIN"`, `"OPERATIONS_ADMIN"`, `"FINANCE_ADMIN"`, `"SUPPORT_ADMIN"`.
- Users are uniquely indexed by `(email, role)` and `(phoneNumber, role)` (partial index when `phoneNumber` is a string — admins do not have phone numbers).
- Never send a `role` field on login requests; the endpoint determines the expected role.

### Dual Token Support (Web Cookies + Mobile Bearer)

Every successful login, registration, Google auth, and token refresh does **both**:

1. Sets two **HTTP-only signed cookies**:
   - `accessToken` — expires in **15 minutes**
   - `refreshToken` — expires in **30 days**
   - Cookie options:
     - `httpOnly: true`
     - `signed: true` (signed with `COOKIE_SECRET || JWT_SECRET`)
     - `secure`: `true` when `NODE_ENV === "production"`, `false` otherwise
     - `sameSite`: `"none"` when `NODE_ENV === "production"`, `"lax"` otherwise
2. Returns the raw JWT strings in the JSON response body:
   ```json
   {
     "accessToken": "<jwt>",
     "refreshToken": "<jwt>"
   }
   ```

### How to Authenticate Protected Requests

- **Web clients (e.g., Admin Panel):** Send `credentials: "include"` on `fetch` / `withCredentials: true` on `axios` so signed cookies are sent automatically. When `accessToken` cookie expires, `authenticateUser` automatically validates the `refreshToken` cookie against the DB and re-issues both cookies transparently.
- **Mobile clients (Passenger & Driver apps):** Store `accessToken` and `refreshToken` in secure device storage and send:
  ```http
  Authorization: Bearer <accessToken>
  ```
  If an API call returns `401`, call `POST /api/v1/auth/refresh` with `{ "refreshToken": "<refreshToken>" }`, persist **both** returned tokens (refresh tokens are rotated on every explicit refresh!), and retry the original request.
- **Header precedence:** If an `Authorization: Bearer <token>` header is present, the backend uses it instead of the `accessToken` cookie.

### JWT Expiration & Session Validation Differences

- **Admin JWTs** include cryptographic `expiresIn` claims (`15m` access / `30d` refresh) **and** `authenticateUser` checks the database on every request to verify:
  - the user still exists and has `role === "admin"`,
  - `accountStatus === "active"` (returns `403` otherwise),
  - `adminTokenVersion` matches the DB (immediately invalidates old access tokens after password reset, even if the admin logs in again),
  - an active `Token` session record exists for that admin (immediately invalidates access tokens on `logout`).
- **Passenger & Driver JWTs** do **not** currently include a JWT `expiresIn` claim — expiry is enforced by the 15-minute cookie lifetime on web and by revoking the `Token` collection row on logout / PIN reset / PIN change. Mobile apps should still refresh proactively or on `401`.
- **Single refresh-token row per login reuse:** On local login (`passenger`, `driver`, `admin`), if a valid `Token` document already exists for the user, the backend reuses its `refreshToken`. Calling `POST /api/v1/auth/refresh` rotates that stored `refreshToken` (invalidating the previous refresh token). Calling `DELETE /api/v1/auth/logout`, `forgot-pin`, `change-pin`, or `admin/reset-password` deletes **all** `Token` rows for that user (logging out all devices/tabs).

---

## 3. Rate Limits, Lockout, OTP Rules & Errors

### Rate Limiting

All `/api/*` routes sit behind `globalLimiter`. Specific auth routes stack a tighter limiter on top:

| Limiter             | Window                      | Max Requests / IP | Notes                                                                                          |
| :------------------ | :-------------------------- | :---------------- | :--------------------------------------------------------------------------------------------- |
| `globalLimiter`     | 15 minutes (sliding window) | 200               | Sets standard `RateLimit-*` headers (`legacyHeaders: false`)                                   |
| `apiLimiter`        | 15 minutes                  | 15                | Applied to register, login, forgot-pin, change-pin, refresh, google, and all admin auth routes |
| `otpRequestLimiter` | 15 minutes                  | 3                 | Applied to all OTP request routes                                                              |

In addition to the IP limiter, the OTP service enforces **max 3 OTP requests per identifier (phone or email) + purpose per 15 minutes** in the database (`429`).

### OTP Behavior

- **Length:** 6 digits (`100000`–`999998`, generated via `crypto.randomInt(100000, 999999)`).
- **Expiry:** **10 minutes** (MongoDB TTL index automatically cleans expired documents).
- **Fallback matching:** During `/register` and `/forgot-pin`, the backend searches for the most recent unused, unexpired OTP matching **either** `phoneNumber` (SMS) **or** `email` (email).
- **Development mode (`NODE_ENV=development`):**
  - SMS OTPs are **not** sent to real phones; check the backend console for `[DEV OTP] +233XXXXXXXXX: 123456`.
  - Welcome SMS is logged as `[DEV WELCOME SMS] +233XXXXXXXXX`.
  - Email OTPs (and all admin invitation / password-reset emails) **are** sent via Brevo.

### Account Lockout

- Applies to `passenger/login`, `driver/login`, and `admin/login`.
- **5 consecutive wrong PIN/password attempts** locks the account for **15 minutes**, returning HTTP `423 Locked` (`"Account locked. Try again in X minutes."`).
- Successful login resets `failedLoginAttempts` and clears `lockUntil`.
- Successful `forgot-pin` or `admin/reset-password` also resets `failedLoginAttempts` and clears `lockUntil`.

### Error Response Formats (Important!)

The backend uses **two different JSON keys** depending on where the response originates. Handle `res.message || res.msg` in your API client helper!

1. **Auth controllers / services** return `message`:
   ```json
   { "message": "Invalid credentials" }
   ```
2. **Zod request validation middleware (`400`)** returns `msg` + `errors`:
   ```json
   {
     "msg": "Validation failed",
     "errors": [{ "field": "pin", "message": "PIN must be exactly 6 digits" }]
   }
   ```
3. **Auth middleware (`401`/`403`), rate limiters (`429`), and global error handler (`400`/`404`/`409`/`500`)** return `msg`:
   ```json
   { "msg": "Authentication Invalid" }
   ```
   ```json
   { "msg": "IP rate limit exceeded, retry in 15 minutes" }
   ```

**Common middleware error messages:**

- `401` `{ "msg": "Authentication Invalid" }` — missing/invalid/expired/revoked token.
- `403` `{ "msg": "Unauthorized to access this route" }` — role mismatch (e.g., passenger calling driver/admin route).
- `403` `{ "msg": "Insufficient administrator permissions to access this route" }` — non-`SUPER_ADMIN` calling `/admin/register`.
- `403` `{ "msg": "Account has been deactivated" | "Account is suspended" | "Account is not active" }` — admin account status changed after token issuance.

---

## 4. Validation Rules & Enums

### Shared Validation Rules (Zod)

- **`name`** (passenger/driver register, email OTP request): string, min `2` chars.
- **`name`** (admin invite): string, trimmed, `2`–`100` chars.
- **`email`** (passenger/driver): valid email format (`z.email()`).
- **`email`** (admin): string, trimmed, lowercased, then validated as email.
- **`phoneNumber`**: string, min `10` chars (recommended E.164 format for Ghana: `+233XXXXXXXXX`).
- **`pin`** (passenger/driver): string, **exactly 6 digits** (`/^\d+$/`).
- **`otpCode`**: string, **exactly 6 characters**.
- **`deliveryMethod`** (optional on register): `"sms" | "email"` (defaults to `"sms"`).
- **`adminRole`**: one of `"SUPER_ADMIN" | "OPERATIONS_ADMIN" | "FINANCE_ADMIN" | "SUPPORT_ADMIN"`.
- **Admin `password`** (`accept-invitation` & `reset-password`):
  - Length: `8` to `128` characters
  - At least 1 uppercase letter (`A-Z`)
  - At least 1 lowercase letter (`a-z`)
  - At least 1 number (`0-9`)
  - At least 1 special character (`[^A-Za-z0-9]`)
- **Admin `login` password:** non-empty string (`min(1)`).
- **`token`** (admin invite / reset): non-empty trimmed string.

### Enums

- **`role`:** `"passenger" | "driver" | "admin"`
- **`adminRole`:** `"SUPER_ADMIN" | "OPERATIONS_ADMIN" | "FINANCE_ADMIN" | "SUPPORT_ADMIN"`
- **`accountStatus`:** `"active" | "pending" | "suspended" | "deactivated"` (`"pending"` applies to invited admins who have not yet accepted their invitation)
- **`authProvider`:** `"local" | "google"`
- **`driver.verificationStatus`:** `"incomplete" | "pending" | "approved" | "rejected" | "suspended"`
- **`vehicle.vehicleStatus`:** `"pending" | "approved" | "rejected"`

---

## 5. Recommended Frontend Pages, Routes & Screens

If your frontend apps do not yet have all auth screens built, implement the following pages/routes so every backend flow and email link resolves cleanly.

### A. Admin Panel Web App (`ADMIN_FRONTEND_URL`)

> **CRITICAL:** The backend constructs email links directly from the `ADMIN_FRONTEND_URL` environment variable using these **exact paths and query parameter**:
>
> - Invitation link: **`${ADMIN_FRONTEND_URL}/admin/accept-invitation?token=<rawToken>`**
> - Password-reset link: **`${ADMIN_FRONTEND_URL}/admin/reset-password?token=<rawToken>`**
>
> Make sure your web router defines those exact paths (or updates `ADMIN_FRONTEND_URL` / backend paths to match before deploying).

| Page / Route                                         | Public or Protected            | Purpose & Required UI / UX                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| :--------------------------------------------------- | :----------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/admin/login`                                       | Public                         | Email + password form → `POST /api/v1/auth/admin/login`. Link to **"Forgot password?"** (`/admin/forgot-password`). Show clear errors for `401` (invalid credentials), `403` (pending/suspended/deactivated), `423` (locked + minutes countdown), and `429` (rate limit). **Do not** show a signup link or Google sign-in button.                                                                                                                                                                                                                                                                                           |
| `/admin/forgot-password`                             | Public                         | Email input → `POST /api/v1/auth/admin/forgot-password`. Always show the generic confirmation screen ("If an eligible account exists, a reset link has been sent") with a link back to `/admin/login`.                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `/admin/reset-password?token=...`                    | Public                         | Read `token` from query string (`searchParams.get("token")`). If missing, show an invalid-link error state with a button to `/admin/forgot-password`. Form fields: **New password** + **Confirm password** (client-side match validation — backend only accepts `token` + `password`). Show live checklist for password rules (8–128 chars, upper, lower, number, special char). Submit → `POST /api/v1/auth/admin/reset-password`. On `200`, clear local auth state and redirect to `/admin/login` with a success banner. On `400`, show "This reset link is invalid or expired" and offer a button to request a new link. |
| `/admin/accept-invitation?token=...`                 | Public                         | Read `token` from query string. If missing, show an invalid-invitation state. Form fields: **Create password** + **Confirm password** (client-side match validation + password strength checklist). Submit → `POST /api/v1/auth/admin/accept-invitation`. On `200`, show the assigned `adminId` and `adminRole` from `data.admin` and a **"Proceed to Login"** button to `/admin/login` (does **not** auto-login). On `400`, explain the link is expired or already used and instruct them to contact a Super Admin.                                                                                                        |
| `/admin/team/invite` _(or modal in Settings / Team)_ | Protected (`SUPER_ADMIN` only) | Show/enable **only** when `user.adminRole === "SUPER_ADMIN"`. Form fields: `name`, `email`, `adminRole` dropdown (`SUPER_ADMIN`, `OPERATIONS_ADMIN`, `FINANCE_ADMIN`, `SUPPORT_ADMIN`). No password field. Submit → `POST /api/v1/auth/admin/register`. On `201`, display confirmation with generated `adminId`, email, role, and 24-hour expiry notice. Do **not** overwrite the current Super Admin session!                                                                                                                                                                                                              |
| Admin Auth Guard / Layout                            | Protected (`role === "admin"`) | On app boot, call `GET /api/v1/users/me` with `credentials: "include"`. Verify `user.role === "admin"` and `user.accountStatus === "active"`; otherwise redirect to `/admin/login`. Provide a **Logout** button calling `DELETE /api/v1/auth/logout`, clearing local state, and redirecting to `/admin/login`.                                                                                                                                                                                                                                                                                                              |
| `/admin/unauthorized` _(optional)_                   | Protected                      | Shown when a non-`SUPER_ADMIN` navigates directly to a `SUPER_ADMIN`-only route such as `/admin/team/invite`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

**UX tip for token links:** On `/admin/accept-invitation` and `/admin/reset-password`, keep `token` in component state and optionally remove it from the browser URL bar via `history.replaceState` after reading it so it isn't leaked via referrer headers or browser screenshots. Also disable the submit button while submitting to avoid accidental double-submit (tokens are single-use and consumed atomically).

---

### B. Passenger App Screens

| Screen / Route                                 | Public or Protected | Purpose & Required UI / UX                                                                                                                                                                                                                                                                                   |
| :--------------------------------------------- | :------------------ | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Welcome / Auth Choice                          | Public              | Buttons for **Sign Up**, **Log In**, and **Continue with Google**.                                                                                                                                                                                                                                           |
| Passenger Sign Up (Step 1: Details + Send OTP) | Public              | Collect `name`, `email`, `phoneNumber`, `pin` (and client-side confirm PIN). Call `POST /passenger/request-otp` (`{ phoneNumber }`) with a **"Send code via email instead"** fallback calling `POST /passenger/request-email-otp` (`{ email, name }`). Track which channel succeeded (`deliveryMethod`).     |
| Passenger Sign Up (Step 2: Enter OTP)          | Public              | 6-digit OTP input with a resend cooldown timer (respect 3 requests / 15 min!). On submit, call `POST /passenger/register` with `{ name, email, phoneNumber, pin, otpCode, deliveryMethod }`. Then call `GET /api/v1/users/me` to hydrate profile and navigate to **Passenger Home**.                         |
| Passenger Login                                | Public              | `phoneNumber` + 6-digit `pin` masked keypad input → `POST /passenger/login`. Include **Forgot PIN?** link and **Continue with Google**. Handle `401`, `403`, `423` (locked countdown), and `429`.                                                                                                            |
| Google Phone Completion _(conditional)_        | Public              | Shown only when `POST /api/v1/auth/google` returns `400` requesting `phoneNumber` (new Google sign-up). Collect phone number and retry `POST /api/v1/auth/google` with `{ idToken, role: "passenger", phoneNumber }`.                                                                                        |
| Passenger Forgot PIN (2 steps)                 | Public              | Step 1: Enter `phoneNumber` → `POST /passenger/forgot-pin/request-otp` (fallback: email input + name → `POST /passenger/forgot-pin/request-email-otp`). Step 2: Enter `otpCode`, `newPin`, and client-side confirm PIN → `POST /passenger/forgot-pin`. On `200`, navigate to **Login** with success message. |
| Change PIN (in Settings / Security)            | Protected           | Collect `currentPin`, `newPin`, and client-side confirm PIN → `PATCH /api/v1/auth/change-pin`. On `200`, **all sessions are revoked** — clear local tokens/state immediately and navigate to **Login**.                                                                                                      |

---

### C. Driver App Screens

Include all Passenger App auth screens (pointing to `/driver/*` endpoints and `role: "driver"` for Google), **plus** post-auth onboarding gating:

| Screen / Route                                 | Public or Protected  | Purpose & Required UI / UX                                                                                                                                                                         |
| :--------------------------------------------- | :------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Driver Status Gate _(post-login / app launch)_ | Protected (`driver`) | Immediately after login/signup/boot, call **`GET /api/v1/driver/status`** (and `GET /api/v1/users/me`). Route based on `data.isDispatchable`, `data.verificationStatus`, and `data.vehicleStatus`. |
| KYC Document Upload                            | Protected (`driver`) | Shown when `verificationStatus` is `"incomplete"` or `"rejected"`. Display `rejectionReason` if rejected. Submits multipart form to `POST /api/v1/driver/kyc`.                                     |
| Vehicle Document Upload                        | Protected (`driver`) | Shown when `hasVehicle === false` or `vehicleStatus === "rejected"`. Display `vehicleRejectionReason` if rejected. Submits multipart form to `POST /api/v1/driver/vehicle`.                        |
| Verification Pending / Suspended Screen        | Protected (`driver`) | Shown when KYC or vehicle is `"pending"` or `"suspended"` (so `isDispatchable === false`). Prevent going online and provide a **"Refresh Status"** button (`GET /api/v1/driver/status`).           |

---

## 6. Endpoint Reference: Passenger App

### 6.1 `POST /api/v1/auth/passenger/request-otp`

Sends a 6-digit signup OTP via SMS (or logs to console in `NODE_ENV=development`).

- **Access:** Public | **Limiter:** `otpRequestLimiter` (3/15m)
- **Request body:**
  ```json
  {
    "phoneNumber": "+233241234567"
  }
  ```
  _(Do **not** send `purpose` — the backend hardcodes `"signup"` for this endpoint.)_
- **Success (`200 OK`):**
  ```json
  {
    "message": "OTP sent successfully via SMS"
  }
  ```
- **Errors:**
  - `400` — `{ "msg": "Validation failed", "errors": [...] }`
  - `429` — Too many OTP requests (IP limiter or 3 OTPs / 15 min for this phone + purpose)
  - `500` — `{ "message": "Failed to send OTP via sms. Please try again later." }`

---

### 6.2 `POST /api/v1/auth/passenger/request-email-otp`

Fallback if SMS delivery fails. Sends a 6-digit signup OTP via email (Brevo).

- **Access:** Public | **Limiter:** `otpRequestLimiter` (3/15m)
- **Request body:**
  ```json
  {
    "email": "john@example.com",
    "name": "John Doe"
  }
  ```
  _(`name` is **required** and must be at least 2 characters. Do **not** send `purpose`.)_
- **Success (`200 OK`):**
  ```json
  {
    "message": "OTP sent successfully via EMAIL"
  }
  ```
- **Errors:** `400` (validation), `429` (rate limit), `500` (send failure).

---

### 6.3 `POST /api/v1/auth/passenger/register`

Verifies the OTP and creates the passenger account in one step, then logs the user in.

- **Access:** Public | **Limiter:** `apiLimiter` (15/15m)
- **Request body:**
  ```json
  {
    "name": "John Doe",
    "email": "john@example.com",
    "phoneNumber": "+233241234567",
    "pin": "123456",
    "otpCode": "482913",
    "deliveryMethod": "sms"
  }
  ```
  _(`deliveryMethod` is optional: `"sms" | "email"`, defaults to `"sms"`. Verification checks both the SMS OTP for `phoneNumber` and the email OTP for `email`.)_
- **Success (`201 Created`):** Sets signed HTTP-only `accessToken` and `refreshToken` cookies and returns:
  ```json
  {
    "message": "Passenger registered successfully",
    "accessToken": "<jwt>",
    "refreshToken": "<jwt>"
  }
  ```
  _(Note: `data` is **not** returned by this endpoint. Call `GET /api/v1/users/me` to load the user object.)_
- **Errors:**
  - `400` — `"Email already exists"`, `"Phone number already exists"`, `"Invalid or expired OTP"`, `"Incorrect OTP"`, or Zod validation failure.
  - `429` — Rate limit exceeded.
- **Frontend action:** Persist tokens (mobile) or rely on cookies (web), call `GET /api/v1/users/me`, and navigate to **Passenger Home**.

---

### 6.4 `POST /api/v1/auth/passenger/login`

Authenticates an existing, phone-verified passenger.

- **Access:** Public | **Limiter:** `apiLimiter` (15/15m)
- **Request body:**
  ```json
  {
    "phoneNumber": "+233241234567",
    "pin": "123456"
  }
  ```
- **Success (`200 OK`):** Sets cookies and returns:
  ```json
  {
    "message": "Login successful",
    "accessToken": "<jwt>",
    "refreshToken": "<jwt>"
  }
  ```
  _(Call `GET /api/v1/users/me` to fetch profile details.)_
- **Errors:**
  - `400` — Validation error or missing phone/PIN.
  - `401` — `"Invalid credentials"` or `"Please verify your phone number"`.
  - `403` — `"Account has been deactivated"` or `"Account is suspended. Contact support."`.
  - `423` — `"Account locked. Try again in X minutes."`.
  - `429` — Rate limit exceeded.

---

### 6.5 `POST /api/v1/auth/passenger/forgot-pin/request-otp`

Sends a 6-digit SMS OTP with purpose `"forgot-pin"`.

- **Access:** Public | **Limiter:** `otpRequestLimiter` (3/15m)
- **Request body:** `{ "phoneNumber": "+233241234567" }`
- **Success (`200 OK`):** `{ "message": "OTP sent successfully via SMS" }`
- **Errors:** `400`, `429`, `500`.

### 6.6 `POST /api/v1/auth/passenger/forgot-pin/request-email-otp`

Fallback email OTP with purpose `"forgot-pin"`.

- **Access:** Public | **Limiter:** `otpRequestLimiter` (3/15m)
- **Request body:** `{ "email": "john@example.com", "name": "John Doe" }`
- **Success (`200 OK`):** `{ "message": "OTP sent successfully via EMAIL" }`
- **Errors:** `400`, `429`, `500`.

### 6.7 `POST /api/v1/auth/passenger/forgot-pin`

Verifies the `"forgot-pin"` OTP, replaces the passenger's PIN, clears login lockout, and revokes all existing sessions.

- **Access:** Public | **Limiter:** `apiLimiter` (15/15m)
- **Request body:**
  ```json
  {
    "phoneNumber": "+233241234567",
    "newPin": "654321",
    "otpCode": "482913"
  }
  ```
- **Success (`200 OK`):**
  ```json
  {
    "message": "PIN updated successfully"
  }
  ```
- **Errors:**
  - `400` — `"Invalid or expired OTP"`, `"Incorrect OTP"`, or validation error.
  - `403` — `"Account is deactivated. Contact support."` or `"Account is suspended. Contact support."`.
  - `404` — `"User not found"` _(unlike admin forgot-password, this endpoint does report missing accounts)._
  - `429` — Rate limit exceeded.
- **Frontend action:** Clear any stale local tokens and redirect to **Passenger Login**.

---

## 7. Endpoint Reference: Driver App

Driver auth endpoints mirror the Passenger endpoints verbatim, scoped to `role: "driver"`:

- `POST /api/v1/auth/driver/request-otp` — `{ phoneNumber }`
- `POST /api/v1/auth/driver/request-email-otp` — `{ email, name }`
- `POST /api/v1/auth/driver/register` — `{ name, email, phoneNumber, pin, otpCode, deliveryMethod? }`
  - Returns `201`: `{ "message": "Driver registered successfully", "accessToken": "...", "refreshToken": "..." }` + sets cookies.
  - Creates both a `User` (`role: "driver"`) and a `DriverProfile` (`verificationStatus: "incomplete"`) inside a MongoDB transaction.
- `POST /api/v1/auth/driver/login` — `{ phoneNumber, pin }`
  - Returns `200`: `{ "message": "Login successful", "accessToken": "...", "refreshToken": "..." }` + sets cookies.
- `POST /api/v1/auth/driver/forgot-pin/request-otp` — `{ phoneNumber }`
- `POST /api/v1/auth/driver/forgot-pin/request-email-otp` — `{ email, name }`
- `POST /api/v1/auth/driver/forgot-pin` — `{ phoneNumber, newPin, otpCode }`

### 7.1 Post-Auth Onboarding Gate: `GET /api/v1/driver/status`

> Registration or login does **not** mean a driver can go online or accept rides. Always call this endpoint after driver auth.

- **Access:** Authenticated (`role === "driver"`)
- **Success (`200 OK`):**
  ```json
  {
    "message": "Verification status retrieved",
    "data": {
      "verificationStatus": "incomplete",
      "rejectionReason": null,
      "hasVehicle": false,
      "vehicleStatus": null,
      "vehicleRejectionReason": null,
      "isDispatchable": false
    }
  }
  ```
- **Routing logic:**
  - `isDispatchable === true` (both profile and vehicle `"approved"`) → **Driver Home / Active Map**.
  - `verificationStatus === "incomplete"` or `"rejected"` → **KYC Upload** (`POST /api/v1/driver/kyc`).
  - `hasVehicle === false` or `vehicleStatus === "rejected"` → **Vehicle Upload** (`POST /api/v1/driver/vehicle`).
  - Otherwise (`"pending"` or `"suspended"`) → **Pending / Suspended Status Screen**.
- **Error:** `404` `{ "message": "Driver profile not found" }` if no `DriverProfile` exists.

---

## 8. Shared / Global Endpoints

### 8.1 `POST /api/v1/auth/google`

Authenticates via Google OAuth (`google-auth-library`). Handles both sign-in and first-time sign-up.

- **Access:** Public | **Limiter:** `apiLimiter` (15/15m)
- **Request body:**
  ```json
  {
    "idToken": "<google-id-token>",
    "role": "passenger",
    "phoneNumber": "+233241234567"
  }
  ```

  - `idToken` is always required.
  - `role` (`"passenger" | "driver"`) and `phoneNumber` are **required for first-time sign-up**. Safe to send on returning logins too.
- **Success (`200 OK`):** Sets cookies and returns:
  ```json
  {
    "message": "Google authentication successful",
    "accessToken": "<jwt>",
    "refreshToken": "<jwt>"
  }
  ```
  _(Note: returns `200`, not `201`, even for brand-new accounts. Call `GET /api/v1/users/me` to fetch the user profile.)_
- **Errors:**
  - `400` — `"Role is required for new accounts"` or `"Phone number is required for new accounts"`.
  - `401` — `"Invalid Google Token"`.
  - `403` — `"Account deactivated"` or `"Account suspended"`.
- **Frontend action:** If a `400` asks for role/phone, collect `phoneNumber` (with the app's role) and retry with all three fields.
- **Important caveats:**
  1. Do **not** expose Google sign-in on the Admin Panel — see Section 10.
  2. First-time Google sign-up as `role: "driver"` does **not** currently create a `DriverProfile` document (unlike `/driver/register`). Flag to backend if drivers will use Google Sign-In.

---

### 8.2 `POST /api/v1/auth/refresh`

Explicit token refresh & rotation endpoint (primarily for mobile apps; also accepts the signed `refreshToken` cookie as a fallback).

- **Access:** Public (valid refresh token required) | **Limiter:** `apiLimiter` (15/15m)
- **Request body:**
  ```json
  {
    "refreshToken": "<refresh-token-jwt>"
  }
  ```
  _(Optional if sending signed `refreshToken` cookie with `credentials: "include"`.)_
- **Success (`200 OK`):** Rotates the DB refresh token, sets new HTTP-only cookies, and returns:
  ```json
  {
    "message": "Token refreshed successfully",
    "accessToken": "<new-access-jwt>",
    "refreshToken": "<new-refresh-jwt>"
  }
  ```
- **Errors:**
  - `401` — `"Refresh token is missing"`, `"Invalid refresh session"`, or `"Invalid or expired refresh token"`.
  - `429` — Rate limit exceeded.
- **Admin behavior:** Also re-verifies the admin is still `active` and `adminTokenVersion` matches; if not, deletes all `Token` rows for that admin and returns `401`.
- **Frontend action:** Always replace **both** stored tokens on success (the old refresh token is immediately invalid). On `401`, clear local session and send the user to login.

---

### 8.3 `DELETE /api/v1/auth/logout`

Logs out the authenticated user (shared by passengers, drivers, and admins).

- **Access:** Authenticated (any role) | **Limiter:** `globalLimiter` (200/15m)
- **Request body:** None.
- **Success (`200 OK`):** Deletes **all** `Token` records for `req.user._id`, clears `accessToken` and `refreshToken` cookies (`httpOnly`, matching `secure`/`sameSite`, `expires: new Date(0)`), and returns:
  ```json
  {
    "message": "Logged out successfully"
  }
  ```
- **Errors:** `401` `{ "msg": "Authentication Invalid" }`.
- **Frontend action:** Clear local user state and stored tokens, then navigate to Welcome/Login.

---

### 8.4 `PATCH /api/v1/auth/change-pin`

Changes the PIN for an authenticated user (passenger or driver) and revokes all existing sessions.

- **Access:** Authenticated (`authenticateUser`) | **Limiter:** `apiLimiter` (15/15m)
- **Request body:**
  ```json
  {
    "currentPin": "123456",
    "newPin": "654321"
  }
  ```
  _(`newPin` must be different from `currentPin` and both must be exactly 6 digits.)_
- **Success (`200 OK`):** Clears auth cookies and returns:
  ```json
  {
    "message": "PIN changed successfully. Please log in again."
  }
  ```
- **Errors:**
  - `400` — Validation error (e.g., `"New PIN must be different from the current PIN"`).
  - `401` — `"Incorrect current PIN"` or unauthenticated.
  - `404` — `"User not found"` (also returned if called by an admin, since admins do not have a `pinHash`).
  - `429` — Rate limit exceeded.
- **Frontend action:** Clear local tokens/state immediately and redirect to **Login**.

---

### 8.5 `GET /api/v1/users/me`

Returns the current authenticated user's document (works for `passenger`, `driver`, and `admin`). Sensitive fields (`pinHash`, `password`, invitation/reset token hashes & expiries, `adminTokenVersion`) are stripped automatically by `UserSchema.methods.toJSON()`.

- **Access:** Authenticated (any role) | **Limiter:** `globalLimiter` (200/15m)
- **Success (`200 OK`):** Notice the top-level key is **`user`** (not `data`!):
  ```json
  {
    "user": {
      "_id": "665f...",
      "name": "Ada Mensah",
      "email": "ada@troski.com",
      "role": "admin",
      "adminId": "TSK-ADM-000002",
      "adminRole": "OPERATIONS_ADMIN",
      "accountStatus": "active",
      "emailVerified": true,
      "phoneVerified": false,
      "profileImage": null,
      "lastLogin": "2026-12-25T10:00:00.000Z",
      "authProvider": "local",
      "createdAt": "2026-12-24T12:00:00.000Z",
      "updatedAt": "2026-12-25T10:00:00.000Z"
    }
  }
  ```
  _(For passengers/drivers, `phoneNumber` is present and `adminId`/`adminRole` are omitted.)_
- **Errors:** `401` `{ "msg": "Authentication Invalid" }`, `403` (for deactivated/suspended/pending admins).

---

## 9. Endpoint Reference: Admin Panel

There is **no public self-registration** for administrators.

### Admin Roles

- General `role`: `"admin"`
- Specific `adminRole`:
  - `"SUPER_ADMIN"` — Full control over inviting other administrators via `/admin/register`.
  - `"OPERATIONS_ADMIN"`
  - `"FINANCE_ADMIN"`
  - `"SUPPORT_ADMIN"`
- Human-readable ID format: `TSK-ADM-000001` (auto-generated via atomic MongoDB counter; used for display, records, and audit communication — **login uses email + password, NOT `adminId`**).

### First Super Admin Provisioning (Backend / Ops One-Time Script)

Not exposed as an HTTP endpoint. Set env vars (never commit credentials) and run:

```bash
MONGO_URL="<connection-string>" \
SUPER_ADMIN_NAME="Primary Admin" \
SUPER_ADMIN_EMAIL="superadmin@example.com" \
SUPER_ADMIN_PASSWORD="StrongPassword!123" \
ADMIN_FRONTEND_URL="https://your-admin-frontend.com" \
npx tsx scripts/bootstrap-super-admin.ts
```

- Refuses to overwrite or recreate if any `SUPER_ADMIN` or duplicate admin email already exists (exits with code `1`).
- Also repairs legacy `phoneNumber_1_role_1` unique indexes that treated missing admin phone numbers as `null`.

---

### 9.1 `POST /api/v1/auth/admin/register` (Invite Administrator)

Invites a new administrator without setting a temporary password. Sends an invitation email containing their generated `adminId`, assigned `adminRole`, and a **24-hour single-use link**:

`${ADMIN_FRONTEND_URL}/admin/accept-invitation?token=<rawToken>`

- **Access:** Authenticated **`SUPER_ADMIN`** only (`authenticateUser` + `authorizeRoles("admin")` + `authorizeAdminRoles("SUPER_ADMIN")`)
- **Limiter:** `apiLimiter` (15/15m)
- **Request body:**
  ```json
  {
    "name": "Ops Lead",
    "email": "ops@troski.com",
    "adminRole": "OPERATIONS_ADMIN"
  }
  ```
  _(No `password` or `adminId` field — any extra keys are stripped by Zod.)_
- **Success (`201 Created`):** Does **not** set cookies or return tokens (the inviting Super Admin stays logged in):
  ```json
  {
    "message": "Admin invitation sent successfully",
    "data": {
      "admin": {
        "_id": "665f...",
        "adminId": "TSK-ADM-000002",
        "name": "Ops Lead",
        "email": "ops@troski.com",
        "role": "admin",
        "adminRole": "OPERATIONS_ADMIN",
        "accountStatus": "pending",
        "invitationExpiresAt": "2026-12-26T10:00:00.000Z",
        "createdAt": "2026-12-25T10:00:00.000Z"
      }
    }
  }
  ```
- **Errors:**
  - `400` — Zod validation failed (invalid email, invalid `adminRole`, name too short/long).
  - `401` — Unauthenticated or revoked session.
  - `403` — Non-admin or non-`SUPER_ADMIN` caller.
  - `409` — `"An administrator account with this email already exists"`.
  - `429` — Rate limit exceeded.
  - `500` — `"ADMIN_FRONTEND_URL is not configured properly"` or `"Failed to send invitation email. Please try again later."` (pending DB record is automatically rolled back if email delivery fails).

---

### 9.2 `POST /api/v1/auth/admin/accept-invitation`

Consumes the single-use invitation token atomically, hashes the chosen password, activates the account, and marks email verified.

- **Access:** Public (requires valid invitation token) | **Limiter:** `apiLimiter` (15/15m)
- **Request body:**
  ```json
  {
    "token": "<raw-token-from-email-query-param>",
    "password": "StrongPassword!123"
  }
  ```
  _(Note: `confirmPassword` is **not** required or checked by the backend — validate password confirmation on the frontend before submitting. Admin password rules apply: 8–128 chars, uppercase, lowercase, number, special char.)_
- **Success (`200 OK`):** Does **not** log the admin in or set cookies:
  ```json
  {
    "message": "Invitation accepted successfully. You can now log in.",
    "data": {
      "admin": {
        "_id": "665f...",
        "adminId": "TSK-ADM-000002",
        "name": "Ops Lead",
        "email": "ops@troski.com",
        "role": "admin",
        "adminRole": "OPERATIONS_ADMIN",
        "accountStatus": "active"
      }
    }
  }
  ```
- **Errors:**
  - `400` — `"Invalid or expired invitation token"` (invalid, expired > 24h, already used, or concurrent second request), `"Invitation token and password are required"`, or password validation failure.
  - `429` — Rate limit exceeded.
- **Frontend action:** Display success confirmation (optionally showing their `adminId` and `adminRole`) and link/redirect to `/admin/login`.

---

### 9.3 `POST /api/v1/auth/admin/login`

Authenticates an active administrator using **email and password** (not `adminId`).

- **Access:** Public | **Limiter:** `apiLimiter` (15/15m)
- **Request body:**
  ```json
  {
    "email": "ops@troski.com",
    "password": "StrongPassword!123"
  }
  ```
- **Success (`200 OK`):** Sets HTTP-only signed `accessToken` (15m) and `refreshToken` (30d) cookies **and** returns:
  ```json
  {
    "message": "Admin login successful",
    "data": {
      "admin": {
        "_id": "665f...",
        "adminId": "TSK-ADM-000002",
        "name": "Ops Lead",
        "email": "ops@troski.com",
        "role": "admin",
        "adminRole": "OPERATIONS_ADMIN",
        "accountStatus": "active",
        "lastLogin": "2026-12-25T10:05:00.000Z"
      }
    },
    "accessToken": "<jwt>",
    "refreshToken": "<jwt>"
  }
  ```
- **Errors:**
  - `400` — Validation error or missing email/password.
  - `401` — `"Invalid credentials"` (unknown email, passenger/driver email, pending account with no password set, wrong password, or invalid existing session).
  - `403` — Checked **only after** password matches: `"Please accept your invitation before logging in"`, `"Account has been deactivated"`, or `"Account is suspended. Contact a Super Admin."`.
  - `423` — `"Account locked. Try again in X minutes."`.
  - `429` — Rate limit exceeded.
- **Frontend action:** Save `data.admin` in auth state and redirect to the Admin Dashboard. Gate Super-Admin-only UI controls on `admin.adminRole === "SUPER_ADMIN"`.

---

### 9.4 `POST /api/v1/auth/admin/forgot-password`

Initiates password recovery for an active administrator. Sends a **30-minute single-use link**:

`${ADMIN_FRONTEND_URL}/admin/reset-password?token=<rawToken>`

- **Access:** Public | **Limiter:** `apiLimiter` (15/15m)
- **Request body:**
  ```json
  {
    "email": "ops@troski.com"
  }
  ```
- **Success (`200 OK`):** Always returns this identical generic response whether the email belongs to an active admin, pending/deactivated/suspended admin, passenger/driver, or does not exist:
  ```json
  {
    "message": "If an eligible administrator account exists for that email, a password reset link has been sent."
  }
  ```
  _(If email delivery fails internally, the backend clears the generated token and still returns this generic `200` to prevent email enumeration.)_
- **Errors:**
  - `400` — Invalid email format.
  - `429` — Rate limit exceeded.
  - `500` — `"ADMIN_FRONTEND_URL is not configured properly"` (checked before DB lookup).

---

### 9.5 `POST /api/v1/auth/admin/reset-password`

Atomically consumes the single-use reset token, updates the password hash, clears lockout counters, increments `adminTokenVersion`, deletes all DB `Token` sessions, and clears auth cookies.

- **Access:** Public (requires valid reset token) | **Limiter:** `apiLimiter` (15/15m)
- **Request body:**
  ```json
  {
    "token": "<raw-token-from-email-query-param>",
    "password": "NewStrongPassword!456"
  }
  ```
  _(Note: `confirmPassword` is **not** required or checked by the backend — validate password confirmation on the frontend before submitting.)_
- **Success (`200 OK`):** Clears auth cookies and returns:
  ```json
  {
    "message": "Password reset successfully. Please log in again."
  }
  ```
- **Errors:**
  - `400` — `"Invalid or expired reset token"` (invalid, expired > 30m, already used, non-active account, or concurrent duplicate request), `"Reset token and new password are required"`, or password validation failure.
  - `429` — Rate limit exceeded.
- **Frontend action:** Clear local auth state/storage and redirect to `/admin/login`. All previously issued access and refresh tokens stop working immediately.

---

## 10. Integration Gotchas & Backend Notes

Keep these current codebase behaviors in mind during integration:

1. **Two error key names (`message` vs `msg`):** Auth controllers return `{ message }`, while Zod validation (`400`), auth middleware (`401`/`403`), rate limiters (`429`), and the global error handler return `{ msg }`. Normalize errors in your HTTP client with `body.message ?? body.msg ?? "Something went wrong"`.
2. **Passenger/Driver login & register omit `data`:** They return `{ message, accessToken, refreshToken }`, not user objects. Always call `GET /api/v1/users/me` after auth (its payload key is `{ user }`, not `{ data }`).
3. **Use `GET /api/v1/users/me` for Admin profile:** `GET /api/v1/auth/admin/me` is not mounted in the current router.
4. **No `confirmPassword` on backend:** `accept-invitation` and `reset-password` only validate `{ token, password }`. Enforce confirm-password matching client-side (or omit `confirmPassword` from the JSON payload).
5. **No `cors()` middleware in `src/app.ts` yet:** If the Admin Panel (or web client) runs on a different origin than the API and uses cookies (`credentials: "include"`), backend CORS must be configured with an explicit `origin` allowlist and `credentials: true` — or requests must go through a same-origin reverse proxy / Vite/Next.js dev proxy.
6. **Do not enable Google Sign-In on the Admin Panel:** `src/services/auth/google/googleAuth.service.ts` currently queries `User.findOne({ email })` without filtering out `role: "admin"`, and does not create a `DriverProfile` on first-time Google driver sign-up. Coordinate with the backend before enabling Google OAuth for drivers or admins on production.
7. **`change-pin` cookie clearing in production:** `DELETE /api/v1/auth/logout` and `POST /api/v1/auth/admin/reset-password` clear cookies with matching `secure`/`sameSite` attributes via `clearAuthCookies`, whereas `PATCH /api/v1/auth/change-pin` currently clears cookies with `{ httpOnly: true, expires: new Date(Date.now()) }`. Always clear any client-side auth state/tokens explicitly after `200` on `change-pin`.
8. **`forgot-pin` vs `admin/forgot-password` enumeration:** Passenger/driver `forgot-pin` returns `404 User not found` for nonexistent numbers, whereas `admin/forgot-password` always returns a generic `200`.
9. **Rate limits during QA/testing:** `apiLimiter` allows 15 requests per 15 min per IP and `otpRequestLimiter` allows 3 requests per 15 min per IP (plus 3 DB OTPs per identifier+purpose per 15 min). Surface `429` messages clearly in the UI and disable double-clicks on submit/resend buttons.

---

## 11. End-to-End Flow Diagrams

### Passenger & Driver Signup / PIN Recovery

```mermaid
flowchart LR
  A["Enter details"] --> B["POST .../request-otp (SMS) or request-email-otp"]
  B --> C["User enters 6-digit OTP"]
  C --> D["POST .../register (details + pin + otpCode)"]
  D --> E["GET /api/v1/users/me"]
  E --> F{"Role?"}
  F -->|passenger| G["Passenger Home"]
  F -->|driver| H["GET /api/v1/driver/status"]
  H -->|isDispatchable = true| I["Driver Map"]
  H -->|incomplete/rejected/pending| J["Onboarding / Status Screen"]
```

### Admin Onboarding & Password Reset

```mermaid
flowchart LR
  S["SUPER_ADMIN: /admin/team/invite"] --> R["POST /api/v1/auth/admin/register"]
  R --> E["Email with /admin/accept-invitation?token=... (24h)"]
  E --> A["New Admin: /admin/accept-invitation"]
  A --> AP["POST /api/v1/auth/admin/accept-invitation"]
  AP --> L["/admin/login -> POST /api/v1/auth/admin/login"]
  L --> M["GET /api/v1/users/me -> Dashboard"]
  L -. Forgot password .-> FP["/admin/forgot-password -> POST .../forgot-password"]
  FP --> RE["Email with /admin/reset-password?token=... (30m)"]
  RE --> RP["/admin/reset-password -> POST .../reset-password"]
  RP --> L
```
