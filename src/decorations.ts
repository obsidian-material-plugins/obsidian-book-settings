import { Modal, Notice, Plugin, TFile, WorkspaceLeaf, setIcon } from 'obsidian';
import {
	BookAppearanceModal,
	BookPickerModal,
	bookIdForPath,
	collectBooks,
	panelSource,
	saveBookPanel,
} from './book-metadata';
import { cachedFrontmatter } from './frontmatter';
import { watchExplorerRows } from './explorer-decoration-watch';
import { fileForLeaf, watchTabHeaders } from './tab-decoration-watch';
import { settingsNoteWriteGate } from './settings-note-write-gate';
import type { FolderNoteConventionResolver } from './folder-note-convention';
import type { BookRecord, BookWorkspaceSettings } from './types';

interface DecoratableLeaf extends WorkspaceLeaf {
	tabHeaderEl?: HTMLElement;
}

function bookForPath(books: BookRecord[], path: string): BookRecord | null {
	const id = bookIdForPath(path);
	return id ? (books.find((book) => book.id === id) ?? null) : null;
}

export class BookDecorations {
	private readonly status: HTMLElement;
	private stopped = false;
	private readonly writes = new Set<Promise<void>>();
	private readonly documents = new Map<Document, () => void>();
	private books: BookRecord[] = [];

	private watchDocument(doc: Document): void {
		if (this.stopped || this.documents.has(doc)) return;
		const stopExplorer = watchExplorerRows(doc, () => {
			if (!this.stopped) this.decorateExplorer(doc, this.books);
		});
		const stopTabs = watchTabHeaders(doc, () => {
			if (this.stopped) return;
			this.plugin.app.workspace.iterateAllLeaves((leaf) => {
				if (leaf.view.containerEl.ownerDocument === doc)
					this.decorateLeaf(leaf, this.books);
			});
		});
		this.documents.set(doc, () => {
			stopExplorer();
			stopTabs();
		});
	}

	private show<T extends Modal>(
		modal: T,
		returnTarget?: () => HTMLElement | null,
	): void {
		if (this.stopped) return;
		this.editors.add(modal);
		const close = modal.onClose.bind(modal) as () => void;
		modal.onClose = () => {
			this.editors.delete(modal);
			close();
			if (returnTarget)
				queueMicrotask(() => {
					if (
						this.stopped ||
						this.editors.size ||
						!this.canRestoreFocus()
					)
						return;
					const opener = returnTarget();
					if (opener?.isConnected && !opener.matches(':disabled'))
						opener.focus({ preventScroll: true });
				});
		};
		modal.open();
	}

	constructor(
		private readonly plugin: Plugin,
		private readonly settings: BookWorkspaceSettings,
		private readonly convention: FolderNoteConventionResolver,
		private readonly canRestoreFocus: () => boolean,
		private readonly editors = new Set<Modal>(),
	) {
		this.status = plugin.addStatusBarItem();
		this.status.addClass('book-workspace-status');
		this.status.setAttribute('aria-label', 'Open book');
		this.status.setAttribute('role', 'button');
		this.status.tabIndex = 0;
		this.status.addEventListener('click', () => this.openBookPicker());
		this.status.addEventListener('keydown', (event) => {
			if (event.key === 'Enter' || event.key === ' ') {
				event.preventDefault();
				this.openBookPicker();
			}
		});
	}

	start(): void {
		this.plugin.register(() => this.stopWatching());
		this.plugin.registerEvent(
			this.plugin.app.workspace.on('window-open', (_workspace, win) => {
				this.watchDocument(win.document);
				this.refresh();
			}),
		);
		this.plugin.registerEvent(
			this.plugin.app.workspace.on('window-close', (_workspace, win) => {
				this.documents.get(win.document)?.();
				this.documents.delete(win.document);
			}),
		);
		this.plugin.registerEvent(
			this.plugin.app.workspace.on('active-leaf-change', () =>
				this.refresh(),
			),
		);
		this.plugin.registerEvent(
			this.plugin.app.workspace.on('layout-change', () => this.refresh()),
		);
		this.plugin.registerEvent(
			this.plugin.app.workspace.on('file-open', () => this.refresh()),
		);
		this.plugin.registerEvent(
			this.plugin.app.metadataCache.on('changed', (file) => {
				if (this.convention.isFolderNote(file)) this.refresh();
			}),
		);
		this.plugin.registerEvent(
			this.plugin.app.metadataCache.on('resolved', () => this.refresh()),
		);
		this.refresh();
	}

	refresh(): void {
		if (this.stopped) return;
		const books = collectBooks(this.plugin.app, this.convention);
		this.books = books;
		this.watchDocument(this.status.ownerDocument);
		this.plugin.app.workspace.iterateAllLeaves((leaf) => {
			this.watchDocument(leaf.view.containerEl.ownerDocument);
			this.decorateLeaf(leaf, books);
		});
		for (const doc of this.documents.keys())
			this.decorateExplorer(doc, books);
		this.renderStatus(books);
	}

	openAppearancePicker(opener: HTMLElement | null): void {
		const books = collectBooks(this.plugin.app, this.convention);
		if (books.length === 0) {
			new Notice(
				'No books found. Add the recognized settings note inside a first-level folder, then recheck book health.',
			);
			return;
		}
		const returnTarget = () => opener;
		this.show(
			new BookPickerModal(
				this.plugin.app,
				books,
				(book) => this.openAppearance(book, returnTarget),
				'appearance',
			),
			returnTarget,
		);
	}

	private decorateLeaf(leaf: WorkspaceLeaf, books: BookRecord[]): void {
		const header = (leaf as DecoratableLeaf).tabHeaderEl;
		if (!header) return;
		const focused = header.ownerDocument.activeElement;
		const restoreFocus =
			!!focused &&
			header.contains(focused) &&
			focused.classList.contains('book-workspace-tab-icon');
		header
			.querySelectorAll('.book-workspace-tab-icon')
			.forEach((element) => element.remove());
		header.classList.remove('book-workspace-tab');
		header.style.removeProperty('--book-workspace-accent');
		header.removeAttribute('data-root-book');

		const file = fileForLeaf(this.plugin.app, leaf);
		const book = file ? bookForPath(books, file.path) : null;
		if (!book) return;
		header.dataset.rootBook = book.id;
		header.style.setProperty('--book-workspace-accent', book.panel.accent);
		if (this.settings.colorTabs) header.classList.add('book-workspace-tab');
		if (!this.settings.showBookLabel) return;

		const inner = header.querySelector<HTMLElement>(
			'.workspace-tab-header-inner',
		);
		if (!inner) return;
		const icon = inner.createSpan({ cls: 'book-workspace-tab-icon' });
		setIcon(icon, book.panel.icon.replace(/^lucide:/, ''));
		inner.prepend(icon);
		icon.setAttribute('aria-label', `Edit appearance for ${book.name}`);
		icon.setAttribute('role', 'button');
		icon.tabIndex = 0;
		const editAppearance = () =>
			this.openAppearance(book, () => {
				const currentHeader = (leaf as DecoratableLeaf).tabHeaderEl;
				if (currentHeader?.dataset.rootBook !== book.id) return null;
				return currentHeader.querySelector<HTMLElement>(
					'.book-workspace-tab-icon',
				);
			});
		icon.addEventListener('keydown', (event) => {
			if (event.key === 'Enter' || event.key === ' ') {
				event.preventDefault();
				event.stopPropagation();
				editAppearance();
			}
		});
		icon.addEventListener('click', (event) => {
			event.preventDefault();
			event.stopPropagation();
			editAppearance();
		});
		if (restoreFocus) icon.focus({ preventScroll: true });
	}

	private decorateExplorer(doc: Document, books: BookRecord[]): void {
		const titles = Array.from(
			doc.querySelectorAll<HTMLElement>('.nav-folder-title'),
		);
		for (const title of titles) {
			const path =
				title.dataset.path ?? title.parentElement?.dataset.path ?? '';
			const book = books.find(
				(candidate) => candidate.folderPath === path,
			);
			if (!book) {
				title.classList.remove('book-workspace-folder');
				title.style.removeProperty('--book-workspace-accent');
				title
					.querySelectorAll('.book-workspace-folder-icon')
					.forEach((icon) => icon.remove());
				continue;
			}
			title.addClass('book-workspace-folder');
			title.style.setProperty(
				'--book-workspace-accent',
				book.panel.accent,
			);
			const content = title.querySelector<HTMLElement>(
				'.nav-folder-title-content',
			);
			if (!content) continue;
			let icon = content.querySelector<HTMLElement>(
				'.book-workspace-folder-icon',
			);
			if (!icon) {
				icon = content.createSpan({
					cls: 'book-workspace-folder-icon',
				});
				content.prepend(icon);
			}
			if (icon.dataset.bookIcon !== book.panel.icon) {
				setIcon(icon, book.panel.icon.replace(/^lucide:/, ''));
				icon.dataset.bookIcon = book.panel.icon;
			}
		}
	}

	private renderStatus(books: BookRecord[]): void {
		this.status.empty();
		const active = this.plugin.app.workspace.getActiveFile();
		const book = active ? bookForPath(books, active.path) : null;
		this.status.setAttribute(
			'aria-label',
			book ? `Open book; current book: ${book.name}` : 'Open book',
		);
		const icon = this.status.createSpan({
			cls: 'book-workspace-status-icon',
		});
		setIcon(
			icon,
			(book?.panel.icon ?? 'lucide:library').replace(/^lucide:/, ''),
		);
		this.status.createSpan({ text: book?.name ?? 'Books' });
		this.status.style.setProperty(
			'--book-workspace-accent',
			book?.panel.accent ?? '#64748b',
		);
	}

	private openBookPicker(): void {
		const books = collectBooks(this.plugin.app, this.convention);
		if (books.length === 0) {
			new Notice(
				'No books found. Add the recognized settings note inside a first-level folder, then recheck book health.',
			);
			return;
		}
		this.show(
			new BookPickerModal(this.plugin.app, books, (book) => {
				const file = this.plugin.app.vault.getAbstractFileByPath(
					book.indexPath,
				);
				if (file instanceof TFile)
					void this.plugin.app.workspace
						.getLeaf(false)
						.openFile(file);
			}),
		);
	}

	private openAppearance(
		book: BookRecord,
		returnTarget: () => HTMLElement | null,
	): void {
		if (this.stopped) return;
		const file = this.plugin.app.vault.getAbstractFileByPath(
			book.indexPath,
		);
		if (!(file instanceof TFile)) return;
		const expected = panelSource(cachedFrontmatter(this.plugin.app, file));
		this.show(
			new BookAppearanceModal(
				this.plugin.app,
				book,
				() => this.refresh(),
				(panel) => {
					if (this.stopped)
						return Promise.reject(
							new Error('The book service has stopped.'),
						);
					const task = settingsNoteWriteGate().write(async () => {
						if (this.stopped)
							throw new Error('The book service has stopped.');
						await saveBookPanel(
							this.plugin.app,
							book,
							panel,
							expected,
							() => !this.stopped,
						);
					});
					this.writes.add(task);
					void task.then(
						() => this.writes.delete(task),
						() => this.writes.delete(task),
					);
					return task;
				},
			),
			returnTarget,
		);
	}

	async dispose(): Promise<void> {
		this.stopped = true;
		this.stopWatching();
		for (const modal of [...this.editors]) {
			if (modal instanceof BookAppearanceModal) modal.pause();
			else modal.close();
		}
		await Promise.allSettled(this.writes);
		this.plugin.app.workspace.iterateAllLeaves((leaf) => {
			const header = (leaf as DecoratableLeaf).tabHeaderEl;
			if (!header) return;
			header
				.querySelectorAll('.book-workspace-tab-icon')
				.forEach((element) => element.remove());
			header.classList.remove('book-workspace-tab');
			header.style.removeProperty('--book-workspace-accent');
			header.removeAttribute('data-root-book');
		});
		for (const doc of this.documents.keys()) this.decorateExplorer(doc, []);
		this.documents.clear();
		this.status.remove();
	}

	private stopWatching(): void {
		for (const stop of this.documents.values()) stop();
	}
}
