import { TFile, TFolder } from 'obsidian';
import type { App } from 'obsidian';
import { collectBooks, normalizeAccent, normalizeIcon } from './book-metadata';
import { cachedFrontmatter } from './frontmatter';
import { panelValues } from './panel-format';
import type { FolderNoteConventionResolver } from './folder-note-convention';
export interface BookHealthItem {
	id: string;
	label: string;
	detail: string;
	status: 'ok' | 'warning' | 'error';
}
export function auditBookHealth(
	app: App,
	convention: FolderNoteConventionResolver,
): BookHealthItem[] {
	if (convention.issue)
		return [
			{
				id: 'settings-note-records',
				label: 'Settings-note records',
				detail: convention.issue,
				status: 'error',
			},
		];
	const folders = app.vault
		.getRoot()
		.children.filter(
			(child): child is TFolder =>
				child instanceof TFolder && child.name !== 'templates',
		);
	const books = collectBooks(app, convention);
	const invalidNames: string[] = [];
	const missingIndexes = folders.filter((folder) => {
		let path: string;
		try {
			path = convention.folderPath(folder);
		} catch (error) {
			invalidNames.push(
				`${folder.path}: ${error instanceof Error ? error.message : String(error)}`,
			);
			return false;
		}
		return !(app.vault.getAbstractFileByPath(path) instanceof TFile);
	});
	const invalidPanels = books.filter((book) => {
		const file = app.vault.getAbstractFileByPath(book.indexPath);
		if (!(file instanceof TFile)) return true;
		const panel = cachedFrontmatter(app, file).panel;
		const values = panelValues(panel);
		if (!values) return true;
		return !normalizeIcon(values.icon) || !normalizeAccent(values.accent);
	});

	return [
		...(invalidNames.length
			? [
					{
						id: 'book-note-filenames',
						label: 'Unsafe book note filenames',
						detail: invalidNames.join('\n'),
						status: 'error' as const,
					},
				]
			: []),
		{
			id: 'books-detected',
			label: 'Detected books',
			detail: `${books.length} first-level folder${books.length === 1 ? '' : 's'} with the configured folder note`,
			status: books.length > 0 ? 'ok' : 'warning',
		},
		{
			id: 'book-indexes',
			label: 'Book folder notes',
			detail:
				invalidNames.length > 0
					? 'Some folder-note names cannot be selected safely; review Unsafe book note filenames.' +
						(missingIndexes.length
							? ` Missing in: ${missingIndexes.map((folder) => folder.path).join(', ')}`
							: '')
					: missingIndexes.length === 0
						? 'Every first-level book folder has its configured folder note'
						: `Missing in: ${missingIndexes.map((folder) => folder.path).join(', ')}`,
			status:
				missingIndexes.length === 0 && invalidNames.length === 0
					? 'ok'
					: 'error',
		},
		{
			id: 'quartz-compatibility',
			label: 'Quartz filename support',
			detail: convention.snapshot().quartzCompatible
				? 'Root and folder notes use index.md'
				: 'Custom names need a current settings-note reader and staging adapter in the Quartz host. Verify the installed reader before building.',
			status: convention.snapshot().quartzCompatible ? 'ok' : 'warning',
		},
		{
			id: 'book-panels',
			label: 'Portable book appearance',
			detail:
				invalidPanels.length === 0
					? 'Every book has a valid Lucide icon and six-digit accent'
					: `Missing or invalid in: ${invalidPanels.map((book) => book.name).join(', ')}`,
			status: invalidPanels.length === 0 ? 'ok' : 'warning',
		},
	];
}
