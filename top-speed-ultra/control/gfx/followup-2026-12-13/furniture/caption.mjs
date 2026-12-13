// Observe the first frame of a question separately from the cost of loading the 3D venue.
// Run against the built standalone Lot 57 page on each revision.
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';

const html = readFileSync(process.argv[2] || 'dist/onfoot/index.html', 'utf8');
const css = html.match(/<style[^>]*>[\s\S]*?<\/style>/g).join('\n');
const elements = html.slice(html.indexOf('<div id="caption"'), html.indexOf('<div id="status2"'));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await page.setContent('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">' +
    css + '<div id="hud">' + elements + '</div>');
  const timeline = await page.evaluate(async () => {
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
    const caption = document.querySelector('#caption');
    const chips = document.querySelector('#chips');
    await frame();
    await frame();
    const start = performance.now();
    const read = () => [Math.round(performance.now() - start), +getComputedStyle(caption).opacity, getComputedStyle(chips).display];
    const samples = [read()];
    caption.textContent = 'Would you like to stay?';
    caption.classList.add('on');
    chips.classList.add('on');
    chips.children[0].textContent = 'Stay';
    chips.children[1].textContent = 'Leave';
    samples.push(read());
    await frame();
    samples.push(read());
    await frame();
    samples.push(read());
    await new Promise(resolve => setTimeout(resolve, 600));
    samples.push(read());
    return samples;
  });
  console.log('ms, caption opacity, reply display', JSON.stringify(timeline));
  if (timeline.slice(1).some(([, opacity, display]) => opacity !== 1 || display !== 'flex')) process.exitCode = 1;
} finally {
  await browser.close();
}
