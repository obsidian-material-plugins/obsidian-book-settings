import type { BookWorkspaceSettings } from './types';
import { validSettingsNoteName } from './settings-note-convention';

export const FOLDER_NAME_TOKEN = '{{folder_name}}';

export interface DetectedFolderNoteSettings {
	available: boolean;
	pattern: string;
	extension: string;
	storageLocation: string;
}

export interface FolderNoteConventionSnapshot {
	mode: BookWorkspaceSettings['folderNoteNamingMode'];
	pattern: string;
	extension: string;
	storageLocation: string;
	detected: DetectedFolderNoteSettings;
	folderExample: string;
	rootPath: string;
	supported: boolean;
	quartzCompatible: boolean;
}

export function normalizeNoteBasename(
	value: unknown,
	fallback = 'index',
): string {
	if (typeof value !== 'string') return fallback;
	const trimmed = value.trim().replace(/\.md$/i, '');
	return validSettingsNoteName(trimmed + '.md', true) ? trimmed : fallback;
}

export function validNoteBasename(value: string): boolean {
	const trimmed = value.trim().replace(/\.md$/i, '');
	return validSettingsNoteName(trimmed + '.md', true);
}

/** Complete valid filenames while retaining an invalid/empty user draft exactly. */
export function filenameInputText(value: string): string {
	return validNoteBasename(value)
		? normalizeNoteBasename(value) + '.md'
		: value;
}

export function resolvedRootNoteName(
	mode: BookWorkspaceSettings['rootNoteNamingMode'],
	customName: string,
	detectedPattern: string,
	vaultName: string,
): string {
	if (mode === 'index') return 'index';
	if (mode === 'custom') return normalizeNoteBasename(customName);
	const name =
		mode === 'folder-name'
			? vaultName
			: folderNoteBasename(detectedPattern, vaultName);
	return normalizeNoteBasename(name);
}

export function normalizedExtension(value: unknown): string {
	if (typeof value !== 'string' || !value.trim()) return '.md';
	const trimmed = value.trim().toLocaleLowerCase();
	return trimmed.startsWith('.') ? trimmed : `.${trimmed}`;
}

export function folderNoteBasename(
	pattern: string,
	folderName: string,
): string {
	const name = pattern.replace(FOLDER_NAME_TOKEN, () => folderName);
	if (!validSettingsNoteName(name + '.md'))
		throw new Error(
			`The local settings-note pattern produces an unsafe filename for folder ${JSON.stringify(folderName)}: ${JSON.stringify(name + '.md')}. Choose a fixed portable filename or change the folder name.`,
		);
	return name;
}

export function resolveFolderNoteConvention(
	settings: BookWorkspaceSettings,
	detected: DetectedFolderNoteSettings,
): FolderNoteConventionSnapshot {
	const mode = settings.folderNoteNamingMode;
	const detectedPattern = normalizeNoteBasename(detected.pattern);
	const pattern =
		mode === 'folder-notes'
			? detectedPattern
			: mode === 'folder-name'
				? FOLDER_NAME_TOKEN
				: mode === 'custom'
					? normalizeNoteBasename(settings.customFolderNoteName)
					: 'index';
	const extension =
		mode === 'folder-notes'
			? normalizedExtension(detected.extension)
			: '.md';
	const storageLocation =
		mode === 'folder-notes' ? detected.storageLocation : 'insideFolder';
	const rootName = normalizeNoteBasename(settings.rootWorkflowNoteName);
	const exampleName = folderNoteBasename(pattern, 'Research');
	const supported =
		extension === '.md' &&
		storageLocation === 'insideFolder' &&
		(mode !== 'folder-notes' || validNoteBasename(detected.pattern));

	return {
		mode,
		pattern,
		extension,
		storageLocation,
		detected,
		folderExample: `Research/${exampleName}${extension}`,
		rootPath: `${rootName}.md`,
		supported,
		quartzCompatible:
			supported && pattern === 'index' && rootName === 'index',
	};
}
