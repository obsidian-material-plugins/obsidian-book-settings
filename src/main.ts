import { Notice, Plugin, TFile } from 'obsidian';
import type { Modal } from 'obsidian';
import { BookPickerModal, collectBooks } from './book-metadata';
import { auditBookHealth } from './book-health';
import { BookDecorations } from './decorations';
import { CompanionRuntime } from './companion-runtime';
import { openOwnSettings } from './companion-settings';
import { FolderNoteConventionResolver } from './folder-note-convention';
import { NoteConventionController } from './note-convention-controller';
import type { NoteConventionPreview } from './convention-records';
import { PluginServiceScope } from './service-scope';
import { settingsNoteWriteGate } from './settings-note-write-gate';
import { BookWorkspaceSettingTab } from './settings';
import { normalizeBookSettings } from './settings-model';
import { ConventionSettingsModal } from './convention-settings';
import { DEFAULT_SETTINGS } from './types';
import type { BookWorkspaceSettings } from './types';

export default class BookWorkspacePlugin extends Plugin {
	settings: BookWorkspaceSettings = structuredClone(DEFAULT_SETTINGS);
	readonly folderNoteConvention = new FolderNoteConventionResolver(
		this.app,
		this.settings,
	);
	private scope: Plugin | null = null;
	private decorations: BookDecorations | null = null;
	private pendingEdits = new Set<Promise<void>>();
	private saved: Promise<void> = Promise.resolve();
	private ready = false;
	private readonly navigation = new Set<Modal>();
	private readonly dialogs = new Set<Modal>();
	private readonly convention = new NoteConventionController(
		this.app,
		this.settings,
		this.folderNoteConvention,
		() => this.saveSettings(),
		() => this.refreshFolderNoteDetection(),
	);
	readonly runtime = new CompanionRuntime(
		this.app,
		'book-workspace',
		['book-appearance', 'book-naming'],
		[
			{ id: 'companion-integration', version: 1 },
			{ id: 'book-appearance', version: 2 },
			{ id: 'settings-note-convention', version: 1 },
		],
		() => this.startServices(),
		() => this.stopServices(),
		() => openOwnSettings(this.app, 'book-workspace'),
	);
	readonly compatiblePluginApi = Object.assign(this.runtime.api, {
		capabilities: { bookHealth: 1 as const },
		readBookHealth: () => this.bookHealth(),
	});
	bookHealth() {
		return auditBookHealth(this.app, this.folderNoteConvention);
	}

	async onload(): Promise<void> {
		Object.assign(
			this.settings,
			normalizeBookSettings(await this.loadData()),
		);
		try {
			await this.refreshFolderNoteDetection();
		} catch (error) {
			new Notice(`Book features are paused: ${String(error)}`);
		}
		const tab = new BookWorkspaceSettingTab(this.app, this);
		this.addSettingTab(tab);
		this.register(this.runtime.subscribe(() => tab.refreshMetadata()));
		this.register(() => tab.dispose());
		this.register(() => {
			for (const modal of this.navigation) modal.close();
			this.navigation.clear();
			for (const modal of this.dialogs) modal.close();
			this.dialogs.clear();
		});
		this.addCommand({
			id: 'edit-book-appearance',
			name: 'Edit book appearance',
			callback: () => this.openAppearancePicker(),
		});
		this.app.workspace.onLayoutReady(() => {
			this.ready = true;
			void this.runtime.reconcile();
		});
		this.registerInterval(
			window.setInterval(() => {
				if (this.ready) void this.runtime.reconcile();
			}, 1000),
		);
	}
	private async startServices(): Promise<void> {
		if (!this.ready) throw new Error('Waiting for the workspace.');
		if (this.scope) return;
		await settingsNoteWriteGate().write(async () => {
			await this.refreshFolderNoteDetection();
			const scope = this.addChild(
				new PluginServiceScope(this.app, this.manifest),
			);
			this.scope = scope;
			this.decorations = new BookDecorations(
				scope,
				this.settings,
				this.folderNoteConvention,
				() => this.ready && !this.navigation.size,
				this.dialogs,
			);
			this.decorations.start();
		});
	}
	private async stopServices(): Promise<void> {
		await Promise.allSettled(this.pendingEdits);
		if (this.scope) this.removeChild(this.scope);
		this.scope = null;
		await this.decorations?.dispose();
		this.decorations = null;
		await this.saved;
	}
	async saveSettings(): Promise<void> {
		const snapshot = structuredClone(this.settings);
		const task = this.saved
			.catch(() => undefined)
			.then(() => this.saveData(snapshot));
		this.saved = task;
		await task;
		this.decorations?.refresh();
	}
	async refreshFolderNoteDetection(): Promise<void> {
		await this.folderNoteConvention.refreshDetection();
		await this.folderNoteConvention.refreshAppliedConvention(true);
		this.decorations?.refresh();
	}
	previewNoteConvention(
		candidate: BookWorkspaceSettings,
	): Promise<NoteConventionPreview> {
		return this.convention.previewNoteConvention(candidate);
	}
	async applyNoteConvention(
		candidate: BookWorkspaceSettings,
		preview: NoteConventionPreview,
	): Promise<void> {
		if (this.runtime.api.getStatus().state !== 'active')
			throw new Error(
				'Resolve service ownership before changing settings-note filenames.',
			);
		const task = settingsNoteWriteGate().migrate(() => {
			if (this.runtime.api.getStatus().state !== 'active')
				throw new Error(
					'Book Settings is paused. Recheck ownership and preview again.',
				);
			return this.convention.applyNoteConvention(candidate, preview);
		});
		this.pendingEdits.add(task);
		try {
			await task;
		} finally {
			this.pendingEdits.delete(task);
		}
	}
	openAppearancePicker(origin?: HTMLElement): void {
		if (this.runtime.api.getStatus().state !== 'active') {
			new Notice(this.runtime.message);
			return;
		}
		const opener =
			origin ?? (activeDocument.activeElement as HTMLElement | null);
		this.decorations?.openAppearancePicker(opener);
	}
	openBookPicker(): void {
		if (this.folderNoteConvention.issue) {
			new Notice(
				`Recheck the filename records before opening a book: ${this.folderNoteConvention.issue}`,
			);
			return;
		}
		const books = collectBooks(this.app, this.folderNoteConvention);
		if (!books.length) {
			new Notice(
				'No books found. Add the recognized settings note inside a first-level folder, then recheck book health.',
			);
			return;
		}
		const modal = new BookPickerModal(this.app, books, (book) => {
			const file = this.app.vault.getAbstractFileByPath(book.indexPath);
			if (file instanceof TFile)
				void this.app.workspace.getLeaf(false).openFile(file);
		});
		const onClose = modal.onClose.bind(modal) as () => void;
		modal.onClose = () => {
			this.navigation.delete(modal);
			onClose();
		};
		this.navigation.add(modal);
		modal.open();
	}
	openNoteLocations(
		draft: BookWorkspaceSettings,
		onApplied: () => void,
		origin?: HTMLElement,
	): void {
		const opener =
			origin ?? (activeDocument.activeElement as HTMLElement | null);
		const modal: ConventionSettingsModal = new ConventionSettingsModal(
			this.app,
			this,
			draft,
			onApplied,
			() => {
				this.dialogs.delete(modal);
				if (
					this.ready &&
					!this.dialogs.size &&
					!this.navigation.size &&
					opener?.isConnected
				)
					opener.focus({ preventScroll: true });
			},
			() =>
				this.ready &&
				this.dialogs.size === 1 &&
				this.dialogs.has(modal) &&
				!this.navigation.size,
		);
		this.dialogs.add(modal);
		modal.open();
	}
	onunload(): void {
		this.ready = false;
		void this.runtime
			.dispose()
			.catch((error) =>
				console.warn('Book service shutdown needs attention', error),
			);
	}
}
