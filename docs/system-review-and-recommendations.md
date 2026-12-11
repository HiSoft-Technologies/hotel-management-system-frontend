# Hotel Management System: Review Findings and Recommendations

**Scope:** Read-only review of the frontend repository (`hotel-management-system-frontend`) and its sibling Laravel API repository (`hotel-management-system-backend`). Findings describe what is visible in source code; database state, deployed configuration, and production behavior were not inspected.

## Executive summary

The project has a broad set of hotel workflows and backend role policies, but the frontend and backend are not yet aligned into a dependable department-scoped system. The main risks are access to cross-department data, inconsistent transaction verification, incomplete edit/delete actions, partial or misleading lists, and financial/workflow calculations that need agreed business rules.

Recommended direction:

1. Treat department membership and role permissions as separate concepts. Staff belong to one department; their role determines what they can do there.
2. Enforce department scope and record-level permissions in the backend, then make the frontend navigation reflect those permissions.
3. Keep financial records auditable: separate capture from approval, correct records with a reason, and use void/cancel instead of erasing transaction history.
4. Agree on calculation rules for gym subscriptions, bar units, checkout penalties, revenue, expenses, and profit before implementing reports.
5. Resolve the API/UI mismatches and pagination defects before relying on reports or operational counts.

## Recommended access rules

| Role | Suggested access |
|---|---|
| Admin | All departments, staff accounts, settings, and lodge-wide reports. |
| Department staff | Read and capture records in their assigned department. No access to other departments. |
| Department manager | Department staff access, plus department-level review and correction. |
| Accountant | Read financial records and reports across departments. No operational record edits by default. |

Additional rules:

- Remove the ordinary `general` department as a cross-department access shortcut. If a genuine shared-services role is needed, define it explicitly and give it only the required modules.
- Avoid a global approver role unless the lodge specifically needs one. Prefer department-level review. A person should not count as an independent approver of their own transaction.
- Only admins should create users, assign roles/departments, disable accounts, and change access.
- Check account status during login and revoke or reject sessions for inactive/locked/disabled users.
- Department scoping must apply to collection queries and record lookups, not just to permission to call the endpoint.
- Hide or disable unavailable navigation/actions in the frontend for usability, while keeping backend authorization authoritative.
- Prefer void/cancel with reason and audit history for transactions and guest operations. Restrict permanent deletion to safe configuration records and admin-only cases.

## Findings and suggested solutions

### 1. Access control and account management

| Finding | Evidence / impact | Suggested solution |
|---|---|---|
| Department policies authorize resource types but list queries are not department-filtered. | The policy checks `viewAny`; controllers such as bar, pool, room, and restaurant then query the whole model collection. An authorized role can receive records outside its department when its policy grants access. | Add a shared department-scope mechanism to collection queries and record binding. Test list, show, update, and delete across two departments. |
| `approver` and `accountant` have broad read and update access. | `RoleBasedPolicy` grants both roles cross-department reads and writes. | Limit accountant to financial read/report permissions. Make approvals department-scoped unless a documented central approval workflow is required. |
| `general` grants broad department access to user/capturer roles. | `inDepartment()` returns true for any resource when a user department is `general`. The account form defaults new users to `general`. | Remove this implicit wildcard. Require a real department or create a narrow, explicit shared-services permission. |
| Dashboard data is global for every authenticated user. | Dashboard endpoint returns arrivals, departures, occupancy, active guests, names, rooms, and calendar events without role policy or department filtering. | Return role-appropriate summary data. Keep guest-identifying details restricted to rooms/admin roles. |
| Frontend navigation is the same for every account. | Sidebar always renders all department links and Users; dashboard layout has no role guard. | Filter links and page actions using the authenticated user’s permissions. Keep backend restrictions in place. |
| Account status does not appear to affect login. | Login uses `Auth::attempt()` without checking the user’s `status`. | Reject inactive/locked/expired/disabled accounts and revoke existing tokens when disabling an account. Define expiry semantics. |
| User validation FormRequests return `true` for authorization. | `StoreUserRequest` and `UpdateUserRequest` themselves do not enforce admin access. User controller policy currently supplies that protection, but relying on only one layer is easy to break during reuse. | Keep controller policy checks and consider centralizing account-management authorization so future routes cannot bypass it. |
| Role labels do not map cleanly to lodge responsibilities. | Current roles are `admin`, `user`, `capturer`, `approver`, and `accountant`; policy grants are broad and not shown in UI. | Adopt the simpler matrix above and document exact allowed actions per module. |

### 2. Verification, audit trail, and CRUD actions

| Finding | Evidence / impact | Suggested solution |
|---|---|---|
| Bar transactions are marked verified by the same user who captured them. | Bar sale and purchase `store()` set both `captured_by` and `verified_by` to the authenticated user. This bypasses separation of duties. | Set `verified_by` to null on capture; add an explicit department manager/approver action with timestamp and audit trail. |
| Restaurant sales also self-verify at creation. | Restaurant sale controller assigns the current user to both `sale_by` and `verified_by`. | Separate sale capture and verification; decide whether a manager approval is required before a sale counts as verified revenue. |
| Frontend action menus are placeholders. | Restaurant, bar, gym, and pool show More buttons without handlers; backend has resource update/delete methods for many of these. | Add explicit Edit, Void/Delete, and Verify actions where appropriate. Use confirmation and reason capture for irreversible or financial changes. |
| Frontend exposes only partial CRUD. | Rooms can be created, but not edited/deleted. Many appointment/session/booking lists only allow create. | Define per-resource lifecycle rules and expose the supported actions. Don’t offer backend operations until corresponding UI and audit behavior exist. |
| Room-type deletion may fail when rooms reference it. | Migration uses `restrictOnDelete`; UI offers deletion and only surfaces the API error. | Prevent deletion while in use or support archive/deactivation. Explain the constraint in the UI. |
| Guest deletion is allowed by the rooms policy but guest references use restrictive foreign keys. | Delete may fail for guests with check-in history; deleting history is undesirable for audit. | Remove routine guest deletion; support merge/archive or privacy-safe deactivation with audited handling. |
| Record edits can alter attribution/verification fields. | Several update request rules accept fields such as `captured_by`, `verified_by`, `sale_by`, or `checkin_by`. | Set attribution server-side and restrict verification fields to explicit approval operations. Keep immutable audit history. |
| Some operational state changes are only performed on create. | Check-in sets a room occupied and check-out sets it available. Update/delete paths do not visibly reconcile room status. | Put room lifecycle changes in transactions/domain services and cover create, edit, cancel, and delete transitions. Prefer cancel/reopen flows to hard deletion. |

### 3. Data completeness, pagination, and UI behavior

| Finding | Evidence / impact | Suggested solution |
|---|---|---|
| Checkout active-guest calculation uses only page one of check-ins and check-outs. | Both API calls default to 15 records; the UI filters only those returned rows. Guests can be omitted or incorrectly shown as active. | Add a backend endpoint for active check-ins, or fetch all pages consistently and calculate server-side. |
| Room guest display uses only the first page of check-ins/check-outs. | Rooms page fetches default paginated lists and derives occupied guest names from them. Rooms with older active stays can show no guest or a wrong one. | Return active guest/check-in details with the rooms response or use a dedicated active-stays endpoint. |
| Restaurant/bar use one page state for multiple tabs. | Switching tabs retains page number; a tab with fewer pages can look empty while it has records on page one. | Keep page state per tab or reset page on tab switch. Use consistent page-size parameters. |
| Conference calendar uses only currently loaded paginated bookings and is fixed to the current month. | Bookings on other pages/months do not appear in calendar. Selecting dates/months is unavailable. | Add month/date-range query and navigation; don’t infer complete calendar coverage from a paginated list. |
| Gym subscription status is calculated only from end date. | A future start date can still display “Active.” | Use both start and end date, plus a clear boundary rule and timezone. |
| Conference booking status is based only on date. | On the booking date, it remains “Today” even after the end time. | Compare date and event time to local current time; consider booked, in progress, completed, cancelled states. |
| Export buttons have no behavior. | Visible in bar, restaurant, gym, and pool pages without click handlers. | Implement a real export scoped to the user’s permissions, or remove the buttons until supported. |
| Header search, notifications, and settings appear decorative. | No state or event handlers found for those controls. | Connect them to defined features or remove/disable them so they don’t imply working functionality. |
| “Remember Me” has no effect; “Forgot Password?” points to `#`. | Login form stores the checkbox but does not use it; no reset flow is linked. | Implement session-duration choice and password reset, or remove those controls. |
| Authentication state relies on local profile data until an API request fails. | The dashboard layout does not appear to refresh `/user` before rendering. | Validate session on app load and clear state when invalid; treat local storage as display cache only. |
| Reference lists are loaded in full into client state. | Guests, room types, spa services, gym subscription types, and restaurant menus use `per_page=500`/fetch-all patterns. | Use server-side search and pagination for large datasets; avoid assuming 500 is a permanent upper bound. |

### 4. Data contract and validation mismatches

| Finding | Evidence / impact | Suggested solution |
|---|---|---|
| Gym form asks for `end_date` and `charge`, but backend ignores them. | Backend derives charge and end date from subscription type. UI gives users the impression those fields are authoritative. | Either remove those inputs and explain the calculation, or change the business model/API so permitted overrides are validated and persisted. |
| Gym duration is always calculated in months. | Controller uses `addMonths(duration)` despite `charge_period` supporting session/daily/weekly/monthly/annually. | Define duration unit separately from billing period and implement each supported period explicitly. |
| Restaurant sale price input is ignored. | Backend replaces posted price with the menu’s current price. Historical price changes/discounts cannot be recorded accurately. | Snapshot the sold price on each sale; define whether discounts, quantities, and tax are needed. Remove misleading input if overrides are prohibited. |
| Bar `unit` meaning is unclear and used as a numeric multiplier. | Total is `quantity × unit × price_per_unit`; UI shows a numeric unit field but doesn’t explain semantics. | Define product/pack/unit model (e.g. bottles per case, volume per unit) and name fields accordingly. Validate calculations with bar staff. |
| `general` and `spa` enum values rely on later migrations. | Initial enum has `general` and `spar`; later migration changes `spar` to `spa`. | Verify the deployed DB migration level and add migration-state checks to deployment procedures. |
| Restaurant menu `dessert` relies on later migration. | Initial DB enum has `dissert`; validation/frontend use `dessert`. | Ensure migration is applied and add a schema/API contract test for every enum value. |
| Restaurant sales and purchases have a sale/purchase `page` API but their tab state is coupled. | Not a field-shape mismatch, but can expose wrong data after tab switching and pagination. | See pagination finding above and test each tab independently. |
| Backend validation errors may be rendered poorly. | API wrapper extracts only `message`; Laravel validation responses commonly provide field-level `errors`. | Parse and show field-level errors so users can correct bad input. |
| Some frontend numeric-required checks reject zero. | Truthiness checks reject `"0"`, while many backend numeric rules allow zero. | Validate numeric range explicitly and distinguish “unset” from zero. Decide which fields truly require positive values. |
| Guest check-in captures only a subset of the guest schema. | UI omits middle name, ID type, addresses, and next-of-kin phone/address even though backend supports them. | Add required operational fields to guest capture or clearly defer them to a later guest profile workflow. |
| Frontend data types are permissive/incomplete in places. | Several `User` fields are optional strings; pages rely on shape assumptions. | Generate or contract-check API types, including nullable fields, number serialization, and resource envelopes. |

### 5. Booking, check-in/out, and calculation rules

| Finding | Evidence / impact | Suggested solution |
|---|---|---|
| New check-in creates the guest before the check-in. | If check-in creation fails, an unused guest record remains. | Use a backend transaction that creates/links guest and check-in atomically, or provide a safe retry/cleanup flow. |
| Room availability can race under concurrent check-ins. | API validates room existence but the inspected request does not ensure it is still available; two requests may book the same room. | Enforce room availability atomically in a database transaction with row locking/unique active-stay rule. |
| Check-in accepts client-supplied room status and pricing-related fields. | A user with create rights can potentially submit a non-available occupancy status when creating a room; check-in base rate is client supplied if present. | Restrict room creation/status transitions by role. Derive price from server-side room type and store an intentional historical snapshot. |
| Check-in default nights use rounded milliseconds between parsed dates. | Date-only parsing and DST/timezone changes can produce unexpected day counts; invalid/reversed ranges silently become one night in the UI. | Calculate calendar-day difference in local business timezone and validate checkout is after check-in on the server. |
| Checkout penalty hourly rate uses the room’s nightly base rate. | Backend sets `rate_per_hour` equal to `roomType.base_rate`. | Agree on the actual penalty rate and calculation basis (flat fee, fraction of nightly rate, grace period, maximum). Store the policy/version used. |
| Penalty record can be created without a late checkout. | Backend calculates zero hours/charge for an on-time checkout if called directly; endpoint does not visibly reject or deduplicate. | Create penalties only for eligible late checkouts, enforce a unique penalty per checkout, and handle retries idempotently. |
| Checkout and penalty are separate API calls. | Checkout succeeds before penalty call; if penalty fails the UI reports overall failure although checkout is already complete. | Make checkout plus optional penalty atomic on backend or return a partial-success status the UI can explain and recover. |
| Late detection is string comparison in frontend. | String comparison works for fixed ISO date/time formats but depends on consistent values/timezone and does not include a grace period. | Compute lateness in one authoritative backend rule using local lodge timezone and configured grace period. |
| Check-out request allows any existing check-in ID. | Validation does not visibly require the check-in to be active or prevent duplicate checkout. | Enforce one checkout per active stay and protect the transition transactionally. |
| Conference booking stores planned and actual times but creation copies planned times into actual times. | UI sends start/end as both schedule and entry/exit times, which makes actual usage look known before it occurs. | Keep scheduled times separate from actual check-in/out times; capture actual use when the event happens. |
| Conference overrun fields are accepted but not visibly calculated. | Schema has `hours_exceeded` and `exceeding_penalty`, but create flow sets neither and no calculation was found in the inspected controller. | Define and implement overrun calculation, rounding, grace period, and billing; otherwise remove unused fields. |
| Spa appointment charge may be overridden independently of the service charge. | Backend accepts optional charge and does not visibly derive it from selected service; frontend defaults it from service but may allow edits. | Define whether service price is fixed or appointment-level override; snapshot price at booking and retain audit information. |

### 6. Financial reporting and data quality

| Finding | Evidence / impact | Suggested solution |
|---|---|---|
| There is no general expense ledger or hotel-wide profit calculation. | Existing purchases cover restaurant and bar; gym asset maintenance is separate; other departments and shared costs have no common expense contract. | Create a common expense ledger with department, category, amount, date, supplier/reference, captured/approved users, status, and audit history. |
| “Sales” do not necessarily represent complete department revenue. | Restaurant sale records have no quantity and use menu price; room revenue is implied by rates/nights; gym, spa, pool, hall revenue have different shapes. | Define revenue recognition and report period for each department, including refunds, discounts, taxes, outstanding balances, and payments. |
| Purchases/expenses and sales may be counted inconsistently. | Restaurant food purchases, bar purchases, gym asset maintenance, and asset acquisition values are stored in separate resources with different meanings. | Classify expenses consistently; distinguish operating expense, inventory purchase, capital asset, and maintenance to avoid double counting. |
| Monetary values use mixed storage precision. | Several migrations use `double`, while restaurant food purchases and penalties use `decimal`. | Use fixed-precision decimal/minor currency units consistently and document currency. Reconcile historical data before reporting. |
| No transaction audit log was found in reviewed resources. | Editable transaction resources update fields directly; no visible before/after history or reason record. | Add append-only audit events for create, verify, edit, void, and correction, including actor and timestamp. |
| Currency is hard-coded as MWK in the frontend. | Every price label is rendered as MWK, while no currency configuration was found in the reviewed API contract. | Confirm lodge currency and centralize formatting/configuration. Store currency explicitly if multi-currency is possible. |

### 7. Database and deployment checks

- Confirm all migrations are applied in the actual database, especially department and menu-type enum changes.
- Check that production secrets, cookie security, allowed origins, and Sanctum/CORS settings match the frontend deployment origin.
- Confirm the backend URL/proxy setup: frontend API calls use relative `/api`, so the Next.js deployment must proxy/rewrite requests to Laravel.
- Verify the account seeder is not being run in production unintentionally. It creates a known administrator credential and nine factory users; seeding behavior should be restricted to controlled environments.
- Confirm whether the backend’s MySQL-specific room floor SQL matches the configured database driver. The query uses `SUBSTRING_INDEX` and `FLOOR`, which is not portable to SQLite/PostgreSQL.
- Ensure API resources and pagination envelopes remain stable; the frontend expects Laravel-style `data` and `meta` shapes.
- Check the actual database before concluding which users or test records exist. Source seeders do not establish production state.

## Suggested implementation order

1. **Agree on business rules:** role matrix, department list, approver scope, status meanings, gym billing periods, bar units, late checkout fee, and profit definition.
2. **Close access-control gaps:** backend department scoping, dashboard permissions, user status enforcement, and authorization tests.
3. **Protect operational state:** transactional check-in/out, room status reconciliation, duplicate prevention, and audit history.
4. **Align data contracts:** enum migrations, gym and restaurant pricing behavior, validation error handling, and generated/verified types.
5. **Complete workflows:** implement the intended edit/verify/void actions and remove placeholder buttons.
6. **Fix reporting foundations:** pagination/calendar data completeness, consistent financial precision, expense ledger, and agreed revenue rules.
7. **Verify with scenarios:** bar user cannot read pool data; pool user cannot read bar data; inactive user cannot log in; unverified transactions do not appear as approved; checkout retry does not duplicate records; reports reconcile to source transactions.

## Limits of this review

This document is based on repository source code only. It does not confirm the running system’s database contents, applied migrations, environment variables, deployment proxy, installed dependencies, current browser behavior, or the exact permissions of existing accounts. Those require inspection of the deployed environment and controlled workflow checks.
