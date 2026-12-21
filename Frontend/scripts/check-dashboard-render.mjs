import { createServer } from 'vite';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter, Routes, Route, Outlet } from 'react-router-dom';
const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
try {
 const { default: Dashboard } = await server.ssrLoadModule('/src/Pages/Dashboard/pages/AffiliateDashboardPage.jsx');
 const context = { isAuthenticated: false, authResolved: true, notifications: [], copyText() {}, notify() {}, setNotifications() {} };
 for (const page of ['account', 'earnings', 'learning', 'support']) {
   const html = renderToString(React.createElement(MemoryRouter, { initialEntries: [`/affiliate/${page}`] }, React.createElement(Routes, null,
    React.createElement(Route, { element: React.createElement(Outlet, { context }) },
      React.createElement(Route, { path: '/affiliate/:page', element: React.createElement(Dashboard) })))));
   if (!html || html.includes('Loading Zaylo products')) throw new Error(`${page} blocked by catalog`);
   console.log(`PASS: ${page} renders while catalog is pending (${html.length} bytes)`);
 }
} finally { await server.close(); }
