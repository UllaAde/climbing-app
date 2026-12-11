# React + Vite

## Climbing app security

- The API checks browser origins on requests that change data. It also sends `Cache-Control: no-store` on account, favorites, forum, and authentication responses.
- Per API process and client address, the API allows five registration attempts, ten login attempts, and five password-change attempts per rolling minute. Behind a reverse proxy, forward client addresses and configure Uvicorn to trust forwarded headers only from that proxy.
- Changing your password keeps the current browser signed in and invalidates earlier session cookies. Users with cookies issued before this update need to sign in again.
- The Vite development and preview servers and the Next.js server send browser security headers that block framing and plug-in objects, limit base URLs, and prevent MIME sniffing. If you serve the built Vite site as static files, configure the same headers on its host.
- For an HTTPS deployment, set `COOKIE_SECURE=1`, set a stable random `SESSION_SECRET` of at least 32 characters, and set `TRUSTED_ORIGINS` to a comma-separated list of exact public origins (for example, `https://climbing.example.org`, with no trailing slash).
- The event sync endpoint is disabled by default. To enable it, set a separate random `SYNC_SECRET` of at least 32 characters on the API. Send it in the `Authorization: Bearer …` header from trusted server-side tooling.

## Running and testing the climbing forum

The forum uses the existing accounts and SQLite database. The migration adds forum columns and tables and maps existing categories into the updated list. IDs, posts, replies, and accounts are preserved. The migration runs at API startup and can also be run explicitly. Back up the database before upgrading an existing deployment. Stop writers while copying the database or use SQLite’s backup facility.

From the repository root, open a PowerShell terminal for the API.

```powershell
cd api
python -m pip install -r requirements.txt
python -m database
python -m unittest -v test_forum
python -m uvicorn main:app --host 127.0.0.1 --port 8000
```

By default, the database path is `data.db` relative to the API working directory. To try the migration on a copy, set `$env:CLIMBING_DB_PATH` to an absolute path before running the migration and API. The automated test command creates its own temporary database.

In another terminal, start the frontend.

```powershell
cd frontend
npm ci
npm run dev
```

Open `http://localhost:5173/forum` and sign in. To open catalog references from posts, also start Next.js on port 3000 with `npm ci` and `npm run dev` in the `web` directory.

1. Create a Partner Finder thread with a timeframe, location, style, and grade range. Add Markdown, a photo, and a catalog reference. Check that the thread appears under the matching filters and that editing can change the status to **Partner Found**.
2. With a second account in a separate browser profile, bookmark the thread, reply, quote a reply, and mark a post helpful. Reopen the forum with the first account and check the new-reply indicator. Mark a reply as the best answer and verify that the second account cannot edit the first account’s posts.
3. Use **Report** from the second account. Set `FORUM_MODERATOR_IDS` in the API environment to a comma-separated list of trusted account IDs and restart the API. Sign in as a moderator and open **Moderation queue**. Review the report, remove content if appropriate, and resolve it.
4. Repeat the main flows at a mobile viewport and use the keyboard to navigate filters, editors, and post actions.

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
