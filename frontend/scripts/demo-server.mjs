/**
 * 前端本地预览服务（固定响应，不需要后端与模型权重）。
 * 用法（仓库根目录）：
 *   npm.cmd --prefix frontend run build
 *   node frontend/scripts/demo-server.mjs
 * 浏览器打开 http://127.0.0.1:4180 。可选 AQUASCOPE_DEMO_PORT。
 */
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const frontendRoot = path.resolve(here, '..')
const repoRoot = path.resolve(frontendRoot, '..')
const distDir = path.join(frontendRoot, 'dist')
const port = Number(process.env.AQUASCOPE_DEMO_PORT ?? 4180)
const host = '127.0.0.1'

// A 的固定样例：docs/api/examples/predict-cascade.json
const CASCADE = JSON.parse(
  fs.readFileSync(path.join(repoRoot, 'docs', 'api', 'examples', 'predict-cascade.json'), 'utf8'),
)
const HEALTH = {
  name: 'AquaScope',
  status: 'ok',
  model_loaded: true,
  device: 'cuda',
  models: ['joint-07-p2', 'joint-13-bloom', 'joint-11-mined'],
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
}

function sendJson(res, status, body) {
  const payload = JSON.stringify(body)
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(payload)
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? host}`)

  if (url.pathname === '/api/health') {
    if (req.method !== 'GET') {
      sendJson(res, 405, { detail: 'Method Not Allowed' })
      return
    }
    sendJson(res, 200, HEALTH)
    return
  }

  if (url.pathname === '/api/predict') {
    if (req.method !== 'POST') {
      sendJson(res, 405, { detail: 'Method Not Allowed' })
      return
    }
    // 读取并丢弃 multipart 请求体，模拟真实上传耗时。
    req.resume()
    req.on('end', () => {
      setTimeout(() => sendJson(res, 200, CASCADE), 150)
    })
    return
  }

  const relative = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)
  const target = path.resolve(distDir, `.${relative}`)
  if (!target.startsWith(distDir) || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('Not Found')
    return
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(target).toLowerCase()] ?? 'application/octet-stream' })
  fs.createReadStream(target).pipe(res)
})

server.listen(port, host, () => {
  console.log(`AquaScope 前端预览：http://${host}:${port}`)
  console.log('数据为固定响应 docs/api/examples/predict-cascade.json，非真实模型推理。')
})
