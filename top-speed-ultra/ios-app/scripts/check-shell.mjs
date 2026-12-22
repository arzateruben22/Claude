// Check the iPhone shell on any machine (no Mac needed): node scripts/check-shell.mjs
// The config, the Xcode project's settings that matter for review, the icon and launch screen, and that www/ holds
// the game's app build (run `npm run web` first). Exit code 1 on any problem.
import { unpackPage } from '../../scripts/pack.mjs';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const HERE = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const at = (...p) => path.join(HERE, ...p);
const out = []; let bad = 0;
const ok = (cond, name, why = '') => { out.push(`${cond ? 'PASS' : 'FAIL'} ${name}${!cond && why ? `: ${why}` : ''}`); if (!cond) bad++; };
const read = (...p) => (existsSync(at(...p)) ? readFileSync(at(...p), 'utf8') : '');

const cfg = read('capacitor.config.ts');
ok(/appId: 'com\.topspeedoc\.ultra'/.test(cfg), 'capacitor.config.ts: the app id (a placeholder, TODO for the owner)');
ok(/appName: 'Top Speed OC: Ultra'/.test(cfg), 'capacitor.config.ts: the app name');
ok(/webDir: 'www'/.test(cfg), 'capacitor.config.ts: the web dir is www/');

const plist = read('ios', 'App', 'App', 'Info.plist');
ok(!!plist, 'the Xcode project exists (ios/)', 'run npx cap add ios');
ok(/<key>CFBundleDisplayName<\/key>\s*<string>Top Speed OC: Ultra<\/string>/.test(plist), 'Info.plist: the name under the icon');
ok(/<key>ITSAppUsesNonExemptEncryption<\/key>\s*<false\/>/.test(plist), 'Info.plist: no export-compliance question (the app uses no encryption of its own)');
ok(/<key>UIStatusBarHidden<\/key>\s*<true\/>/.test(plist), 'Info.plist: the status bar hidden (a full-screen game)');
ok(/UIInterfaceOrientationPortrait<\/string>[\s\S]*UIInterfaceOrientationLandscapeLeft[\s\S]*UIInterfaceOrientationLandscapeRight/.test(plist), 'Info.plist: upright and both sideways');
ok(/<string>arm64<\/string>/.test(plist) && !/armv7/.test(plist), 'Info.plist: arm64');
const pbx = read('ios', 'App', 'App.xcodeproj', 'project.pbxproj');
ok(/PRODUCT_BUNDLE_IDENTIFIER = com\.topspeedoc\.ultra;/.test(pbx), 'Xcode project: the bundle id matches the config');
ok(/TARGETED_DEVICE_FAMILY = 1;/.test(pbx) && !/TARGETED_DEVICE_FAMILY = "1,2"/.test(pbx), 'Xcode project: iPhone only');

// the icon: a PNG, 1024 x 1024, RGB with no alpha channel (colour type 2)
const png = (p) => { const b = existsSync(p) ? readFileSync(p) : null; return b && b.readUInt32BE(0) === 0x89504e47 ? { w: b.readUInt32BE(16), h: b.readUInt32BE(20), type: b[25] } : null; };
const icon = png(at('assets', 'icon-1024.png'));
ok(!!icon && icon.w === 1024 && icon.h === 1024 && icon.type === 2, 'assets/icon-1024.png: 1024 x 1024, no transparency', JSON.stringify(icon));
const inSet = png(at('ios', 'App', 'App', 'Assets.xcassets', 'AppIcon.appiconset', 'AppIcon-512@2x.png'));
ok(!!inSet && inSet.w === 1024 && inSet.type === 2, 'the Xcode project\'s icon is the master', JSON.stringify(inSet));
ok(readFileSync(at('assets', 'icon-1024.png')).equals(readFileSync(at('ios', 'App', 'App', 'Assets.xcassets', 'AppIcon.appiconset', 'AppIcon-512@2x.png'))), 'the two icon files are the same');
const splash = png(at('ios', 'App', 'App', 'Assets.xcassets', 'Splash.imageset', 'splash-2732x2732.png'));
ok(!!splash && splash.w === 2732, 'the launch screen image', JSON.stringify(splash));
ok(/red="0\.0235" green="0\.0510" blue="0\.0941"/.test(read('ios', 'App', 'App', 'Base.lproj', 'LaunchScreen.storyboard')), 'the launch screen\'s colour is the loading screen\'s night blue');

const page = read('www', 'index.html'), www = page && unpackPage(page);   // (the packed scripts' text as well)
ok(!!www, 'www/index.html exists', 'run npm run web');
if (www) {
  ok(www.includes('<title>Top Speed OC: Ultra</title>'), 'www/index.html is the app build');
  ok(!/fonts\.googleapis\.com|https?:\/\/[^"'\s]*\.(js|css|woff2?)\b/.test(www), 'www/index.html loads no script, style or font from the network');
  ok(!www.includes('data-build="owner-test"') && !/checkout\.stripe\.com/.test(www), 'www/index.html: no owner test mark, no Stripe');
}
console.log(out.join('\n'));
console.log(`${out.length - bad}/${out.length} passed`);
process.exit(bad ? 1 : 0);
