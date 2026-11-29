import { TFile } from 'obsidian';
import type { App, WorkspaceLeaf } from 'obsidian';

/** Restored background leaves retain a file state without loading their view. */
export function fileForLeaf(app: App, leaf: WorkspaceLeaf): TFile | null {
	const file = (leaf.view as typeof leaf.view & { file?: TFile | null }).file;
	if (file instanceof TFile) return file;
	const state: unknown = leaf.getViewState().state;
	if (!state || typeof state !== 'object') return null;
	const path = (state as Record<string, unknown>).file;
	if (typeof path !== 'string' || !path) return null;
	const restored = app.vault.getAbstractFileByPath(path);
	return restored instanceof TFile ? restored : null;
}

/** Host headers and titles can mount or be replaced after layout-ready. */
export function watchTabHeaders(
	doc: Document,
	refresh: () => void,
): () => void {
	const win = doc.defaultView;
	if (!win || !doc.body) return () => undefined;
	let stopped = false;
	let frame: number | null = null;
	const element = (node: Node): Element | null =>
		node.nodeType === 1 ? (node as Element) : node.parentElement;
	const owned = (node: Node): boolean =>
		!!element(node)?.closest('.book-workspace-tab-icon');
	const hasHeader = (node: Node): boolean =>
		node.nodeType === 1 &&
		((node as Element).matches('.workspace-tab-header') ||
			!!(node as Element).querySelector('.workspace-tab-header'));
	const observer = new win.MutationObserver((records) => {
		if (stopped || frame !== null) return;
		const relevant = records.some((record) => {
			if (owned(record.target)) return false;
			const inHeader = !!element(record.target)?.closest(
				'.workspace-tab-header',
			);
			if (record.type !== 'childList') return inHeader;
			const nodes = [
				...Array.from(record.addedNodes),
				...Array.from(record.removedNodes),
			].filter((node) => !owned(node));
			return nodes.length > 0 && (nodes.some(hasHeader) || inHeader);
		});
		if (!relevant) return;
		frame = win.requestAnimationFrame(() => {
			frame = null;
			if (!stopped) refresh();
		});
	});
	observer.observe(doc.body, {
		childList: true,
		subtree: true,
		characterData: true,
		attributes: true,
		attributeFilter: ['aria-label', 'data-type'],
	});
	return () => {
		stopped = true;
		observer.disconnect();
		if (frame !== null) win.cancelAnimationFrame(frame);
		frame = null;
	};
}
