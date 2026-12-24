import assert from 'node:assert/strict';
import test from 'node:test';
import { extractFirebaseAuthCode, resolveGoogleAuthError } from './authErrors';

test('extractFirebaseAuthCode reads code property or FirebaseError message pattern', () => {
  assert.equal(
    extractFirebaseAuthCode({ code: 'auth/popup-blocked', message: 'blocked' }),
    'auth/popup-blocked',
  );
  assert.equal(
    extractFirebaseAuthCode(new Error('Firebase: Error (auth/unauthorized-domain).')),
    'auth/unauthorized-domain',
  );
  assert.equal(extractFirebaseAuthCode(new Error('Generic error')), 'auth/unknown');
});

test('resolveGoogleAuthError silently ignores popup-closed and cancelled-popup-request', () => {
  const closed = resolveGoogleAuthError({ code: 'auth/popup-closed-by-user' });
  assert.equal(closed.silent, true);
  assert.equal(closed.message, '');

  const cancelled = resolveGoogleAuthError({ code: 'auth/cancelled-popup-request' });
  assert.equal(cancelled.silent, true);
  assert.equal(cancelled.message, '');
});

test('resolveGoogleAuthError returns actionable guidance for popup-blocked and unauthorized-domain', () => {
  const blocked = resolveGoogleAuthError({ code: 'auth/popup-blocked' });
  assert.equal(blocked.silent, false);
  assert.equal(blocked.retryable, true);
  assert.match(blocked.message, /blocked/i);
  assert.match(blocked.hint ?? '', /Allow popups/i);

  const domain = resolveGoogleAuthError(
    { code: 'auth/unauthorized-domain' },
    'example.local',
  );
  assert.equal(domain.silent, false);
  assert.equal(domain.retryable, false);
  assert.match(domain.message, /example\.local/);
  assert.match(domain.hint ?? '', /Authorized domains/i);
});

test('resolveGoogleAuthError preserves unknown Firebase codes for diagnosability', () => {
  const other = resolveGoogleAuthError({ code: 'auth/too-many-requests' });
  assert.equal(other.silent, false);
  assert.equal(other.retryable, true);
  assert.match(other.message, /auth\/too-many-requests/);
});
