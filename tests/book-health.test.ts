import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import type { App } from 'obsidian';
import type { FolderNoteConventionResolver } from '../src/folder-note-convention';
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
const { TFile, TFolder } = await import('./obsidian-runtime-stub');
const { auditBookHealth } = await import('../src/book-health');
const { FolderNoteConventionResolver: Resolver } =
	await import('../src/folder-note-convention');
const { collectBooks } = await import('../src/book-metadata');
const { DEFAULT_SETTINGS } = await import('../src/types');

test('unsafe expanded names stay unselected and visible in health without hiding valid books', () => {
	const folders = ['Good', 'CON', 'Missing'].map((name) =>
		Object.assign(new TFolder(), { path: name, name }),
	);
	const probes: string[] = [];
	const good = new TFile('Good/Good.md');
	const app = {
		vault: {
			getRoot: () => ({ children: folders }),
			getAbstractFileByPath: (path: string) => {
				probes.push(path);
				return path === good.path ? good : null;
			},
		},
		metadataCache: {
			getFileCache: () => ({
				frontmatter: {
					title: 'Valid book',
					panel: 'icon: lucide:book-open\naccent: "#123456"\n',
				},
			}),
		},
	} as unknown as App;
	const resolver = new Resolver(app, structuredClone(DEFAULT_SETTINGS));
	resolver.adopt({
		contract: 'settings-note-convention/v1',
		globalNote: 'index.md',
		localNotePattern: '{{folder_name}}.md',
	});
	assert.deepEqual(
		collectBooks(app, resolver).map((book) => book.indexPath),
		[good.path],
	);
	const unsafe = new TFile('CON/CON.md');
	unsafe.parent = { isRoot: () => false, path: 'CON', name: 'CON' };
	assert.equal(resolver.isFolderNote(unsafe as never), false);
	const health = auditBookHealth(app, resolver);
	assert.match(
		health.find((item) => item.id === 'book-note-filenames')!.detail,
		/CON.*unsafe filename/,
	);
	assert.equal(
		health.find((item) => item.id === 'book-indexes')!.status,
		'error',
	);
	assert.match(
		health.find((item) => item.id === 'book-indexes')!.detail,
		/Missing/,
	);
	assert.equal(
		probes.some((path) => path.startsWith('CON/')),
		false,
	);
});

test('standalone book health reports missing notes and invalid appearance without a coordinator or writer', () => {
	const folders = ['Book', 'Missing', 'templates'].map((name) =>
		Object.assign(new TFolder(), { path: name, name }),
	);
	const file = new TFile('Book/index.md');
	const metadata = {
		title: 'Authored',
		panel: 'icon: lucide:star\naccent: invalid\n',
	};
	const app = {
		vault: {
			getRoot: () => ({ children: folders }),
			getAbstractFileByPath: (path: string) =>
				path === file.path ? file : null,
		},
		metadataCache: { getFileCache: () => ({ frontmatter: metadata }) },
	} as unknown as App;
	const convention = {
		issue: null,
		folderPath: (folder: { path: string }) => `${folder.path}/index.md`,
		snapshot: () => ({ quartzCompatible: true }),
	} as unknown as FolderNoteConventionResolver;
	const before = structuredClone(metadata);
	const items = auditBookHealth(app, convention);
	assert.match(
		items.find((item) => item.id === 'book-indexes')!.detail,
		/Missing/,
	);
	assert.equal(
		items.find((item) => item.id === 'book-panels')!.status,
		'warning',
	);
	assert.deepEqual(metadata, before);
});
