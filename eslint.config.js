import js from '@eslint/js';
import globals from 'globals';

export default [
  js.configs.recommended,
  {
    files: ['src/**/*.js', 'scripts/**/*.js', 'tests/**/*.js', '*.js'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['public/**/*.js'],
    languageOptions: { globals: globals.browser },
  },
  {
    // These files run inside ServiceNow, which uses older JavaScript.
    files: ['servicenow/**/*.js'],
    languageOptions: {
      ecmaVersion: 5,
      sourceType: 'script',
      globals: {
        gs: 'readonly', GlideRecord: 'readonly', SOURCES: 'readonly', request: 'readonly', response: 'readonly',
      },
    },
  },
];
