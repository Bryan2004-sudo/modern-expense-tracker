module.exports = {
  root: true,

  env: {
    browser: true,
    es2022: true,
    jest: true,
    node: true,
  },

  parser: '@typescript-eslint/parser',

  parserOptions: {
    ecmaFeatures: {
      jsx: true,
    },
    ecmaVersion: 'latest',
    sourceType: 'module',
  },

  plugins: ['@typescript-eslint', 'react-hooks', '@next/next'],

  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/recommended',
    'plugin:react-hooks/recommended',
    'plugin:@next/next/recommended',
  ],

  settings: {
    next: {
      rootDir: 'apps/web/',
    },
  },

  ignorePatterns: [
    '**/node_modules/**',
    '**/.next/**',
    '**/dist/**',
    '**/coverage/**',
    'apps/api/src/generated/prisma/**',
    'apps/web/next-env.d.ts',
  ],

  rules: {
    '@typescript-eslint/consistent-type-imports': [
      'error',
      {
        prefer: 'type-imports',
      },
    ],

    '@typescript-eslint/no-explicit-any': 'error',

    '@typescript-eslint/no-unused-vars': [
      'error',
      {
        argsIgnorePattern: '^_',
        caughtErrorsIgnorePattern: '^_',
      },
    ],
  },

  overrides: [
    {
      files: ['apps/web/**/*.tsx'],

      rules: {
        'react-hooks/exhaustive-deps': 'warn',
      },
    },
  ],
};
