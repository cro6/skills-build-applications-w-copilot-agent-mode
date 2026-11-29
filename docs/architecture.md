# OctoFit Tracker architecture

OctoFit Tracker is a three-tier application for a school fitness program. The starter code includes API contracts and intentionally incomplete implementation points so you can use GitHub Copilot agent mode in a test-driven loop.

![Three-tier OctoFit architecture](../.github/images/octofit-architecture.svg)

## Tier boundaries

- **Presentation tier**: React 19, Vite, React Router, Bootstrap, and a shared API client in `octofit-tracker/frontend/src`.
- **Logic tier**: Express and TypeScript routes/services in `octofit-tracker/backend/src` expose `/api/*` behavior on port `8000`.
- **Data tier**: Mongoose models and seed data in `octofit-tracker/backend/src/models` and `src/scripts/seed.ts` persist to MongoDB on port `27017`.

## Ports and environment rules

- MongoDB: `27017`
- Express API: `8000`
- Vite frontend: `5173`
- The browser calls relative `/api` paths. Vite proxies them to `http://localhost:8000`, so the unauthenticated API port stays private in Codespaces. `VITE_API_BASE_URL` can override the base URL.

## API contract

| Capability | Method and path | Expected behavior |
| --- | --- | --- |
| Activity tracking | `GET /api/activities`, `POST /api/activities` | List and create valid activity records. POST accepts `userId`, `teamId`, `type`, and `minutes`; `userId` and `teamId` must be well-formed IDs for an existing user and team; otherwise respond with a deliberate 4xx (never a 500 from a cast error). A created activity stores the submitted `user`, `team`, `type`, and `minutes` plus computed `points` and `occurredAt`. |
| Teams | `GET /api/teams`, `POST /api/teams` | List and create teams with members. Created and listed teams keep the submitted `name` and `mascot`. Reject a team without a name with `400`. |
| Leaderboard | `GET /api/leaderboard` | Return teams ordered by the sum of their activity points, highest first. Each entry has `teamName`, `totalPoints`, and a 1-based `rank`. |
| Workout suggestions | `GET /api/workouts/suggestions/:userEmail` | Recommend workouts from recent activity patterns for the matching seeded user's email address. The first suggestion's `focus` matches that user's goal or recent activity, with a `reason` explaining why. An email with no matching user returns a deliberate 4xx (for example, `404`). |

## Implementation decisions

Record your plan here before editing code.

- Presentation tier decision: React owns route rendering and user-facing state only. It should use the shared API client in `octofit-tracker/frontend/src/api/client.ts`, render loading, success, empty, and accessible error states, and keep data transformations out of components. Use React Router for the four capability routes and Bootstrap for presentation.
  - Technical choices: implement the shared fetch wrapper first, then one small capability view at a time using existing component patterns.
  - Smallest safe implementation order: activities, teams, leaderboard, then workout suggestions with the seeded Mona email request.

- Logic tier decision: Express and TypeScript own request validation, HTTP responses, and orchestration of Mongoose operations. Routes should remain thin under `/api/`, while explicit service functions own the activity, team, leaderboard, and workout business behavior.
  - Technical choices: return deliberate 4xx responses for bad IDs and missing records, never allow Mongoose cast errors to become 500 responses, and keep Mongoose validation in schemas rather than services.
  - Smallest safe implementation order: team validation and creation, activity reference/ID validation and creation, leaderboard aggregation/ranking, then personalized workout selection.

- Data tier decision: MongoDB and Mongoose own persisted records and schema-level validation for users, teams, activities, and workouts. Seed data should use stable upserts and preserve unrelated records and any existing user data.
  - Technical choices: require meaningful user, team, activity, and workout fields; default team membership to an empty array; reconcile Mona's previous team membership when her demo fixture moves to Octocats.
  - Smallest safe implementation order: add and verify the four Mongoose schemas, then implement the idempotent seed fixture reconciliation.

- Activity tracking approach: Store `user`, `team`, `type`, `minutes`, computed `points`, and `occurredAt` only after validating ObjectIds and confirming that both references exist. List existing activities in the API. Reject empty or malformed creates with a 4xx response.

- Team management approach: Require a team name and mascot, default `members` to an empty array, and expose team members in both create and list responses. Keep name validation in the team schema and creation response behavior in the API/service layer.

- Leaderboard approach: Aggregate activity `points` by team and sort descending. Return `teamName`, `totalPoints`, and a 1-based `rank`; do not rank teams with no activities ahead of populated entries.

- Workout suggestions approach: Resolve the seeded or test-created user by email, prefer a workout matching the user's fitness goal or recent activity pattern, and include a reason that explains the match. Return a deliberate 4xx for an unknown email.

## Test plan

Record the commands you run and what each failure means.

- **Data-tier command:** `npm run test:data --prefix octofit-tracker/backend`
- **API command:** `npm run test:api --prefix octofit-tracker/backend`
- **Frontend command:** `npm test --prefix octofit-tracker/frontend`
- **After Mongoose schemas:** run `npm test --prefix octofit-tracker/backend`. The data suite should pass its user, team, activity, and workout validation cases; the seed case should remain passing or fail only until seed reconciliation is implemented.
- **After seed reconciliation:** run `npm test --prefix octofit-tracker/backend`. The complete backend suite should now pass the data-contract seed test, including retention of unrelated records and Mona's Octocats membership.
- **After team and activity services/routes:** run `npm test --prefix octofit-tracker/backend`. The API suite should pass team creation/listing and activity create/list invalid-ID and missing-reference cases.
- **After leaderboard implementation:** run `npm test --prefix octofit-tracker/backend`. The API suite should pass the descending point totals and 1-based ranking assertions.
- **After workout suggestion implementation:** run `npm test --prefix octofit-tracker/backend`. The API suite should pass personalized Mona and Hubot suggestions and the unknown-email 4xx case.
- **After the shared API client and presentation views:** run `npm test --prefix octofit-tracker/frontend`. The frontend suite should pass route rendering, fetched data, Mona's encoded workout request, loading states, empty states, and accessible error alerts.
- **After each backend tier step:** run `npm run build --prefix octofit-tracker/backend` to catch TypeScript and service/route integration errors.
- **After frontend implementation:** run `npm run build --prefix octofit-tracker/frontend` to verify the React and Vite integration.
