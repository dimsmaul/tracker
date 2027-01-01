# CLAUDE.md

Admin frontend of AI Usage Tracker, built on the venturo skeleton: Vite 7, React 19, MUI v7,
i18next, Vitest 3 with jsdom and Testing Library.

## Commands (npm, Node >= 22.12)

```bash
npm install
npm run dev         # port 8081, proxies /api to http://127.0.0.1:8090
npm run build       # tsc, then vite build
npm run typecheck
npm test            # vitest run; npm run test:watch to watch
npm run lint        # npm run lint:fix also orders imports
npm run fm:check    # prettier; npm run fm:fix to write
npm run fix:all     # lint:fix, then fm:fix
```

## Layout (`src/`)

- `module/tracker/`: the product. Shared `components/`, `hooks/`, `utils/`, `api/`, `types/`, and
  `features/<name>/{pages,views,components,hooks}`.
- `module/core/`: `features/auth`, `features/settings`, `features/error`.
- `shared/`: HTTP client, hooks, UI kit, utils, config.
- `layouts/`, `routes/`, `theme/`, `locales/`, `test/` (test setup and helpers).

## Conventions

- Import with `src/...`; `npm run lint:fix` sets the import order. Use `import type` for types.
- HTTP goes only through `src/shared/lib/axios.ts`, with URLs in its `endpoints`. It handles the
  CSRF token and throws `ApiError` (`status`, `code`). No `fetch`, no second axios instance.
- Read data with `useApi`, write with `useSave` (`src/shared/hooks/use-api.ts`); a save refreshes
  mounted queries.
- All visible text goes through `t()`. Keys in `locales/langs/en` and `id` must be identical.
- Style with MUI `sx`.
- Icon names only from `src/shared/ui/iconify/icon-sets.ts`.
- Dialogs and drawers stay mounted and are controlled by `open`.
- No code comments.
- No external hosts (CDN, fonts, icons, images): the server's CSP blocks them.
- Tests sit next to the code as `*.test.ts(x)`; fake HTTP with `src/test/fake-backend.ts` and render
  pages with `src/test/render.tsx`.
