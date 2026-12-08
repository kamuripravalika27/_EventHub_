const { spawn, spawnSync } = require('child_process');

const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';

// Ensure frontend/dist exists before starting the single-URL Express server
console.log('[EventHub] Building frontend bundle...');
const initialBuild = spawnSync(npmCmd, ['--prefix', 'frontend', 'run', 'build'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
if (initialBuild.status !== 0) {
  process.exit(initialBuild.status || 1);
}

// Watch frontend changes into frontend/dist without opening a second port
const frontendWatch = spawn(
  npmCmd,
  ['--prefix', 'frontend', 'exec', '--', 'vite', 'build', '--watch'],
  {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  }
);

// Single server serving both the React frontend and /api/* on http://localhost:5000
const backend = spawn(npmCmd, ['--prefix', 'backend', 'run', 'dev'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

function shutdown() {
  backend.kill();
  frontendWatch.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
