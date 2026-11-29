import type { App } from 'obsidian';
import { resolveSettingsNoteConvention } from './settings-note-convention';
import type { SettingsNoteConvention } from './settings-note-convention';
import type { NoteRenamePlan } from './note-rename-plan';

export interface NoteConventionPreview {
	notes: NoteRenamePlan;
	records: ConventionRecordPlan;
}

export interface ConventionRecordState {
	paths: { neutral: string };
	contents: { neutral: string | null };
}

export interface ConventionRecordChange {
	path: string;
	before: string | null;
	after: string;
}

export interface ConventionRecordPlan {
	before: ConventionRecordState;
	changes: ConventionRecordChange[];
}

function recordPaths(app: App): ConventionRecordState['paths'] {
	const directory = app.vault.configDir;
	if (
		!directory ||
		directory
			.split(/[\\/]/)
			.some((part) => !part || part === '.' || part === '..') ||
		directory.includes(':') ||
		[...directory].some(
			(character) =>
				character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
		)
	) {
		throw new Error('Invalid vault configuration directory');
	}
	return {
		neutral: `${directory.replace(/\\/g, '/')}/plugin-settings.json`,
	};
}

async function readOptional(app: App, path: string): Promise<string | null> {
	try {
		return (await app.vault.adapter.exists(path))
			? await app.vault.adapter.read(path)
			: null;
	} catch (error) {
		throw new Error(
			`Check ${path}: ${error instanceof Error ? error.message : String(error)}`,
		);
	}
}

export async function readConventionRecords(
	app: App,
): Promise<ConventionRecordState> {
	const paths = recordPaths(app);
	return {
		paths,
		contents: {
			neutral: await readOptional(app, paths.neutral),
		},
	};
}

export function resolveConventionRecords(state: ConventionRecordState) {
	try {
		return resolveSettingsNoteConvention(
			state.contents.neutral === null
				? {}
				: { new: JSON.parse(state.contents.neutral) as unknown },
		);
	} catch (error) {
		throw new Error(
			`Check ${state.paths.neutral}: ${error instanceof Error ? error.message : String(error)}`,
		);
	}
}

export async function planConventionRecords(
	app: App,
	next: Pick<SettingsNoteConvention, 'globalNote' | 'localNotePattern'>,
): Promise<ConventionRecordPlan> {
	const before = await readConventionRecords(app);
	resolveConventionRecords(before);
	const neutral = {
		contract: 'settings-note-convention/v1' as const,
		...next,
	};
	resolveSettingsNoteConvention({ new: neutral });

	const changes: ConventionRecordChange[] = [];
	const needsRecord =
		before.contents.neutral !== null ||
		next.globalNote !== 'index.md' ||
		next.localNotePattern !== 'index.md';
	const after = `${JSON.stringify(neutral, null, 2)}\n`;
	if (needsRecord && before.contents.neutral !== after)
		changes.push({
			path: before.paths.neutral,
			before: before.contents.neutral,
			after,
		});

	return { before, changes };
}

export async function assertConventionRecordsCurrent(
	app: App,
	plan: ConventionRecordPlan,
): Promise<void> {
	if (
		JSON.stringify(await readConventionRecords(app)) !==
		JSON.stringify(plan.before)
	) {
		throw new Error(
			'Filename records changed since this preview. Review the changes again before applying.',
		);
	}
}

export async function restoreConventionRecords(
	app: App,
	changes: readonly ConventionRecordChange[],
): Promise<string[]> {
	const errors: string[] = [];
	for (const change of [...changes].reverse()) {
		try {
			const current = await readOptional(app, change.path);
			if (current === change.before) continue;
			if (current !== change.after)
				throw new Error(`Preserved a changed record: ${change.path}`);
			if (change.before === null)
				await app.vault.adapter.remove(change.path);
			else await app.vault.adapter.write(change.path, change.before);
		} catch (error) {
			errors.push(error instanceof Error ? error.message : String(error));
		}
	}
	return errors;
}

export async function applyConventionRecords(
	app: App,
	plan: ConventionRecordPlan,
): Promise<void> {
	await assertConventionRecordsCurrent(app, plan);
	const completed: ConventionRecordChange[] = [];
	try {
		for (const change of plan.changes) {
			if ((await readOptional(app, change.path)) !== change.before)
				throw new Error(
					`Record changed while applying: ${change.path}`,
				);
			const separator = change.path.lastIndexOf('/');
			const parent = separator < 0 ? '' : change.path.slice(0, separator);
			if (parent && !(await app.vault.adapter.exists(parent)))
				await app.vault.adapter.mkdir(parent);
			completed.push(change);
			await app.vault.adapter.write(change.path, change.after);
		}
	} catch (error) {
		const rollback = await restoreConventionRecords(app, completed);
		throw new Error(
			`${error instanceof Error ? error.message : String(error)}${rollback.length ? `; record rollback needs attention: ${rollback.join(', ')}` : ''}`,
		);
	}
}
