import esbuild from 'esbuild';
import process from 'node:process';

const production = process.argv[2] === 'production';

const context = await esbuild.context({
	entryPoints: { main: 'src/main.ts', styles: 'src/styles.css' },
	bundle: true,
	external: ['obsidian', 'electron', 'node:*', '@codemirror/*', '@lezer/*'],
	format: 'cjs',
	target: 'es2022',
	logLevel: 'info',
	sourcemap: production ? false : 'inline',
	treeShaking: true,
	outdir: '.',
});

if (production) {
	await context.rebuild();
	await context.dispose();
} else {
	await context.watch();
}
