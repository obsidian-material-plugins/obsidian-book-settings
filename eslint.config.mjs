import eslint from '@eslint/js';
import prettier from 'eslint-config-prettier';
import obsidianmd from 'eslint-plugin-obsidianmd';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
	{ ignores: ['.agents/**', 'main.js', 'node_modules/**', '.tmp-tests/**'] },
	eslint.configs.recommended,
	...tseslint.configs.recommendedTypeChecked,
	obsidianmd.configs.recommended,
	prettier,
	{
		languageOptions: {
			globals: { ...globals.browser, ...globals.node },
			parserOptions: {
				projectService: true,
				tsconfigRootDir: import.meta.dirname,
			},
		},
		rules: {
			'@typescript-eslint/no-explicit-any': 'error',
			'@typescript-eslint/no-floating-promises': 'error',
			'obsidianmd/ui/sentence-case': 'off',
		},
	},
	{
		files: ['tests/**/*.ts'],
		rules: { '@typescript-eslint/no-floating-promises': 'off' },
	},
	{
		files: ['tests/companion-integration.test.ts'],
		// This Node fixture supplies a synthetic window to exercise public drain fences.
		rules: { 'obsidianmd/no-global-this': 'off' },
	},
	{
		files: ['scripts/**/*.mjs'],
		extends: [tseslint.configs.disableTypeChecked],
		languageOptions: { parserOptions: { projectService: false } },
	},
);
