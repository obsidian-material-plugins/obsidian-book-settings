import { DEFAULT_SETTINGS } from './types';
import type { BookWorkspaceSettings } from './types';
import { normalizeNoteBasename } from './folder-note-names';
const modes = ['folder-notes', 'index', 'folder-name', 'custom'] as const;
export function normalizeBookSettings(value: unknown): BookWorkspaceSettings {
	if (
		value &&
		typeof value === 'object' &&
		'schemaVersion' in value &&
		value.schemaVersion !== 1
	)
		throw new Error('Unsupported Book settings schema.');
	const input =
		value && typeof value === 'object' && !Array.isArray(value)
			? (value as Partial<BookWorkspaceSettings>)
			: {};
	return {
		...DEFAULT_SETTINGS,
		schemaVersion: 1,
		folderNoteNamingMode: modes.includes(input.folderNoteNamingMode!)
			? input.folderNoteNamingMode!
			: DEFAULT_SETTINGS.folderNoteNamingMode,
		rootNoteNamingMode: modes.includes(input.rootNoteNamingMode!)
			? input.rootNoteNamingMode!
			: DEFAULT_SETTINGS.rootNoteNamingMode,
		customFolderNoteName: normalizeNoteBasename(input.customFolderNoteName),
		customRootNoteName: normalizeNoteBasename(input.customRootNoteName),
		rootWorkflowNoteName: normalizeNoteBasename(input.rootWorkflowNoteName),
		colorTabs:
			typeof input.colorTabs === 'boolean' ? input.colorTabs : true,
		showBookLabel:
			typeof input.showBookLabel === 'boolean'
				? input.showBookLabel
				: true,
	};
}
