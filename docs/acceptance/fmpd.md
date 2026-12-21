# CUDA 显微图验收

2026-12-21 在 Windows PowerShell 5.1 和 Chrome 上运行。使用项目权重 joint-07 P2、joint-11、joint-13，健康检查返回 `model_loaded=true`、`device=cuda`。阈值为 0.75。原始 TIFF 按原分辨率 2080 × 1540 转为 RGB PNG。标注数取自 [FMPD 划分表](../../data/manifests/FMPD-image-split.csv)。

| 验证集图号 | 标注目标 | 检出目标 | 检出干扰 |
|---|---:|---:|---:|
| 2 | 6 | 4 | 1 |
| 23 | 20 | 14 | 7 |
| 26 | 7 | 6 | 2 |
| 66 | 11 | 10 | 3 |
| 86 | 8 | 7 | 2 |
| 115 | 11 | 5 | 4 |
| 合计 | 63 | 46 | 19 |

六张图均有少计。计数差不能直接当作漏检数，仍需逐框匹配。另测 8 张合成负样本，n-04 出现一个目标框，其余为空。14 张图的接口与页面计数、尺寸、阈值及框列表数量一致。损坏 PNG、GIF、空文件分别返回 400、415、400。此次验收检查系统一致性，不能据此估算独立测试集精度。

## 复跑

从本地 [FMPD](https://zenodo.org/records/11126643) 解压目录读取划分表中上述编号的 TIFF。以下命令在仓库根目录运行，把示例路径换成实际图片目录。运行前按 README 安装演示环境。原图、转换结果及本轮报告均保留在本机。

```powershell
.\.venv\Scripts\python.exe tools\prepare_fmpd.py D:\FMPD\dataset\dataset
scripts\start.ps1 -Mode demo -Detach
scripts\acceptance.ps1 -ManifestPath .runtime\fmpd\manifest.json -OutDir .runtime\validation -WithBrowser
scripts\start.ps1 -Stop
```

单独验证未加载模型的行为时，使用 `-Mode test` 启动，运行 `scripts\acceptance.ps1 -AllowUnready -OutDir .runtime\503`。每个有效输入都必须返回 503 和错误说明，且不能包含计数字段。
