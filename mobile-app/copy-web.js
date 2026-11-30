// Copies the single-file mobile app (shared with the desktop's LAN server)
// into Capacitor's webDir. The same file powers both the scan-the-QR web app
// and the native iOS build.
const fs = require('fs')
const path = require('path')
const src = path.join(__dirname, '..', 'resources', 'mobile.html')
const outDir = path.join(__dirname, 'www')
fs.mkdirSync(outDir, { recursive: true })
fs.copyFileSync(src, path.join(outDir, 'index.html'))
fs.copyFileSync(path.join(__dirname, '..', 'resources', 'icon.png'), path.join(outDir, 'icon.png'))
console.log('www/ synced from resources/mobile.html')
