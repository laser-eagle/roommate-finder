const path = require('node:path');
const { apps, host, ports } = require('./ecosystem.registration.config.cjs');

module.exports = {
  apps: [
    {
      name: 'storage', cwd: path.join(__dirname, 'services', 'storage'), script: 'dist/main.js',
      node_args: ['--env-file-if-exists=state/development/hub.env', '--env-file=.env', '--env-file=../../.secrets/request-context/storage.env'],
      restart_delay: 1000, min_uptime: '10s', max_restarts: 5,
    },
    ...apps.map(app => app.env.REGISTRATION_PUBLIC_ORIGIN
      ? { ...app, env: { ...app.env, REGISTRATION_PUBLIC_ORIGIN: process.env.REGISTRATION_PUBLIC_ORIGIN || 'https://roommatefinder.local' } }
      : app),
    {
      name: 'web',
      cwd: path.join(__dirname, 'services', 'web'),
      script: 'node_modules/vite/bin/vite.js',
      env: { ROOMMATE_PM2_WATCH_CONTRACTS: '1' },
      node_args: ['--import', '../../tools/build-contracts.mjs'],
      args: ['--host', host, '--port', String(ports.web), '--strictPort'],
      restart_delay: 1000,
      min_uptime: '10s',
      max_restarts: 5,
    },
    {
      name: 'web-preview',
      cwd: path.join(__dirname, 'services', 'web'),
      script: 'node_modules/vite/bin/vite.js',
      args: ['preview', '--host', host, '--port', '4174', '--strictPort'],
      restart_delay: 1000,
      min_uptime: '10s',
      max_restarts: 5,
    },
  ],
};

