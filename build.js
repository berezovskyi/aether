const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = __dirname;
const APP = path.join(ROOT, 'app');
const DIST = path.join(ROOT, 'dist');
const TMP = path.join(ROOT, '.tmp');

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function clean() {
  for (const d of [DIST, TMP]) {
    if (fs.existsSync(d)) fs.rmSync(d, { recursive: true, force: true });
  }
  ensureDir(DIST);
  ensureDir(TMP);
}

function compileLivescript() {
  const scriptsDir = path.join(APP, 'scripts');
  const outDir = path.join(TMP, 'scripts');
  ensureDir(outDir);
  
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.name.endsWith('.ls')) {
        const rel = path.relative(scriptsDir, full).replace(/\.ls$/, '.js');
        const outFile = path.join(outDir, rel);
        ensureDir(path.dirname(outFile));
        try {
          execSync(
            `npx livescript -c -o "${path.dirname(outFile)}" "${full}"`,
            { stdio: 'pipe' }
          );
          console.log(`  compiled ${entry.name}`);
        } catch (e) {
          console.error(`  FAILED: ${entry.name}`);
          console.error(e.stderr?.toString() || e.message);
          process.exit(1);
        }
      }
    }
  }
  walk(scriptsDir);
}

function compileTemplates() {
  const pug = require('pug');
  
  function walk(dir, baseDir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full, baseDir);
      } else if (entry.name.endsWith('.jade')) {
        const rel = path.relative(baseDir, full).replace(/\.jade$/, '.html');
        const outFile = path.join(TMP, rel);
        ensureDir(path.dirname(outFile));
        const html = pug.renderFile(full, { pretty: true });
        fs.writeFileSync(outFile, html);
        console.log(`  compiled ${entry.name}`);
      }
    }
  }
  walk(APP, APP);
}

function compileStyles() {
  const stylus = require('stylus');
  const src = path.join(APP, 'styles', 'main.styl');
  const css = fs.readFileSync(src, 'utf8');
  const outDir = path.join(TMP, 'styles');
  ensureDir(outDir);
  const outFile = path.join(outDir, 'main.css');

  try {
    const result = stylus.render(css, { filename: src });
    fs.writeFileSync(outFile, result);
    console.log('  compiled main.styl');
  } catch (err) {
    console.error('  FAILED: main.styl');
    console.error(err.message);
    process.exit(1);
  }
}

function copyVendor() {
  const vendorDir = path.join(DIST, 'vendor');
  ensureDir(vendorDir);
  
  const copies = [
    ['angular/angular.min.js', 'angular.min.js'],
    ['angular-animate/angular-animate.min.js', 'angular-animate.min.js'],
    ['angular-ui-router/release/angular-ui-router.min.js', 'angular-ui-router.min.js'],
    ['angular-ui-bootstrap/dist/ui-bootstrap-tpls.js', 'ui-bootstrap-tpls.js'],
    ['angular-http-auth/dist/http-auth-interceptor.min.js', 'http-auth-interceptor.min.js'],
    ['angularjs-nvd3-directives/dist/angularjs-nvd3-directives.min.js', 'angularjs-nvd3-directives.min.js'],
    ['jquery/dist/jquery.min.js', 'jquery.min.js'],
    ['bootstrap/dist/js/bootstrap.min.js', 'bootstrap.min.js'],
    ['bootstrap/dist/css/bootstrap.min.css', 'bootstrap.min.css'],
    ['d3/d3.min.js', 'd3.min.js'],
    ['nvd3/nv.d3.min.js', 'nv.d3.min.js'],
    ['nvd3/nv.d3.min.css', 'nv.d3.min.css'],
    ['components-font-awesome/css/font-awesome.min.css', 'font-awesome.min.css'],
  ];
  
  for (const [src, dest] of copies) {
    const srcPath = path.join(ROOT, 'node_modules', src);
    const destPath = path.join(vendorDir, dest);
    if (fs.existsSync(srcPath)) {
      fs.copyFileSync(srcPath, destPath);
      console.log(`  copied ${dest}`);
    } else {
      console.warn(`  missing: ${src}`);
    }
  }
  
  // Copy font-awesome fonts
  const faFonts = path.join(ROOT, 'node_modules', 'components-font-awesome', 'fonts');
  if (fs.existsSync(faFonts)) {
    const destFonts = path.join(vendorDir, 'fonts');
    ensureDir(destFonts);
    for (const f of fs.readdirSync(faFonts)) {
      fs.copyFileSync(path.join(faFonts, f), path.join(destFonts, f));
    }
    console.log('  copied font-awesome fonts');
  }
  
  // Copy bootstrap glyphicons fonts (CSS references ../fonts/ relative to /vendor/)
  const bsFonts = path.join(ROOT, 'node_modules', 'bootstrap', 'dist', 'fonts');
  if (fs.existsSync(bsFonts)) {
    const destFonts = path.join(DIST, 'fonts');
    ensureDir(destFonts);
    for (const f of fs.readdirSync(bsFonts)) {
      fs.copyFileSync(path.join(bsFonts, f), path.join(destFonts, f));
    }
    console.log('  copied bootstrap fonts');
  }
}

function copyApp() {
  // Copy index.html (compiled from jade)
  const indexTmp = path.join(TMP, 'index.html');
  if (fs.existsSync(indexTmp)) {
    fs.copyFileSync(indexTmp, path.join(DIST, 'index.html'));
  }
  
  // Copy partials
  const partialsTmp = path.join(TMP, 'partials');
  if (fs.existsSync(partialsTmp)) {
    const partialsDist = path.join(DIST, 'partials');
    ensureDir(partialsDist);
    for (const f of fs.readdirSync(partialsTmp)) {
      fs.copyFileSync(path.join(partialsTmp, f), path.join(partialsDist, f));
    }
  }
  
  // Copy compiled scripts
  const scriptsTmp = path.join(TMP, 'scripts');
  if (fs.existsSync(scriptsTmp)) {
    const scriptsDist = path.join(DIST, 'scripts');
    ensureDir(scriptsDist);
    function walk(dir, base) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full, base);
        } else {
          const rel = path.relative(base, full);
          const dest = path.join(scriptsDist, rel);
          ensureDir(path.dirname(dest));
          fs.copyFileSync(full, dest);
        }
      }
    }
    walk(scriptsTmp, scriptsTmp);
  }
  
  // Copy compiled styles
  const stylesTmp = path.join(TMP, 'styles');
  if (fs.existsSync(stylesTmp)) {
    const stylesDist = path.join(DIST, 'styles');
    ensureDir(stylesDist);
    for (const f of fs.readdirSync(stylesTmp)) {
      fs.copyFileSync(path.join(stylesTmp, f), path.join(stylesDist, f));
    }
  }
  
  // Copy void-ext.ttl
  const ttl = path.join(ROOT, 'void-ext.ttl');
  if (fs.existsSync(ttl)) {
    fs.copyFileSync(ttl, path.join(DIST, 'void-ext.ttl'));
  }
}

console.log('Building Aether...');
clean();
compileLivescript();
compileTemplates();
compileStyles();
copyVendor();
copyApp();
// Prevent Jekyll processing on GitHub Pages
fs.writeFileSync(path.join(DIST, '.nojekyll'), '');
console.log('Build complete. Output in dist/');
