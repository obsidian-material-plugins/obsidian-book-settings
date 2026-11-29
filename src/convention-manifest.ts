import type { App } from 'obsidian';
import type { FolderNoteConventionSnapshot } from './folder-note-names';
import {
	readConventionRecords,
	resolveConventionRecords,
} from './convention-records';
import { validSettingsNoteName } from './settings-note-convention';

export const BOOK_STRUCTURE_CONTRACT = 'settings-note-convention/v1';

export interface BookStructureManifest {
	contract: typeof BOOK_STRUCTURE_CONTRACT;
	globalNote: string;
	localNotePattern: string;
}

export function validPortableNoteName(
	value: string,
	allowToken = false,
): boolean {
	return validSettingsNoteName(value, allowToken);
}

export function buildConventionManifest(
	convention: FolderNoteConventionSnapshot,
): BookStructureManifest {
	const globalNote = convention.rootPath;
	const localNotePattern = `${convention.pattern}${convention.extension}`;
	if (
		!convention.supported ||
		!validPortableNoteName(globalNote) ||
		!validPortableNoteName(localNotePattern, true)
	) {
		throw new Error(
			'The selected note names cannot be used by Quartz. Choose Markdown notes inside their folders.',
		);
	}
	return { contract: BOOK_STRUCTURE_CONTRACT, globalNote, localNotePattern };
}

export async function readConventionManifest(
	app: App,
): Promise<BookStructureManifest | null> {
	const state = await readConventionRecords(app);
	const record = resolveConventionRecords(state);
	if (record.source === 'fallback') return null;
	return {
		contract: BOOK_STRUCTURE_CONTRACT,
		globalNote: record.globalNote,
		localNotePattern: record.localNotePattern,
	};
}
