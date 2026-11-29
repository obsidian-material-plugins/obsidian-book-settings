import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

export function verifyReleaseMetadata(
	pkg: { name: string; version: string },
	manifest: { id: string; version: string; minAppVersion: string },
	versions: Record<string, string>,
	tag: string,
): void {
	assert.match(
		tag,
		/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/,
		'Use an exact numeric release tag.',
	);
	assert.equal(pkg.name, 'obsidian-book-settings');
	assert.equal(manifest.id, 'book-workspace');
	assert.equal(pkg.version, tag, 'Tag and package version must agree.');
	assert.equal(manifest.version, tag, 'Tag and manifest version must agree.');
	assert.equal(
		versions[tag],
		manifest.minAppVersion,
		'versions.json must declare the exact minimum host version.',
	);
}

async function main(): Promise<void> {
	const tag = process.argv[2] ?? '';
	const branch = process.env.RELEASE_BRANCH ?? 'main';
	const read = async (name: string): Promise<unknown> =>
		JSON.parse(await fs.readFile(name, 'utf8')) as unknown;
	verifyReleaseMetadata(
		(await read('package.json')) as Parameters<
			typeof verifyReleaseMetadata
		>[0],
		(await read('manifest.json')) as Parameters<
			typeof verifyReleaseMetadata
		>[1],
		(await read('versions.json')) as Record<string, string>,
		tag,
	);
	const git = (...args: string[]): string =>
		execFileSync('git', args, {
			encoding: 'utf8',
			windowsHide: true,
		}).trim();
	git('check-ref-format', `refs/heads/${branch}`);
	assert.equal(
		git('rev-parse', 'HEAD'),
		git('rev-parse', `refs/tags/${tag}^{commit}`),
		'Build the exact tagged commit.',
	);
	git('merge-base', '--is-ancestor', 'HEAD', `refs/remotes/origin/${branch}`);
	assert.equal(
		git('status', '--porcelain', '--untracked-files=all'),
		'',
		'Release inputs must be clean.',
	);
	process.stdout.write(
		'Release identities, tag, minimum host and default-branch ancestry agree.\n',
	);
}

if (
	process.argv[1] &&
	path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
	await main();
