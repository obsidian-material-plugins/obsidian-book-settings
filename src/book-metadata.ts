import { createSettingsSurface } from '@obsidian-material-plugins/obsidian-ui';
import type {
	SettingsSurface,
	RowHandle,
} from '@obsidian-material-plugins/obsidian-ui';
import {
	App,
	FuzzySuggestModal,
	getIconIds,
	Modal,
	Setting,
	TFile,
	TFolder,
	setIcon,
} from 'obsidian';
import type { ColorComponent, FuzzyMatch, TextComponent } from 'obsidian';
import { cachedFrontmatter, frontmatterRecord } from './frontmatter';
import type { FolderNoteConventionResolver } from './folder-note-convention';
import { panelLiteral, panelValues } from './panel-format';
import type { BookPanelMetadata, BookRecord } from './types';

export const DEFAULT_PANEL: BookPanelMetadata = {
	icon: 'lucide:book-open',
	accent: '#0ea5e9',
};

const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const LUCIDE_ICON = /^lucide:[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function normalizeAccent(value: unknown): string | null {
	return typeof value === 'string' && HEX_COLOR.test(value.trim())
		? value.trim().toLowerCase()
		: null;
}

export function normalizeIcon(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const normalized = value.trim();
	return LUCIDE_ICON.test(normalized) ? normalized : null;
}

function ownRecord(value: unknown): Record<string, unknown> | null {
	return typeof value === 'object' && value !== null && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: null;
}

export function panelFromFrontmatter(frontmatter: unknown): BookPanelMetadata {
	const record = ownRecord(frontmatter);
	const panel = panelValues(record?.panel);
	return {
		icon: normalizeIcon(panel?.icon) ?? DEFAULT_PANEL.icon,
		accent: normalizeAccent(panel?.accent) ?? DEFAULT_PANEL.accent,
	};
}

export function bookIdForPath(path: string): string | null {
	const [first, second] = path.split('/');
	return first && second ? first : null;
}

function displayTitle(app: App, index: TFile, fallback: string): string {
	const title = cachedFrontmatter(app, index).title;
	return typeof title === 'string' && title.trim() ? title.trim() : fallback;
}

export function collectBooks(
	app: App,
	convention: FolderNoteConventionResolver,
): BookRecord[] {
	if (convention.issue) return [];
	return app.vault
		.getRoot()
		.children.filter(
			(child): child is TFolder =>
				child instanceof TFolder && child.name !== 'templates',
		)
		.map((folder) => {
			let path: string;
			try {
				path = convention.folderPath(folder);
			} catch {
				// A bad expansion must not hide valid books or select another note.
				return null;
			}
			const index = app.vault.getAbstractFileByPath(path);
			if (!(index instanceof TFile) || index.extension !== 'md')
				return null;
			return {
				id: folder.path,
				name: displayTitle(app, index, folder.name),
				folderPath: folder.path,
				indexPath: index.path,
				panel: panelFromFrontmatter(cachedFrontmatter(app, index)),
			};
		})
		.filter((book): book is BookRecord => book !== null)
		.sort((left, right) => left.name.localeCompare(right.name));
}

export async function saveBookPanel(
	app: App,
	book: BookRecord,
	panel: BookPanelMetadata,
	expected: string,
	isActive: () => boolean,
): Promise<void> {
	const accent = normalizeAccent(panel.accent);
	const icon = normalizeIcon(panel.icon);
	if (!accent || !icon)
		throw new Error('Use a six-digit hex accent and lucide:<name> icon');
	const file = app.vault.getAbstractFileByPath(book.indexPath);
	if (!(file instanceof TFile))
		throw new Error(`Missing book index: ${book.indexPath}`);
	await app.fileManager.processFrontMatter(file, (value: unknown) => {
		const frontmatter = frontmatterRecord(value);
		if (!isActive())
			throw new Error(
				'The book service has stopped. Reopen appearance settings.',
			);
		if (panelSource(frontmatter) !== expected)
			throw new Error(
				'Book appearance changed since this editor opened. Reopen it before saving.',
			);
		frontmatter.panel = panelLiteral(icon, accent);
	});
}

export function panelSource(frontmatter: Record<string, unknown>): string {
	return JSON.stringify([
		Object.hasOwn(frontmatter, 'panel'),
		frontmatter.panel,
	]);
}

export class BookAppearanceModal extends Modal {
	private surface: SettingsSurface<Setting> | null = null;
	private picker: LucideIconPickerModal | null = null;
	private paused = false;
	private submit: ReturnType<RowHandle<Setting>['addAction']> | null = null;
	private actions: RowHandle<Setting> | null = null;
	constructor(
		app: App,
		private readonly book: BookRecord,
		private readonly onSaved: () => void,
		private readonly save: (panel: BookPanelMetadata) => Promise<void>,
	) {
		super(app);
	}
	pause(): void {
		this.paused = true;
		this.submit?.setDisabled(true);
		this.actions?.setError(
			'Book appearance is paused. Your draft is kept here. Recheck ownership in settings, then reopen the editor before saving.',
		);
	}

	onOpen(): void {
		this.setTitle(`Book appearance — ${this.book.name}`);
		const surface = createSettingsSurface(this.contentEl, {
			Setting,
			description: `Source: ${this.book.indexPath}. Save changes only this book’s shared icon and color. File tabs and its Explorer folder use this appearance; Quartz can read it too.`,
		});
		this.surface = surface;
		let accent = this.book.panel.accent;
		let icon = this.book.panel.icon;
		let accentPicker: ColorComponent | null = null;
		let syncingAccentPicker = false;
		let accentInput: TextComponent | null = null;
		let iconInput: TextComponent | null = null;
		const colorRow = surface.row({
			name: 'Book color',
			description:
				'Choose a color or enter six hex digits, such as #0ea5e9.',
		});
		const iconRow = surface.row({
			name: 'Book icon',
			description:
				'Choose a bundled Lucide icon, or enter lucide:book-open.',
		});
		const preview = surface.element.createDiv({
			cls: 'book-workspace-panel-preview',
		});
		preview.setAttribute('aria-label', 'Live book appearance preview');
		const previewIcon = preview.createSpan();
		preview.createSpan({ text: this.book.name });
		const actions = surface.row({
			name: 'Save appearance',
			description: 'Cancel keeps the source note unchanged.',
		});
		const cancel = actions.addAction({
			label: 'Cancel',
			run: () => this.close(),
		});
		this.actions = actions;
		const submit = actions.addAction({
			label: 'Save appearance',
			run: async () => {
				if (this.paused)
					throw new Error(
						'Reopen appearance after resolving service ownership.',
					);
				if (!normalizeAccent(accent) || !normalizeIcon(icon))
					throw new Error(
						'Check the book color and icon before saving.',
					);
				cancel.setDisabled(true);
				try {
					await this.save({ accent, icon });
					if (this.surface !== surface) return;
					this.onSaved();
					this.close();
				} finally {
					cancel.setDisabled(false);
				}
			},
		});
		this.submit = submit;
		submit.button.buttonEl.classList.add('mod-cta');
		const refreshPreview = (): void => {
			const validAccent = normalizeAccent(accent);
			const visibleAccent = validAccent ?? this.book.panel.accent;
			const validIcon = normalizeIcon(icon);
			if (accentPicker && accentPicker.getValue() !== visibleAccent) {
				// Obsidian also calls onChange after a programmatic update.
				syncingAccentPicker = true;
				try {
					accentPicker.setValue(visibleAccent);
				} finally {
					syncingAccentPicker = false;
				}
			}
			colorRow.setError(
				validAccent
					? ''
					: 'Enter a six-digit hex color, for example #0ea5e9.',
			);
			iconRow.setError(
				validIcon ? '' : 'Use a Lucide name such as lucide:book-open.',
			);
			accentInput?.inputEl.setAttribute(
				'aria-invalid',
				String(!validAccent),
			);
			iconInput?.inputEl.setAttribute('aria-invalid', String(!validIcon));
			submit.setDisabled(this.paused || !validAccent || !validIcon);
			previewIcon.empty();
			setIcon(
				previewIcon,
				(validIcon ?? this.book.panel.icon).replace(/^lucide:/, ''),
			);
			preview.style.setProperty('--book-workspace-accent', visibleAccent);
		};
		colorRow.setting
			.addColorPicker((picker) => {
				accentPicker = picker;
				picker.setValue(accent).onChange((value) => {
					if (syncingAccentPicker) return;
					accent = value;
					accentInput?.setValue(value);
					refreshPreview();
				});
			})
			.addText((text) => {
				accentInput = text;
				text.setValue(accent).onChange((value) => {
					accent = value.trim();
					refreshPreview();
				});
				text.inputEl.setAttribute('aria-label', 'Book color');
			});
		iconRow.setting
			.addText((text) => {
				iconInput = text;
				text.setValue(icon).onChange((value) => {
					icon = value.trim();
					refreshPreview();
				});
				text.inputEl.setAttribute('aria-label', 'Book icon');
			})
			.addButton((button) =>
				button.setButtonText('Browse icons').onClick(() => {
					if (this.picker) return;
					let choseIcon = false;
					this.picker = new LucideIconPickerModal(
						this.app,
						(selected) => {
							if (this.surface !== surface) return;
							choseIcon = true;
							icon = selected;
							iconInput?.setValue(selected);
							refreshPreview();
						},
						() => {
							this.picker = null;
							queueMicrotask(() => {
								if (this.surface !== surface || this.picker)
									return;
								const opener = choseIcon
									? iconInput?.inputEl
									: button.buttonEl;
								if (opener?.isConnected)
									opener.focus({ preventScroll: true });
							});
						},
					);
					this.picker.open();
				}),
			);
		refreshPreview();
	}
	onClose(): void {
		this.surface?.dispose();
		this.surface = null;
		this.picker?.close();
		this.picker = null;
		this.submit = null;
		this.actions = null;
		this.contentEl.empty();
	}
}

function bundledLucideIcons(): string[] {
	return [
		...new Set(
			getIconIds()
				.map(String)
				.map((id) => id.replace(/^lucide[:-]/, ''))
				.filter((id) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id))
				.map((id) => `lucide:${id}`),
		),
	].sort((left, right) => left.localeCompare(right));
}

class LucideIconPickerModal extends FuzzySuggestModal<string> {
	private readonly icons = bundledLucideIcons();

	constructor(
		app: App,
		private readonly onChoose: (icon: string) => void,
		private readonly onReturn: () => void,
	) {
		super(app);
		this.setPlaceholder("Search Obsidian's bundled Lucide icons");
	}

	getItems(): string[] {
		return this.icons;
	}

	getItemText(icon: string): string {
		return icon.replace(/^lucide:/, '');
	}

	renderSuggestion(match: FuzzyMatch<string>, element: HTMLElement): void {
		const row = element.createDiv({
			cls: 'book-workspace-icon-suggestion',
		});
		const icon = row.createSpan({
			cls: 'book-workspace-icon-suggestion-glyph',
		});
		setIcon(icon, this.getItemText(match.item));
		row.createSpan({ text: match.item });
	}

	onClose(): void {
		this.onReturn();
	}

	onChooseItem(icon: string): void {
		this.onChoose(icon);
	}
}

export class BookPickerModal extends FuzzySuggestModal<BookRecord> {
	constructor(
		app: App,
		private readonly books: BookRecord[],
		private readonly onChoose: (book: BookRecord) => void,
		task: 'open' | 'appearance' = 'open',
	) {
		super(app);
		this.setPlaceholder(
			task === 'open'
				? 'Choose a book to open'
				: 'Choose a book to edit its appearance',
		);
	}

	getItems(): BookRecord[] {
		return this.books;
	}

	getItemText(book: BookRecord): string {
		return `${book.name} — ${book.indexPath}`;
	}

	onChooseItem(book: BookRecord): void {
		this.onChoose(book);
	}
}
