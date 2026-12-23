/**
 * B 的宽窄屏截图与边缘框核对脚本（固定响应，不需要后端与模型权重）。
 * 用法（仓库根目录）：
 *   npm.cmd --prefix frontend run build
 *   node frontend/scripts/capture-b-screenshots.mjs
 * 可选环境变量：AQUASCOPE_BROWSER_CHANNEL=chrome|msedge（默认 chrome）
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { preview } from 'vite'

const here = path.dirname(fileURLToPath(import.meta.url))
const frontendRoot = path.resolve(here, '..')
const repoRoot = path.resolve(frontendRoot, '..')
const outDir = path.join(repoRoot, 'docs', 'figures')
const port = Number(process.env.AQUASCOPE_SHOT_PORT ?? 4188)
const baseUrl = `http://127.0.0.1:${port}`
fs.mkdirSync(outDir, { recursive: true })

// A 的固定样例：docs/api/examples/predict-cascade.json（640×480，2 目标 + 1 干扰）
const CASCADE = {
  width: 640,
  height: 480,
  threshold: 0.75,
  boxes: [
    { id: 1, xyxy: [0, 24, 100, 125], label: 'target', score: 0.91, verifier: 'joint-11', class_name: null, class_score: null },
    { id: 2, xyxy: [210, 120, 230, 150], label: 'target', score: 0.85, verifier: 'joint-13', class_name: null, class_score: null },
    { id: 3, xyxy: [510, 380, 640, 480], label: 'non-target', score: 0.75, verifier: null, class_name: null, class_score: null },
  ],
  target_count: 2,
  non_target_count: 1,
  rejected_boxes: [[310, 110, 350, 165]],
  duplicate_boxes: [[211, 121, 230, 150]],
}

const HEALTH = {
  name: 'AquaScope',
  status: 'ok',
  model_loaded: true,
  device: 'cuda',
  models: ['joint-07-p2', 'joint-13-bloom', 'joint-11-mined'],
}

async function setupRoutes(page) {
  await page.route('**/api/health', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(HEALTH) }),
  )
  await page.route('**/api/predict', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(CASCADE) }),
  )
}

async function measureEdges(page) {
  return page.evaluate(() => {
    const frame = document.querySelector('.image-frame')?.getBoundingClientRect()
    const overlayEl = document.querySelector('[data-testid="box-overlay"]')
    const overlay = overlayEl?.getBoundingClientRect()
    const image = document.querySelector('.image-frame img')
    if (!frame || !overlay || !overlayEl || !image) return null
    const canvas = overlayEl
    const ctx = canvas.getContext('2d')
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data
    let minGreenX = Infinity
    let maxOrangeX = -1
    let maxOrangeY = -1
    for (let y = 0; y < canvas.height; y += 1) {
      for (let x = 0; x < canvas.width; x += 1) {
        const i = (y * canvas.width + x) * 4
        const r = data[i]
        const g = data[i + 1]
        const b = data[i + 2]
        const a = data[i + 3]
        if (a < 128) continue
        if (g > 150 && g > r + 60 && g > b + 60 && x < minGreenX) minGreenX = x
        if (r > 200 && g > 80 && g < 160 && b < 80) {
          if (x > maxOrangeX) maxOrangeX = x
          if (y > maxOrangeY) maxOrangeY = y
        }
      }
    }
    return {
      natural: [image.naturalWidth, image.naturalHeight],
      frame: { left: frame.left, top: frame.top, width: frame.width, height: frame.height },
      overlay: { left: overlay.left, top: overlay.top, width: overlay.width, height: overlay.height },
      canvas: { width: canvas.width, height: canvas.height },
      greens: { minX: minGreenX },
      orange: { maxX: maxOrangeX, maxY: maxOrangeY },
    }
  })
}

async function capture(browser, { name, width, height, fullPage = true }) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, locale: 'zh-CN' })
  await setupRoutes(page)
  await page.goto(baseUrl)
  await page.getByTestId('counts').waitFor()
  await page.getByTestId('sample-s1-01').click()
  await page.getByTestId('count-target').waitFor()
  await page.waitForFunction(
    () => document.querySelector('[data-testid="count-target"]')?.textContent?.trim() === '2',
    null,
    { timeout: 15_000 },
  )
  await page.waitForFunction(
    () => {
      const img = document.querySelector('.image-frame img')
      return img && img.complete && img.naturalWidth > 0
    },
    null,
    { timeout: 15_000 },
  )
  await page.waitForTimeout(300)

  const metrics = await measureEdges(page)
  if (!metrics) throw new Error(`${name}: 无法读取图片框或画布`)

  const frame = metrics.frame
  const overlay = metrics.overlay
  const canvas = metrics.canvas
  const frameVsOverlay = Math.max(
    Math.abs(frame.left - overlay.left),
    Math.abs(frame.top - overlay.top),
    Math.abs(frame.width - overlay.width),
    Math.abs(frame.height - overlay.height),
  )
  const aspectError = Math.abs(overlay.width / overlay.height - 640 / 480)

  // 覆盖层像素坐标：边缘框必须贴到画布边界。
  const overlayLeft = overlay.left - overlay.left
  const overlayTop = overlay.top - overlay.top
  void overlayLeft
  void overlayTop
  const greenAtLeft = metrics.greens.minX <= 2
  const orangeAtRight = metrics.orange.maxX >= canvas.width - 3
  const orangeAtBottom = metrics.orange.maxY >= canvas.height - 3

  const file = path.join(outDir, `workbench-${name}.png`)
  await page.screenshot({ path: file, fullPage })
  await page.close()

  return { file, frameVsOverlay, aspectError, canvas, greenAtLeft, orangeAtRight, orangeAtBottom, metrics }
}

async function main() {
  const server = await preview({
    root: frontendRoot,
    preview: { host: '127.0.0.1', port, strictPort: true },
    logLevel: 'warn',
  })
  const channel = process.env.AQUASCOPE_BROWSER_CHANNEL ?? 'chrome'
  const browser = await chromium.launch({ channel, headless: true })
  try {
    const wide = await capture(browser, { name: 'wide', width: 1440, height: 1000 })
    const narrow = await capture(browser, { name: 'narrow', width: 390, height: 844 })
    const narrowViewport = await capture(browser, { name: 'narrow-viewport', width: 390, height: 844, fullPage: false })
    for (const [label, result] of [['宽屏 1440px', wide], ['窄屏 390px', narrow], ['窄屏首屏 390px', narrowViewport]]) {
      console.log(`${label}: ${result.file}`)
      console.log(`  画布 ${result.canvas.width}x${result.canvas.height}，边框与图片显示区最大偏差 ${result.frameVsOverlay.toFixed(2)}px，宽高比误差 ${result.aspectError.toFixed(4)}`)
      console.log(`  左边缘目标框贴合=${result.greenAtLeft}，右/下边缘干扰框贴合=${result.orangeAtRight && result.orangeAtBottom}`)
      if (result.frameVsOverlay > 1.5 || result.aspectError > 0.02 || !result.greenAtLeft || !result.orangeAtRight || !result.orangeAtBottom) {
        throw new Error(`${label} 边缘框核对未通过`)
      }
    }
  } finally {
    await browser.close()
    await server.close()
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
