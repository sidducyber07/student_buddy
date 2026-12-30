import test from 'node:test';
import assert from 'node:assert/strict';
import { mapFirebaseAuthError } from './authErrors.ts';

test('mapFirebaseAuthError detects disabled Email/Password provider from SDK code and REST message', () => {
  const fromCode = mapFirebaseAuthError({ code: 'auth/operation-not-allowed' });
  assert.equal(fromCode.code, 'provider_disabled');
  assert.match(fromCode.message, /Authentication → Sign-in method/);

  const fromRest = mapFirebaseAuthError(new Error('PASSWORD_LOGIN_DISABLED'));
  assert.equal(fromRest.code, 'provider_disabled');
});

test('mapFirebaseAuthError covers invalid email, wrong credentials, duplicate email, weak password, rate limits, and network', () => {
  assert.equal(mapFirebaseAuthError({ code: 'auth/invalid-email' }).code, 'invalid_email');
  assert.equal(mapFirebaseAuthError({ code: 'auth/invalid-credential' }).code, 'invalid_credentials');
  assert.equal(mapFirebaseAuthError({ code: 'auth/wrong-password' }).code, 'invalid_credentials');
  assert.equal(mapFirebaseAuthError({ code: 'auth/email-already-in-use' }).code, 'email_in_use');
  assert.equal(mapFirebaseAuthError({ code: 'auth/weak-password' }).code, 'weak_password');
  assert.equal(mapFirebaseAuthError({ code: 'auth/network-request-failed' }).code, 'network_error');
  assert.equal(mapFirebaseAuthError({ code: 'auth/too-many-requests' }).code, 'too_many_requests');
  assert.equal(mapFirebaseAuthError({ code: 'auth/configuration-not-found' }).code, 'config_error');
  assert.equal(mapFirebaseAuthError({ code: 'auth/unauthorized-domain' }).code, 'config_error');
});

test('mapFirebaseAuthError never leaks raw error strings or internal secrets', () => {
  const mapped = mapFirebaseAuthError(new Error('INTERNAL_SECRET_API_KEY_LEAK at stack line 42'));
  assert.equal(mapped.code, 'unknown');
  assert.ok(!mapped.message.includes('INTERNAL_SECRET'));
  assert.ok(!mapped.message.includes('stack line 42'));
});
