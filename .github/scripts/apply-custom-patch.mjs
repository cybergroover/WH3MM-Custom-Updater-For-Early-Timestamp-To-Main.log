#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

function fail(message) {
  console.error('PATCH FAILED: ' + message);
  process.exit(1);
}

const args = process.argv.slice(2);
const options = {};
for (let i = 0; i < args.length; i += 2) {
  const key = args[i];
  const value = args[i + 1];
  if (!key?.startsWith('--') || value === undefined) {
    fail("Invalid argument pair near '" + (key ?? '') + "'.");
  }
  const name = key.slice(2);
  if (!['source', 'repo', 'version'].includes(name)) fail("Unknown argument '" + key + "'.");
  if (Object.hasOwn(options, name)) fail("Argument '" + key + "' was supplied more than once.");
  options[name] = value;
}

const sourceDir = path.resolve(options.source ?? '');
const customRepo = options.repo ?? '';
const customVersion = options.version ?? '';

if (!options.source || !fs.existsSync(sourceDir)) {
  fail('Provide --source pointing to the checked-out upstream v3 source directory.');
}
if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(customRepo)) {
  fail('--repo must be in owner/repository format.');
}
if (!/^\d+\.\d+\.\d+$/.test(customVersion)) {
  fail('--version must be a stable MAJOR.MINOR.PATCH version for WH3MM v3.');
}

function replaceExactlyOnce(source, oldText, newText, description) {
  const count = source.split(oldText).length - 1;
  if (count !== 1) {
    fail(description + ': expected exactly one matching source location, found ' + count +
      '. The upstream code may have changed; refusing to guess.');
  }
  return source.replace(oldText, newText);
}

const packagePath = path.join(sourceDir, 'package.json');
const launchPath = path.join(sourceDir, 'native', 'crates', 'whmm-backend', 'src', 'app', 'launch.rs');
const releasePath = path.join(sourceDir, 'native', 'crates', 'whmm-backend', 'src', 'app', 'update', 'release.rs');
const cargoPath = path.join(sourceDir, 'native', 'Cargo.toml');
const requiredFiles = [packagePath, launchPath, releasePath, cargoPath];

for (const file of requiredFiles) {
  if (!fs.existsSync(file)) fail('Required WH3MM v3 source file not found: ' + file);
}

// Prepare and validate every change in memory before writing any file.
const launchAnchor = 'let request = StartGameRequest::from_json(request_json)?;';
const launchSource = replaceExactlyOnce(
  fs.readFileSync(launchPath, 'utf8'),
  launchAnchor,
  'log::info!("[LAUNCH ATTEMPT] startGame request received");\n        ' + launchAnchor,
  'Insert v3 launch-attempt log before request parsing',
);

const upstreamReleaseUrl = 'const RELEASE_URL: &str = "https://api.github.com/repos/Shazbot/WH3-Mod-Manager/releases/latest";';
const customReleaseUrl = 'const RELEASE_URL: &str = "https://api.github.com/repos/' + customRepo + '/releases/latest";';
const releaseSource = replaceExactlyOnce(
  fs.readFileSync(releasePath, 'utf8'),
  upstreamReleaseUrl,
  customReleaseUrl,
  'Redirect v3 in-app update checks to the custom release repository',
);

let packageJson;
try {
  packageJson = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
} catch (error) {
  fail('Could not parse package.json: ' + error.message);
}
if (!packageJson || typeof packageJson !== 'object' || Array.isArray(packageJson)) {
  fail('package.json must contain a JSON object.');
}
packageJson.version = customVersion;
const packageOutput = JSON.stringify(packageJson, null, 2) + '\n';

let cargoSource = fs.readFileSync(cargoPath, 'utf8');
const workspaceHeader = /^\[workspace\.package\]\s*$/m.exec(cargoSource);
if (!workspaceHeader) fail('Could not find [workspace.package] in native/Cargo.toml.');
const sectionStart = workspaceHeader.index + workspaceHeader[0].length;
const tail = cargoSource.slice(sectionStart);
const nextSectionOffset = /^\[[^\]]+\]\s*$/m.exec(tail)?.index;
const sectionEnd = nextSectionOffset === undefined ? cargoSource.length : sectionStart + nextSectionOffset;
const workspaceSection = cargoSource.slice(sectionStart, sectionEnd);
const versionLines = [...workspaceSection.matchAll(/^version\s*=\s*"[^"]+"\s*$/gm)];
if (versionLines.length !== 1) {
  fail('Expected exactly one version entry in [workspace.package], found ' + versionLines.length + '.');
}
const updatedWorkspaceSection = workspaceSection.replace(
  /^version\s*=\s*"[^"]+"\s*$/m,
  'version = "' + customVersion + '"',
);
cargoSource = cargoSource.slice(0, sectionStart) + updatedWorkspaceSection + cargoSource.slice(sectionEnd);

const buildInfo = {
  customRepository: customRepo,
  customVersion,
  launchLog: '[LAUNCH ATTEMPT] startGame request received; main.log prefix supplies local timestamp',
};

// Write only after every source anchor and version field has passed validation.
fs.writeFileSync(launchPath, launchSource, 'utf8');
fs.writeFileSync(releasePath, releaseSource, 'utf8');
fs.writeFileSync(packagePath, packageOutput, 'utf8');
fs.writeFileSync(cargoPath, cargoSource, 'utf8');
fs.writeFileSync(
  path.join(sourceDir, 'WH3MM-CUSTOM-BUILD.json'),
  JSON.stringify(buildInfo, null, 2) + '\n',
  'utf8',
);

console.log('Applied WH3MM v3 launch logging and custom update-feed patches successfully.');
console.log('Custom update repository: ' + customRepo);
console.log('Custom package/Cargo version: ' + customVersion);
