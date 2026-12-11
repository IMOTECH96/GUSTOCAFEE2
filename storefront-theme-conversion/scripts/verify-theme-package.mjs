#!/usr/bin/env node
/**
 * Safe, offline, zero-dependency static verifier & pack-audit tool
 * for Shopify Online Store 2.0 theme directories and optional .zip packages.
 *
 * Read-only on target theme/zip (uses OS temp dir for zip extraction & cleans up).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';

function parseArgs(argv) {
  const args = { theme: 'theme', zip: null, json: false, runThemeCheck: false };
  for (let i = 2; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--theme' && argv[i + 1]) {
      args.theme = argv[++i];
    } else if (token === '--zip' && argv[i + 1]) {
      args.zip = argv[++i];
    } else if (token === '--json') {
      args.json = true;
    } else if (token === '--run-theme-check') {
      args.runThemeCheck = true;
    } else if (token === '--help' || token === '-h') {
      console.log(
        'Usage: node verify-theme-package.mjs [--theme <dir>] [--zip <file.zip>] [--json] [--run-theme-check]'
      );
      process.exit(0);
    }
  }
  return args;
}

function listFilesRecursive(rootDir) {
  const out = [];
  if (!fs.existsSync(rootDir)) return out;
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        out.push(path.relative(rootDir, full).replace(/\\/g, '/'));
      }
    }
  };
  walk(rootDir);
  out.sort();
  return out;
}

function stripJsonComments(raw) {
  // Shopify JSON templates/locales/config may include /* */ banner comments
  let out = '';
  let inString = false;
  let escape = false;
  let inBlockComment = false;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    const next = raw[i + 1];
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i += 1;
      }
      continue;
    }
    if (inString) {
      out += ch;
      if (escape) {
        escape = false;
      } else if (ch === '\\') {
        escape = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '/' && next === '*') {
      inBlockComment = true;
      i += 1;
      continue;
    }
    if (ch === '"') {
      inString = true;
    }
    out += ch;
  }
  return out;
}

function resolveLocaleKey(key, localeObj) {
  if (typeof key !== 'string') return '';
  if (!key.startsWith('t:')) return key;
  if (!localeObj || typeof localeObj !== 'object') return key;
  const parts = key.slice(2).split('.');
  let cur = localeObj;
  for (const p of parts) {
    if (cur && typeof cur === 'object' && p in cur) {
      cur = cur[p];
    } else {
      return key;
    }
  }
  return typeof cur === 'string' ? cur : key;
}

function extractTagsByName(source, tagName) {
  const tags = [];
  const lower = source.toLowerCase();
  const needle = `<${tagName.toLowerCase()}`;
  let idx = 0;
  while ((idx = lower.indexOf(needle, idx)) !== -1) {
    const nextChar = source[idx + needle.length];
    if (nextChar && !/[\s/>]/.test(nextChar)) {
      idx += needle.length;
      continue;
    }
    let pos = idx + needle.length;
    let quote = null;
    let inLiquid = false;
    while (pos < source.length) {
      const ch = source[pos];
      const two = source.slice(pos, pos + 2);
      if (!quote && (two === '{{' || two === '{%')) {
        inLiquid = two === '{{' ? '}}' : '%}';
        pos += 2;
        continue;
      }
      if (inLiquid && two === inLiquid) {
        inLiquid = false;
        pos += 2;
        continue;
      }
      if (!inLiquid) {
        if (quote) {
          if (ch === quote && source[pos - 1] !== '\\') quote = null;
        } else {
          if (ch === '"' || ch === "'") quote = ch;
          else if (ch === '>') {
            tags.push(source.slice(idx, pos + 1));
            pos += 1;
            break;
          }
        }
      }
      pos += 1;
    }
    idx = pos;
  }
  return tags;
}

function computeSha256(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function checkZipParity(themeDir, zipPath, themeFiles) {
  const result = {
    status: 'NOT RUN',
    zipPath,
    sha256: null,
    zipBytes: 0,
    uncompressedBytes: 0,
    fileCount: 0,
    hasWrapperFolder: false,
    missingFromZip: [],
    extraInZip: [],
    contentMismatches: [],
    error: null,
  };
  if (!zipPath) return result;
  if (!fs.existsSync(zipPath)) {
    result.status = 'FAIL';
    result.error = `ZIP file not found: ${zipPath}`;
    return result;
  }

  result.zipBytes = fs.statSync(zipPath).size;
  result.sha256 = computeSha256(zipPath);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shopify-theme-verify-'));
  try {
    try {
      execFileSync('python3', ['-m', 'zipfile', '-e', zipPath, tmpDir], { stdio: 'pipe' });
    } catch {
      execFileSync('unzip', ['-q', zipPath, '-d', tmpDir], { stdio: 'pipe' });
    }

    const topEntries = fs.readdirSync(tmpDir);
    const expectedShopifyDirs = new Set([
      'assets',
      'config',
      'layout',
      'locales',
      'sections',
      'snippets',
      'templates',
    ]);
    if (topEntries.length === 1 && !expectedShopifyDirs.has(topEntries[0])) {
      result.hasWrapperFolder = true;
    }

    const zipFiles = listFilesRecursive(tmpDir);
    result.fileCount = zipFiles.length;
    for (const rel of zipFiles) {
      result.uncompressedBytes += fs.statSync(path.join(tmpDir, rel)).size;
    }

    const themeSet = new Set(themeFiles);
    const zipSet = new Set(zipFiles);
    result.missingFromZip = themeFiles.filter((f) => !zipSet.has(f));
    result.extraInZip = zipFiles.filter((f) => !themeSet.has(f));

    for (const rel of themeFiles) {
      if (!zipSet.has(rel)) continue;
      const a = fs.readFileSync(path.join(themeDir, rel));
      const b = fs.readFileSync(path.join(tmpDir, rel));
      if (!a.equals(b)) {
        result.contentMismatches.push(rel);
      }
    }

    const ok =
      !result.hasWrapperFolder &&
      result.missingFromZip.length === 0 &&
      result.extraInZip.length === 0 &&
      result.contentMismatches.length === 0;
    result.status = ok ? 'PASS' : 'FAIL';
  } catch (err) {
    result.status = 'FAIL';
    result.error = err instanceof Error ? err.message : String(err);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
  return result;
}

function main() {
  const args = parseArgs(process.argv);
  const themeDir = path.resolve(args.theme);
  const errors = [];
  const warnings = [];
  const notes = [];

  if (!fs.existsSync(themeDir)) {
    console.error(`FAIL: Theme directory does not exist: ${themeDir}`);
    process.exit(1);
  }

  const allFiles = listFilesRecursive(themeDir);
  const requiredDirs = ['assets', 'config', 'layout', 'locales', 'sections', 'snippets', 'templates'];
  for (const d of requiredDirs) {
    if (!fs.existsSync(path.join(themeDir, d))) {
      errors.push(`Missing required Shopify OS 2.0 directory: ${d}/`);
    }
  }

  const requiredFiles = ['layout/theme.liquid', 'config/settings_schema.json', 'config/settings_data.json'];
  for (const f of requiredFiles) {
    if (!fs.existsSync(path.join(themeDir, f))) {
      errors.push(`Missing required Shopify file: ${f}`);
    }
  }

  // Load default locale JSON for resolving t: keys
  let defaultLocale = null;
  const localeFiles = allFiles.filter((f) => f.startsWith('locales/') && f.endsWith('.json'));
  const defaultLocalePath =
    localeFiles.find((f) => f.endsWith('.default.json')) || localeFiles[0] || null;
  if (!localeFiles.length) {
    errors.push('No locale JSON files found in locales/.');
  } else if (defaultLocalePath) {
    try {
      defaultLocale = JSON.parse(
        stripJsonComments(fs.readFileSync(path.join(themeDir, defaultLocalePath), 'utf8'))
      );
    } catch (e) {
      errors.push(`Invalid JSON in ${defaultLocalePath}: ${e.message}`);
    }
  }

  // Available sections & snippets & assets
  const sectionFiles = new Set(
    allFiles
      .filter((f) => f.startsWith('sections/') && f.endsWith('.liquid'))
      .map((f) => f.slice('sections/'.length, -'.liquid'.length))
  );
  const snippetFiles = new Set(
    allFiles
      .filter((f) => f.startsWith('snippets/') && f.endsWith('.liquid'))
      .map((f) => f.slice('snippets/'.length, -'.liquid'.length))
  );
  const assetFiles = new Set(
    allFiles.filter((f) => f.startsWith('assets/')).map((f) => f.slice('assets/'.length))
  );

  // 1. Validate layout/theme.liquid
  const themeLiquidPath = path.join(themeDir, 'layout/theme.liquid');
  if (fs.existsSync(themeLiquidPath)) {
    const content = fs.readFileSync(themeLiquidPath, 'utf8');
    if (!content.includes('content_for_header')) {
      errors.push('layout/theme.liquid is missing {{ content_for_header }}.');
    }
    if (!content.includes('content_for_layout')) {
      errors.push('layout/theme.liquid is missing {{ content_for_layout }}.');
    }
    if (!content.includes('#MainContent')) {
      warnings.push('layout/theme.liquid does not reference #MainContent skip-link target.');
    }
    const scriptTags = extractTagsByName(content, 'script');
    for (const tag of scriptTags) {
      if (/\bsrc\s*=/.test(tag) && !/\b(defer|async)\b/i.test(tag)) {
        warnings.push(`Parser-blocking <script src> without defer/async in layout/theme.liquid: ${tag.slice(0, 90)}`);
      }
    }
  }

  // 2. Validate all JSON files & template/section-group type references
  for (const rel of allFiles.filter((f) => f.endsWith('.json'))) {
    const full = path.join(themeDir, rel);
    try {
      const parsed = JSON.parse(stripJsonComments(fs.readFileSync(full, 'utf8')));
      if (rel.startsWith('templates/') || (rel.startsWith('sections/') && rel.endsWith('-group.json'))) {
        if (parsed && parsed.sections && typeof parsed.sections === 'object') {
          for (const [secKey, secDef] of Object.entries(parsed.sections)) {
            if (secDef && typeof secDef.type === 'string') {
              if (!sectionFiles.has(secDef.type)) {
                errors.push(
                  `${rel}: section "${secKey}" references missing sections/${secDef.type}.liquid`
                );
              }
            } else {
              errors.push(`${rel}: section "${secKey}" has no valid string "type"`);
            }
          }
          if (Array.isArray(parsed.order)) {
            for (const ordId of parsed.order) {
              if (!parsed.sections[ordId]) {
                errors.push(`${rel}: "order" references undefined section key "${ordId}"`);
              }
            }
          }
        }
      }
    } catch (e) {
      errors.push(`Invalid JSON in ${rel}: ${e.message}`);
    }
  }

  // 3. Validate Liquid sections/snippets/layout
  const liquidFiles = allFiles.filter((f) => f.endsWith('.liquid'));
  for (const rel of liquidFiles) {
    const content = fs.readFileSync(path.join(themeDir, rel), 'utf8');

    // Section {% schema %} checks
    if (rel.startsWith('sections/')) {
      const schemaMatch = content.match(/\{%-?\s*schema\s*-?%\}([\s\S]*?)\{%-?\s*endschema\s*-?%\}/);
      if (!schemaMatch) {
        errors.push(`${rel}: missing {% schema %} block.`);
      } else {
        try {
          const schema = JSON.parse(schemaMatch[1].trim());
          const checkName = (label, rawName) => {
            if (typeof rawName !== 'string') return;
            const resolved = resolveLocaleKey(rawName, defaultLocale);
            if (!resolved.startsWith('t:') && resolved.length > 25) {
              errors.push(
                `${rel}: ${label} "${resolved}" is ${resolved.length} chars (Shopify max is 25).`
              );
            }
          };
          checkName('schema.name', schema.name);
          if (Array.isArray(schema.blocks)) {
            for (const b of schema.blocks) {
              checkName(`block[${b.type || '?'}].name`, b.name);
            }
          }
          if (Array.isArray(schema.presets)) {
            for (const p of schema.presets) {
              checkName('preset.name', p.name);
            }
          }
        } catch (e) {
          errors.push(`${rel}: invalid JSON inside {% schema %}: ${e.message}`);
        }
      }
    }

    // <img> missing width or height
    const imgTags = extractTagsByName(content, 'img');
    for (const imgTag of imgTags) {
      const hasW = /\bwidth\s*=/i.test(imgTag);
      const hasH = /\bheight\s*=/i.test(imgTag);
      if (!hasW || !hasH) {
        errors.push(`${rel}: <img> missing explicit width/height -> ${imgTag.replace(/\s+/g, ' ').slice(0, 100)}`);
      }
    }

    // Liquid boolean default without allow_false: true
    const boolDefaultRegex = /\|\s*default\s*:\s*(true|false)\b(?![^}%]*allow_false\s*:\s*true)/g;
    if (boolDefaultRegex.test(content)) {
      errors.push(`${rel}: boolean "| default: true/false" used without "allow_false: true".`);
    }

    // {% render '...' %} snippet existence check
    const renderRegex = /\{%-?\s*render\s+['"]([^'"]+)['"]/g;
    let rm;
    while ((rm = renderRegex.exec(content)) !== null) {
      if (!snippetFiles.has(rm[1])) {
        errors.push(`${rel}: {% render '${rm[1]}' %} references missing snippets/${rm[1]}.liquid`);
      }
    }

    // Literal 'foo.ext' | asset_url existence check
    const assetUrlRegex = /['"]([a-zA-Z0-9._-]+)['"]\s*\|\s*asset_url/g;
    let am;
    while ((am = assetUrlRegex.exec(content)) !== null) {
      if (!assetFiles.has(am[1])) {
        errors.push(`${rel}: asset '${am[1]}' | asset_url not found in assets/`);
      }
    }

    // Forbidden dev/secret leaks in Liquid
    if (/localhost:|127\.0\.0\.1|\/@vite\/|\/src\/|AIza[0-9A-Za-z_-]{20,}|shpat_[0-9A-Za-z]+/.test(content)) {
      errors.push(`${rel}: contains forbidden local dev URL, /src/ reference, or token pattern.`);
    }
  }

  // 4. Built assets hygiene & budgets
  const assetBudgets = [];
  for (const rel of allFiles.filter((f) => f.startsWith('assets/'))) {
    const full = path.join(themeDir, rel);
    const buf = fs.readFileSync(full);
    const ext = path.extname(rel).toLowerCase();
    const isCode = ext === '.js' || ext === '.css';
    if (isCode) {
      const gzSize = zlib.gzipSync(buf).length;
      assetBudgets.push({ file: rel, rawBytes: buf.length, gzipBytes: gzSize });
      const text = buf.toString('utf8');

      if (/localhost:|127\.0\.0\.1|\/@vite\/|\/src\/|@google\/genai|shpat_[0-9A-Za-z]+|AIza[0-9A-Za-z_-]{20,}/.test(text)) {
        errors.push(`${rel}: built bundle contains forbidden dev/SDK/token string.`);
      }

      // Catch invalid Predictive Search literal limits > 10
      const limitMatch = text.match(/resources\[limit\]\s*=\s*(\d+)/g);
      if (limitMatch) {
        for (const m of limitMatch) {
          const val = Number(m.split('=')[1]);
          if (val < 1 || val > 10) {
            errors.push(`${rel}: invalid Predictive Search resources[limit]=${val} (Shopify requires 1..10).`);
          }
        }
      }

      if (ext === '.js' && gzSize > 250 * 1024) {
        warnings.push(`${rel}: gzipped JS (${(gzSize / 1024).toFixed(1)} KB) exceeds 250 KB advisory budget.`);
      }
      if (ext === '.css' && gzSize > 40 * 1024) {
        warnings.push(`${rel}: gzipped CSS (${(gzSize / 1024).toFixed(1)} KB) exceeds 40 KB advisory budget.`);
      }
    }
  }

  // 5. Optional ZIP parity check
  const zipReport = checkZipParity(themeDir, args.zip, allFiles);
  if (zipReport.status === 'FAIL') {
    errors.push(`ZIP verification failed: ${zipReport.error || 'Structure or parity mismatch.'}`);
  }

  // 6. Optional Theme Check probe (never fails silently or spoofs PASS)
  let themeCheckStatus = 'NOT RUN (use --run-theme-check or install shopify CLI)';
  if (args.runThemeCheck) {
    try {
      execFileSync('shopify', ['theme', 'check', '--path', themeDir], { stdio: 'pipe' });
      themeCheckStatus = 'PASS (shopify theme check)';
    } catch (e) {
      if (e && e.code === 'ENOENT') {
        themeCheckStatus = 'BLOCKED (shopify CLI not installed in container)';
        notes.push(themeCheckStatus);
      } else {
        themeCheckStatus = 'FAIL (shopify theme check reported issues)';
        errors.push(themeCheckStatus);
      }
    }
  }

  const totalThemeBytes = allFiles.reduce(
    (sum, f) => sum + fs.statSync(path.join(themeDir, f)).size,
    0
  );

  const summary = {
    overallStatus: errors.length === 0 ? 'PASS' : 'FAIL',
    themeDir,
    fileCount: allFiles.length,
    totalBytes: totalThemeBytes,
    errors,
    warnings,
    notes,
    assetBudgets,
    zip: zipReport,
    themeCheckStatus,
  };

  if (args.json) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    console.log(`=== Theme Verification Summary: ${summary.overallStatus} ===`);
    console.log(`Theme Dir   : ${themeDir}`);
    console.log(`Files       : ${summary.fileCount} (${totalThemeBytes} bytes uncompressed)`);
    console.log(`Theme Check : ${themeCheckStatus}`);
    if (zipReport.status !== 'NOT RUN') {
      console.log(
        `ZIP Status  : ${zipReport.status} | files=${zipReport.fileCount} | zipBytes=${zipReport.zipBytes} | sha256=${zipReport.sha256}`
      );
      if (zipReport.hasWrapperFolder) console.log('  - ERROR: ZIP has single outer wrapper folder!');
      if (zipReport.missingFromZip.length) console.log(`  - Missing from ZIP: ${zipReport.missingFromZip.join(', ')}`);
      if (zipReport.extraInZip.length) console.log(`  - Extra in ZIP: ${zipReport.extraInZip.join(', ')}`);
      if (zipReport.contentMismatches.length) console.log(`  - Content mismatch: ${zipReport.contentMismatches.join(', ')}`);
    }
    if (assetBudgets.length) {
      console.log('Asset Bundles:');
      for (const a of assetBudgets) {
        console.log(
          `  - ${a.file}: ${a.rawBytes} B raw / ${a.gzipBytes} B gzip (${(a.gzipBytes / 1024).toFixed(1)} KB)`
        );
      }
    }
    if (warnings.length) {
      console.log(`Warnings (${warnings.length}):`);
      for (const w of warnings) console.log(`  [WARN] ${w}`);
    }
    if (errors.length) {
      console.log(`Errors (${errors.length}):`);
      for (const err of errors) console.log(`  [FAIL] ${err}`);
    } else {
      console.log('Errors      : 0');
    }
  }

  process.exit(errors.length === 0 ? 0 : 1);
}

main();
