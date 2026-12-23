const path = require('path');

/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testRegex: '\\.spec\\.ts$',
  setupFiles: ['<rootDir>/jest.setup.js'],
  maxWorkers: 1,
  // The golden PNG is tied to the exact local rendering toolchain; CI sets
  // SKIP_GOLDEN=1 and leaves it to developers running the recorded setup.
  // Jest matches these regexes against slash-normalized absolute paths, so
  // resolve the file and convert Windows separators rather than relying on
  // `<rootDir>` (whose backslashes would be read as regex escapes).
  testPathIgnorePatterns:
    process.env.SKIP_GOLDEN === '1'
      ? [path.join(__dirname, 'src/generation/golden.spec.ts').replace(/\\/g, '/')]
      : [],
};
