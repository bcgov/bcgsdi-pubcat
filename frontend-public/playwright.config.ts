import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',

  fullyParallel: true,

  reporter: 'html',

  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://localhost:4200',
    trace: 'retain-on-failure',
  },

  projects: [
    {
      name: 'browser-only',
      testDir: './e2e/browser-only',
      use: {
        ...devices['Desktop Chrome'],
      },
    },
    {
      name: 'full-stack',
      testDir: './e2e/full-stack',
      fullyParallel: false,
      workers: process.env.CI ? 2 : 1,
      use: {
        ...devices['Desktop Chrome'],
      },
    },
  ],
});
