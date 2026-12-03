import react from 'eslint-plugin-react'
import hooks from 'eslint-plugin-react-hooks'

const commonRules = {
  'no-debugger': 'error',
  'no-unreachable': 'error',
  'no-dupe-keys': 'error',
  'no-duplicate-imports': 'error'
}

export default [
  { ignores: ['**/dist/**', '**/node_modules/**'] },
  { files: ['backend/**/*.js', 'shared/**/*.js', 'workers/**/*.js', 'scripts/**/*.js'], rules: commonRules },
  {
    files: ['frontend/src/**/*.{js,jsx}'],
    languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
    plugins: { react, 'react-hooks': hooks },
    rules: {
      ...commonRules,
      'react/jsx-no-duplicate-props': 'error',
      'react/jsx-no-undef': 'error',
      'react-hooks/rules-of-hooks': 'error'
    }
  }
]
