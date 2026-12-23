'use strict';

module.exports = {
  testEnvironment: 'node',
  clearMocks: true,
  projects: [
    {
      displayName: 'unit',
      testMatch: ['<rootDir>/tests/unit/**/*.test.js'],
    },
    {
      displayName: 'integration',
      testMatch: ['<rootDir>/tests/integration/**/*.test.js'],
    },
    {
      displayName: 'smoke',
      testMatch: ['<rootDir>/tests/smoke/**/*.test.js'],
    },
  ],
};
