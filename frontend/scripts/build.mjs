import { build } from "vite";
import { stat } from "node:fs/promises";

await build({
  configFile: false,
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    lib: { entry: 'src/main.js', formats: ['es'], fileName: 'assets/app', cssFileName: 'assets/app' },
    outDir: 'dist',
    emptyOutDir: true,
  },
});
await stat("dist/assets/app.js");
await stat("dist/assets/app.css");
console.log("BUILD_OK");
