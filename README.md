# Su4u

Su4u is a modern Sudoku web application built with React and TypeScript. The current application provides generated puzzles, notes, immediate answer feedback, a timer, theming, public information pages, and an initial authenticated dashboard flow.

The project is being developed toward **Su4u Professional V1**: a reliable guest-first Sudoku experience with validated difficulty levels, local and cloud persistence, personal statistics, a Daily Sudoku calendar, bilingual content, and comprehensive automated testing.

## Live demo

The current version is deployed on GitHub Pages:

**[Open Su4u](https://xjulaies.github.io/Su4u)**

GitHub Pages is the current deployment target, not a permanent product constraint. The application is expected to move when its future backend and hosting requirements are implemented.

## Project status

Su4u is under active development. The current codebase is a partial implementation of the Professional V1 product specification.

### Available now

- Public home, rules, history, game, about, and imprint pages
- Shared responsive layout with navigation and footer
- Light and dark themes
- Generated `Easy`, `Medium`, and `Hard` Sudoku boards
- Unique-solution puzzle generation
- Cell selection with row, column, box, and matching-value highlighting
- Number input with locked correct entries and completed-number controls
- Notes mode with automatic peer-note cleanup after correct entries
- Immediate incorrect-answer feedback
- Active game timer, manual pause and continue, automatic pause when the browser tab is hidden, and completion detection
- Automatic local saving of the current puzzle, entries, notes, selection, and active time. Returning to the game restores it paused until Continue is pressed. A visible warning appears when game saves fail.
- Game saves use browser Web Locks to serialize writes across tabs. A tab with an outdated save stops writing and shows a conflict message. Browsers without Web Locks show the save-failure warning and keep gameplay available.
- If an existing save cannot be loaded or has an unsupported format, it is preserved and autosaving is disabled for that session. The recovery message offers a reload to retry and explains that the temporary game will be discarded.
- Responsive mobile game controls with a full-width Sudoku board
- New Game dialog with difficulty selection, same-puzzle restart, and progress confirmation
- Completion dialog with a same-difficulty next-game action
- Clerk sign-in and sign-up
- Protected dashboard route with a placeholder dashboard
- Vitest unit and integration tests with V8 coverage thresholds
- Playwright end-to-end tests across desktop and mobile browser engines
- GitHub Pages deployment

### Professional V1 target

- Guest-first play without mandatory registration
- Logically rated, uniquely solvable puzzles that never require guessing
- Normal mode and a separate three-hint mode
- Complete keyboard gameplay
- Pause, restart, give-up, and active-game lifecycle
- One locally saved active guest game
- Optional account synchronization across devices
- Personal statistics and best times by difficulty and mode
- One shared Daily Sudoku per date with a public archive calendar
- Authenticated dashboard and account deletion
- English and German localization
- Responsive mobile, tablet, and desktop support
- Automated unit, integration, end-to-end, and regression tests
- Graceful operation during temporary backend or network failures

Public leaderboards, streaks, advertising, analytics, monetization, native apps, PWA installation, `Very Hard`, and `Extreme` difficulty are not part of Professional V1.

## Product and contribution documentation

- [`SPEC.md`](./SPEC.md) is the source of truth for product behavior, requirements, implementation status, and acceptance criteria.
- [`AGENTS.md`](./AGENTS.md) defines mandatory architecture, planning, testing, quality, and collaboration rules for coding agents.
- This README provides the human-facing project overview and setup instructions.

Every new feature must be planned and explicitly approved before implementation. The plan must cover scope, architecture, expected files, testing, risks, and relevant alternatives.

## Tech stack

- React 19
- TypeScript 6
- Vite 8
- Tailwind CSS 4 through `@tailwindcss/vite`
- CSS Modules for the Sudoku game UI
- TanStack Router with file-based routing and automatic code splitting
- Clerk through `@clerk/react`
- ESLint 10

## Architecture

Su4u combines a feature-based structure with Atomic Design.

```text
src/
  assets/
  features/
    about/
    auth/
    dashboard/
    game/
    history/
    home/
    impressum/
    rules/
  routes/
  settings/
  shared/
    atoms/
    lib/
    molecules/
    templates/
```

Responsibilities:

- `features/*` contains feature-specific UI, state, and domain behavior.
- `shared/*` contains genuinely reusable cross-feature building blocks.
- `routes/*` contains TanStack Router route definitions.
- `settings/*` contains centralized application content and settings.
- `src/routeTree.gen.ts` is generated by TanStack Router and must not be edited manually.

Atomic Design file suffixes:

- `.atm.tsx` for atoms
- `.mol.tsx` for molecules
- `.org.tsx` for organisms
- `.tpl.tsx` for templates

## Current Sudoku implementation

The current generator:

1. Creates an empty 9x9 grid.
2. Produces a valid solved grid through backtracking.
3. Removes cells in randomized order based on the selected difficulty.
4. Retains a removal only when the puzzle still has exactly one solution.
5. Converts the puzzle and solution into the UI board model.

The current difficulty rating is primarily based on the number of removed cells. Professional V1 requires a deterministic logical solver that rates puzzles by the techniques needed to solve them. A clue-count-only rating is not sufficient for the target product.

`useSudokuGame` coordinates reducer-managed board state, selection, notes mode, timer, difficulty, number entry, board generation, restart behavior, completion state, and derived game progress.

### Local game identity and results

- Each newly generated game receives a UUID. Puzzle IDs encode the original givens and solution with a `free-v1` prefix; player entries and notes do not change puzzle identity. Puzzle version `1` describes this identity format, not a logical difficulty certification.
- The pure reducer receives IDs and timestamps from the browser boundary. It tracks new incorrect entries, current-attempt time, cumulative active time across restarts, mode, and hints used. Current gameplay creates normal-mode games with zero hints; hint selection and Daily metadata remain unimplemented.
- Restarting an unfinished game keeps its ID and original start timestamp, resets its attempt timer and mistake/hint counters, and preserves cumulative active time. Replaying a completed puzzle receives a new game ID.
- Completion creates one terminal result per game ID. Replacing an unfinished game records it as `givenUp`; replacing a completed game preserves its existing result. Pause, navigation, cancellation, and reload never create give-up results.
- Storage schema `3` marks the entire `su4u.active-game` envelope as `owner: "guest"`, covering the mutable game and separate compact result ledger. The guest loader rejects missing or non-guest ownership in schema `3`, and conflicting explicit ownership in older schemas. Rejected saves stay untouched and use the existing load-failure behavior. A single write commits progress and results under the existing cross-tab lock and snapshot check. No results are silently pruned; exhausted browser storage uses the existing save-failure feedback.
- Schema `1` saves migrate in memory, retain their board and attempt time, and upgrade on the next successful locked save. Migration IDs are deterministic. Unknown original start times, cumulative active time, historical mistake totals, and legacy completion timestamps remain `null`; migration does not reconstruct missing history. Completed legacy games produce one imported result.
- Schema `2` saves retain their game identities, counters, and result history and acquire the guest marker on the next successful save. Current local gameplay stays guest-owned when signed in; signing in does not automatically transfer it to an account.
- Protected route content is mounted within an `AccountSession` boundary keyed by Clerk user and session IDs. Switching either identity resets component-local state; signing out or losing a complete authentication state unmounts private content. This boundary does not change guest storage. Future account request caches must also be scoped to their owner and cleared separately.
- Dashboard aggregation, guest transfer, cloud synchronization, and a dedicated give-up control remain separate work. The ownership marker identifies local guest data and does not provide server-side authorization. Future statistics must exclude unknown metrics from averages rather than treating them as zero.

## Routing

TanStack Router provides file-based routing.

Current public routes:

- `/`
- `/rules`
- `/history`
- `/game`
- `/about`
- `/impressum`
- `/sign-in/$`
- `/sign-up/$`

Current protected route:

- `/dashboard`

`src/routes/_authenticated.tsx` is a pathless protected layout. It waits for Clerk on account routes, renders the dashboard only for signed-in users, and redirects signed-out visitors to sign-in. The public router and Sudoku game render while Clerk initializes or when it is unavailable.

Professional V1 will add a public Daily route, account settings, and a dedicated not-found experience.

## Authentication

The application uses `@clerk/react` consistently for:

- `ClerkProvider`
- `Show`
- `UserButton`
- `SignIn`
- `SignUp`

Do not mix `@clerk/react` with `@clerk/clerk-react`; they provide separate contexts.

Set this variable to enable account features:

```text
VITE_CLERK_PUBLISHABLE_KEY=...
```

Environment files and secrets must never be committed. Agents may not create or edit environment files without explicit approval.

## Local development

### Prerequisites

- Node.js 22
- npm
- A Clerk publishable key for the configured authentication flow

### Install

```bash
npm install
```

### Configure authentication

Guest play works without a Clerk key. To test sign-in, sign-up, or the authenticated dashboard, provide `VITE_CLERK_PUBLISHABLE_KEY` through the local Vite environment.

### Start the development server

```bash
npm run dev
```

### Create a production build

```bash
npm run build
```

### Run ESLint

```bash
npm run lint
```

### Preview the production build

```bash
npm run preview
```

## Testing status

Automated testing is configured and mandatory for functional changes. The current foundation covers central Sudoku generation, reducer and hook behavior, component interactions, and the public game flow. Broader Professional V1 coverage will grow with each feature.

The test stack uses:

- Vitest for unit and integration tests;
- React Testing Library and `user-event` for user-facing component behavior;
- jsdom for DOM-based component tests;
- V8 coverage with strict thresholds for central game logic; and
- Playwright for Chromium, Firefox, WebKit, Mobile Chrome, and Mobile Safari flows.

Run the deterministic test suite:

```bash
npm test
```

Run tests in watch mode:

```bash
npm run test:watch
```

Run tests with coverage thresholds:

```bash
npm run test:coverage
```

Install Playwright browser binaries once per development environment:

```bash
npx playwright install
```

Run end-to-end tests:

```bash
npm run test:e2e
```

Run coverage and end-to-end tests together:

```bash
npm run test:all
```

The end-to-end command builds and previews the production application locally. Guest gameplay tests run with or without a Clerk publishable key.

## Branch workflow

1. Switch to `main`, sync it with `git pull --ff-only`, and create a branch for the task.
2. Push the branch and open a pull request targeting `main`. Each branch push runs **Build and check**, which runs ESLint, tests with coverage, and the production build.
3. If `main` has moved, update your branch from `main` and push again. Squash-merge the pull request once the checks pass.
4. Switch back to `main` and run `git pull --ff-only` before starting the next task.

To enforce the merge gate, require pull requests and the **Build and check** status on `main` after the check has run on a branch.

## Current deployment

The current GitHub Pages deployment uses the `/Su4u` project base path.

```ts
// vite.config.ts
base: "/Su4u";
```

```ts
// src/App.tsx
basepath: "/Su4u";
```

Clerk authentication URLs currently use the same base path. Pushes to `main`, including pull request merges, run the branch checks and the Playwright suite. Once all checks pass, the workflow copies `dist/index.html` to `dist/404.html` for SPA fallback behavior and publishes `dist` through GitHub Pages.

Deployment-specific paths must remain separate from Sudoku domain behavior so the application can migrate to different hosting when a backend is introduced.

## Quality requirements

Before a functional task is complete, all relevant checks must pass:

- automated unit, integration, and end-to-end tests;
- TypeScript validation;
- ESLint;
- production build; and
- browser verification for visible UI changes.

Detailed contribution requirements are defined in [`AGENTS.md`](./AGENTS.md).
