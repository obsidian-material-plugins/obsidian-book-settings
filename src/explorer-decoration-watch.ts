/** Explorer rows can mount after layout-ready and be replaced on expansion. */
export function watchExplorerRows(
	doc: Document,
	refresh: () => void,
): () => void {
	const win = doc.defaultView;
	if (!win || !doc.body) return () => undefined;
	let stopped = false;
	let frame: number | null = null;
	const owned = (node: Node): boolean => {
		const element =
			node.nodeType === 1 ? (node as Element) : node.parentElement;
		return !!element?.closest('.book-workspace-folder-icon');
	};
	const hasRow = (node: Node): boolean =>
		node.nodeType === 1 &&
		((node as Element).matches('.nav-folder-title') ||
			!!(node as Element).querySelector('.nav-folder-title'));
	const observer = new win.MutationObserver((records) => {
		if (stopped || frame !== null) return;
		const relevant = records.some((record) => {
			if (owned(record.target)) return false;
			if (record.type === 'attributes') return hasRow(record.target);
			const nodes = [
				...Array.from(record.addedNodes),
				...Array.from(record.removedNodes),
			].filter((node) => !owned(node));
			if (!nodes.length) return false;
			return (
				nodes.some(hasRow) ||
				(record.target.nodeType === 1 &&
					!!(record.target as Element).closest('.nav-folder-title'))
			);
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
		attributes: true,
		attributeFilter: ['data-path'],
	});
	return () => {
		stopped = true;
		observer.disconnect();
		if (frame !== null) win.cancelAnimationFrame(frame);
		frame = null;
	};
}
