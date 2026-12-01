import { build } from 'esbuild'
import fs from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.dirname(fileURLToPath(import.meta.url))
const manifest = JSON.parse(await fs.readFile(path.join(root, 'package.json'), 'utf8'))
const common = { define: { __DSH_PLUGIN_VERSION__: JSON.stringify(manifest.version) }, absWorkingDir: root, bundle: true, charset: 'utf8', legalComments: 'inline', logLevel: 'warning' }
await build({ ...common, entryPoints: ['src/host/index.js'], outfile: 'lib/index.js', platform: 'node', target: 'node20', format: 'esm', packages: 'external' })
await build({ ...common, entryPoints: ['src/splash/launch.js'], outfile: 'lib/splash.js', platform: 'browser', target: 'es2020', format: 'iife', loader: { '.html': 'text' } })
await build({ ...common, entryPoints: ['src/bootstrap.js'], outfile: 'lib/bootstrap.js', platform: 'browser', target: 'es2020', format: 'iife', loader: { '.html': 'text' } })
await build({ ...common, entryPoints: ['src/styles/critical.css'], outfile: 'lib/critical.css' })
await build({ ...common, entryPoints: ['src/styles/splash.css'], outfile: 'lib/splash.css', loader: { '.woff2': 'dataurl' } })
await build({ ...common, entryPoints: ['src/settings/settings.css'], outfile: 'lib/settings.css' })
await build({ ...common, entryPoints: ['src/gateway/server.js'], outfile: 'lib/gateway.js', platform: 'node', target: 'node20', format: 'esm' })
await build({ ...common, entryPoints: ['src/gateway/client.js'], outfile: 'lib/gateway-client.js', platform: 'browser', target: 'es2020', format: 'iife', loader: { '.html': 'text' } })
await build({ ...common, entryPoints: ['src/gateway/access.css'], outfile: 'lib/gateway.css' })
await fs.copyFile(path.join(root, 'src/gateway/access.html'), path.join(root, 'lib/gateway.html'))
const settings = await build({ ...common, entryPoints: ['src/settings/entry.js'], platform: 'browser', target: 'es2020', format: 'iife', globalName: 'StartupSettings', loader: { '.html': 'text' }, write: false })
const wrapper = `window.__ModuleLoader__.load({ id: 'dsh-startup-screen', factory: (require) => {\n${settings.outputFiles[0].text}\nreturn StartupSettings.createPlugin(require('react'))\n} });\n`
await fs.writeFile(path.join(root, 'lib/client.js'), wrapper)

for (const name of ['config', 'controls']) await build({ ...common, entryPoints: ['src/preview/' + name + '.js'], outfile: 'preview/' + (name === 'controls' ? 'preview' : name) + '.js', platform: 'browser', target: 'es2020', format: 'iife' })
await build({ ...common, entryPoints: ['src/preview/preview.css'], outfile: 'preview/preview.css' })
