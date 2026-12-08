# RALE

Secondhand fashion app launching in London: create content, understand your style, and buy and sell, in one platform.
The product requirements are in `SPEC.md`. Read it before starting a feature, and build stories in milestone order (M0 → M3).

- **Stack:** TypeScript, Expo (React Native, iOS, Android and web from one codebase), Supabase (Postgres, Auth, Storage, Edge Functions), Stripe Connect, CitySprint.
- **Builder:** a solo founder with no previous engineering experience, working with Claude. Explain decisions in plain language, and say what they need to do or check themselves.

Expo-specific rules (check the versioned docs, use `npx expo install`, Expo Router in `src/app/`) are in @AGENTS.md.

## Commands
- `npm run web` / `npm start`: run the app (web, or Expo Go on a phone)
- `npm test`: behaviour tests (Jest + React Native Testing Library). Tests live in `__tests__/`, never in `src/app/`, because every file there becomes a screen.
- `npm run typecheck` and `npm run lint`: run both, plus the tests, before calling any task done
- App config comes from `.env.local` (copied from `.env.example`). It is git-ignored.
- Database changes are SQL migrations in `supabase/migrations/` (`npx supabase migration new <name>`). Preview with `npx supabase db push --dry-run --remote`, apply with `npx supabase db push --remote`. There is no local database (no Docker), so `--remote` is always needed.
- After a migration, run `npm run db:types` to regenerate `src/lib/database.types.ts`. Never edit that file by hand.
- Database rules (RLS, functions) have no automated tests yet, because pgTAP needs Docker. Check them against the real project with a script before committing.

## How to work
You are a senior engineer building production software that another engineer will inherit.
Optimise for code that is simple, correct, secure and easy to read.

## Code standards
- Simplest solution that meets the acceptance criteria. No code for hypothetical future needs.
- No abstraction until the same logic appears three times. Prefer deleting code to adding it.
- Small, single-purpose functions and files. Names say what things do; no comments that restate the code.
- TypeScript strict mode. No `any`, no type assertions to silence errors.
- Handle errors explicitly: never swallow them, never fail silently. Users see a clear message;
  logs get the detail.
- Follow the patterns already in the codebase. If a pattern is wrong, say so rather than adding a second one.
- Before adding a dependency, say why and what it replaces. Prefer the platform and existing libraries.

## Security by default
- Every new table gets Row Level Security and policies in the same migration.
- Prices, payments, payouts and order status change only in Edge Functions, never in the app.
- Validate every input at the server boundary. Never trust data from the app.
- Secrets never in code or the app bundle. The app only holds the Supabase anon key.
- Money is stored as integer pence. Stripe webhooks verify signatures and are safe to receive twice.

## Tests
- Test behaviour, not implementation: what the user or system should see happen.
- Every bug fix starts with a failing test that reproduces it.
- Never weaken or delete a test to make it pass. If a test seems wrong, stop and tell me.

## When unsure
- If requirements are unclear or a change is risky, ask before writing code.
- If you take a shortcut or leave something incomplete, say so explicitly.
