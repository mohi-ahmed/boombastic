import js from '@eslint/js'
import ts from 'typescript-eslint'

export default [
  js.configs.recommended,
  ...ts.configs.recommended,
  {
    files: ['src/{sim,domain,bots}/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['three', 'three/*', '**/view/**', '**/input/**', '**/app/**', 'node:*'],
              message: 'Keep simulation and decisions platform independent.',
            },
          ],
        },
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use the match seed.' },
      ],
      'no-restricted-globals': [
        'error',
        'window',
        'document',
        'Date',
        'performance',
        'requestAnimationFrame',
      ],
    },
  },
  {
    files: ['src/{bots,domain}/**/*.ts'],
    rules: { 'no-restricted-syntax': ['error', 'ImportDeclaration[source.value*="/sim/"]'] },
  },
]
