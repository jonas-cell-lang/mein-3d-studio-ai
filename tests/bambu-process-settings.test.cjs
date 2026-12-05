const test = require('node:test');
const assert = require('node:assert/strict');
const settings = require('../src/bambu-process-settings.js');

test('validates supported Bambu process settings and preserves explicit choices', () => {
  const input = { layerHeight: 0.2, wallLoops: 3, infillPercent: 15, supportEnabled: true };
  assert.deepEqual(settings.validateProcessSettings(input), input);
  assert.deepEqual(settings.toCliArguments(input), [
    '--layer_height=0.2',
    '--wall_loops=3',
    '--sparse_infill_density=15',
    '--enable_support=1'
  ]);
});

test('allows explicit support disable and zero infill without inventing defaults', () => {
  assert.deepEqual(settings.toCliArguments({ supportEnabled: false, infillPercent: 0 }), [
    '--enable_support=0',
    '--sparse_infill_density=0'
  ]);
  assert.deepEqual(settings.toCliArguments({}), []);
});

test('rejects unknown keys and values outside safe documented ranges', () => {
  assert.throws(() => settings.validateProcessSettings({ printer: 'A1' }), /Nicht unterstützte/);
  assert.throws(() => settings.validateProcessSettings({ layerHeight: 0.5 }), RangeError);
  assert.throws(() => settings.validateProcessSettings({ layerHeight: 0.205 }), RangeError);
  assert.throws(() => settings.validateProcessSettings({ wallLoops: 0 }), RangeError);
  assert.throws(() => settings.validateProcessSettings({ infillPercent: 101 }), RangeError);
  assert.throws(() => settings.validateProcessSettings({ supportEnabled: 'yes' }), TypeError);
  assert.throws(() => settings.validateProcessSettings(null), TypeError);
});

test('does not mutate caller settings and returns immutable normalized settings', () => {
  const input = { wallLoops: 4 };
  const result = settings.validateProcessSettings(input);
  assert.deepEqual(input, { wallLoops: 4 });
  assert.equal(Object.isFrozen(result), true);
});
