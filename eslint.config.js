import ts from 'typescript-eslint'
export default ts.config(
  {
    ignores: [
      'node_modules/**',
      'out/**',
      'release/**',
      'release-next/**',
      'reports/**',
      'test-results/**',
      '.cache/**'
    ]
  },
  ...ts.configs.recommended,
  { rules: { '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }] } }
)
