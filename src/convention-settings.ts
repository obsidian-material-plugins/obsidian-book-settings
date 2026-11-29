import { createSettingsSurface } from '@obsidian-material-plugins/obsidian-ui';
import type { SettingsSurface } from '@obsidian-material-plugins/obsidian-ui';
import { App, Modal, Setting, TFile, TFolder } from 'obsidian';
import type { Plugin, TextComponent, DropdownComponent } from 'obsidian';
import { buildConventionManifest } from './convention-manifest';
import type { NoteConventionPreview } from './convention-records';
import {
	resolvedRootNoteName,
	normalizeNoteBasename,
	validNoteBasename,
} from './folder-note-convention';
import type { FolderNoteConventionSnapshot } from './folder-note-convention';
import { planNoteRenames } from './note-rename-plan';
import type { RootBooksSettingsHost } from './settings';
import { isCompanionEnabled, openOwnSettings } from './companion-settings';
import type { BookWorkspaceSettings } from './types';
import { NoteConventionApplyError } from './note-convention-controller';
import { filenameInputText } from './folder-note-names';

type NamingMode = BookWorkspaceSettings['folderNoteNamingMode'];
const namingKeys = [
	'folderNoteNamingMode',
	'customFolderNoteName',
	'rootNoteNamingMode',
	'customRootNoteName',
	'rootWorkflowNoteName',
] as const;

function conventionPaths(convention: FolderNoteConventionSnapshot) {
	return {
		rootPath: convention.rootPath,
		localPattern: convention.pattern,
		extension: convention.extension,
	};
}
function notePlan(
	app: App,
	current: FolderNoteConventionSnapshot,
	next: FolderNoteConventionSnapshot,
) {
	const files = app.vault.getAllLoadedFiles();
	return planNoteRenames(
		files.map((file) => file.path),
		files
			.filter(
				(file): file is TFolder =>
					file instanceof TFolder && !file.isRoot(),
			)
			.map((folder) => ({ path: folder.path, name: folder.name })),
		conventionPaths(current),
		conventionPaths(next),
	);
}

export class ConventionApplyModal extends Modal {
	private surface: SettingsSurface<Setting> | null = null;
	constructor(
		app: App,
		private readonly host: RootBooksSettingsHost & Plugin,
		private readonly candidate: BookWorkspaceSettings,
		private readonly preview: NoteConventionPreview,
		private readonly onApplied: () => void,
		private readonly restoreFocus: () => void,
	) {
		super(app);
	}
	onOpen(): void {
		this.setTitle('Review settings-note filenames');
		const surface = createSettingsSurface(this.contentEl, { Setting });
		this.surface = surface;
		const plan = this.preview.notes;
		const preferencesChanged = namingKeys.some(
			(key) => this.candidate[key] !== this.host.settings[key],
		);
		const noOp =
			!plan.renames.length &&
			!this.preview.records.changes.length &&
			!preferencesChanged;
		surface.element.createEl('p', {
			text: noOp
				? 'No changes are needed. The applied filenames and naming preferences already match.'
				: `${plan.renames.length} existing ${plan.renames.length === 1 ? 'note' : 'notes'} will be renamed. ${this.preview.records.changes.length} filename ${this.preview.records.changes.length === 1 ? 'record' : 'records'} will change. No notes will be created.`,
		});
		if (preferencesChanged)
			surface.element.createEl('p', {
				text: 'Your naming preferences will also be saved in this plugin.',
			});
		if (plan.renames.length) {
			const list = surface.element.createEl('ul');
			for (const rename of plan.renames)
				list.createEl('li', { text: `${rename.from} → ${rename.to}` });
		}
		if (plan.missingRoot)
			surface.element.createEl('p', {
				text: 'The current global settings note is missing. Apply will not create it.',
			});
		const details = surface.element.createEl('details');
		details.createEl('summary', {
			text: 'Details: filename record changes',
		});
		for (const change of this.preview.records.changes) {
			details.createEl('p', {
				text: `${change.before === null ? 'Create' : 'Update'} ${change.path}`,
			});
			details.createEl('pre').createEl('code', {
				text: `Before:\n${change.before ?? '(missing)'}\nAfter:\n${change.after}`,
			});
		}
		if (!this.preview.records.changes.length)
			details.createEl('p', {
				text: 'No filename records need changing.',
			});
		const status = surface.element.createEl('p', {
			text: noOp
				? 'No changes to apply.'
				: 'Review the paths before applying.',
		});
		status.setAttribute('aria-live', 'polite');
		if (noOp) {
			surface.action({
				name: 'Review complete',
				label: 'Close',
				run: () => this.close(),
			});
			return;
		}
		const actions = surface.row({ name: 'Apply reviewed changes' });
		const cancel = actions.addAction({
			label: 'Cancel',
			run: () => this.close(),
		});
		const apply = actions.addAction({
			label: 'Apply changes',
			disabled: noOp,
			run: async () => {
				cancel.setDisabled(true);
				status.textContent = 'Applying reviewed changes…';
				try {
					await this.host.applyNoteConvention(
						this.candidate,
						this.preview,
					);
					if (this.surface !== surface) return;
					this.close();
					this.onApplied();
				} catch (error) {
					if (this.surface === surface)
						status.textContent =
							error instanceof NoteConventionApplyError
								? error.recovery === 'rolled-back'
									? 'Apply failed. Completed changes were rolled back. Review the error and preview again.'
									: 'Apply failed and rollback needs attention. Review the reported paths before making more changes.'
								: 'Apply stopped. Review the error and preview again before retrying.';
					throw error;
				} finally {
					cancel.setDisabled(false);
				}
			},
		});
		apply.button.buttonEl.classList.add('mod-cta');
		const refresh = () => {
			const active =
				this.host.runtime.api.getStatus().state === 'active' &&
				!this.host.folderNoteConvention.issue;
			apply.setDisabled(noOp || !active);
			actions.setContext({
				owner: active
					? 'Book Settings · active'
					: this.host.runtime.message,
			});
		};
		surface.onDispose(this.host.runtime.subscribe(refresh));
		refresh();
	}
	onClose(): void {
		this.surface?.dispose();
		this.surface = null;
		this.contentEl.empty();
		this.restoreFocus();
	}
}

export class ConventionSettingsModal extends Modal {
	private surface: SettingsSurface<Setting> | null = null;
	constructor(
		app: App,
		private readonly host: RootBooksSettingsHost & Plugin,
		private readonly draft: BookWorkspaceSettings,
		private readonly onApplied: () => void,
		private readonly onClosed: () => void,
		private readonly canRestoreFocus: () => boolean,
	) {
		super(app);
	}
	onOpen(): void {
		this.setTitle('Settings-note filenames');
		this.modalEl.addClass(
			'book-workspace-convention-editor-0-1-1-preview-2',
		);
		const surface = createSettingsSurface(this.contentEl, {
			Setting,
			description:
				'Preview and Apply rename only the selected notes and update the current filename record. Closing keeps your draft; no notes are created.',
		});
		this.surface = surface;
		const row = surface.row({ name: 'Global and local settings notes' });
		row.setting.settingEl.addClass('book-workspace-convention-host');
		const view = renderConventionSettings(
			row.setting,
			this.app,
			this.host,
			this.draft,
			() => {
				Object.assign(this.draft, structuredClone(this.host.settings));
				this.onApplied();
				view.refresh();
			},
			this.canRestoreFocus,
		);
		surface.onDispose(() => view.dispose());
		surface.onDispose(this.host.runtime.subscribe(() => view.refresh()));
		surface.action({
			name: 'Finish editing',
			label: 'Close',
			run: () => this.close(),
		});
	}
	onClose(): void {
		this.surface?.dispose();
		this.surface = null;
		this.contentEl.empty();
		this.onClosed();
	}
}

export function renderConventionSettings(
	setting: Setting,
	app: App,
	host: RootBooksSettingsHost & Plugin,
	draft: BookWorkspaceSettings,
	onApplied: () => void,
	canRestoreFocus: () => boolean,
): { refresh(): void; dispose(): void } {
	setting.settingEl.dataset.rootBooksReturnAnchor = 'vault-note-conventions';
	const container = setting.descEl.createDiv({
		cls: 'book-workspace-note-conventions',
	});
	const surface = createSettingsSurface(container, { Setting });
	let disposed = false;
	let review: ConventionApplyModal | null = null;
	const summary = surface.element.createDiv({
		cls: 'book-workspace-convention-summary',
	});
	summary.setAttribute('aria-live', 'polite');
	let rootInput: TextComponent | null = null;
	let localInput: TextComponent | null = null;
	let rootMode: DropdownComponent | null = null;
	let localMode: DropdownComponent | null = null;
	const actions = surface.row({
		name: 'Proposed filenames',
		description:
			'Typing changes a draft only. Preview reviews every affected note and record before Apply.',
	});
	const preview = actions.addAction({
		label: 'Preview changes',
		run: async () => {
			const candidate = candidateConvention().settings;
			const result = await host.previewNoteConvention(candidate);
			if (disposed) return;
			review = new ConventionApplyModal(
				app,
				host,
				candidate,
				result,
				onApplied,
				() => {
					if (
						!disposed &&
						canRestoreFocus() &&
						preview.button.buttonEl.isConnected
					)
						preview.button.buttonEl.focus({ preventScroll: true });
				},
			);
			host.register(() => review?.close());
			review.open();
		},
	});
	actions.addAction({
		label: 'Reset draft',
		run: () => {
			Object.assign(draft, structuredClone(host.settings));
			rootMode?.setValue(draft.rootNoteNamingMode);
			localMode?.setValue(draft.folderNoteNamingMode);
			rootInput?.setValue(filenameInputText(draft.customRootNoteName));
			localInput?.setValue(filenameInputText(draft.customFolderNoteName));
			refresh();
		},
	});
	// Fields precede actions visually while the action handles already exist for validation.
	const fields = surface.element.createDiv();
	surface.element.insertBefore(fields, actions.setting.settingEl);
	const modes = createSettingsSurface(fields, { Setting });
	const modeRow = (scope: 'root' | 'local') => {
		const row = modes.row({
			name:
				scope === 'root'
					? 'Global settings filename'
					: 'Local settings filename',
			description:
				scope === 'root'
					? 'The vault-wide settings note. Folder Notes does not manage this root note.'
					: 'Optional notes in folders override global values for their subtrees.',
		});
		row.setting.settingEl.addClass('book-workspace-convention-row');
		row.setting.addDropdown((dropdown) => {
			dropdown
				.addOption('folder-notes', 'Follow Folder Notes')
				.addOption('index', 'Use index.md')
				.addOption(
					'folder-name',
					scope === 'root'
						? 'Use the vault name'
						: 'Use the folder name',
				)
				.addOption('custom', 'Use a custom name')
				.setValue(
					scope === 'root'
						? draft.rootNoteNamingMode
						: draft.folderNoteNamingMode,
				)
				.onChange((value) => {
					if (
						![
							'folder-notes',
							'index',
							'folder-name',
							'custom',
						].includes(value)
					)
						return;
					if (scope === 'root')
						draft.rootNoteNamingMode = value as NamingMode;
					else draft.folderNoteNamingMode = value as NamingMode;
					refresh();
				});
			dropdown.selectEl.setAttribute(
				'aria-label',
				scope === 'root'
					? 'Global filename mode'
					: 'Local filename mode',
			);
			if (scope === 'root') rootMode = dropdown;
			else localMode = dropdown;
		});
		return row;
	};
	modeRow('root');
	const root = modes.row({
		name: 'Custom global filename',
		description: 'Enter a Markdown filename, for example settings.md.',
	});
	root.setting.addText((text) => {
		rootInput = text;
		text.setValue(filenameInputText(draft.customRootNoteName)).onChange(
			(value) => {
				draft.customRootNoteName = value;
				refresh();
			},
		);
		text.inputEl.setAttribute('aria-label', 'Custom global filename');
	});
	modeRow('local');
	const local = modes.row({
		name: 'Custom local filename',
		description:
			'One Markdown filename for folders with a settings note, for example settings.md.',
	});
	local.setting.addText((text) => {
		localInput = text;
		text.setValue(filenameInputText(draft.customFolderNoteName)).onChange(
			(value) => {
				draft.customFolderNoteName = value;
				refresh();
			},
		);
		text.inputEl.setAttribute('aria-label', 'Custom local filename');
	});
	const sources = surface.row({
		name: 'Source notes and helper settings',
		description:
			'Open the applied global note or a recognized book note. Helper preferences remain in each helper’s own settings.',
	});
	const globalLink = sources.addAction({
		label: 'Open global note',
		run: async () => {
			const path = host.folderNoteConvention.snapshot().rootPath;
			const file = app.vault.getAbstractFileByPath(path);
			if (!(file instanceof TFile))
				throw new Error(
					`The applied global note ${path} is missing. Create it explicitly before opening it here.`,
				);
			await app.workspace.getLeaf(false).openFile(file);
		},
	});
	sources.addAction({
		label: 'Open book source',
		run: () => host.openBookPicker(),
	});
	const helperLinks = (
		[
			['folder-notes', 'Folder Notes settings'],
			['custom-sort', 'Custom Sort settings'],
		] as const
	).map(([id, label]) => ({
		id,
		action: sources.addAction({
			label,
			disabled: !isCompanionEnabled(app, id),
			run: () => {
				if (!isCompanionEnabled(app, id))
					throw new Error(
						`${label} is unavailable. Enable the installed helper explicitly in Community plugins before opening its settings.`,
					);
				openOwnSettings(app, id);
			},
		}),
	}));
	actions.addAction({
		label: 'Recheck filenames and helpers',
		run: async () => {
			await host.refreshFolderNoteDetection();
			refresh();
		},
	});
	function candidateConvention() {
		const current = host.folderNoteConvention.snapshot();
		const rootName = resolvedRootNoteName(
			draft.rootNoteNamingMode,
			draft.customRootNoteName,
			current.detected.pattern,
			app.vault.getName(),
		);
		const settings = {
			...host.settings,
			folderNoteNamingMode: draft.folderNoteNamingMode,
			customFolderNoteName: validNoteBasename(draft.customFolderNoteName)
				? normalizeNoteBasename(draft.customFolderNoteName)
				: draft.customFolderNoteName,
			rootNoteNamingMode: draft.rootNoteNamingMode,
			customRootNoteName: validNoteBasename(draft.customRootNoteName)
				? normalizeNoteBasename(draft.customRootNoteName)
				: draft.customRootNoteName,
			rootWorkflowNoteName: rootName,
		};
		return {
			settings,
			snapshot: host.folderNoteConvention.preview(settings),
		};
	}
	function refresh(): void {
		if (disposed) return;
		for (const helper of helperLinks)
			helper.action.setDisabled(!isCompanionEnabled(app, helper.id));
		const current = host.folderNoteConvention.snapshot();
		const { snapshot, settings } = candidateConvention();
		const invalidRoot =
			draft.rootNoteNamingMode === 'custom' &&
			!validNoteBasename(draft.customRootNoteName);
		const invalidLocal =
			draft.folderNoteNamingMode === 'custom' &&
			!validNoteBasename(draft.customFolderNoteName);
		const plan = notePlan(app, current, snapshot);
		root.setting.settingEl.hidden = draft.rootNoteNamingMode !== 'custom';
		local.setting.settingEl.hidden =
			draft.folderNoteNamingMode !== 'custom';
		root.setError(
			invalidRoot
				? 'Enter a valid Markdown filename without path separators or reserved characters.'
				: '',
		);
		local.setError(
			invalidLocal
				? 'Enter a valid Markdown filename without path separators or reserved characters.'
				: '',
		);
		rootInput?.inputEl.setAttribute('aria-invalid', String(invalidRoot));
		localInput?.inputEl.setAttribute('aria-invalid', String(invalidLocal));
		let manifestError = '';
		try {
			buildConventionManifest(snapshot);
		} catch (error) {
			manifestError =
				error instanceof Error ? error.message : String(error);
		}
		const active = host.runtime.api.getStatus().state === 'active';
		const issue = host.folderNoteConvention.issue;
		summary.empty();
		summary.createDiv({
			text: issue
				? `Applied filenames unavailable: ${issue}`
				: `Applied: global ${current.rootPath}; local example ${current.folderExample}.`,
		});
		if (invalidRoot || invalidLocal)
			summary.createDiv({
				text: 'This draft has invalid filenames. Fix the fields before Preview.',
			});
		else if (
			namingKeys.some((key) => settings[key] !== host.settings[key]) ||
			current.rootPath !== snapshot.rootPath ||
			current.folderExample !== snapshot.folderExample
		)
			summary.createDiv({
				text: `Proposed (unsaved): global ${snapshot.rootPath}; local example ${snapshot.folderExample}.`,
			});
		else summary.createDiv({ text: 'No unsaved filename changes.' });
		if (!active)
			summary.createDiv({
				text: `Book Settings edits are paused. ${host.runtime.message} Recheck ownership in Book Settings; this draft is kept.`,
			});
		if (issue)
			summary.createDiv({
				text: 'Correct the reported current filename record, then recheck. Unsupported or invalid records cannot be overwritten here.',
			});
		if (plan.conflicts.length)
			summary.createDiv({
				text: `These destinations already exist: ${plan.conflicts.join(', ')}. Choose another name or resolve those files before Preview.`,
			});
		if (manifestError) summary.createDiv({ text: manifestError });
		if (
			!invalidRoot &&
			!invalidLocal &&
			!plan.conflicts.length &&
			!manifestError
		)
			summary.createDiv({
				text: `${plan.renames.length} existing ${plan.renames.length === 1 ? 'note' : 'notes'} would be renamed. No notes will be created.`,
			});
		if (
			draft.folderNoteNamingMode === 'folder-notes' ||
			draft.rootNoteNamingMode === 'folder-notes'
		)
			summary.createDiv({
				text: current.detected.available
					? `Detected from Folder Notes: ${current.detected.pattern}${current.detected.extension}`
					: 'Folder Notes naming is unavailable; index.md is the fallback.',
			});
		if (
			snapshot.pattern !== current.detected.pattern ||
			`${snapshot.pattern}${snapshot.extension}` !== 'index.md'
		)
			summary.createDiv({
				text: 'Folder Notes creation names and Custom Sort source-note names are separate helper preferences. Review them below if adopting this convention.',
			});
		preview.setDisabled(
			!active ||
				!!issue ||
				invalidRoot ||
				invalidLocal ||
				!!manifestError ||
				!!plan.conflicts.length,
		);
		globalLink.setDisabled(
			!!issue ||
				!(
					app.vault.getAbstractFileByPath(current.rootPath) instanceof
					TFile
				),
		);
		sources.setContext({
			source: issue
				? 'Resolve filename records to select a source.'
				: app.vault.getAbstractFileByPath(current.rootPath) instanceof
					  TFile
					? current.rootPath
					: `${current.rootPath} is missing; this page does not create it.`,
		});
	}
	refresh();
	return {
		refresh,
		dispose() {
			if (disposed) return;
			disposed = true;
			review?.close();
			modes.dispose();
			surface.dispose();
			container.remove();
		},
	};
}
