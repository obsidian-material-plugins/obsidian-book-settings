import assert from 'node:assert/strict';
import test from 'node:test';
import {
	normalizeNoteBasename,
	resolveFolderNoteConvention,
	validNoteBasename,
	filenameInputText,
	folderNoteBasename,
} from '../src/folder-note-names';
import { DEFAULT_SETTINGS } from '../src/types';

const detectedIndex = {
	available: true,
	pattern: 'index',
	extension: '.md',
	storageLocation: 'insideFolder',
};

test('normalizes safe Markdown basenames and rejects path-like values', () => {
	assert.equal(normalizeNoteBasename(' home.md '), 'home');
	assert.equal(normalizeNoteBasename('../home'), 'index');
	assert.equal(validNoteBasename('{{folder_name}}'), true);
	assert.equal(validNoteBasename('folder/note'), false);
	assert.equal(filenameInputText('home'), 'home.md');
	assert.equal(filenameInputText('home.md'), 'home.md');
	for (const invalid of [
		'',
		'bad/name',
		'note\u0001',
		'note\u007f',
		'{{unknown}}',
	]) {
		assert.equal(validNoteBasename(invalid), false);
		assert.equal(filenameInputText(invalid), invalid);
	}
});

test('folder expansion preserves literal names and rejects unsafe complete filenames', () => {
	assert.equal(
		folderNoteBasename('Notes-{{folder_name}}', 'Cash$&'),
		'Notes-Cash$&',
	);
	assert.equal(
		folderNoteBasename('Notes-{{folder_name}}', 'Ääkköset'),
		'Notes-Ääkköset',
	);
	for (const folder of [
		'CON',
		'LPT1.notes',
		'Trailing.',
		'Trailing ',
		'bad/name',
		'bad\u0001',
	])
		assert.throws(
			() => folderNoteBasename('{{folder_name}}', folder),
			/unsafe filename/,
			folder,
		);
	assert.equal(folderNoteBasename('index', 'CON'), 'index');
});

test('follows the detected Folder Notes naming template', () => {
	const resolved = resolveFolderNoteConvention(DEFAULT_SETTINGS, {
		...detectedIndex,
		pattern: '{{folder_name}}',
	});

	assert.equal(resolved.folderExample, 'Research/Research.md');
	assert.equal(resolved.rootPath, 'index.md');
	assert.equal(resolved.quartzCompatible, false);
});

test('supports fixed custom folder notes and a separate root workflow note', () => {
	const resolved = resolveFolderNoteConvention(
		{
			...DEFAULT_SETTINGS,
			folderNoteNamingMode: 'custom',
			customFolderNoteName: '_about',
			rootWorkflowNoteName: 'home',
		},
		detectedIndex,
	);

	assert.equal(resolved.folderExample, 'Research/_about.md');
	assert.equal(resolved.rootPath, 'home.md');
	assert.equal(resolved.quartzCompatible, false);
});

test('marks the shared index convention as Quartz compatible', () => {
	const resolved = resolveFolderNoteConvention(
		{ ...DEFAULT_SETTINGS, folderNoteNamingMode: 'index' },
		detectedIndex,
	);

	assert.equal(resolved.folderExample, 'Research/index.md');
	assert.equal(resolved.quartzCompatible, true);
});

test('reports non-Markdown or external Folder Notes storage as unsupported', () => {
	const resolved = resolveFolderNoteConvention(DEFAULT_SETTINGS, {
		...detectedIndex,
		extension: '.canvas',
		storageLocation: 'parentFolder',
	});

	assert.equal(resolved.supported, false);
	assert.equal(resolved.quartzCompatible, false);
	for (const pattern of [
		'../index',
		'{{unknown}}',
		'{{folder_name}}-{{folder_name}}',
	])
		assert.equal(
			resolveFolderNoteConvention(DEFAULT_SETTINGS, {
				...detectedIndex,
				pattern,
			}).supported,
			false,
		);
});
