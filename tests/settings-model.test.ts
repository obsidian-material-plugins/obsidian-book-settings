import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeBookSettings } from '../src/settings-model';
test('unknown private schema versions fail instead of being saved as current', () => {
	assert.throws(
		() => normalizeBookSettings({ schemaVersion: 99 }),
		/Unsupported/,
	);
});
