// Run from the game folder after npm ci in ios-app/ and cap sync ios.
// Arguments are the original web, original app, revised web and revised app HTML.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const shell = 'ios-app/ios/App/';
const require = createRequire(resolve('ios-app/package.json'));
const project = require('xcode').project(shell+'App.xcodeproj/project.pbxproj');
project.parseSync();
const objects = project.hash.project.objects;
const target = project.getFirstTarget().firstTarget;
const sources = target.buildPhases.find(p => p.comment === 'Sources');
const files = objects.PBXSourcesBuildPhase[sources.value].files.map(ref =>
  objects.PBXFileReference[objects.PBXBuildFile[ref.value].fileRef].path);
for (const file of ['SceneDelegate.swift', 'OCFileShare.swift']) {
  assert.equal(files.filter(f => f === file).length, 1);
}
const args = process.argv.slice(2);
assert.equal(args.length,4);
const builds = args.map((path,index) => {
  const html = readFileSync(path);
  const share = html.includes('ocShare');
  const trace = html.includes('OC_DEVICE');
  assert.equal(share, index === 3);
  assert.equal(trace, false);
  if (index === 3) assert(html.equals(readFileSync(shell+'App/public/index.html')));
  return { file:['webBefore','iosBefore','webAfter','iosAfter'][index],
    bytes:html.length, sha256:createHash('sha256').update(html).digest('hex'), share, trace };
});
console.log(JSON.stringify({files, builds, synced:true},null,2));
