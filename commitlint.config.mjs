export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'scope-enum': [2, 'always', ['web', 'api', 'ci', 'docs', 'deps', 'deps-dev', 'repo']],
  },
};
