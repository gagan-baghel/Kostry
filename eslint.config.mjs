import js from '@eslint/js';
import tseslint from 'typescript-eslint';

const eslintConfig = [
    js.configs.recommended,
    ...tseslint.configs.recommended,
    {
        ignores: [
            '.next/**',
            '**/.next/**',
            'node_modules/**',
            'out/**',
            'build/**',
            'kostry-admin/**',
            '*.config.ts',
            '*.config.js',
            '*.config.mjs',
        ],
    },
    {
        rules: {
            '@typescript-eslint/no-unused-vars': [
                'warn',
                {
                    argsIgnorePattern: '^_',
                    varsIgnorePattern: '^_',
                },
            ],
            '@typescript-eslint/no-explicit-any': 'off',
            'no-console': [
                'warn',
                {
                    allow: ['warn', 'error'],
                },
            ],
        },
    },
    // Must stay last: flat config cascades, so an unscoped `rules` block
    // placed after this one would clobber these opt-outs (which is exactly
    // what used to happen to `no-console` for CLI scripts).
    {
        files: ['scripts/**/*.js', 'scripts/**/*.mjs'],
        languageOptions: {
            globals: {
                AbortSignal: 'readonly',
                console: 'readonly',
                fetch: 'readonly',
                process: 'readonly',
                require: 'readonly',
                module: 'readonly',
                __dirname: 'readonly',
                __filename: 'readonly',
            },
        },
        rules: {
            '@typescript-eslint/no-require-imports': 'off',
            'no-console': 'off',
        },
    },
];

export default eslintConfig;
