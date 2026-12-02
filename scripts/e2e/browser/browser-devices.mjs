import { devices } from '@playwright/test';

export function projectDevice(project, webkit = process.env.BROWSER_WEBKIT === '1') {
  if (project === 'desktop') return devices['Desktop Chrome'];
  if (project === 'mobile') return webkit ? devices['iPhone 14'] : devices['Pixel 7'];
  if (project === 'tablet') return webkit ? devices['iPad Mini'] : { ...devices['iPad Mini'], defaultBrowserType: 'chromium' };
  throw new Error(`Unknown browser project ${project}.`);
}
