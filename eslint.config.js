import js from '@eslint/js'
import hooks from 'eslint-plugin-react-hooks'
import ts from 'typescript-eslint'

export default ts.config(
  { ignores: ['dist', 'dist-public', 'references', 'playwright-report', 'test-results', 'cases-out', 'nextcloud/build'] },
  js.configs.recommended,
  ...ts.configs.recommended,
  { files: ['**/*.{ts,tsx}'], plugins: { 'react-hooks': hooks }, rules: { 'react-hooks/rules-of-hooks': 'error', 'react-hooks/exhaustive-deps': 'warn' } },
  // The core stays plain TypeScript: no UI, no storage, no simulation.
  { files: ['src/model/**'], ignores: ['**/*.test.ts'], rules: { 'no-restricted-imports': ['error', { patterns: ['react*', '../*'] }], 'no-restricted-globals': ['error', 'window', 'document', 'indexedDB'] } },
)
