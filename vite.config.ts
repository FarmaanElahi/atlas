import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { build, defineConfig, type Plugin } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";

const atlasAliases = {
  "@atlas/core": path.resolve(import.meta.dirname, "src/core"),
  "@atlas/types": path.resolve(import.meta.dirname, "types"),
};

function watchDir(context: { addWatchFile(id: string): void }, dir: string) {
  for (const file of readdirSync(dir, { recursive: true })) {
    const name = String(file);
    if (!/\.(ts|svelte|css)$/.test(name)) continue;
    context.addWatchFile(path.join(dir, name));
  }
}

function escapeNonAscii(): Plugin {
  return {
    name: "escape-non-ascii",
    generateBundle(_options, bundle) {
      for (const item of Object.values(bundle)) {
        if (item.type !== "chunk") continue;
        // Chrome's content-script loader rejects some non-ASCII code points,
        // including noncharacters such as U+FFFF that CodeMirror emits. Escaping
        // every UTF-16 unit is equivalent inside the generated JS. This runs for
        // development builds too: an unescaped dev bundle does not load at all.
        let escaped = "";
        for (const char of item.code) {
          const code = char.codePointAt(0) ?? 0;
          if (code <= 0x7f) {
            escaped += char;
            continue;
          }
          for (let index = 0; index < char.length; index++) {
            escaped += `\\u${char.charCodeAt(index).toString(16).padStart(4, "0")}`;
          }
        }
        item.code = escaped;
      }
    },
  };
}

function mainWorld(dev: boolean, outDir: string): Plugin {
  return {
    name: "main-world",
    buildStart() {
      watchDir(this, path.resolve("src/main"));
      watchDir(this, path.resolve("src/core"));
    },
    async closeBundle() {
      await build({
        configFile: false,
        mode: dev ? "development" : "production",
        publicDir: false,
        plugins: [svelte(), escapeNonAscii()],
        resolve: { alias: atlasAliases },
        build: {
          outDir,
          emptyOutDir: false,
          minify: !dev,
          sourcemap: dev,
          lib: {
            entry: "src/main/index.ts",
            name: "AtlasMain",
            formats: ["iife"],
            fileName: () => "main.js",
          },
        },
      });
    },
  };
}

function backgroundWorld(dev: boolean, outDir: string): Plugin {
  return {
    name: "background-world",
    buildStart() {
      watchDir(this, path.resolve("src/background"));
      watchDir(this, path.resolve("src/core"));
    },
    async closeBundle() {
      await build({
        configFile: false,
        mode: dev ? "development" : "production",
        publicDir: false,
        plugins: [svelte(), escapeNonAscii()],
        resolve: { alias: atlasAliases },
        build: {
          outDir,
          emptyOutDir: false,
          minify: !dev,
          sourcemap: dev,
          lib: {
            entry: "src/background/index.ts",
            name: "AtlasBackground",
            formats: ["iife"],
            fileName: () => "background.js",
          },
        },
      });
    },
  };
}

function manifestName(dev: boolean, outDir: string): Plugin {
  return {
    name: "manifest-name",
    closeBundle() {
      const file = path.resolve(outDir, "manifest.json");
      const manifest = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
      manifest.name = dev ? "Atlas Dev" : "Atlas";
      writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`);
    },
  };
}

export default defineConfig(({ mode }) => {
  const dev = mode === "development";
  const outDir = dev ? "dist" : "bundle";

  return {
    plugins: [
      mainWorld(dev, outDir),
      backgroundWorld(dev, outDir),
      manifestName(dev, outDir),
      escapeNonAscii(),
    ],
    resolve: { alias: atlasAliases },
    build: {
      outDir,
      emptyOutDir: true,
      minify: !dev,
      sourcemap: dev,
      lib: {
        entry: "src/content/index.ts",
        name: "AtlasContent",
        formats: ["iife"],
        fileName: () => "content.js",
      },
    },
  };
});
