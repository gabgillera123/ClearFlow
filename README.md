# ClearFlow

ClearFlow is a responsive personal finance dashboard for tracking income, expenses, savings, monthly budgets, and financial goals. It works in a local browser-only workspace and can sync data to Firebase Cloud Firestore after signing in with Google.

## Features

- **Monthly dashboard** with inflows, outflows, savings, net cashflow, budget utilization, and six-month trends
- **Transaction history** with search, type filters, category filters, editing, deletion, and duplicate detection
- **Monthly budgets** with per-category limits and over-budget, near-limit, and on-track status
- **Savings goals** with target amounts, saved amounts, progress, and target dates
- **Custom categories and payment methods** for inflow, outflow, and savings transactions
- **Spreadsheet import** for Excel, CSV, and ODS files with column mapping, preview, duplicate detection, and validation
- **Multi-currency display** for USD, EUR, GBP, CAD, AUD, and PHP
- **Google authentication** with resilient browser persistence and per-user cloud sync
- **Phone-friendly layout** with accessible navigation and status announcements

## Technology

- React 19 and TypeScript
- Vite 8
- Tailwind CSS 4
- Firebase Authentication and Cloud Firestore
- Recharts
- SheetJS (`xlsx`)
- Lucide React
- Bun or npm

## Getting Started

### Prerequisites

- Node.js 22 or newer
- npm or Bun
- A Firebase project for cloud authentication and sync

### Installation

Using npm:

```bash
npm install
npm run dev
```

Using Bun:

```bash
bun install
bun run dev
```

The development server runs at `http://localhost:3000`.

## Firebase Configuration

The current Firebase web configuration is stored in `firebase-applet-config.json`. To use your own Firebase project:

1. Create or select a Firebase project.
2. Enable the **Google** provider under **Authentication > Sign-in method**, because ClearFlow uses Google sign-in.
3. Create a Cloud Firestore database.
4. Replace `firebase-applet-config.json` with your Firebase web app configuration:

```json
{
  "projectId": "your-project-id",
  "appId": "your-app-id",
  "apiKey": "your-web-api-key",
  "authDomain": "your-project.firebaseapp.com",
  "firestoreDatabaseId": "(default)",
  "storageBucket": "your-project.firebasestorage.app",
  "messagingSenderId": "your-sender-id",
  "measurementId": "",
  "oAuthClientId": "your-oauth-client-id",
  "recaptchaSiteKey": ""
}
```

5. Add your local and deployed hostnames to **Authentication > Settings > Authorized domains**.
6. Deploy `firestore.rules` to Cloud Firestore.

If a user is not signed in, ClearFlow uses a seeded local dataset persisted in `localStorage`. Signing in with Google switches the workspace to that user's Firestore collections.

## Firestore Data Model

The data is isolated under each authenticated user:

```text
users/{uid}
  transactions/{transactionId}
  budgets/{budgetId}
  savingsGoals/{goalId}
```

The Firestore rules require an email-verified user and enforce ownership, immutable creation timestamps, bounded field sizes, allowed values, and a parent user document for subcollection writes. See `firestore.rules` and `security_spec.md` for the validation rules.

## Available Scripts

```bash
npm run dev      # Start Vite on port 3000
npm run build    # Create a production build in dist/
npm run preview  # Preview the production build
npm run lint     # Run TypeScript type checking
npm run clean    # Remove dist/ and generated server.js
```

With Bun, replace `npm run` with `bun run`.

## Tests

Run the TypeScript test suites with:

```bash
npx tsx --test
```

The test suite covers finance calculations, authentication error mapping, spreadsheet import behavior, and static Firestore security-rule invariants.

## Spreadsheet Import

ClearFlow supports `.xlsx`, `.xls`, `.csv`, and `.ods` files up to 10 MB. The importer:

- Auto-detects common column names
- Allows manual column mapping
- Supports multiple sheets and header-row selection
- Detects duplicate transactions
- Limits imports to 500 rows
- Allows new categories to be added to the user's catalog

Use the import dialog in the dashboard to download a sample workbook and review transactions before adding them.

## Production Build

```bash
npm run build
npm run preview
```

The deployable static output is written to `dist/`. The app is compatible with static hosts that serve `index.html` for the application entry point.

## Project Structure

```text
src/
  components/       Dashboard views and application dialogs
  hooks/            Authentication, local storage, and Firestore state
  utils/            Finance calculations, imports, seed data, and tests
  types/            Shared finance TypeScript types
  firebase.ts       Firebase initialization and error handling
  App.tsx           Main application shell and navigation
  main.tsx          React entry point
firestore.rules     Cloud Firestore ownership and validation rules
firestore.rules.test.ts
firebase-applet-config.json
```
