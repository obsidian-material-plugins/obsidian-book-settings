import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { registerHooks } from 'node:module';
import test from 'node:test';
import type { App } from 'obsidian';
import { TFile, TFolder } from './obsidian-runtime-stub';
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
const { NoteConventionController, NoteConventionApplyError } =
	await import('../src/note-convention-controller');
const { FolderNoteConventionResolver } =
	await import('../src/folder-note-convention');
const { readConventionManifest } = await import('../src/convention-manifest');

class BookFolder extends TFolder {
	path = 'Book';
	name = 'Book';
	isRoot(): boolean {
		return false;
	}
}

async function fixture() {
	const root = await fs.mkdtemp(
		path.join(os.tmpdir(), 'filename-migration-'),
	);
	const at = (relative: string): string => {
		const target = path.resolve(root, relative);
		assert.ok(
			target.startsWith(`${root}${path.sep}`),
			'fixture path must stay within its temporary root',
		);
		return target;
	};
	await fs.mkdir(at('vault-config'));
	await fs.mkdir(at('Book'));
	const originals = {
		'index.md':
			"---\ntitle: Library\nnew-note-template: '[[templates/Note]]'\n---\nAuthored root body.\n",
		'Book/index.md':
			"---\ntitle: Book\npanel: |\n  icon: lucide:book-open\n  accent: '#123456'\nsorting-spec: |\n  target-folder: .\n  < a-z\n---\nAuthored book body.\n",
	};
	for (const [relative, raw] of Object.entries(originals))
		await fs.writeFile(at(relative), raw);
	const legacyPath = '.obsidian-to-quartz-workspace.json';
	const legacy = JSON.stringify({
		contract: 'book-structure/v2',
		globalNote: 'index.md',
		localNotePattern: 'index.md',
	});
	await fs.writeFile(at(legacyPath), legacy);
	const files = new Map(
		Object.keys(originals).map((relative) => [
			relative,
			new TFile(relative),
		]),
	);
	let failRecord = '';
	let failPreferences = false;
	const app = {
		vault: {
			configDir: 'vault-config',
			getAllLoadedFiles: () => [new BookFolder(), ...files.values()],
			getAbstractFileByPath: (relative: string) => files.get(relative),
			adapter: {
				exists: async (relative: string) => {
					try {
						await fs.access(at(relative));
						return true;
					} catch (error) {
						if ((error as NodeJS.ErrnoException).code === 'ENOENT')
							return false;
						throw error;
					}
				},
				read: (relative: string) => fs.readFile(at(relative), 'utf8'),
				write: async (relative: string, raw: string) => {
					if (relative === failRecord) {
						failRecord = '';
						throw new Error('Injected record write failure');
					}
					await fs.writeFile(at(relative), raw);
				},
				mkdir: async (relative: string) => {
					await fs.mkdir(at(relative), { recursive: true });
				},
				remove: (relative: string) => fs.unlink(at(relative)),
			},
		},
		fileManager: {
			renameFile: async (file: TFile, destination: string) => {
				assert.equal(
					files.has(destination),
					false,
					'destination must remain free',
				);
				await fs.rename(at(file.path), at(destination));
				files.delete(file.path);
				file.path = destination;
				files.set(destination, file);
			},
		},
	} as unknown as App;
	const settings = { ...DEFAULT_SETTINGS };
	const convention = new FolderNoteConventionResolver(app, settings);
	await convention.refreshAppliedConvention(true);
	const controller = new NoteConventionController(
		app,
		settings,
		convention,
		() => {
			if (failPreferences)
				return Promise.reject(
					new Error('Injected preference write failure'),
				);
			return fs.writeFile(
				at('vault-config/preferences.json'),
				JSON.stringify(settings),
			);
		},
		async () => undefined,
	);
	const candidate = {
		...settings,
		folderNoteNamingMode: 'folder-name' as const,
		rootNoteNamingMode: 'custom' as const,
		customRootNoteName: 'Overview',
		rootWorkflowNoteName: 'Overview',
	};
	return {
		root,
		at,
		app,
		settings,
		controller,
		candidate,
		originals,
		legacy,
		legacyPath,
		failNextCurrentWrite: () => {
			failRecord = 'vault-config/plugin-settings.json';
		},
		failPreferenceWrites: () => {
			failPreferences = true;
		},
	};
}

test('real filesystem Apply migrates independent global/local names and can explicitly return to index', async () => {
	const f = await fixture();
	try {
		for (const invalid of ['../unsafe', 'name\u0001', '{{unknown}}'])
			await assert.rejects(
				f.controller.previewNoteConvention({
					...f.candidate,
					customRootNoteName: invalid,
				}),
				/Invalid filename draft/,
			);
		await assert.rejects(
			fs.access(f.at('vault-config/plugin-settings.json')),
		);
		for (const [relative, raw] of Object.entries(f.originals))
			assert.equal(await fs.readFile(f.at(relative), 'utf8'), raw);
		const preview = await f.controller.previewNoteConvention(f.candidate);
		await assert.rejects(
			fs.access(f.at('vault-config/plugin-settings.json')),
		);
		for (const [relative, raw] of Object.entries(f.originals))
			assert.equal(await fs.readFile(f.at(relative), 'utf8'), raw);
		await f.controller.applyNoteConvention(f.candidate, preview);
		assert.equal(
			await fs.readFile(f.at('Overview.md'), 'utf8'),
			f.originals['index.md'],
		);
		assert.equal(
			await fs.readFile(f.at('Book/Book.md'), 'utf8'),
			f.originals['Book/index.md'],
		);
		assert.deepEqual(await readConventionManifest(f.app), {
			contract: 'settings-note-convention/v1',
			globalNote: 'Overview.md',
			localNotePattern: '{{folder_name}}.md',
		});
		const back = {
			...f.settings,
			folderNoteNamingMode: 'index' as const,
			rootNoteNamingMode: 'index' as const,
			customRootNoteName: 'index',
			rootWorkflowNoteName: 'index',
		};
		await f.controller.applyNoteConvention(
			back,
			await f.controller.previewNoteConvention(back),
		);
		for (const [relative, raw] of Object.entries(f.originals))
			assert.equal(await fs.readFile(f.at(relative), 'utf8'), raw);
	} finally {
		await fs.rm(f.root, { recursive: true, force: true });
	}
});

test('real filesystem record failure rolls note renames and partial records back; invalid current records block preview', async () => {
	const f = await fixture();
	try {
		const preview = await f.controller.previewNoteConvention(f.candidate);
		f.failNextCurrentWrite();
		await assert.rejects(
			f.controller.applyNoteConvention(f.candidate, preview),
			(error: unknown) => {
				assert.ok(error instanceof NoteConventionApplyError);
				assert.equal(error.recovery, 'rolled-back');
				assert.match(error.message, /Injected record write failure/);
				return true;
			},
		);
		for (const [relative, raw] of Object.entries(f.originals))
			assert.equal(await fs.readFile(f.at(relative), 'utf8'), raw);
		assert.equal(await fs.readFile(f.at(f.legacyPath), 'utf8'), f.legacy);
		await assert.rejects(
			fs.access(f.at('vault-config/plugin-settings.json')),
		);
		await fs.writeFile(
			f.at('vault-config/plugin-settings.json'),
			JSON.stringify({
				contract: 'settings-note-convention/v1',
				globalNote: '../Other.md',
				localNotePattern: 'index.md',
			}),
		);
		await assert.rejects(
			f.controller.previewNoteConvention(f.candidate),
			/Invalid global or local/,
		);
		assert.equal(
			await fs.readFile(f.at('index.md'), 'utf8'),
			f.originals['index.md'],
		);
	} finally {
		await fs.rm(f.root, { recursive: true, force: true });
	}
});

test('failed preference restoration reports rollback attention while preserving notes and records', async () => {
	const f = await fixture();
	try {
		const preview = await f.controller.previewNoteConvention(f.candidate);
		f.failPreferenceWrites();
		await assert.rejects(
			f.controller.applyNoteConvention(f.candidate, preview),
			(error: unknown) => {
				assert.ok(error instanceof NoteConventionApplyError);
				assert.equal(error.recovery, 'attention');
				assert.match(
					error.message,
					/Plugin preferences: Injected preference write failure/,
				);
				return true;
			},
		);
		for (const [relative, raw] of Object.entries(f.originals))
			assert.equal(await fs.readFile(f.at(relative), 'utf8'), raw);
		assert.equal(await fs.readFile(f.at(f.legacyPath), 'utf8'), f.legacy);
		await assert.rejects(
			fs.access(f.at('vault-config/plugin-settings.json')),
		);
	} finally {
		await fs.rm(f.root, { recursive: true, force: true });
	}
});
