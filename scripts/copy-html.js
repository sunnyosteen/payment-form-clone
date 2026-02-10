// scripts/copy-html.js
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.join(__dirname, '..');

console.log('📁 Copying HTML files to dist/...');

// Ensure dist directory exists
if (!fs.existsSync(path.join(rootDir, 'dist'))) {
  fs.mkdirSync(path.join(rootDir, 'dist'), { recursive: true });
}

// Copy index.html
const indexHtmlSrc = path.join(rootDir, 'index.html');
const indexHtmlDest = path.join(rootDir, 'dist', 'index.html');

if (fs.existsSync(indexHtmlSrc)) {
  fs.copyFileSync(indexHtmlSrc, indexHtmlDest);
  console.log('✅ Copied index.html to dist/');
} else {
  console.error('❌ index.html not found in root directory!');
  process.exit(1);
}

// Copy any other HTML files from root
const files = fs.readdirSync(rootDir);
files.forEach(file => {
  if (file.endsWith('.html') && file !== 'index.html') {
    const src = path.join(rootDir, file);
    const dest = path.join(rootDir, 'dist', file);
    fs.copyFileSync(src, dest);
    console.log(`✅ Copied ${file} to dist/`);
  }
});

console.log('🎉 HTML files copied successfully!');
