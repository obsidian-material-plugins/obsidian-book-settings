import { TFile, TFolder } from 'obsidian';
import type { App } from 'obsidian';
import { buildConventionManifest } from './convention-manifest';
import {
	applyConventionRecords,
	assertConventionRecordsCurrent,
	planConventionRecords,
	resolveConventionRecords,
	restoreConventionRecords,
} from './convention-records';
import type { NoteConventionPreview } from './convention-records';
import type { FolderNoteConventionResolver } from './folder-note-convention';
import { planNoteRenames } from './note-rename-plan';
import type { BookWorkspaceSettings } from './types';
import { validNoteBasename } from './folder-note-names';

/** Local operation outcome for UI recovery; this does not change portable data. */
export class NoteConventionApplyError extends Error {
	constructor(
		message: string,
		readonly recovery: 'rolled-back' | 'attention',
	) {
		super(message);
	}
}

export class NoteConventionController {
	private running = false;
	constructor(
		private readonly app: App,
		private readonly settings: BookWorkspaceSettings,
		private readonly convention: FolderNoteConventionResolver,
		private readonly save: () => Promise<void>,
		private readonly refresh: () => Promise<void>,
	) {}
	async previewNoteConvention(
		candidate: BookWorkspaceSettings,
	): Promise<NoteConventionPreview> {
		if (
			(candidate.rootNoteNamingMode === 'custom' &&
				!validNoteBasename(candidate.customRootNoteName)) ||
			(candidate.folderNoteNamingMode === 'custom' &&
				!validNoteBasename(candidate.customFolderNoteName)) ||
			!validNoteBasename(candidate.rootWorkflowNoteName)
		)
			throw new Error(
				'Invalid filename draft. Use portable Markdown filenames before Preview or Apply.',
			);
		if (this.convention.issue) throw new Error(this.convention.issue);
		const current = this.convention.snapshot();
		const next = this.convention.preview(candidate);
		const nextManifest = buildConventionManifest(next);
		const records = await planConventionRecords(this.app, {
			globalNote: nextManifest.globalNote,
			localNotePattern: nextManifest.localNotePattern,
		});
		const recorded = resolveConventionRecords(records.before);
		if (
			recorded.globalNote !== current.rootPath ||
			recorded.localNotePattern !==
				`${current.pattern}${current.extension}`
		)
			throw new Error(
				'Filename records changed. Reload the plugin before previewing changes.',
			);
		const files = this.app.vault.getAllLoadedFiles();
		const plan = planNoteRenames(
			files.map((file) => file.path),
			files
				.filter(
					(file): file is TFolder =>
						file instanceof TFolder && !file.isRoot(),
				)
				.map((folder) => ({ path: folder.path, name: folder.name })),
			{
				rootPath: current.rootPath,
				localPattern: current.pattern,
				extension: current.extension,
			},
			{
				rootPath: next.rootPath,
				localPattern: next.pattern,
				extension: next.extension,
			},
		);
		if (plan.conflicts.length > 0)
			throw new Error(
				`These destinations already exist: ${plan.conflicts.join(', ')}`,
			);
		return { notes: plan, records };
	}

	async applyNoteConvention(
		candidate: BookWorkspaceSettings,
		preview: NoteConventionPreview,
	): Promise<void> {
		if (this.running)
			throw new Error(
				'Another filename change is already being applied.',
			);
		this.running = true;
		try {
			await this.applyNoteConventionChange(candidate, preview);
		} finally {
			this.running = false;
		}
	}

	private async applyNoteConventionChange(
		candidate: BookWorkspaceSettings,
		preview: NoteConventionPreview,
	): Promise<void> {
		const refreshed = await this.previewNoteConvention(candidate);
		if (JSON.stringify(refreshed) !== JSON.stringify(preview))
			throw new Error(
				'Settings notes changed since this preview. Review the filenames again before applying.',
			);
		await assertConventionRecordsCurrent(this.app, preview.records);
		const plan = preview.notes;
		const current = this.convention.snapshot();
		const next = this.convention.preview(candidate);
		const nextManifest = buildConventionManifest(next);
		const completed: typeof plan.renames = [];
		const previous = { ...this.settings };
		let recordsCommitted = false;
		this.convention.changing = true;
		try {
			for (const rename of plan.renames) {
				const file = this.app.vault.getAbstractFileByPath(rename.from);
				if (!(file instanceof TFile))
					throw new Error(
						`Settings note disappeared: ${rename.from}`,
					);
				await this.app.fileManager.renameFile(file, rename.to);
				completed.push(rename);
			}
			await applyConventionRecords(this.app, preview.records);
			recordsCommitted = true;
			for (const key of [
				'folderNoteNamingMode',
				'customFolderNoteName',
				'rootNoteNamingMode',
				'customRootNoteName',
				'rootWorkflowNoteName',
			] as const)
				Object.assign(this.settings, { [key]: candidate[key] });
			this.convention.adopt(nextManifest);
			await this.save();
			await this.refresh();
		} catch (error) {
			for (const key of [
				'folderNoteNamingMode',
				'customFolderNoteName',
				'rootNoteNamingMode',
				'customRootNoteName',
				'rootWorkflowNoteName',
			] as const)
				Object.assign(this.settings, { [key]: previous[key] });
			const rollbackErrors: string[] = [];
			if (recordsCommitted)
				rollbackErrors.push(
					...(await restoreConventionRecords(
						this.app,
						preview.records.changes,
					)),
				);
			for (const rename of completed.reverse()) {
				try {
					const file = this.app.vault.getAbstractFileByPath(
						rename.to,
					);
					if (!(file instanceof TFile))
						throw new Error(`Missing ${rename.to}`);
					await this.app.fileManager.renameFile(file, rename.from);
				} catch (rollbackError) {
					rollbackErrors.push(
						rollbackError instanceof Error
							? rollbackError.message
							: String(rollbackError),
					);
				}
			}
			this.convention.adopt(buildConventionManifest(current));
			await this.save().catch((error) => {
				rollbackErrors.push(
					`Plugin preferences: ${error instanceof Error ? error.message : String(error)}`,
				);
			});
			const reason =
				error instanceof Error ? error.message : String(error);
			throw new NoteConventionApplyError(
				rollbackErrors.length
					? `${reason}; rollback needs attention: ${rollbackErrors.join(', ')}`
					: reason,
				rollbackErrors.length ||
					reason.includes('rollback needs attention')
					? 'attention'
					: 'rolled-back',
			);
		} finally {
			this.convention.changing = false;
		}
	}
}
