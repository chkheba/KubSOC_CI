'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT_DIR = path.resolve(__dirname, '..');

const REQUIRED_FILES = [
  'src/server.js',
  'src/app.js',
  'public/index.html',
  'public/styles.css',
  'public/app.js',
  'db/migrate.js',
  'db/seed.js',
  'db/migrations/001_initial_schema.sql',
  'db/migrations/002_service_desk_portal.sql',
  'db/migrations/003_roles_workflow_notifications.sql',
];

const JS_DIRS = ['src', 'public', 'db', 'scripts'];

function collectJsFiles(dirPath) {
  const results = [];
  if (!fs.existsSync(dirPath)) return results;

  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectJsFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      results.push(fullPath);
    }
  }
  return results;
}

function runBuild() {
  for (const relPath of REQUIRED_FILES) {
    const absPath = path.join(ROOT_DIR, relPath);
    if (!fs.existsSync(absPath)) {
      throw new Error(`Missing required build file: ${relPath}`);
    }
  }

  const jsFiles = JS_DIRS.flatMap((dir) => collectJsFiles(path.join(ROOT_DIR, dir)));

  for (const file of jsFiles) {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  }

  console.log(
    JSON.stringify({
      status: 'ok',
      checkedJsFiles: jsFiles.length,
      verifiedAssets: REQUIRED_FILES.length,
      message: 'Build verification passed',
    })
  );
}

try {
  runBuild();
} catch (err) {
  console.error(JSON.stringify({ status: 'error', message: err.message }));
  process.exit(1);
}
