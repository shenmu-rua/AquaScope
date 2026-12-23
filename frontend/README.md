# AquaScope 前端：构建、测试与交接说明（组员 B）

Vue 3 + TypeScript + Vite 单页工作台，负责选图、调用 `POST /api/predict`、绘框复核、错误与重试，以及供端到端测试使用的稳定控件名。

## 1. 环境要求

| 工具 | 已验证版本 | 说明 |
|---|---|---|
| Node.js | 22.23.4（需要 Node 20+） | 仅用于前端开发、测试与构建 |
| npm | 10.9.9 | 使用仓库内 `package-lock.json` |
| 后端 | `http://127.0.0.1:8000` | 默认地址；前端通过相对路径 `/api` 访问 |

所有命令在仓库根目录执行（PowerShell 与 cmd 均可；Git Bash 把 `npm.cmd` 写成 `npm`）。

## 2. 安装、检查、测试与构建

```powershell
cd frontend
npm.cmd ci                 # 严格按 package-lock.json 安装，干净目录可重复执行
npm.cmd run typecheck      # vue-tsc --noEmit
npm.cmd test               # Vitest 组件与坐标转换测试，共 6 个文件 33 项（含移除图片 1 项）
npm.cmd run build          # 类型检查 + Vite 生产构建，产物在 frontend/dist/
```

从仓库根目录一行执行：

```powershell
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
```

端到端（固定响应，不需要后端与模型权重；机器已装 Chrome 或 Edge 时可指定 channel，省去下载 Chromium）：

```powershell
$env:AQUASCOPE_BROWSER_CHANNEL = 'chrome'   # 或 'msedge'
npm.cmd --prefix frontend run e2e           # 14 项，mock 项目，预览端口 4173
```

## 3. 本地启动与后端地址

```powershell
# 终端 1：后端（端口 8000）
.\.venv\Scripts\python.exe -m backend.service

# 终端 2：前端开发服务器（端口 5173）
npm.cmd --prefix frontend run dev
```

- 开发（`dev`）与预览（`preview`，端口 4173）都把相对路径 `/api` 代理到后端。
- 后端不在 8000 时，启动前端前设置 `AQUASCOPE_API_BASE`（默认 `http://127.0.0.1:8000`）：

```powershell
$env:AQUASCOPE_API_BASE = 'http://127.0.0.1:8100'
npm.cmd --prefix frontend run dev
```

- 生产构建同样只请求相对路径 `/api/predict` 与 `/api/health`，不写死后端主机，便于反向代理部署。
- 页面保留内置样图入口用于离线演示与验收；上传图片路径不读取样例响应，正式演示以真实上传与真实接口为准。

## 4. 本地预览（固定响应，不需要后端）

构建后运行内置预览服务：它同时托管 `frontend/dist/`，并以 `docs/api/examples/predict-cascade.json` 响应 `/api/predict`、以固定 JSON 响应 `/api/health`，页面仍走相对路径 `/api`：

```powershell
npm.cmd --prefix frontend run build
node frontend/scripts/demo-server.mjs        # http://127.0.0.1:4180 ，可用 AQUASCOPE_DEMO_PORT 改端口
```

预览数据来自 A 的固定样例，用于展示布局、绘框、复核与错误态；真实识别请启动后端并按第 2 节用 `vite` / `vite preview` 代理到 `AQUASCOPE_API_BASE`。

## 5. 页面操作步骤（交给 C）

| 步骤 | 操作 | 稳定控件名（`data-testid`） | 核对点 |
|---|---|---|---|
| 1 | 打开 `http://127.0.0.1:5173` | `counts`、`engine-badge` | 四个计数为 `—`；右侧显示模型状态 |
| 2 | 点击或拖拽图片，或点样图 | `dropzone`、`upload-input`、`sample-<编号>` | 文件名出现在 `current-file`；等待时显示 `stage-placeholder`，计数仍为 `—` |
| 3 | 等待成功响应 | `count-target`、`count-non-target`、`threshold-value`、`image-size` | 显示两类计数、阈值（当前 0.75）与校正后原图尺寸 |
| 4 | 点击自动框或行 | `box-overlay`、`box-<id>`、`auto-box-list` | 图上白色描边与编号标签；列表分列检测分数与分类分数（有分类字段时） |
| 5 | 切到「绘框标记」并拖拽 | `mode-draw`、`manual-m-1`、`count-review` | 待复核 +1，自动计数不变；最小 4 px 的轻点不生成框 |
| 6 | 点击「确认」「删除」 | `confirm-m-<序号>`、`delete-m-<序号>`、`count-confirmed` | 确认只增加已确认数；删除后待复核数减少 |
| 7 | 换图或重新上传 | `source-name`、`current-file` | 旧结果、旧框、旧手动标记全部清空，编号回到 `m-1` |
| 7b | 点击「移除图片」 | `clear-image` | 回到初始态：文件名显示「尚未选择文件」、四个计数与阈值回到 `—`、旧框、手动标记、错误条清空，移除后才到达的旧响应不恢复页面 |
| 8 | 触发错误（400/415/503/断网） | `error-banner`、`error-title`、`error-detail`、`retry-button` | 计数保持 `—` 不显示 0；显示 HTTP 状态与 detail；重试只提交一次 |

## 6. 行为约定

- **请求与状态**：点击、拖拽、样图三种入口统一走 `src/lib/api.ts` 的 `predictImage`；状态分为 idle / loading / success / error。错误按 400 / 413 / 415 / 422 / 500 / 503 / 网络失败（status 0）给出排查提示。重试按钮在 loading 期间隐藏并带守卫，不会重复提交。
- **防止旧响应覆盖**：每次新请求递增 `requestToken` 并 `abort` 上一个 `AbortController`；响应回来时 token 不一致或为 `AbortError` 直接丢弃。
- **移除图片**：`clear-image` 按钮仅在已选文件/样图后出现；点击后中止在途请求、推进 token、重置手动框并清空结果、错误与预览，页面回到 idle 初始态，状态为 loading 时同样可移除。
- **坐标映射**：`ImageStage.vue` 的覆盖层与图片实际显示区域（`.image-frame`）完全重合，容器 padding 与宽窄屏留白不参与换算式；`src/lib/geometry.ts` 的 `toImagePoint` 负责 `client → 原图像素` 换算，手动框同样保存在原图坐标并裁剪到 `[0,width]×[0,height]`。
- **计数规则**：`target_count` 与 `non_target_count` 直接来自响应，并用 `boxes` 标签数量交叉校验；`score` 为检测分数，`class_name/class_score` 为分类字段（当前模型为 `null`）。人工复核只影响待复核/已确认数，不改变两类自动计数。
- **响应契约兼容**：同时接受级联新格式（threshold 0.75、`verifier`、`rejected_boxes`、`duplicate_boxes`）与旧格式（threshold 0.5、分类字段）；`rejected_boxes` / `duplicate_boxes` 在页面底部提示，不计入两类计数。

## 7. 自动化测试覆盖

| 文件 | 项数 | 覆盖内容 |
|---|---:|---|
| `src/components/PredictionWorkbench.test.ts` | 9 | 上传成功、空结果零目标、503 错误与重试恢复、重复点击防重、旧响应晚于新响应、换图清空旧结果与标记、本地格式校验、复核统计、样图请求 |
| `src/components/ImageStage.test.ts` | 2 | 宽屏左右留白与窄屏上下留白下，拖拽坐标扣除留白后映射回原图像素 |
| `src/components/SummaryBar.test.ts` | 2 | 无结果占位符不显示 0；成功后的计数、阈值、尺寸 |
| `src/lib/geometry.test.ts` | 7 | 矩形规范化、裁剪、命中测试与坐标换算 |
| `src/lib/review.test.ts` | 4 | 手动框编号递增、确认、删除、换图重置 |
| `src/lib/api.test.ts` | 8 | 新旧响应归一化、计数一致性、重复 id/越界拒绝、multipart 字段 `file`、错误与网络失败 |

浏览器端到端固定响应位于 `e2e/`，直接对应 A 的样例：`docs/api/examples/predict-cascade.json`、`predict-cascade-empty.json`、`predict-unavailable.json`。

## 8. 宽窄屏截图

`scripts/capture-b-screenshots.mjs` 使用固定响应（不依赖后端与权重）在 1440 px 与 390 px 两种窗口宽度下加载页面、选择一个样图、核对贴边检测框并截图到 `docs/figures/`：

```powershell
npm.cmd --prefix frontend run build
node frontend/scripts/capture-b-screenshots.mjs
```

输出：`workbench-wide.png`、`workbench-narrow.png`；脚本同时打印两张图中边缘框与图片实际显示区域的贴合误差。

## 9. 目录结构

```
frontend/
  src/
    App.vue                      页面框架与说明栏
    components/
      PredictionWorkbench.vue    选图、请求状态、重试与整体编排
      ImageStage.vue             图片舞台、Canvas 绘框与指针交互
      BoxReviewList.vue          自动框 / 手动框列表与复核按钮
      SummaryBar.vue             计数、阈值、原图尺寸
      SampleGallery.vue          内置样图入口
      ModelStatusNotice.vue      模型状态与排查提示
      EngineBadge.vue            推理链路徽标
    lib/
      api.ts  geometry.ts  review.ts  types.ts
   e2e/                          Playwright 固定响应端到端
   scripts/e2e-server.mjs        预览服务
   scripts/capture-b-screenshots.mjs  宽窄屏截图脚本
```

## 10. 已知限制

- 仅处理单张静态 PNG / JPEG / WebP / BMP，前端本地限制 20 MB；不作为视频流输入。
- 当前后端返回 `class_name/class_score = null`，页面只有在旧格式响应带分类字段时才显示分类名称与分数。
- 暂不自动区分个体与群体，不推算群体内细胞数；页面不展示该类推算。
