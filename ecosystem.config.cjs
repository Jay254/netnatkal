// pm2 process definition for the website and API on the server.
//   pm2 startOrReload ecosystem.config.cjs --update-env
// Settings come from .env, loaded by src/server/lib/env.ts at start-up.
module.exports = {
  apps: [
    {
      name: 'natnate-limited',
      cwd: __dirname,
      script: 'dist/server/server.js',
      instances: 1, // one process: the sign-in attempt limits are kept in memory
      exec_mode: 'fork',
      env: { NODE_ENV: 'production' },
      max_memory_restart: '1G',
      kill_timeout: 8000,
      restart_delay: 2000,
      time: true,
    },
  ],
};
