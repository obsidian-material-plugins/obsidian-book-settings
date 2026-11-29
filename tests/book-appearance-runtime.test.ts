import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import type { App } from 'obsidian';
import { TFile } from './obsidian-runtime-stub';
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
const { saveBookPanel, panelSource } = await import('../src/book-metadata');
const book = {
	id: 'Book',
	name: 'Book',
	folderPath: 'Book',
	indexPath: 'Book/index.md',
	panel: { icon: 'lucide:book-open', accent: '#0ea5e9' },
};
const desired = { icon: 'lucide:library', accent: '#aabbcc' };
function fixture() {
	const file = new TFile(book.indexPath);
	const metadata: Record<string, unknown> = {
		title: 'Authored',
		panel: 'icon: lucide:book-open\naccent: "#0ea5e9"\n',
	};
	let beforeApply = () => undefined;
	const app = {
		vault: { getAbstractFileByPath: () => file },
		fileManager: {
			processFrontMatter: async (
				_file: TFile,
				update: (metadata: unknown) => void,
			) => {
				beforeApply();
				update(metadata);
			},
		},
	} as unknown as App;
	return {
		app,
		metadata,
		before: (action: () => undefined) => {
			beforeApply = action;
		},
	};
}
test('appearance edits preserve unrelated properties and reject stale panel data', async () => {
	const f = fixture();
	const expected = panelSource(f.metadata);
	f.metadata.panel = 'icon: lucide:star\naccent: "#112233"\n';
	const before = structuredClone(f.metadata);
	await assert.rejects(
		saveBookPanel(f.app, book, desired, expected, () => true),
		/changed since this editor/,
	);
	assert.deepEqual(f.metadata, before);
	await saveBookPanel(
		f.app,
		book,
		desired,
		panelSource(f.metadata),
		() => true,
	);
	assert.equal(f.metadata.title, 'Authored');
	assert.match(String(f.metadata.panel), /lucide:library/);
});
test('appearance save rechecks service ownership inside the write callback', async () => {
	const f = fixture();
	const expected = panelSource(f.metadata);
	const before = structuredClone(f.metadata);
	let active = true;
	f.before(() => {
		active = false;
		return undefined;
	});
	await assert.rejects(
		saveBookPanel(f.app, book, desired, expected, () => active),
		/service has stopped/,
	);
	assert.deepEqual(f.metadata, before);
});

test('an invalid current record cannot select private-preference paths or recognize books', async () => {
	const { FolderNoteConventionResolver } =
		await import('../src/folder-note-convention');
	const { DEFAULT_SETTINGS } = await import('../src/types');
	const { collectBooks } = await import('../src/book-metadata');
	const app = {
		vault: {
			getRoot: () => {
				throw new Error(
					'Must not inspect books without a selected convention',
				);
			},
		},
	} as unknown as App;
	const convention = new FolderNoteConventionResolver(
		app,
		structuredClone(DEFAULT_SETTINGS),
	);
	convention.block('Invalid current filename record');
	assert.throws(
		() => convention.rootPath(),
		/Invalid current filename record/,
	);
	assert.throws(
		() => convention.folderPath({ path: 'Book', name: 'Book' }),
		/Invalid current filename record/,
	);
	assert.equal(
		convention.isFolderNote(new TFile('Book/index.md') as never),
		false,
	);
	assert.deepEqual(collectBooks(app, convention), []);
});
