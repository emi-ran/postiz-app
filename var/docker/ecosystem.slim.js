// Keep one process per service. The backend's rate limiter is process-local.
const server = (name) => ({
  name,
  cwd: '/app/apps/' + name,
  script: './dist/apps/' + name + '/src/main.js',
  node_args: '--experimental-require-module',
});

module.exports = {
  apps: [
    server('backend'),
    server('orchestrator'),
    {
      name: 'frontend',
      cwd: '/web/apps/frontend',
      script: './server.js',
      env: { PORT: '4200', HOSTNAME: '0.0.0.0' },
    },
  ],
};
