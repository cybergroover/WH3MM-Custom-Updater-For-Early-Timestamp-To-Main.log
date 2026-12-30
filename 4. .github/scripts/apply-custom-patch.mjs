#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

function fail(message) {
  console.error(`PATCH FAILED: ${message}`);
  process.exit(1);
}

const args = process.argv.slice(2);
const options = {};
for (let i = 0; i < args.length; i += 2) {
  const key = args[i];
  const value = args[i + 1];
  if (!key?.startsWith('--') || value === undefined) fail(`Invalid argument pair near '${key ?? ''}'.`);
  options[key.slice(2)] = value;
}

const sourceDir = path.resolve(options.source ?? '');
const customRepo = options.repo ?? '';
const customVersion = options.version ?? '';

if (!options.source || !fs.existsSync(sourceDir)) fail('Provide --source pointing to the checked-out upstream source directory.');
if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(customRepo)) fail('--repo must be in owner/repository format.');
if (!/^[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?$/.test(customVersion)) fail('--version must be a valid three-part version, optionally with a prerelease suffix.');

function replaceExactlyOnce(filePath, oldText, newText, description) {
  const source = fs.readFileSync(filePath, 'utf8');
  const count = source.split(oldText).length - 1;
  if (count !== 1) {
    fail(`${description}: expected exactly one matching source location, found ${count}. The upstream code may have changed; refusing to guess.`);
  }
  fs.writeFileSync(filePath, source.replace(oldText, newText), 'utf8');
}

const ipcPath = path.join(sourceDir, 'src', 'ipcMainListeners.ts');
const indexPath = path.join(sourceDir, 'src', 'index.ts');
const packagePath = path.join(sourceDir, 'package.json');
for (const file of [ipcPath, indexPath, packagePath]) {
  if (!fs.existsSync(file)) fail(`Required source file not found: ${file}`);
}

const launchMarker = '      const reportLaunchOutcome = beginGameLaunch();';
const launchLog =
  '      console.log(`[LAUNCH ATTEMPT] ${new Date().toISOString()} - startGame request received`);\n' +
  launchMarker;
replaceExactlyOnce(ipcPath, launchMarker, launchLog, 'Insert launch-attempt log');

replaceExactlyOnce(
  indexPath,
  'updateAvailable("Shazbot/WH3-Mod-Manager", version)',
  `updateAvailable("${customRepo}", version)`,
  'Redirect update-version check to the custom release repository',
);
replaceExactlyOnce(
  indexPath,
  'https://api.github.com/repos/Shazbot/WH3-Mod-Manager/releases/latest',
  `https://api.github.com/repos/${customRepo}/releases/latest`,
  'Redirect update asset lookup to the custom release repository',
);

const packageJson = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
packageJson.version = customVersion;
fs.writeFileSync(packagePath, `${JSON.stringify(packageJson, null, 2)}\n`, 'utf8');

const buildInfo = {
  customRepository: customRepo,
  customVersion,
  launchLog: '[LAUNCH ATTEMPT] ISO-8601 timestamp - startGame request received',
};
fs.writeFileSync(path.join(sourceDir, 'WH3MM-CUSTOM-BUILD.json'), `${JSON.stringify(buildInfo, null, 2)}\n`, 'utf8');

console.log(`Applied WH3MM launch logging patch successfully.`);
console.log(`Custom update repository: ${customRepo}`);
console.log(`Custom package version: ${customVersion}`);
