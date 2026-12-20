import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  projects: [
    { name: 'high-fidelity', metadata: { skin: 'atomic-hd', artOutput: 'atomic-production' } },
    { name: '16-bit', metadata: { skin: 'atomic-16', artOutput: 'atomic-16-production' } },
  ],
  use: { baseURL: 'http://127.0.0.1:5173', viewport: { width: 1280, height: 800 } },
  webServer: { command: 'npm run dev -- --host 127.0.0.1', url: 'http://127.0.0.1:5173', reuseExistingServer: !process.env.CI },
});
