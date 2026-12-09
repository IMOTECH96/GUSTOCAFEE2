import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { build as viteBuild } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import * as esbuild from 'esbuild';

const ROOT = process.cwd();
const THEME_DIR = path.join(ROOT, 'theme');
const ASSETS_DIR = path.join(THEME_DIR, 'assets');
const DIST_THEME_DIR = path.join(ROOT, 'dist-theme');
const TMP_CSS_DIR = path.join(DIST_THEME_DIR, '.tmp-css');
const ZIP_PATH = path.join(DIST_THEME_DIR, 'gusto-caffe-shopify-theme.zip');

const FONT_COPIES = [
  ['@fontsource/archivo-black/files/archivo-black-latin-ext-400-normal.woff2', 'font-archivo-black-latin-ext-400.woff2'],
  ['@fontsource/archivo-black/files/archivo-black-latin-400-normal.woff2', 'font-archivo-black-latin-400.woff2'],
  ['@fontsource/dm-mono/files/dm-mono-latin-ext-400-normal.woff2', 'font-dm-mono-latin-ext-400.woff2'],
  ['@fontsource/dm-mono/files/dm-mono-latin-400-normal.woff2', 'font-dm-mono-latin-400.woff2'],
  ['@fontsource/dm-mono/files/dm-mono-latin-ext-500-normal.woff2', 'font-dm-mono-latin-ext-500.woff2'],
  ['@fontsource/dm-mono/files/dm-mono-latin-500-normal.woff2', 'font-dm-mono-latin-500.woff2'],
  ['@fontsource/inter/files/inter-latin-400-normal.woff2', 'font-inter-latin-400.woff2'],
  ['@fontsource/inter/files/inter-latin-500-normal.woff2', 'font-inter-latin-500.woff2'],
  ['@fontsource/inter/files/inter-latin-600-normal.woff2', 'font-inter-latin-600.woff2'],
  ['@fontsource/inter/files/inter-latin-700-normal.woff2', 'font-inter-latin-700.woff2'],
  ['@fontsource/inter/files/inter-latin-800-normal.woff2', 'font-inter-latin-800.woff2'],
];

const IMAGE_COPIES = [
  ['src/assets/images/borbone_rossa_real_1796327018496.jpg', 'gusto-pouch-rossa.jpg'],
  ['src/assets/images/borbone_blu_real_1796327019644.jpg', 'gusto-pouch-blu.jpg'],
  ['src/assets/images/borbone_crema_superiore_1796327019094.jpg', 'gusto-pouch-superiore.jpg'],
  ['src/assets/images/borbone_arabica_real_1796327019074.jpg', 'gusto-pouch-arabica.jpg'],
  ['src/assets/images/borbone_crema_classica_1796327020970.jpg', 'gusto-pouch-classica.jpg'],
  ['src/assets/images/coffee_beans_sheet_1796557965297.jpg', 'gusto-beans-sheet.jpg'],
];

function walkFiles(dir, predicate = () => true) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, predicate));
    } else if (predicate(full, entry)) {
      results.push(full);
    }
  }
  return results;
}

function getByKeyPath(obj, dotKey) {
  return dotKey.split('.').reduce((acc, part) => (acc && part in acc ? acc[part] : undefined), obj);
}

async function buildCss() {
  fs.rmSync(TMP_CSS_DIR, { recursive: true, force: true });
  fs.mkdirSync(TMP_CSS_DIR, { recursive: true });

  await viteBuild({
    configFile: false,
    logLevel: 'silent',
    plugins: [tailwindcss()],
    build: {
      outDir: TMP_CSS_DIR,
      emptyOutDir: true,
      minify: 'esbuild',
      rollupOptions: {
        input: path.join(ROOT, 'src/theme/theme.css'),
        output: {
          assetFileNames: 'gusto-theme[extname]',
        },
      },
    },
  });

  const cssFiles = walkFiles(TMP_CSS_DIR, (f) => f.endsWith('.css'));
  if (cssFiles.length !== 1) {
    throw new Error(`Expected 1 compiled CSS file, found ${cssFiles.length}`);
  }
  fs.copyFileSync(cssFiles[0], path.join(ASSETS_DIR, 'gusto-theme.css'));
  fs.rmSync(TMP_CSS_DIR, { recursive: true, force: true });
}

async function buildJs() {
  const common = {
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: ['es2020'],
    minify: true,
    legalComments: 'none',
    logLevel: 'silent',
  };

  await esbuild.build({
    ...common,
    entryPoints: [path.join(ROOT, 'src/theme/theme.ts')],
    outfile: path.join(ASSETS_DIR, 'gusto-theme.js'),
  });

  await esbuild.build({
    ...common,
    entryPoints: [path.join(ROOT, 'src/theme/experience.ts')],
    outfile: path.join(ASSETS_DIR, 'gusto-experience.js'),
  });
}

function copyStaticAssets() {
  for (const [srcRel, destName] of FONT_COPIES) {
    const srcAbs = path.join(ROOT, 'node_modules', srcRel);
    if (!fs.existsSync(srcAbs)) {
      throw new Error(`Missing font file: ${srcAbs}`);
    }
    fs.copyFileSync(srcAbs, path.join(ASSETS_DIR, destName));
  }

  for (const [srcRel, destName] of IMAGE_COPIES) {
    const srcAbs = path.join(ROOT, srcRel);
    if (!fs.existsSync(srcAbs)) {
      throw new Error(`Missing image asset: ${srcAbs}`);
    }
    fs.copyFileSync(srcAbs, path.join(ASSETS_DIR, destName));
  }
}

function validateTheme() {
  const errors = [];

  // 1. Ensure assets/ has no subdirectories
  for (const entry of fs.readdirSync(ASSETS_DIR, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      errors.push(`Shopify assets/ cannot contain subdirectories: ${entry.name}`);
    }
  }

  // 2. Validate JSON files
  const jsonFiles = walkFiles(THEME_DIR, (f) => f.endsWith('.json'));
  const jsonDataByRel = {};
  for (const file of jsonFiles) {
    const rel = path.relative(THEME_DIR, file);
    try {
      jsonDataByRel[rel] = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (err) {
      errors.push(`Invalid JSON in ${rel}: ${err.message}`);
    }
  }

  const deLocale = jsonDataByRel[path.join('locales', 'de.default.json')] || {};
  const enLocale = jsonDataByRel[path.join('locales', 'en.json')] || {};

  // 3. Validate section schemas and Liquid references
  const liquidFiles = walkFiles(THEME_DIR, (f) => f.endsWith('.liquid'));
  const sectionFiles = new Set(
    fs
      .readdirSync(path.join(THEME_DIR, 'sections'))
      .filter((f) => f.endsWith('.liquid'))
      .map((f) => f.replace(/\.liquid$/, ''))
  );
  const snippetFiles = new Set(
    fs
      .readdirSync(path.join(THEME_DIR, 'snippets'))
      .filter((f) => f.endsWith('.liquid'))
      .map((f) => f.replace(/\.liquid$/, ''))
  );
  const assetFiles = new Set(fs.readdirSync(ASSETS_DIR));

  for (const file of liquidFiles) {
    const rel = path.relative(THEME_DIR, file);
    const content = fs.readFileSync(file, 'utf8');

    // Schema JSON check in sections/*.liquid
    if (rel.startsWith(`sections${path.sep}`)) {
      const schemaMatch = content.match(/\{%-?\s*schema\s*-?%\}([\s\S]*?)\{%-?\s*endschema\s*-?%\}/);
      if (!schemaMatch) {
        errors.push(`Missing {% schema %} in ${rel}`);
      } else {
        try {
          const schema = JSON.parse(schemaMatch[1]);
          const checkMaxLen = (val, max, label) => {
            if (typeof val !== 'string') return;
            const resolved = val.startsWith('t:') ? getByKeyPath(deLocale, val.slice(2)) : val;
            if (typeof resolved === 'string' && resolved.length > max) {
              errors.push(`${rel} ${label} '${resolved}' exceeds ${max} characters (${resolved.length})`);
            }
          };
          checkMaxLen(schema.name, 25, 'schema.name');
          for (const b of schema.blocks || []) {
            checkMaxLen(b.name, 25, `block '${b.type}' name`);
            for (const st of b.settings || []) {
              checkMaxLen(st.label, 60, `block setting '${st.id}' label`);
            }
          }
          for (const p of schema.presets || []) {
            checkMaxLen(p.name, 25, 'preset.name');
          }
          for (const st of schema.settings || []) {
            checkMaxLen(st.label, 60, `setting '${st.id}' label`);
          }
        } catch (err) {
          errors.push(`Invalid schema JSON in ${rel}: ${err.message}`);
        }
      }
    }

    // Ensure every <img> tag in Liquid has explicit width and height attributes
    const imgTags = content.matchAll(/<img\b([^>]*)>/gi);
    for (const m of imgTags) {
      const attrs = m[1];
      if (!/\bwidth\s*=/.test(attrs) || !/\bheight\s*=/.test(attrs)) {
        errors.push(`<img> tag missing width or height attribute in ${rel}`);
      }
    }

    // Check asset_url literals
    const assetMatches = content.matchAll(/\{\{\s*'([^']+)'\s*\|\s*asset_url/g);
    for (const m of assetMatches) {
      if (!assetFiles.has(m[1])) {
        errors.push(`Missing asset '${m[1]}' referenced in ${rel}`);
      }
    }

    // Check {% render 'snippet' %}
    const renderMatches = content.matchAll(/\{%-?\s*render\s+'([^']+)'/g);
    for (const m of renderMatches) {
      if (!snippetFiles.has(m[1])) {
        errors.push(`Missing snippet '${m[1]}' rendered in ${rel}`);
      }
    }

    // Check {{ 'key' | t }}
    const tMatches = content.matchAll(/\{\{\s*'([^']+)'\s*\|\s*t\s*\}\}/g);
    for (const m of tMatches) {
      if (getByKeyPath(deLocale, m[1]) === undefined) {
        errors.push(`Missing de.default.json key '${m[1]}' referenced in ${rel}`);
      }
      if (getByKeyPath(enLocale, m[1]) === undefined) {
        errors.push(`Missing en.json key '${m[1]}' referenced in ${rel}`);
      }
    }

    // Check boolean default filters use allow_false: true
    const boolDefaultMatches = content.matchAll(/\|\s*default:\s*(true|false)\b(?![^}]*allow_false\s*:\s*true)/g);
    for (const m of boolDefaultMatches) {
      errors.push(`Boolean default filter in ${rel} must include 'allow_false: true': ${m[0]}`);
    }
  }

  // 4. Verify section types in templates and section groups exist
  for (const [rel, data] of Object.entries(jsonDataByRel)) {
    if ((rel.startsWith(`templates${path.sep}`) || rel.startsWith(`sections${path.sep}`)) && data?.sections) {
      for (const [secKey, secCfg] of Object.entries(data.sections)) {
        if (secCfg?.type && !sectionFiles.has(secCfg.type)) {
          errors.push(`Template/group ${rel} section '${secKey}' references missing type '${secCfg.type}'`);
        }
      }
      if (data?.name && typeof data.name === 'string') {
        const resolved = data.name.startsWith('t:') ? getByKeyPath(deLocale, data.name.slice(2)) : data.name;
        if (data.name.startsWith('t:')) {
          const key = data.name.slice(2);
          if (getByKeyPath(deLocale, key) === undefined) {
            errors.push(`Missing de.default.json key '${key}' referenced in ${rel}`);
          }
          if (getByKeyPath(enLocale, key) === undefined) {
            errors.push(`Missing en.json key '${key}' referenced in ${rel}`);
          }
        }
        if (typeof resolved === 'string' && resolved.length > 25) {
          errors.push(`${rel} name '${resolved}' exceeds 25 characters (${resolved.length})`);
        }
      }
    }
  }

  // 5. Inspect built bundles and non-asset theme files for stray dev/server references or mock barcodes
  for (const bundle of ['gusto-theme.js', 'gusto-experience.js', 'gusto-theme.css']) {
    const text = fs.readFileSync(path.join(ASSETS_DIR, bundle), 'utf8');
    for (const forbidden of ['@google/genai', '/src/assets/', 'express', '4 260812 400', 'resources[limit]=24', '1103515245']) {
      if (text.includes(forbidden)) {
        errors.push(`Bundle ${bundle} unexpectedly contains '${forbidden}'`);
      }
    }
  }

  for (const file of [...liquidFiles, ...jsonFiles]) {
    const rel = path.relative(THEME_DIR, file);
    const text = fs.readFileSync(file, 'utf8');
    if (text.includes('4 260812 400')) {
      errors.push(`Theme file ${rel} unexpectedly contains synthetic mock barcode`);
    }
  }

  if (errors.length > 0) {
    throw new Error(`Shopify Theme validation failed:\n- ${errors.join('\n- ')}`);
  }
}

function packageZip() {
  fs.mkdirSync(DIST_THEME_DIR, { recursive: true });
  if (fs.existsSync(ZIP_PATH)) fs.rmSync(ZIP_PATH);

  const pythonScript = `
import os, zipfile, sys
theme_dir = sys.argv[1]
zip_path = sys.argv[2]
allowed_roots = {'layout', 'templates', 'sections', 'snippets', 'assets', 'config', 'locales'}
count = 0
with zipfile.ZipFile(zip_path, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
    for root, dirs, files in os.walk(theme_dir):
        rel_root = os.path.relpath(root, theme_dir)
        if rel_root == '.':
            dirs[:] = sorted(d for d in dirs if d in allowed_roots)
            continue
        top = rel_root.split(os.sep)[0]
        if top not in allowed_roots:
            continue
        for fname in sorted(files):
            full = os.path.join(root, fname)
            arc = os.path.relpath(full, theme_dir).replace(os.sep, '/')
            zf.write(full, arc)
            count += 1
print(f"PACKAGED_FILES={count}")
`;

  const out = execFileSync('python3', ['-c', pythonScript, THEME_DIR, ZIP_PATH], {
    encoding: 'utf8',
  });
  return out.trim();
}

async function main() {
  fs.rmSync(ASSETS_DIR, { recursive: true, force: true });
  fs.mkdirSync(ASSETS_DIR, { recursive: true });

  await buildCss();
  await buildJs();
  copyStaticAssets();
  validateTheme();
  const zipStats = packageZip();

  const assetList = fs.readdirSync(ASSETS_DIR).sort();
  console.log(`Theme build succeeded (${assetList.length} assets):`);
  for (const f of assetList) {
    const kb = (fs.statSync(path.join(ASSETS_DIR, f)).size / 1024).toFixed(1);
    console.log(`  - ${f} (${kb} KB)`);
  }
  console.log(`ZIP archive ready: ${path.relative(ROOT, ZIP_PATH)} (${zipStats})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
