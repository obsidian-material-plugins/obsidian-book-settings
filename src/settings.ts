import { enhanceSetting } from '@obsidian-material-plugins/obsidian-ui';
import type { RowHandle } from '@obsidian-material-plugins/obsidian-ui';
import { PluginSettingTab, TFile } from 'obsidian';
import type { App, Setting, SettingDefinitionItem } from 'obsidian';
import type BookWorkspacePlugin from './main';
import { collectBooks } from './book-metadata';
import type { BookWorkspaceSettings } from './types';
import type { FolderNoteConventionResolver } from './folder-note-convention';
import type { NoteConventionPreview } from './convention-records';
import type { CompanionRuntime } from './companion-runtime';
import { isCompanionEnabled, openOwnSettings } from './companion-settings';

export interface RootBooksSettingsHost {
	settings: BookWorkspaceSettings;
	folderNoteConvention: FolderNoteConventionResolver;
	runtime: CompanionRuntime;
	openBookPicker(): void;
	refreshFolderNoteDetection(): Promise<void>;
	previewNoteConvention(
		candidate: BookWorkspaceSettings,
	): Promise<NoteConventionPreview>;
	applyNoteConvention(
		candidate: BookWorkspaceSettings,
		preview: NoteConventionPreview,
	): Promise<void>;
}
export class BookWorkspaceSettingTab extends PluginSettingTab {
	private draft: BookWorkspaceSettings | null = null;
	private readonly views = new Set<() => void>();
	private readonly cleanups = new Set<() => void>();
	constructor(
		app: App,
		private readonly host: BookWorkspacePlugin,
	) {
		super(app, host);
	}

	/** Ownership polling changes metadata/actions only, never the native form tree. */
	refreshMetadata(): void {
		for (const refresh of this.views) refresh();
	}
	dispose(): void {
		for (const cleanup of [...this.cleanups]) cleanup();
	}
	hide(): void {
		this.dispose();
		super.hide();
	}
	private present(
		setting: Setting,
		setup: (row: RowHandle<Setting>) => (() => void) | void,
	): () => void {
		const row = enhanceSetting(setting);
		const refresh = setup(row);
		if (refresh) {
			this.views.add(refresh);
			refresh();
		}
		const cleanup = () => {
			if (refresh) this.views.delete(refresh);
			this.cleanups.delete(cleanup);
			row.dispose();
		};
		this.cleanups.add(cleanup);
		return cleanup;
	}
	getSettingDefinitions(): SettingDefinitionItem[] {
		return [
			{
				name: 'Book Settings',
				desc: 'Give books a shared icon and color, and choose settings-note filenames. A book is a first-level folder with its recognized settings note. Part of Material Plugins; Quartz Workspace Sync is optional.',
				searchable: false,
				render: (setting) =>
					this.present(setting, () => {
						setting.setHeading();
					}),
			},
			{
				name: 'Book activity',
				desc: 'Book Settings owns appearance and settings-note filenames. Source notes remain available while edits are paused.',
				aliases: ['service ownership', 'paused', 'conflict'],
				render: (setting) =>
					this.present(setting, (row) => {
						row.addAction({
							label: 'Recheck ownership',
							run: async () => {
								await this.host.runtime.reconcile();
								this.refreshMetadata();
							},
						});
						const coordinator = row.addAction({
							label: 'Quartz Workspace Sync settings',
							run: () =>
								openOwnSettings(
									this.app,
									'root-books-workspace',
								),
						});
						return () => {
							coordinator.setDisabled(
								!isCompanionEnabled(
									this.app,
									'root-books-workspace',
								),
							);
							row.setContext({
								owner:
									this.host.runtime.api.getStatus().state ===
									'active'
										? 'Book Settings · running'
										: `Book Settings · paused · ${this.host.runtime.message}`,
							});
						};
					}),
			},
			{
				type: 'group',
				heading: 'Appearance in Obsidian',
				items: [
					{
						name: 'Book appearance',
						desc: 'The icon and accent are stored in each book’s recognized note and used on file tabs and its Explorer folder. Quartz may also read that portable appearance.',
						render: (setting) =>
							this.present(setting, (row) => {
								const action = row.addAction({
									label: 'Edit book appearance',
									run: () =>
										this.host.openAppearancePicker(
											action.button.buttonEl,
										),
								});
								row.addAction({
									label: 'Open book',
									run: () => this.host.openBookPicker(),
								});
								return () => {
									const books = collectBooks(
										this.app,
										this.host.folderNoteConvention,
									);
									const active =
										this.host.runtime.api.getStatus()
											.state === 'active';
									action.setDisabled(
										!active ||
											!!this.host.folderNoteConvention
												.issue ||
											books.length === 0,
									);
									row.setContext({
										owner: active
											? 'Book Settings · active'
											: this.host.runtime.message,
										source: books.length
											? `${books.length} recognized book notes`
											: 'No books found. Add a recognized settings note inside a first-level folder.',
									});
								};
							}),
					},
					{
						name: 'Color file tabs',
						desc: 'Local display preference. Use each book’s accent on its native file tabs.',
						render: (setting) =>
							this.present(setting, (row) => {
								setting.addToggle((toggle) =>
									toggle
										.setValue(this.host.settings.colorTabs)
										.onChange(async (value) => {
											this.host.settings.colorTabs =
												value;
											try {
												await this.host.saveSettings();
												row.setError();
											} catch (error) {
												row.setError(
													error instanceof Error
														? error.message
														: String(error),
												);
											}
										}),
								);
							}),
					},
					{
						name: 'Show book icons on tabs',
						aliases: ['show book label'],
						desc: 'Local display preference. Explorer book icons remain visible independently of this switch.',
						render: (setting) =>
							this.present(setting, (row) => {
								setting.addToggle((toggle) =>
									toggle
										.setValue(
											this.host.settings.showBookLabel,
										)
										.onChange(async (value) => {
											this.host.settings.showBookLabel =
												value;
											try {
												await this.host.saveSettings();
												row.setError();
											} catch (error) {
												row.setError(
													error instanceof Error
														? error.message
														: String(error),
												);
											}
										}),
								);
							}),
					},
				],
			},
			{
				type: 'group',
				heading: 'Shared settings-note locations',
				items: [
					{
						name: 'Global and local settings notes',
						desc: 'Review the current global/local filenames or prepare a change. Applied names stay in effect until Preview and Apply.',
						aliases: [
							'filename',
							'rename',
							'folder notes',
							'custom global filename',
							'custom local filename',
							'note locations',
						],
						render: (setting) =>
							this.present(setting, (row) => {
								const edit = row.addAction({
									label: 'Edit note locations',
									run: () => {
										this.draft ??= structuredClone(
											this.host.settings,
										);
										this.host.openNoteLocations(
											this.draft,
											() => this.refreshMetadata(),
											edit.button.buttonEl,
										);
									},
								});
								return () => {
									const current =
										this.host.folderNoteConvention.snapshot();
									row.setContext({
										source: this.host.folderNoteConvention
											.issue
											? 'Filename selection unavailable; open the editor to recheck.'
											: `Applied global: ${current.rootPath} · Local example: ${current.folderExample}`,
									});
									row.setError(
										this.host.folderNoteConvention.issue ??
											'',
									);
								};
							}),
					},
				],
			},
			{
				type: 'group',
				heading: 'Book health',
				items: [
					{
						name: 'Book health',
						desc: 'Read-only book validation, available without a coordinator.',
						render: (setting) =>
							this.present(setting, (row) => {
								const details =
									setting.descEl.createEl('details');
								const summary = details.createEl('summary');
								const issues = details.createDiv();
								const refresh = () => {
									const health = this.host.bookHealth();
									const count = health.filter(
										(item) => item.status !== 'ok',
									).length;
									const checked =
										new Date().toLocaleTimeString();
									summary.textContent = count
										? `${count} ${count === 1 ? 'check needs' : 'checks need'} attention · checked ${checked}`
										: `All book checks passed · checked ${checked}`;
									issues.empty();
									for (const item of health)
										issues.createDiv({
											text: `${item.status.toUpperCase()} · ${item.label}: ${item.detail}`,
										});
									for (const book of collectBooks(
										this.app,
										this.host.folderNoteConvention,
									)) {
										const link = issues
											.createEl('p')
											.createEl('a', {
												text: `Open appearance source: ${book.indexPath}`,
												href: '#',
											});
										link.addEventListener(
											'click',
											(event) => {
												event.preventDefault();
												const file =
													this.app.vault.getAbstractFileByPath(
														book.indexPath,
													);
												if (file instanceof TFile)
													void this.app.workspace
														.getLeaf(false)
														.openFile(file);
												else
													row.setError(
														`The source note ${book.indexPath} is missing. Recheck book health.`,
													);
											},
										);
									}
								};
								row.onDispose(() => details.remove());
								row.addAction({
									label: 'Recheck book health',
									run: refresh,
								});
								refresh();
							}),
					},
				],
			},
		];
	}
}
