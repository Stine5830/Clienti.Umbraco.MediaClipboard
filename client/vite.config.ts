import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => ({
	build: {
		lib: { entry: 'src/index.ts', formats: ['es'], fileName: 'clienti-media-clipboard' },
		outDir: '../src/Clienti.Umbraco.MediaClipboard/wwwroot/App_Plugins/ClientiMediaClipboard/dist',
		emptyOutDir: true,
		sourcemap: mode !== 'production',
		rollupOptions: { external: [/^@umbraco/] },
	},
}));
