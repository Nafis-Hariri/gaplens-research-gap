// Baseline response security headers for the published app.
//
// `hono/secure-headers` fills the gaps the template left open:
//   - X-Frame-Options / CSP frame-ancestors → clickjacking cover.
//   - X-Content-Type-Options, Referrer-Policy, Permissions-Policy.
//   - HSTS only in production (it is a no-op over http, and setting it in dev
//     would poison `localhost` in the developer's browser).
//
// CSP is enabled in PRODUCTION ONLY. Vite's dev server injects inline scripts
// and a websocket for HMR, so a strict policy would break `pnpm dev`; the built
// SPA ships external hashed bundles and only needs `'unsafe-inline'` for styles
// (React sets `style` attributes). `connect-src 'self'` covers tRPC; if you later
// add a third-party API call from the browser, add it here or it will be blocked.
import { secureHeaders } from "hono/secure-headers";
import { env } from "./_core/env";

const PROD_CSP = {
  defaultSrc: ["'self'"],
  scriptSrc: ["'self'"],
  styleSrc: ["'self'", "'unsafe-inline'"],
  imgSrc: ["'self'", "data:", "https:"],
  fontSrc: ["'self'", "data:"],
  connectSrc: ["'self'"],
  objectSrc: ["'none'"],
  baseUri: ["'self'"],
  formAction: ["'self'"],
  frameAncestors: ["'self'"],
};

export const securityHeaders = secureHeaders({
  // Prod: full CSP. Dev: leave undefined so Vite's inline bootstrap + ws work.
  ...(env.isProd ? { contentSecurityPolicy: PROD_CSP } : {}),
  xFrameOptions: "SAMEORIGIN",
  referrerPolicy: "strict-origin-when-cross-origin",
  xContentTypeOptions: "nosniff",
  strictTransportSecurity: env.isProd ? "max-age=15552000; includeSubDomains" : false,
  permissionsPolicy: {
    camera: [],
    microphone: [],
    geolocation: [],
    payment: [],
  },
  // The SPA is same-origin; allow its own resources and inline data images.
  crossOriginResourcePolicy: "same-origin",
});