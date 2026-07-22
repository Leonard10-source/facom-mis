import { defineConfig } from 'vite';
import laravel from 'laravel-vite-plugin';
import react from '@vitejs/plugin-react';

export default defineConfig({
    plugins: [
        react(),
        laravel({
            input: ['resources/css/app.css', 'resources/js/main.jsx'],
            refresh: true,
        }),
    ],
    build: {
        cssMinify: false,
        minify: false,
        rollupOptions: {
            output: {
                manualChunks(id) {
                    if (!id.includes('node_modules')) return undefined;
                    if (id.includes('react-router') || id.includes('@remix-run')) return 'router';
                    if (id.includes('react') || id.includes('scheduler')) return 'react';
                    return 'vendor';
                },
            },
        },
    },
    test: {
        environment: 'jsdom',
        setupFiles: ['resources/js/test/setup.js'],
        globals: true,
    },
});
