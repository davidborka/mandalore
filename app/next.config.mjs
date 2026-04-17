/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Allow the app to import from the monorepo shared package.
  transpilePackages: ['@mandalore/shared'],
  experimental: {
    // Next 16 + React 19 — explicit typed routes help during rapid scaffolding.
    typedRoutes: true,
  },
  // The UI talks to the worker via HTTP and Socket.IO; keep these configurable.
  env: {
    NEXT_PUBLIC_WORKER_URL: process.env.WORKER_URL ?? 'http://localhost:3200',
  },
  // We're a strictly local tool — no remote image optimization, no telemetry.
  images: {
    unoptimized: true,
  },
  // Worker currently lives in a sibling workspace; don't trace it.
  outputFileTracingRoot: new URL('../', import.meta.url).pathname,
};

export default nextConfig;
