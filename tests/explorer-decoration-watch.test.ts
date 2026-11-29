import assert from 'node:assert/strict';
import test from 'node:test';
import { watchExplorerRows } from '../src/explorer-decoration-watch';

function element(
	kind: 'row' | 'container' | 'content' | 'owned' | 'other',
): Node {
	return {
		nodeType: 1,
		matches: () => kind === 'row',
		querySelector: () => (kind === 'container' ? {} : null),
		closest: (selector: string) =>
			selector === '.book-workspace-folder-icon'
				? kind === 'owned'
					? {}
					: null
				: kind === 'row' || kind === 'content'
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
				/* A controllable host delivers deferred row mounts. */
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
	const stop = watchExplorerRows(
		{ defaultView: win, body: {} } as unknown as Document,
		() => updates++,
	);
	return {
		stop,
		get updates() {
			return updates;
		},
		get disconnected() {
			return disconnected;
		},
		get pending() {
			return frames.size;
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

test('late Explorer mount and replacement refresh without a workspace interaction', () => {
	const f = fixture();
	f.emit(element('other'), [element('container')]);
	assert.equal(f.updates, 0);
	assert.equal(f.pending, 1);
	f.flush();
	assert.equal(f.updates, 1);
	f.emit(element('content'), [element('other')], [element('other')]);
	f.emit(element('other'), [element('row')]);
	assert.equal(f.pending, 1);
	f.flush();
	assert.equal(f.updates, 2);
	f.stop();
});
test('unrelated UI changes and our own icons cannot create a refresh loop', () => {
	const f = fixture();
	f.emit(element('other'), [element('other')]);
	f.emit(element('content'), [element('owned')], [element('owned')]);
	f.emit(element('owned'), [element('other')]);
	f.flush();
	assert.equal(f.updates, 0);
	f.stop();
});
test('reused row paths refresh and stopping cancels queued decoration', () => {
	const f = fixture();
	f.emit(element('row'), [], [], 'attributes');
	f.flush();
	assert.equal(f.updates, 1);
	f.emit(element('other'), [element('row')]);
	f.stop();
	assert.equal(f.disconnected, true);
	assert.equal(f.pending, 0);
	f.flush();
	f.emit(element('other'), [element('row')]);
	f.flush();
	assert.equal(f.updates, 1);
});
test('each window observes and cancels its own pending refresh', () => {
	const main = fixture();
	const detached = fixture();
	main.emit(element('other'), [element('row')]);
	detached.emit(element('other'), [element('row')]);
	detached.stop();
	main.flush();
	detached.flush();
	assert.equal(main.updates, 1);
	assert.equal(detached.updates, 0);
	main.stop();
});
