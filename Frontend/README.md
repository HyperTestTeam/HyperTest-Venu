# ZayloPe frontend

## Project overview

ZayloPe is a React frontend for an affiliate marketing platform. It includes public marketing and membership pages, sign-in and registration, and an authenticated affiliate workspace for product discovery, link previews, account settings, and earnings. Some catalog and promotional content is demonstration data; account and financial views use backend requests.

## Technology stack

- React 19 and React DOM, built with Vite 8 and `@vitejs/plugin-react`.
- React Router 7 for client-side routes.
- Axios for shared API requests; the login page also uses `fetch`.
- `@react-oauth/google` for Google sign-in UI and `lucide-react` for icons.
- Oxlint for linting. `@supabase/supabase-js` is installed but has no imports in `src/` at the time of writing.

## Prerequisites

- Node.js `^20.19.0` or `>=22.12.0`, as required by the installed Vite 8 package.
- npm with `npm ci` support. This project has a `package-lock.json`; use a current npm release compatible with your chosen Node.js version.

## Installation and setup

Run commands from `Frontend/`:

```sh
npm ci
npm run dev
```

Vite prints the local URL when it starts. Create `Frontend/.env.local` with a valid frontend Google OAuth client ID before running the main app; `App.jsx` shows a configuration message when it is missing. Files matching `*.local` are ignored by Git. Restart Vite after changing environment variables.

## Environment variables

Only variables prefixed with `VITE_` are exposed to browser code. Example values for `Frontend/.env.local`:

```dotenv
VITE_GOOGLE_CLIENT_ID=your-public-google-oauth-client-id.apps.googleusercontent.com
VITE_ENABLE_MOCK_CATALOG=false
VITE_ZAYLO_STORE_DOMAINS=store.example.com
VITE_AFFILIATE_REFERRAL_ORIGIN=https://go.zaylope.example
```

| Variable | Purpose |
| --- | --- |
| `VITE_GOOGLE_CLIENT_ID` | Google OAuth client ID used by `GoogleOAuthProvider`; required for the main application to render. A client ID is public configuration, not a client secret. |
| `VITE_ENABLE_MOCK_CATALOG` | Set to the literal string `true` to show sample catalog and dashboard home content. Missing or any other value disables it. |
| `VITE_ZAYLO_STORE_DOMAINS` | Optional comma-separated exact HTTPS hostnames accepted for demo product redirects. This does not enable tracked links. |
| `VITE_AFFILIATE_REFERRAL_ORIGIN` | Exact HTTPS origin for backend-issued referral URLs, for example `https://go.zaylope.example`. The frontend rejects backend URLs outside this origin and accepts only `/{12-character-id}` paths. |

The Django API URL is currently set in frontend source, not through a Vite variable. Do not put credentials, API tokens, or client secrets in `VITE_` variables.

## Frontend folder structure

```text
Frontend/
├── public/                 # Static icons and affiliate demo media
├── src/
│   ├── App.jsx             # Router and shared page shell
│   ├── Components/         # Public/shared UI, including scroll handling
│   ├── Pages/              # Public, auth, membership, and dashboard pages
│   │   └── Dashboard/
│   │       ├── layouts/     # Authenticated and development-preview layouts
│   │       ├── navigation/  # Dashboard header, sidebar, footer
│   │       ├── services/    # Account, earnings, and catalog frontend services
│   │       ├── styles/      # Dashboard CSS
│   │       └── mocks/       # Demonstration data
│   ├── Services/api.js     # Shared Axios client
│   └── assets/             # Bundled images and illustrations
├── vite.config.js
├── vercel.json
└── package.json
```

## Frontend modules

- **Public:** Home, About, How It Works, Membership, and Privacy Policy.
- **Access:** Login supports email OTP and a Google sign-in UI; Register contains onboarding and payment steps.
- **Affiliate workspace:** Shared header, sidebar, mobile navigation, promotions, tutorials, product catalog, and support views.
- **Link tools:** The converter and related tools validate or preview URLs and demo product sharing; they do not create live affiliate tracking links.
- **Account and earnings:** The account UI requests profile, address, and notification data. My Earnings requests coupon coins, earnings, and withdrawals from the backend. Membership information is shown only when available; the UI does not invent a status.

## Application routing

`src/App.jsx` defines these routes:

| Route | UI |
| --- | --- |
| `/`, `/about`, `/how-it-works` | Public pages |
| `/membership`, `/register`, `/login` | Membership and access pages |
| `/r/:uniqueId` | Current public demo referral route |
| `/p/:uniqueId` | Backward-compatible public demo referral route |
| `/demo/product` | Tokenless demo product preview |
| `/privacy-policy`, `/privacy` | Privacy policy |
| `/dashboard/*` | Authenticated affiliate layout and dashboard subpages |
| `/dashboard-preview/*` | Development-only preview (`import.meta.env.DEV`) |

Dashboard subpages are selected from the pathname in `AffiliateDashboardPage.jsx`; `routes/affiliateNavigation.js` lists sidebar destinations such as `/dashboard/store`, `/dashboard/converter`, `/dashboard/account`, and `/dashboard/earnings`. The authenticated layout redirects visitors without a session token to `/login`. The preview route is not included in production builds.

## UI and UX implementation

Public pages use shared navbar and footer components. The dashboard uses its own header, sidebar, footer, responsive CSS, and mobile bottom navigation. React Router `NavLink` marks active navigation items. Dashboard route changes reset the active content scroll owner while preserving independent sidebar scrolling and saved positions for browser back/forward; `src/Components/ScrollToTop.jsx` handles public-page scrolling. Focus styles and reduced-motion CSS are present.

## Mock catalog

Set `VITE_ENABLE_MOCK_CATALOG=true` in local development or the approved Vercel demonstration environment to show sample products, promotional banners, tutorials, trending products, and flash deals. The setting is opt-in and defaults to disabled. It does not switch account, membership, or earnings to mock financial data. Demo referral links use `/r/{token}?product={canonical-product-id}&demo=1`, with localStorage mappings limited to the creator's browser/device. Existing `/p/{token}` links remain routable. Demo links do not create tracked commissions or transactions. The development-only preview has a separate demo mode.

Production referral IDs and records must be generated and persisted by Django using the authenticated affiliate identity from the session, never client-supplied affiliate/product attribution. The API response must contain the canonical product ID, a unique 12-character alphanumeric ID, and a short URL at exactly `VITE_AFFILIATE_REFERRAL_ORIGIN/{id}`. The configured referral origin must be a production HTTPS host. The short-link host must resolve valid/expired IDs and redirect only to an approved ZAYLO destination; frontend localStorage mappings are not suitable for production or cross-device resolution.

There is currently no verified catalog API endpoint in `productCatalogService.js`; with mock catalog disabled, the service returns no products and the dashboard shows a catalog-unavailable state.

## Frontend API integration

`src/Services/api.js` configures Axios for `https://hypertest-venu.onrender.com/api/v1/` and adds `Authorization: Token …` from `sessionStorage` when a token exists. Login's OTP flow uses `fetch` against the Render applicants API. Dashboard account and earnings service modules call backend endpoints through the shared client. The catalog mock flag does not change these backend requests.

## Available npm scripts

| Command | Action |
| --- | --- |
| `npm run dev` | Start the Vite development server. |
| `npm run lint` | Run Oxlint. |
| `npm run build` | Produce a production build in `dist/`. |
| `npm run preview` | Serve the built output locally for inspection. |

## Frontend deployment

For a Vercel project using this repository, set the root directory to `Frontend`, install with `npm ci`, build with `npm run build`, and use `dist` as the output directory. `Frontend/vercel.json` includes a rewrite to `index.html` for client-side routes and a Cross-Origin-Opener-Policy header. Configure the appropriate `VITE_` values in the Vercel environment before building; Vite embeds them at build time. Enable mock catalog only for an approved demonstration deployment. Confirm the deployment's Google OAuth origin and backend CORS settings through the responsible service owners; those settings are outside this frontend repository.

## Git workflow

Work on the requested `feature/sudheer-frontend-v2` branch after verifying the current checkout with `git branch --show-current`. Review changes with `git status` and `git diff`, run lint and build, then submit a pull request for review. Do not commit secrets or local `.env*.local` files. This README update does not commit or push changes.

## Known issues and limitations

- Product catalog data comes from the mock module when enabled; no verified live catalog endpoint is wired up.
- Link conversion and sample product sharing are previews and do not create tracked affiliate transactions.
- The Google client ID is required for the main app to render; a missing value shows a configuration message.
- `@supabase/supabase-js` is installed but currently unused in `src/`.
