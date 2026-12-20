import assert from 'node:assert/strict';
import {
  hasOpenBackModal,
  registerBackModalHandler,
  tryHandleTopModalBack,
} from '../.tmp-back-navigation/backNavigation.js';

const events = [];
const removeBase = registerBackModalHandler('base', () => { events.push('base'); return true; });
const removeDialog = registerBackModalHandler('dialog', () => { events.push('dialog'); return true; });
assert.equal(hasOpenBackModal(), true);
assert.equal(tryHandleTopModalBack(), true);
assert.deepEqual(events, ['dialog']);
removeDialog();
assert.equal(tryHandleTopModalBack(), true);
assert.deepEqual(events, ['dialog', 'base']);
removeBase();
assert.equal(hasOpenBackModal(), false);
assert.equal(tryHandleTopModalBack(), false);

const recoveryEvents = [];
const removeRecoveryBase = registerBackModalHandler('recovery-base', () => { recoveryEvents.push('base'); return true; });
const removeBroken = registerBackModalHandler('broken-modal', () => { throw new Error('modal cleanup failed'); });
assert.equal(tryHandleTopModalBack(), true);
assert.deepEqual(recoveryEvents, ['base']);
removeBroken();
removeRecoveryBase();

console.log('backNavigation: 7/7 tests passed');
