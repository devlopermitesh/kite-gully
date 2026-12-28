import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeProfile, readProfile } from '../src/index.ts';

test('every generated profile is accepted, and extra fields are dropped', () => {
  for (let i = 0; i < 500; i++) {
    const profile = makeProfile();
    assert.deepEqual(readProfile({ ...profile, phone: '12345' }), profile);
  }
});

test('typed names and unknown choices are refused', () => {
  const good = makeProfile();
  for (const name of ['Rohan', 'TurboPatang', 'TurboPatang123', ' TurboPatang27', 'TurboPatang27\n', 7]) {
    assert.equal(readProfile({ ...good, name }), null, String(name));
  }
  for (const flyer of [-1, 6, 1.5, '1', NaN]) assert.equal(readProfile({ ...good, flyer }), null);
  assert.equal(readProfile({ ...good, kite: 'dragon' }), null);
  assert.equal(readProfile(null), null);
});
