import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runPrismChecks } from './run-prism-checks.mjs';

function fakeContext({ failOn } = {}) {
  const ran = [];
  let closed = false;
  const scheduler = (name) => ({ tick: async () => { if (name === failOn) throw new Error(`${name} failed`); ran.push(name); } });
  return {
    ran, isClosed: () => closed,
    createContext: async () => ({ schedulers: [['event-day checks', scheduler('event-day')], ['hourly checks', scheduler('hourly')]], close: async () => { closed = true; } }),
  };
}

test('runs every P.R.I.S.M check once and closes the app', async () => {
  const context = fakeContext();
  await runPrismChecks({ env: { NODE_ENV: 'development' }, createContext: context.createContext, log: () => {} });
  assert.deepEqual(context.ran, ['event-day', 'hourly']);
  assert.equal(context.isClosed(), true);
});

test('refuses production before connecting, and closes the app when a check fails', async () => {
  const untouched = fakeContext();
  await assert.rejects(runPrismChecks({ env: { NODE_ENV: 'production' }, createContext: untouched.createContext }), /disabled in production/);
  assert.deepEqual(untouched.ran, []);

  const failing = fakeContext({ failOn: 'event-day' });
  await assert.rejects(runPrismChecks({ env: {}, createContext: failing.createContext, log: () => {} }), /event-day failed/);
  assert.equal(failing.isClosed(), true);
});
