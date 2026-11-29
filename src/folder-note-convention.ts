import { normalizePath } from 'obsidian';
import type { App, TFile, TFolder } from 'obsidian';
import {
	folderNoteBasename,
	normalizedExtension,
	resolveFolderNoteConvention,
} from './folder-note-names';
import type {
	DetectedFolderNoteSettings,
	FolderNoteConventionSnapshot,
} from './folder-note-names';
import { readConventionManifest } from './convention-manifest';
import type { BookStructureManifest } from './convention-manifest';
import { settingsNoteWriteGate } from './settings-note-write-gate';
import { readPluginSettings as pluginSettings } from './companion-settings';
import type { BookWorkspaceSettings } from './types';

export {
	normalizeNoteBasename,
	resolveFolderNoteConvention,
	resolvedRootNoteName,
	validNoteBasename,
} from './folder-note-names';
export type {
	DetectedFolderNoteSettings,
	FolderNoteConventionSnapshot,
} from './folder-note-names';

export class FolderNoteConventionResolver {
	issue: string | null = null;
	changing = false;
	private recordEpoch = -1;
	private applied: Pick<
		BookStructureManifest,
		'globalNote' | 'localNotePattern'
	> | null = null;
	private detected: DetectedFolderNoteSettings = {
		available: false,
		pattern: 'index',
		extension: '.md',
		storageLocation: 'insideFolder',
	};

	constructor(
		private readonly app: App,
		private readonly settings: BookWorkspaceSettings,
	) {}

	async refreshDetection(): Promise<void> {
		const stored = await pluginSettings(this.app, 'folder-notes');
		const rawPattern = stored.folderNoteName;
		this.detected = {
			available:
				typeof rawPattern === 'string' && Boolean(rawPattern.trim()),
			pattern:
				typeof rawPattern === 'string' && rawPattern.trim()
					? rawPattern.trim()
					: 'index',
			extension: normalizedExtension(stored.folderNoteType),
			storageLocation:
				typeof stored.storageLocation === 'string'
					? stored.storageLocation
					: 'insideFolder',
		};
	}

	async refreshAppliedConvention(force = false): Promise<void> {
		if (this.changing) return;
		if (this.issue) force = true;
		const epoch = settingsNoteWriteGate().epoch;
		if (!force && this.recordEpoch === epoch) return;
		try {
			this.adopt(
				(await readConventionManifest(this.app)) ?? {
					contract: 'settings-note-convention/v1',
					globalNote: 'index.md',
					localNotePattern: 'index.md',
				},
			);
			this.recordEpoch = epoch;
		} catch (error) {
			this.block(error instanceof Error ? error.message : String(error));
			throw error;
		}
	}
	snapshot(): FolderNoteConventionSnapshot {
		const resolved = resolveFolderNoteConvention(
			this.settings,
			this.detected,
		);
		if (!this.applied) return resolved;
		const pattern = this.applied.localNotePattern.slice(0, -3);
		return {
			...resolved,
			pattern,
			extension: '.md',
			storageLocation: 'insideFolder',
			rootPath: this.applied.globalNote,
			folderExample: `Research/${folderNoteBasename(pattern, 'Research')}.md`,
			supported: true,
			quartzCompatible:
				pattern === 'index' && this.applied.globalNote === 'index.md',
		};
	}

	adopt(manifest: BookStructureManifest): void {
		this.issue = null;
		this.recordEpoch = settingsNoteWriteGate().epoch;
		this.applied = {
			globalNote: manifest.globalNote,
			localNotePattern: manifest.localNotePattern,
		};
	}

	block(reason: string): void {
		this.issue = reason;
		this.applied = null;
	}

	preview(settings: BookWorkspaceSettings): FolderNoteConventionSnapshot {
		return resolveFolderNoteConvention(settings, this.detected);
	}

	rootPath(): string {
		if (this.issue) throw new Error(this.issue);
		return this.snapshot().rootPath;
	}

	folderPath(folder: Pick<TFolder, 'path' | 'name'>): string {
		if (this.issue) throw new Error(this.issue);
		const convention = this.snapshot();
		const name = folderNoteBasename(convention.pattern, folder.name);
		return normalizePath(`${folder.path}/${name}${convention.extension}`);
	}

	isFolderNote(file: TFile): boolean {
		if (this.issue) return false;
		try {
			return Boolean(
				file.extension === 'md' &&
				file.parent &&
				!file.parent.isRoot() &&
				file.path === this.folderPath(file.parent),
			);
		} catch {
			// Unsafe expansion is not a note; health reports the folder-specific reason.
			return false;
		}
	}

	isRootWorkflowNote(file: TFile): boolean {
		if (this.issue) return false;
		return file.path === this.rootPath();
	}
}
