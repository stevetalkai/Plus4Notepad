import { execFileSync } from 'node:child_process';
import { run } from '@tauri-apps/cli';

// Match the versioned ICU symbols selected by src-tauri/icu_build.rs.
// libicu-dev is a build dependency. Only the matching runtime belongs in the deb.
const version = execFileSync('pkg-config', ['--modversion', 'icu-i18n'], {
  encoding: 'utf8',
}).trim();
const major = version.split('.')[0];
if (!/^\d+$/.test(major)) throw new Error(`Unexpected ICU version: ${version}`);
const runtime = `libicu${major}`;
const config = { bundle: { linux: { deb: { depends: [runtime] } } } };
console.log(`Adding Debian runtime dependency ${runtime} for ICU ${version}`);
await run(['build', '--bundles', 'deb', '--config', JSON.stringify(config)], 'npm run build:deb');
