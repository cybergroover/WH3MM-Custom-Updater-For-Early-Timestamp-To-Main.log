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


const v3LaunchPath = path.join(sourceDir, 'native', 'crates', 'whmm-backend', 'src', 'app', 'launch.rs');
const v3ReleasePath = path.join(sourceDir, 'native', 'crates', 'whmm-backend', 'src', 'app', 'update', 'release.rs');
const v3CargoPath = path.join(sourceDir, 'native', 'Cargo.toml');

// WH3MM v3 is the native Rust/Tauri application. Patch the shared backend entry point
// before it parses the request, so Play and Continue receive the same early marker.
if (fs.existsSync(v3LaunchPath) || fs.existsSync(v3ReleasePath) || fs.existsSync(v3CargoPath)) {
  for (const file of [v3LaunchPath, v3ReleasePath, v3CargoPath, packagePath]) {
    if (!fs.existsSync(file)) fail(`Required v3 source file not found: ${file}`);
  }
  if (!/^\d+\.\d+\.\d+$/.test(customVersion)) {
    fail(`WH3MM v3 requires a stable MAJOR.MINOR.PATCH version; received '${customVersion}'.`);
  }

  const v3LaunchAnchor = 'let request = StartGameRequest::from_json(request_json)?;';
  replaceExactlyOnce(
    v3LaunchPath,
    v3LaunchAnchor,
    'log::info!("[LAUNCH ATTEMPT] startGame request received");\n        ' + v3LaunchAnchor,
    'Insert v3 launch-attempt log before request parsing',
  );

  const upstreamReleaseUrl = 'const RELEASE_URL: &str = "https://api.github.com/repos/Shazbot/WH3-Mod-Manager/releases/latest";';
  const customReleaseUrl = 'const RELEASE_URL: &str = "https://api.github.com/repos/' + customRepo + '/releases/latest";';
  replaceExactlyOnce(
    v3ReleasePath,
    upstreamReleaseUrl,
    customReleaseUrl,
    'Redirect v3 in-app update checks to the custom release repository',
  );

  const packageJson = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
  packageJson.version = customVersion;
  fs.writeFileSync(packagePath, `${JSON.stringify(packageJson, null, 2)}\n`, 'utf8');

  const cargoSource = fs.readFileSync(v3CargoPath, 'utf8');
  const workspaceVersion = cargoSource.match(/(\[workspace\.package\][\s\S]*?^version\s*=\s*")([^"]+)(")/m);
  if (!workspaceVersion) fail('Could not find [workspace.package] version in native/Cargo.toml.');
  const updatedCargo = cargoSource.replace(
    workspaceVersion[0],
    workspaceVersion[1] + customVersion + workspaceVersion[3],
  );
  fs.writeFileSync(v3CargoPath, updatedCargo, 'utf8');

  const buildInfo = {
    customRepository: customRepo,
    customVersion,
    launchLog: '[LAUNCH ATTEMPT] startGame request received; main.log prefix supplies local timestamp',
  };
  fs.writeFileSync(path.join(sourceDir, 'WH3MM-CUSTOM-BUILD.json'), `${JSON.stringify(buildInfo, null, 2)}\n`, 'utf8');

  console.log('Applied WH3MM v3 launch logging and custom update-feed patches successfully.');
  console.log(`Custom update repository: ${customRepo}`);
  console.log(`Custom package/Cargo version: ${customVersion}`);
  process.exit(0);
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
