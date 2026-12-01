# ZayloPe — Frontend

## Project Overview

ZayloPe is an affiliate marketing platform that enables members to discover products, generate affiliate links, promote products and track earnings from qualifying purchases.

The frontend provides a responsive and user-friendly interface for public visitors, applicants and affiliate members.

## Technology Stack

| Technology | Purpose |
|---|---|
| React | Frontend development |
| Vite | Development server and build tool |
| JavaScript | Application logic |
| CSS | Styling and responsive layouts |
| React Router | Client-side navigation |
| Axios | Backend API communication |
| Django REST Framework | Backend API |
| Vercel | Frontend hosting |
| Render | Backend hosting |

## Application Modules

### Public Website

- Home page
- How It Works
- Membership information
- Product and programme information
- Responsive navigation
- Partner information

### Registration and Authentication

- Applicant registration
- Email OTP verification
- OTP-based login
- Token-based authentication
- Form validation
- Error and loading states

### Affiliate Dashboard

- Dashboard overview
- Product discovery interface
- Affiliate link creation interface
- Promotional banners
- Product sharing interface
- WhatsApp sharing
- Earnings overview
- Profile navigation
- Responsive sidebar and header

Some dashboard features require additional backend integration before production use.

## Getting Started

### Prerequisites

- Node.js
- npm
- Git
- Access to the configured backend API

### Installation

Clone the repository:

```bash
git clone https://github.com/HyperTestTeam/HyperTest-Venu.git
```

Navigate to the frontend directory:

```bash
cd HyperTest-Venu/Frontend
```

Install dependencies:

```bash
npm ci
```

### Environment Configuration

Create a `.env.development` file in the frontend directory using `.env.example` as a reference.

```env
VITE_API_BASE_URL=https://hypertest-venu.onrender.com/api/v1/
```

Do not commit environment files containing credentials or sensitive configuration.

### Start Development Server

```bash
npm run dev
```

Default development URL:

```text
http://localhost:5173
```

The frontend origin must be permitted by the backend CORS configuration.

## Available Commands

| Command | Description |
|---|---|
| `npm ci` | Install locked dependencies |
| `npm run dev` | Start the development server |
| `npm run lint` | Check code quality |
| `npm run build` | Generate the production build |
| `npm run preview` | Preview the production build |

## Backend Integration

The frontend communicates with the existing Django REST API using Axios.

**Backend base URL:**

```text
https://hypertest-venu.onrender.com/api/v1/
```

### Authentication

The application uses Django REST Framework token authentication.

Authenticated requests use the following header:

```http
Authorization: Token <access-token>
```

Authentication tokens must not be exposed in application logs, screenshots or documentation.

### Available API Routes

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/applicants/` | Applicant registration |
| POST | `/applicants/otp/request/` | Request verification OTP |
| POST | `/applicants/otp/verify/` | Verify OTP |
| POST | `/applicants/otp/resend/` | Resend OTP |
| POST | `/applicants/login/otp/request/` | Request login OTP |
| POST | `/applicants/login/otp/verify/` | Verify login OTP |
| POST | `/documents/` | Applicant document upload |
| POST | `/payments/create/` | Create payment |
| POST | `/payments/verify/` | Verify payment |

API availability does not imply that every endpoint has been fully integrated or tested in the frontend.

## Responsive Design

The frontend is designed to support:

- Mobile devices
- Tablets
- Laptops
- Desktop screens

Development priorities include consistent typography, reusable components, accessible navigation, responsive layouts and clear user feedback.

## Production Build

Generate the production build:

```bash
npm run build
```

The generated application is available in:

```text
dist/
```

Preview the build locally:

```bash
npm run preview
```

## Deployment

The frontend is configured for deployment using Vercel, with the Django backend hosted on Render.

Before deployment:

- Configure the required environment variables.
- Verify backend API availability.
- Confirm allowed CORS origins.
- Verify client-side route handling.
- Run lint and production build checks.
- Test authentication and protected routes.
- Verify responsive layouts.
- Review pending backend integrations.

## Git Contribution Workflow

The `main` branch is maintained as the primary company codebase.

Developers should create separate branches for features, fixes and enhancements.

Example:

```bash
git switch -c feature/frontend-enhancements
```

Before submitting changes:

1. Review modified files.
2. Run lint and build checks.
3. Commit only relevant project changes.
4. Push the feature branch.
5. Create a pull request for review.

Do not push directly to `main` without authorization.

## Repository Guidelines

Include:

- Application source code
- Required configuration files
- Approved application assets
- Dependency manifests and lock files
- Automated tests
- Essential documentation

Exclude:

- `node_modules/`
- `dist/`
- Environment files containing sensitive values
- Credentials and API secrets
- Temporary screenshots
- Debug logs
- Generated test reports
- Local development artifacts

## Security Guidelines

- Never commit credentials or private API keys.
- Validate authentication and authorization through the backend.
- Do not rely solely on frontend route protection for security.
- Do not expose sensitive user information in logs.
- Use HTTPS for production API communication.
- Restrict production CORS origins.
- Keep dependencies updated.

## Current Integration Status

Registration and OTP authentication have existing backend API routes.

Additional backend integration and end-to-end verification are required for:

- Authenticated session validation
- Membership eligibility
- Account and profile management
- Affiliate product catalogue
- Referral attribution
- Commission calculation
- Earnings and payout information
- Server-side logout and token revocation

Demo data must not be treated as verified financial or membership information.

## Documentation

Additional technical documentation, where maintained, is available in the `docs/` directory.

## Project Maintenance

Developed and maintained by the HyperTest Inc development team.

**Project:** ZayloPe

**Module:** Frontend Application