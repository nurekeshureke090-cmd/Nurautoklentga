import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { isGuestModeEnabled, isGoogleLoginEnabled } from '../src/modules/auth/guest-mode.js';

const originalEnv = { ...process.env };
after(() => { process.env = originalEnv; });

test('Google login takes precedence when configured', () => {
  process.env.GOOGLE_CLIENT_ID = 'configured';
  process.env.GOOGLE_CLIENT_SECRET = 'configured';
  delete process.env.GUEST_MODE;
  assert.equal(isGoogleLoginEnabled(), true);
  assert.equal(isGuestModeEnabled(), false);
});

test('guest access is available without Google unless explicitly disabled', () => {
  delete process.env.GOOGLE_CLIENT_ID;
  delete process.env.GOOGLE_CLIENT_SECRET;
  delete process.env.GUEST_MODE;
  assert.equal(isGoogleLoginEnabled(), false);
  assert.equal(isGuestModeEnabled(), true);
  process.env.GUEST_MODE = 'false';
  assert.equal(isGuestModeEnabled(), false);
});

test('guest mode can be explicitly enabled', () => {
  process.env.GOOGLE_CLIENT_ID = 'configured';
  process.env.GOOGLE_CLIENT_SECRET = 'configured';
  process.env.GUEST_MODE = 'true';
  assert.equal(isGoogleLoginEnabled(), true);
  assert.equal(isGuestModeEnabled(), true);
});

test('previous guest token is rejected when guest mode is disabled', async () => {
  process.env.GUEST_MODE = 'false';
  const { createApp } = await import('../src/app.js');
  const { generateAccessToken } = await import('../src/modules/auth/jwt.js');
  const token = generateAccessToken({ userId: 1, email: 'guest@nurauto.local', googleId: 'guest-user' });
  const server = createApp().listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  try {
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const response = await fetch(`http://127.0.0.1:${address.port}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(response.status, 401);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
