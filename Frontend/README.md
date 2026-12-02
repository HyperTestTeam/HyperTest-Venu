# React + Vite

## Dashboard sample catalog

Set `VITE_ENABLE_MOCK_CATALOG=true` in the frontend environment to show the dashboard's sample products and related home content. The flag works the same in local development and on the approved Vercel demonstration deployment. Add it to that Vercel project's environment variables and redeploy so Vite includes the value in the built frontend.

When the variable is missing or has any value other than `true`, sample catalog content is disabled. This flag only controls catalog content; authentication, profile, membership, and earnings continue to use the live Django backend on Render. Sample product links are demonstration links and do not create tracked affiliate transactions. Do not use this flag to enable mock financial data.

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.
