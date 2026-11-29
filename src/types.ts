export interface BookWorkspaceSettings {
	schemaVersion: 1;
	folderNoteNamingMode: 'folder-notes' | 'index' | 'folder-name' | 'custom';
	customFolderNoteName: string;
	rootNoteNamingMode: 'folder-notes' | 'index' | 'folder-name' | 'custom';
	customRootNoteName: string;
	rootWorkflowNoteName: string;
	colorTabs: boolean;
	showBookLabel: boolean;
}
export const DEFAULT_SETTINGS: BookWorkspaceSettings = {
	schemaVersion: 1,
	folderNoteNamingMode: 'folder-notes',
	customFolderNoteName: 'index',
	rootNoteNamingMode: 'index',
	customRootNoteName: 'index',
	rootWorkflowNoteName: 'index',
	colorTabs: true,
	showBookLabel: true,
};
export interface BookPanelMetadata {
	icon: string;
	accent: string;
}
export interface BookRecord {
	id: string;
	name: string;
	folderPath: string;
	indexPath: string;
	panel: BookPanelMetadata;
}
