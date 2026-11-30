const {dirname, join} = require('node:path');
const coreConfig = require('../hphvision-core/jest.config.cjs');

const corePackage = dirname(
  require.resolve('@hiperhealth/hphvision-core/package.json'),
);

module.exports = {
  ...coreConfig,
  moduleNameMapper: {
    ...coreConfig.moduleNameMapper,
    '^@hiperhealth/hphvision-core$': join(corePackage, 'src/index.ts'),
  },
};
