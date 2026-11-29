import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import type { App, PluginManifest } from 'obsidian';
import type { NoteConventionPreview } from '../src/convention-records';
import { DEFAULT_SETTINGS } from '../src/types';

registerHooks({
	resolve(specifier, context, next) {
		return specifier === 'obsidian'
			? {
					url: new URL('./obsidian-runtime-stub.ts', import.meta.url)
						.href,
					shortCircuit: true,
				}
			: next(specifier, context);
	},
});
const { default: BookWorkspacePlugin } = await import('../src/main');
const { settingsNoteWriteGate } =
	await import('../src/settings-note-write-gate');

test('a queued filename change rechecks ownership after the earlier migration drains', async () => {
	const plugin = new BookWorkspacePlugin({} as App, {} as PluginManifest);
	let active = true;
	plugin.runtime.api.getStatus = () => ({
		apiVersion: 1,
		pluginId: 'book-workspace',
		services: ['book-appearance', 'book-naming'],
		state: active ? 'active' : 'suspended',
	});
	let release!: () => void;
	let started!: () => void;
	const ready = new Promise<void>((resolve) => {
		started = resolve;
	});
	const earlier = settingsNoteWriteGate().migrate(async () => {
		started();
		await new Promise<void>((resolve) => {
			release = resolve;
		});
	});
	await ready;
	const pending = plugin.applyNoteConvention(
		structuredClone(DEFAULT_SETTINGS),
		{} as NoteConventionPreview,
	);
	const rejection = assert.rejects(pending, /paused.*Recheck ownership/);
	active = false;
	release();
	await earlier;
	await rejection;
});
