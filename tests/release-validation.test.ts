import assert from 'node:assert/strict';
import test from 'node:test';
import { verifyReleaseMetadata } from '../scripts/verify-release';

const pkg = { name: 'obsidian-book-settings', version: '0.1.0' };
const manifest = {
	id: 'book-workspace',
	version: '0.1.0',
	minAppVersion: '1.13.0',
};
test('release metadata rejects mismatched tags, identities and minimum host mappings', () => {
	verifyReleaseMetadata(pkg, manifest, { '0.1.0': '1.13.0' }, '0.1.0');
	for (const tag of [
		'v0.1.0',
		'0.1.0-preview.1',
		'0.1.1',
		'../main',
		'00.1.0',
	]) {
		assert.throws(() =>
			verifyReleaseMetadata(pkg, manifest, { '0.1.0': '1.13.0' }, tag),
		);
	}
	assert.throws(() =>
		verifyReleaseMetadata(
			pkg,
			{ ...manifest, version: '0.0.9' },
			{ '0.1.0': '1.13.0' },
			'0.1.0',
		),
	);
	assert.throws(() =>
		verifyReleaseMetadata(pkg, manifest, { '0.1.0': '1.12.0' }, '0.1.0'),
	);
	assert.throws(() =>
		verifyReleaseMetadata(
			pkg,
			{ ...manifest, id: 'book-settings' },
			{ '0.1.0': '1.13.0' },
			'0.1.0',
		),
	);
});
