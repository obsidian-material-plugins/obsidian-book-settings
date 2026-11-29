import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import type { App } from 'obsidian';
import {
	applyConventionRecords,
	assertConventionRecordsCurrent,
	planConventionRecords,
	readConventionRecords,
	resolveConventionRecords,
	restoreConventionRecords,
} from '../src/convention-records';
import { readConventionManifest } from '../src/convention-manifest';
import { parseSettingsNoteConvention } from '../src/settings-note-convention';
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
const { FolderNoteConventionResolver } =
	await import('../src/folder-note-convention');
const neutralPath = 'vault-config/plugin-settings.json';
const inertPath = '.obsidian-to-quartz-workspace.json';
const names = {
	globalNote: 'overview.md',
	localNotePattern: '{{folder_name}}.md',
};
const current = JSON.stringify({
	contract: 'settings-note-convention/v1',
	globalNote: 'index.md',
	localNotePattern: 'index.md',
});
function vault(initial: Record<string, string> = {}) {
	const files = new Map(Object.entries(initial));
	const writes: string[] = [];
	const probes: string[] = [];
	const app = {
		vault: {
			configDir: 'vault-config',
			adapter: {
				exists: async (path: string) => {
					probes.push(path);
					return path === 'vault-config' || files.has(path);
				},
				read: async (path: string) => {
					if (!files.has(path)) throw new Error('Missing file');
					return files.get(path)!;
				},
				write: async (path: string, raw: string) => {
					writes.push(path);
					files.set(path, raw);
				},
				remove: async (path: string) => {
					files.delete(path);
				},
				mkdir: async () => {},
			},
		},
	} as unknown as App;
	return { app, files, writes, probes };
}
interface Corpus {
	cases: { id: string; valid: boolean; input: unknown }[];
	resolutionCases: {
		id: string;
		records: { new?: unknown };
		readErrors?: string[];
		expected: {
			status: string;
			source?: string;
			globalNote?: string;
			localNotePattern?: string;
		};
	}[];
	writerCases: {
		id: string;
		valid: boolean;
		records: { new?: unknown };
		next: typeof names;
		expectedTargets: string[];
	}[];
	pathCases: {
		id: string;
		pattern: string;
		folder: string;
		expected: string | null;
	}[];
}
const fixtures = JSON.parse(
	readFileSync(
		new URL('./fixtures/settings-note-convention-v1.json', import.meta.url),
		'utf8',
	),
) as Corpus;
for (const f of fixtures.cases)
	test('convention schema: ' + f.id, () => {
		if (f.valid) parseSettingsNoteConvention(f.input);
		else assert.throws(() => parseSettingsNoteConvention(f.input));
	});
for (const f of fixtures.resolutionCases)
	test('vault resolution: ' + f.id, async () => {
		const value = vault();
		if (Object.hasOwn(f.records, 'new'))
			value.files.set(neutralPath, JSON.stringify(f.records.new));
		if (f.readErrors?.includes('new')) value.files.set(neutralPath, '{');
		const before = new Map(value.files);
		const state = await readConventionRecords(value.app);
		if (f.expected.status !== 'resolved')
			assert.throws(() => resolveConventionRecords(state));
		else {
			const actual = resolveConventionRecords(state);
			assert.equal(actual.source, f.expected.source);
			assert.equal(actual.globalNote, f.expected.globalNote);
			assert.equal(actual.localNotePattern, f.expected.localNotePattern);
		}
		assert.deepEqual(value.files, before);
		assert.deepEqual(value.writes, []);
	});
for (const f of fixtures.writerCases)
	test('current writer: ' + f.id, async () => {
		const value = vault();
		if (Object.hasOwn(f.records, 'new'))
			value.files.set(neutralPath, JSON.stringify(f.records.new));
		if (!f.valid)
			await assert.rejects(planConventionRecords(value.app, f.next));
		else {
			const plan = await planConventionRecords(value.app, f.next);
			assert.deepEqual(
				plan.changes.map((c) => c.path),
				f.expectedTargets.map(() => neutralPath),
			);
		}
		assert.deepEqual(value.writes, []);
	});
for (const f of fixtures.pathCases)
	test('expanded local name: ' + f.id, () => {
		const resolver = new FolderNoteConventionResolver(
			vault().app,
			structuredClone(DEFAULT_SETTINGS),
		);
		resolver.adopt({
			contract: 'settings-note-convention/v1',
			globalNote: 'index.md',
			localNotePattern: f.pattern,
		});
		const folder = { path: f.folder, name: f.folder.split('/').at(-1)! };
		if (f.expected === null)
			assert.throws(() => resolver.folderPath(folder), /unsafe filename/);
		else assert.equal(resolver.folderPath(folder), f.expected);
	});
test('absent record reads and default Apply never create configuration', async () => {
	const value = vault();
	assert.equal(await readConventionManifest(value.app), null);
	await applyConventionRecords(
		value.app,
		await planConventionRecords(value.app, {
			globalNote: 'index.md',
			localNotePattern: 'index.md',
		}),
	);
	assert.equal(value.files.size, 0);
});
test('obsolete root data is never probed, interpreted, changed or synchronized', async () => {
	const value = vault({ [inertPath]: 'malformed authored data' });
	assert.equal(await readConventionManifest(value.app), null);
	await applyConventionRecords(
		value.app,
		await planConventionRecords(value.app, names),
	);
	assert.equal(value.files.get(inertPath), 'malformed authored data');
	assert.equal(value.probes.includes(inertPath), false);
	assert.deepEqual(value.writes, [neutralPath]);
});
test('current record can return to defaults and restore its original bytes', async () => {
	const value = vault({ [neutralPath]: current });
	const plan = await planConventionRecords(value.app, names);
	await applyConventionRecords(value.app, plan);
	assert.equal(
		(await readConventionManifest(value.app))?.globalNote,
		names.globalNote,
	);
	assert.deepEqual(
		await restoreConventionRecords(value.app, plan.changes),
		[],
	);
	assert.equal(value.files.get(neutralPath), current);
});
test('changed current preview aborts before writing', async () => {
	const value = vault({ [neutralPath]: current });
	const plan = await planConventionRecords(value.app, names);
	value.files.set(neutralPath, current + '\n');
	await assert.rejects(
		assertConventionRecordsCurrent(value.app, plan),
		/changed since this preview/,
	);
	await assert.rejects(applyConventionRecords(value.app, plan));
	assert.deepEqual(value.writes, []);
});
test('failed current record write leaves the prior bytes intact', async () => {
	const value = vault({ [neutralPath]: current });
	const plan = await planConventionRecords(value.app, names);
	value.app.vault.adapter.write = async () => {
		throw new Error('Injected failure');
	};
	await assert.rejects(
		applyConventionRecords(value.app, plan),
		/Injected failure/,
	);
	assert.equal(value.files.get(neutralPath), current);
});
test('interrupted partial write is preserved and explicitly reported', async () => {
	const value = vault();
	const plan = await planConventionRecords(value.app, names);
	value.app.vault.adapter.write = async (path: string) => {
		value.files.set(path, '{');
		throw new Error('Interrupted');
	};
	await assert.rejects(
		applyConventionRecords(value.app, plan),
		/rollback needs attention/,
	);
	assert.equal(value.files.get(neutralPath), '{');
});
test('rollback removes only its own new record and preserves concurrent edits', async () => {
	const value = vault();
	const plan = await planConventionRecords(value.app, names);
	await applyConventionRecords(value.app, plan);
	assert.deepEqual(
		await restoreConventionRecords(value.app, plan.changes),
		[],
	);
	assert.equal(value.files.size, 0);
	await applyConventionRecords(value.app, plan);
	value.files.set(neutralPath, 'External edit');
	assert.match(
		(await restoreConventionRecords(value.app, plan.changes)).join(' '),
		/Preserved a changed record/,
	);
	assert.equal(value.files.get(neutralPath), 'External edit');
});
test('invalid configuration directories never probe outside vault configuration', async () => {
	for (const configDir of [
		'',
		'../outside',
		'/absolute',
		'C:/outside',
		'vault-config//bad',
	]) {
		const value = vault();
		value.app.vault.configDir = configDir;
		await assert.rejects(readConventionRecords(value.app));
		assert.deepEqual(value.probes, []);
	}
});
