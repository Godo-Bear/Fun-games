import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { devGroupsApi } from './server/devApi.ts';

export default defineConfig({
  plugins: [react(), tailwindcss(), devGroupsApi()],
});
