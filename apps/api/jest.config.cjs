module.exports = {
  clearMocks: true,
  collectCoverageFrom: ['src/**/*.ts', '!src/server.ts', '!src/generated/**', '!src/types/**'],
  coverageDirectory: 'coverage',
  moduleNameMapper: {
    '^@expense-tracker/contracts$': '<rootDir>/../../packages/contracts/dist/index.js',
  },
  preset: 'ts-jest',
  roots: ['<rootDir>/tests'],
  testEnvironment: 'node',
};
