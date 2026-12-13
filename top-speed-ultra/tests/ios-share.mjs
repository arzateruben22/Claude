// An emulated WKScriptMessageHandlerWithReply for the actual export functions.
// Only a signed device run can verify the native UI and a destination's file.
import { chromium } from 'playwright';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const root = 'ios-app/ios/App/';
const shell = readFileSync(root + 'App/SceneDelegate.swift', 'utf8');
const swift = readFileSync(root + 'App/OCFileShare.swift', 'utf8');
const pbx = readFileSync(root + 'App.xcodeproj/project.pbxproj', 'utf8');
assert.match(shell, /rootViewController = OCGameController\(\)/);
assert.equal(pbx.split('OCFileShare.swift in Sources').length, 3);
assert.match(swift, /WKScriptMessageHandlerWithReply/);
assert.match(swift, /message\.frameInfo\.isMainFrame/);
assert.match(swift, /url\.scheme == "capacitor", url\.host == "localhost"/);
assert.match(swift, /contentWorld: \.page, name: "ocShare"/);
assert.match(swift, /completionWithItemsHandler[\s\S]*removeItem[\s\S]*completed \? "shared" : "declined"/);
console.log('PASS static Xcode source, origin, main frame, sheet completion and cleanup checks');

const bundle = await build({
  entryPoints: ['src/ui/runCard.ts'], write: false, bundle: true, globalName: 'cards',
  format: 'iife', platform: 'browser', jsx: 'automatic', loader: { '.webp': 'dataurl' },
  define: { 'import.meta.env': '{}', 'process.env.NODE_ENV': '"production"', __IOS_APP__: 'true' },
});
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 375, height: 812 }, isMobile:true, hasTouch:true });
  const errors = [], downloads = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('download', d => downloads.push(d.suggestedFilename()));
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const out = await page.evaluate(async () => {
    const sent = [], status = [], canvas = document.createElement('canvas');
    let reply = 'shared', canShare = false, webShares = 0;
    Object.defineProperties(navigator, {
      canShare: { value: () => canShare },
      share: { value: async () => { webShares++; } },
    });
    window.webkit = { messageHandlers: { ocShare: {
      async postMessage(message) {
        if (Object.keys(message).sort().join() !== 'base64,kind') throw Error('Unexpected payload');
        if (reply === 'error') throw new Error('Native share failed');
        if (reply !== 'shared') return reply;
        const raw = atob(message.base64);
        if (message.kind === 'mile') sent.push([message.kind, raw]);
        else {
          const image = await createImageBitmap(new Blob([Uint8Array.from(raw, c => c.charCodeAt(0))], { type: 'image/png' }));
          sent.push([message.kind, image.width, image.height]);
          image.close();
        }
        return reply;
      }
    } } };
    for (const [name, w, h] of [['photo',281,609],['driver',1080,720],['survival-123',1080,1350],['free-96',1080,1350]]) {
      canvas.width = w;
      canvas.height = h;
      status.push(await cards.shareImage(canvas, 'oc-ultra-' + name + '.png'));
    }
    const file = (name, value) => new File([value], name, { type:'application/json' });
    const mile = file('oc-ultra-mile.json','["OC-405N-GT-1",44000,[0,0,16093,0]]');
    status.push(await cards.shareFile(mile));
    for (const bad of [file('../oc-ultra-mile.json','x'), file('oc-ultra-mile.json',''),
      file('oc-ultra-mile.json', new Uint8Array(32769))]) status.push(await cards.shareFile(bad));
    canShare = true;
    for (reply of ['declined','error','unexpected']) status.push(await cards.shareFile(mile));
    delete window.webkit;
    status.push(await cards.shareFile(mile));
    canShare = false;
    status.push(await cards.shareFile(mile));
    return { sent, status, webShares };
  });
  assert.deepEqual(out.sent, [['photo',281,609],['driver',1080,720],['run',1080,1350],['run',1080,1350],
    ['mile','["OC-405N-GT-1",44000,[0,0,16093,0]]']]);
  assert.deepEqual(out.status, ['shared','shared','shared','shared','shared','failed','failed','failed',
    'declined','failed','failed','shared','failed']);
  assert.equal(out.webShares,1);
  assert.deepEqual(downloads,[]);
  assert.deepEqual(errors,[]);
  console.log('PASS four PNGs and one JSON payload, three invalid files, cancellation, native error, unknown reply, Web Share and unsupported iOS');
  console.log('PASS no synthetic downloads or page errors');
} finally { await browser.close(); }
