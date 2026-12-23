# B 测试与验收记录（2026-12-23）

对应任务单：`AquaScope-B-前端开发任务单.docx`。目标为核对并补齐前端交付物，所有验证在干净安装的 `frontend/node_modules` 上执行。

## 1. 环境

| 项目 | 值 |
|---|---|
| 系统 | Windows 11（win32） |
| Node / npm | Node 22.23.4 / npm 10.9.9 |
| 浏览器 | 本机 Chrome（`channel: chrome`） |
| 后端 | 本轮页面与自动化测试使用 A 的固定响应（`docs/api/examples/predict-cascade*.json`），不依赖权重 |

## 2. 执行结果

| 检查 | 命令（仓库根目录） | 结果 |
|---|---|---|
| 干净安装 | `npm.cmd --prefix frontend ci` | 通过，150 个包，锁文件未改动 |
| 类型检查 | `npm.cmd --prefix frontend run typecheck` | 通过，无错误 |
| 组件与单元测试 | `npm.cmd --prefix frontend test` | **6 个文件 33 项全部通过**（原 26 项 + 新增 7 项） |
| 生产构建 | `npm.cmd --prefix frontend run build` | 通过，产物在 `frontend/dist/` |
| 宽窄屏截图与边缘框 | `node frontend/scripts/capture-b-screenshots.mjs` | 通过；宽屏 1440 px、窄屏 390 px 框与图片显示区最大偏差 0.00 px，边缘框像素核对通过 |

本轮新增测试（7 项）：

- `ImageStage.test.ts`（2 项）：宽屏左右留白、窄屏上下留白下拖拽事件扣除留白后映射回原图像素。
- `PredictionWorkbench.test.ts` 新增 5 项：空结果零目标；失败后点击重试恢复且同帧重复点击只提交一次；旧响应晚于新响应返回被丢弃；重新上传先清空旧结果与手动标记；移除当前图片清空结果/手动标记并忽略移除后才到达的旧响应。

对应修复与补齐：`PredictionWorkbench.vue` 的 `retryLast` 增加 loading 守卫，防止重试按钮消失前的同帧重复提交；新增 `clear-image`「移除图片」按钮与 `clearCurrentImage`，补齐任务单「移除、换图或重新识别时清空旧标记及结果」中的移除分支（中止在途请求、推进 token、清空结果/错误/手动标记/预览并回到 idle）。

端到端 14 项用例保留在 `frontend/e2e/`，沿用 C 在验收记录中的 14/14 通过结果；本轮执行环境中 Playwright 运行器会清理 `playwright-report` 被沙箱拦截，未重复运行 runner，改用 `capture-b-screenshots.mjs` 在真实 Chrome 中完成固定响应冒烟（页面加载、样图识别、画布绘制与边缘框核对）。

## 3. 交付物清单

| 交付物 | 路径 |
|---|---|
| 前端源码、配置与锁文件 | `frontend/` |
| 构建与交接说明（Node 版本、命令、控件名、操作步骤） | `frontend/README.md` |
| 宽窄屏截图 | `docs/figures/workbench-wide.png`、`workbench-narrow.png`、`workbench-narrow-viewport.png` |
| 分类网络独立测试对比图表（PowerPoint 原生可编辑图表） | `docs/答辩/B-前端与实验对比.pptx` 第 5 页 |
| 本人演示页与讲稿 | `docs/答辩/B-前端与实验对比.pptx`、`docs/B-答辩讲稿.md` |

## 4. 实验口径（来源：`training/README.md`）

joint-03 独立测试，分类输入为 160×160 真值标注框裁剪，共 1,307 个；Macro-F1 按有样本的 60 类平均，缺少 EMDS-7/G027；整图端到端分类准确率尚未评估。

| 分类模型 | Macro-F1 | 准确率 |
|---|---:|---:|
| ResNet-18 | 0.8687 | 87.15% |
| MobileNetV3 Large | 0.8781 | 87.76% |
| EfficientNet-B0 | 0.8852 | 88.91% |

整图检测（333 张）：AP50 0.8095、精确率 82.72%、召回率 75.11%、计数 MAE 0.652 个目标/图；924 个目标匹配 694、漏检 230、误检 145（31 个与标注干扰物重合），205 张计数正确；8 张纯负样本中 6 张产生共 10 个误检框。
