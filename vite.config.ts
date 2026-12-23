/** @module browser/vite */
import { defineConfig } from 'vite';

// Packaged assets resolve beside the entry page, not from the host root.
export default defineConfig({ base: './' });
