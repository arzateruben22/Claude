// WebGL checks use the same backend on developer laptops and on the shared Chromium image.
import { chromium } from 'playwright';
export async function venueBrowser() {
  const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  try {
    return await chromium.launch({ args });
  } catch (original) {
    try {
      return await chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' });
    } catch (fallback) {
      throw new AggregateError([original, fallback], 'Neither Playwright nor the shared Chromium executable launched.');
    }
  }
}
