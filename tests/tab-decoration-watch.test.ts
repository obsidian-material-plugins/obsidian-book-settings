import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import type { App, WorkspaceLeaf } from 'obsidian';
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
const { fileForLeaf, watchTabHeaders } =
	await import('../src/tab-decoration-watch');

test('restored deferred tabs resolve their saved file without loading or activating', () => {
	const file = new TFile('Book/chapter.md');
	const reads: string[] = [];
	const app = {
		vault: {
			getAbstractFileByPath(path: string) {
				reads.push(path);
				return path === file.path ? file : null;
			},
		},
	} as unknown as App;
	const leaf = {
		view: {},
		isDeferred: true,
		getViewState: () => ({ type: 'markdown', state: { file: file.path } }),
		loadIfDeferred: () => {
			throw new Error('Decorations must leave background views deferred');
		},
	} as unknown as WorkspaceLeaf;
	assert.equal(fileForLeaf(app, leaf), file);
	assert.deepEqual(reads, [file.path]);
});

test('loaded file wins over restored state, and empty or unavailable states stay undecorated', () => {
	const file = new TFile('Current/chapter.md');
	const app = {
		vault: { getAbstractFileByPath: () => ({ path: 'A folder' }) },
	} as unknown as App;
	const loaded = {
		view: { file },
		getViewState: () => {
			throw new Error('A loaded view must not use an old saved path');
		},
	} as unknown as WorkspaceLeaf;
	assert.equal(fileForLeaf(app, loaded), file);
	for (const state of [
		undefined,
		null,
		'',
		{},
		{ file: '' },
		{ file: 4 },
		{ file: 'A folder' },
	]) {
		const leaf = {
			view: {},
			getViewState: () => ({ state }),
		} as unknown as WorkspaceLeaf;
		assert.equal(fileForLeaf(app, leaf), null);
	}
});

function element(
	kind: 'header' | 'container' | 'title' | 'owned' | 'other',
): Node {
	return {
		nodeType: 1,
		matches: () => kind === 'header',
		querySelector: () => (kind === 'container' ? {} : null),
		closest: (selector: string) =>
			selector === '.book-workspace-tab-icon'
				? kind === 'owned'
					? {}
					: null
				: kind === 'header' || kind === 'title'
					? {}
					: null,
	} as unknown as Node;
}

function fixture() {
	let deliver: MutationCallback = () => undefined;
	let disconnected = false;
	let updates = 0;
	let next = 0;
	const frames = new Map<number, FrameRequestCallback>();
	const win = {
		MutationObserver: class {
			constructor(callback: MutationCallback) {
				deliver = callback;
			}
			observe() {
				/* The host fixture delivers mounts and title replacements. */
			}
			disconnect() {
				disconnected = true;
			}
		},
		requestAnimationFrame(callback: FrameRequestCallback) {
			frames.set(++next, callback);
			return next;
		},
		cancelAnimationFrame(id: number) {
			frames.delete(id);
		},
	};
	const stop = watchTabHeaders(
		{ defaultView: win, body: {} } as unknown as Document,
		() => updates++,
	);
	return {
		stop,
		get updates() {
			return updates;
		},
		get pending() {
			return frames.size;
		},
		get disconnected() {
			return disconnected;
		},
		emit(
			target: Node,
			added: Node[] = [],
			removed: Node[] = [],
			type = 'childList',
		) {
			deliver(
				[
					{
						target,
						addedNodes: added,
						removedNodes: removed,
						type,
					} as unknown as MutationRecord,
				],
				{} as MutationObserver,
			);
		},
		flush() {
			const callbacks = [...frames.values()];
			frames.clear();
			callbacks.forEach((callback) => callback(0));
		},
	};
}

test('late tab mount, header replacement and host title changes refresh without a tab switch', () => {
	const f = fixture();
	f.emit(element('other'), [element('container')]);
	f.emit(element('other'), [element('header')], [element('header')]);
	assert.equal(f.pending, 1);
	f.flush();
	assert.equal(f.updates, 1);
	f.emit(element('title'), [element('other')], [element('other')]);
	f.flush();
	const text = {
		nodeType: 3,
		parentElement: element('title'),
	} as unknown as Node;
	f.emit(text, [], [], 'characterData');
	f.flush();
	f.emit(element('header'), [], [], 'attributes');
	f.flush();
	assert.equal(f.updates, 4);
	f.stop();
});

test('owned icon insertion, removal and descendants cannot create a decoration loop', () => {
	const f = fixture();
	f.emit(element('title'), [element('owned')], [element('owned')]);
	f.emit(element('owned'), [element('other')]);
	f.emit(element('owned'), [], [], 'attributes');
	f.emit(element('other'), [element('other')]);
	f.flush();
	assert.equal(f.updates, 0);
	f.stop();
});

test('detached documents cancel their queued work independently and ignore later callbacks', () => {
	const main = fixture();
	const detached = fixture();
	main.emit(element('other'), [element('header')]);
	detached.emit(element('other'), [element('header')]);
	detached.stop();
	assert.equal(detached.disconnected, true);
	assert.equal(detached.pending, 0);
	main.flush();
	detached.flush();
	detached.emit(element('title'), [], [], 'characterData');
	detached.flush();
	assert.equal(main.updates, 1);
	assert.equal(detached.updates, 0);
	main.stop();
});
