# React + Vite

## Climbing app security

- The API checks browser origins on requests that change data. It also sends `Cache-Control: no-store` on account, favorites, forum, and authentication responses.
- Per API process and client address, the API allows five registration attempts, ten login attempts, and five password-change attempts per rolling minute. Behind a reverse proxy, forward client addresses and configure Uvicorn to trust forwarded headers only from that proxy.
- Changing your password keeps the current browser signed in and invalidates earlier session cookies. Users with cookies issued before this update need to sign in again.
- The Vite development and preview servers and the Next.js server send browser security headers that block framing and plug-in objects, limit base URLs, and prevent MIME sniffing. If you serve the built Vite site as static files, configure the same headers on its host.
- For an HTTPS deployment, set `COOKIE_SECURE=1`, set a stable random `SESSION_SECRET` of at least 32 characters, and set `TRUSTED_ORIGINS` to a comma-separated list of exact public origins (for example, `https://climbing.example.org`, with no trailing slash).
- The event sync endpoint is disabled by default. To enable it, set a separate random `SYNC_SECRET` of at least 32 characters on the API. Send it in the `Authorization: Bearer …` header from trusted server-side tooling.

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
