// Build helper: run battles/cloud.sh only on Linux/Mac (Vercel), skip on Windows
const { execSync } = require('child_process');
const os = require('os');
if (os.platform() !== 'win32') {
  try {
    execSync('bash battles/cloud.sh', { stdio: 'inherit' });
  } catch (e) {
    console.warn('battles/cloud.sh failed:', e.message);
    process.exit(1);
  }
} else {
  console.log('[render:battles] skipped on Windows — runs on Vercel (Linux)');
}
