# Scrolltide Motion & Shader Lab（终极交互动效实验室）

> 一座 **50 合 1 零重型依赖** 的交互式前端动效、WebGL 着色器、物理模拟与实用 UI 标本博物馆。  
> 所有动效均为原生手写实现（**不依赖 Three.js / GSAP / Framer Motion / Matter.js / Chart.js**），内置 **AI Agent 一键引用源码工作台** 与 **单文件便携 HTML 打包器**。

---

## 核心特性

- **50 个风格迥异的交互标本**：横跨 WebGL 3D 测地线光追、22,000 GPU 粒子变形、液态光学折射、瑞士亮色融球、宣纸水墨流体、枯山水锦鲤池、复古 CRT 3D ASCII、Web Audio 合成器、客制化机械键盘、量子双缝干涉、傅里叶绘画、混沌双摆、机场翻牌、特斯拉电弧、四季分形樱花、1-Bit 抖动、N 体引力弹弓、2D 波动泳池、多轨剪辑时间轴、A* 迷宫寻路、3D 点阵地球仪与 50 号终极物理烟花庆典。
- **零僵尸显存视口虚拟化（100–120 FPS）**：支持 **「全馆长卷无缝滚动（默认）」** 与 **「单展厅聚焦模式」** 一键切换。长卷模式下离开视口超过 `80px` 自动触发 `WEBGL_lose_context` + Canvas 归零释放显存，配合 95ms 快速滚动防抖与 `ResizeObserver` 精确锁高占位，滚动条零跳动。
- **AI Agent 一键引用工作台**：每个标本右上角均提供 **`</> 给 Agent 引用 / 源码`** 按钮，可一键复制写给 Cursor / Claude Code / Antigravity / Codex / v0 的完整结构化提示词 + CSS Tokens + `.tsx`/`.css`/GLSL 源码，或直接导出 `.md` 文件。
- **全局 `Ctrl + K` 极速检索**：任意位置按 `Ctrl + K`（Mac 为 `⌘ + K`）即时模糊搜索并跳转至全部 50 个标本。
- **单文件便携 HTML 导出**：一条命令打包为单个独立 `.html` 文件（内联 CSS + IIFE JS，含全套 50 个运行引擎与完整 Agent 引用源码），发给别人双击即可离线运行，无需 Node 或本地服务器。

---

## 快速开始

### 环境要求
- Node.js `>= 18`（推荐 `22+`）

### 安装与启动

```bash
# 1. 安装依赖（仅 react、lenis、lucide-react）
npm install

# 2. 启动本地开发服务器（默认 http://127.0.0.1:5173/）
npm run dev

# 3. 类型检查与生产构建
npm run build

# 4. 打包单个可转发便携 HTML（输出 Scrolltide动效实验室-单文件便携版.html）
npm run build:portable
```

---

## 全馆 50 大标本目录

### 一、WebGL 着色器与光学视觉
| 编号 | 标本名称 | 核心技术 | 源码入口 |
| :--- | :--- | :--- | :--- |
| **01** | 视界黑洞 & 5套 GLSL 着色器 | 92 步 3D 史瓦西广义相对论测地线光追 + Beer-Lambert 体积尘埃吸收 + 4 套域扭曲/网点/极光/焦散着色器 | `src/components/ShaderHero.tsx` · `src/shaders/presets.ts` |
| **02** | 22,000 GPU 3D 星尘粒子变形场 | WebGL 顶点着色器螺旋变形 + 鼠标 3D 漩涡排斥 + 长按坍缩冲击波 | `src/components/ParticleSculptor.tsx` |
| **03** | WebGL 液态光学玻璃折射镜 | 离屏排版纹理 + 球面折射 RGB 色散 / 点击叠加水波 / 速度狭缝棱镜 | `src/components/LiquidGlassStage.tsx` |
| **19** | 实时 2D 光线追踪与软阴影光源台 | 2D 可见性多边形射线求交 + 3 采样软笔影 + 多色混光 | `src/components/RayLightLab.tsx` |
| **21** | 曲速星际跃迁隧道 | 960 颗 3D 透视星轨 + 按住 14x 曲速推进色散拉伸 | `src/components/WarpTunnel.tsx` |

### 二、极简亮色、东方美学与复古终端
| 编号 | 标本名称 | 核心技术 | 源码入口 |
| :--- | :--- | :--- | :--- |
| **04** | 亮色瑞士风 · 液态融球物理池 | SVG `feColorMatrix` Gooey 融合 + 2D 牛顿物理与重力切换 | `src/components/MetaballLab.tsx` |
| **13** | 实时流体烟雾 & 东方水墨画板 | 2D Stable Fluids 网格平流 + 散度投影 + 宣纸减色水墨 | `src/components/FluidInkCanvas.tsx` |
| **22** | 日式枯山水锦鲤池 & Boids 群智 | Craig Reynolds 分离/对齐/凝聚三定律 + 亮色锦鲤水波 / 暗夜星群 | `src/components/BoidsFlock.tsx` |
| **06** | 复古 CRT · 3D ASCII 字符矩阵 | 86×32 纯等宽 Z-Buffer 3D 甜甜圈 / 干涉波 / 字符雨 | `src/components/AsciiMatrix.tsx` |
| **25** | 3D 地形等高线雷达扫描仪 | Marching Squares 11 阶等高线 + 鼠标塑山挖谷 + 羊皮纸地图 | `src/components/TopoTerrain.tsx` |

### 三、产品级实用 UI 与数据可视化
| 编号 | 标本名称 | 核心技术 | 源码入口 |
| :--- | :--- | :--- | :--- |
| **05** | 灵动岛形态演变 & 3D 全息卡 & 翻牌器 | 5 态弹簧变形胶囊 + 3D 衍射光栅卡 + 独立滚轮数字计数器 | `src/components/MorphIsland.tsx` |
| **11** | 聚光灯微交互 Bento 实验室 | 跨卡 1px 径向聚光灯 + 双层 `clip-path` 零串色标签 + 非对称长按 | `src/components/MicroLab.tsx` |
| **14** | macOS 磁吸 Dock & Sonner 通知栈 | 余弦衰减物理放大 Dock + 3D 堆叠通知 + Raycast 风格 `Ctrl+K` | `src/components/SpatialWidgets.tsx` |
| **20** | 丝滑 FLIP 布局过渡交互看板 | 原生 `useLayoutEffect` FLIP 跨列拖拽与筛选 GPU 滑行 | `src/components/FlipKanban.tsx` |
| **23** | 可拖拽节点电路 & 数据脉冲拓扑 | 动态贝塞尔连线 + Canvas 彗尾光包级联传播 | `src/components/CircuitGraph.tsx` |
| **24** | 手势物理甩卡堆叠器 | Pointer Capture 拖拽 + 甩手速度预测飞出 + 撤销回弹 | `src/components/SwipeDeck.tsx` |
| **29** | 金融级实时交互数据图表 | 流光面积图 / 蜡烛 K 线 / EMA 均线 + 磁吸十字准星与边缘防裁切提示卡 | `src/components/ProChartLab.tsx` |

### 四、物理模拟、粒子沙盒与生成艺术
| 编号 | 标本名称 | 核心技术 | 源码入口 |
| :--- | :--- | :--- | :--- |
| **12** | 2D 物理弹簧示波器 & 曲线竞速 | 胡克定律子步积分 + 实时位移示波器 + 4 曲线同场竞速 | `src/components/SpringStudio.tsx` |
| **15** | 图灵反应扩散生命斑图 | Gray-Scott PDE 9 点拉普拉斯求解 + 180 步预演 + 青花白瓷配色 | `src/components/GenerativeBio.tsx` |
| **16** | 等距 3D 体素城市 & 动态光影积木 | 10×10 等距体素 + 3 面兰伯特光照 + 实时太阳角度投影 | `src/components/IsoVoxelStage.tsx` |
| **17** | 可撕裂 Verlet 物理布料模拟器 | 28×17 Verlet 质点约束网 + 抓手拉扯 / 剪刀划破撕裂 / 阵风 | `src/components/VerletCloth.tsx` |
| **18** | 对称光学万花筒 & 自动繁花画板 | 6–16 折旋转+镜像对称贝塞尔绘画 + 自动繁花曲线 + 导出 PNG | `src/components/KaleidoStudio.tsx` |
| **27** | 像素粒子物理沙盒炼金术 | 180×100 元胞自动机（流沙/清水/烈火/石壁/木块/蒸汽反应） | `src/components/FallingSand.tsx` |

### 五、声学硬件与滚动 3D 叙事
| 编号 | 标本名称 | 核心技术 | 源码入口 |
| :--- | :--- | :--- | :--- |
| **07** | 交互式 Web Audio 声波合成器 | 零音频文件 Web Audio 五声音阶复音引擎 + FFT 256 极坐标/丝带频谱 | `src/components/AudioVisualizer.tsx` |
| **26** | 客制化机械键盘物理声学台 | 物理键盘实时同步 + 青/茶/麻将轴音频合成 + OLED 屏 + RGB 波纹 | `src/components/MechKeyboard.tsx` |
| **28** | 可拨动弹性物理竖琴弦 | 10 根阻尼驻波发光琴弦 + 划过扫弦 + 泛音拨弦合成 | `src/components/PhysicsStrings.tsx` |
| **08** | Pinned 滚动擦洗电影分镜 | Lenis 驱动 `320vh` 固定视口逐词点亮 + 240 帧程序化 3D 擦洗 | `src/components/PinnedStory.tsx` |
| **09** | 3D 空间动量海报轮播舞台 | 拖拽速度预测 + 弹簧吸附 + 弧形 / 360° 圆柱 / 透视叠卡 | `src/components/Carousel3D.tsx` |
| **10** | 滚动速度联动排版 & 光学幕布 | Lenis 速度感应斜切跑马灯 + 非均匀错峰 `clip-path` 幕布揭示 | `src/components/VelocityMarquee.tsx` |
| **30** | 3D 全球航线点阵地球仪 | 1,360 斐波那契球面点阵 + 15 大洲多边形掩码 + 14 条 3D 大圆 SLERP 光弧 | `src/components/OrbitalGlobe.tsx` |

### 六、进阶物理模拟、数学艺术与专业工具 UI（31–50）
| 编号 | 标本名称 | 核心技术 | 源码入口 |
| :--- | :--- | :--- | :--- |
| **31** | 量子双缝干涉与波函数坍缩 | 2D 惠更斯波动干涉场 + 观测器粒子坍缩切换 + 光子累积直方图 | `src/components/QuantumWave.tsx` |
| **32** | 傅里叶本轮圆圈绘画机 | 自由手绘实时离散傅里叶变换（DFT）+ 可调谐波圆数量 | `src/components/FourierDraw.tsx` |
| **33** | RK4 双摆混沌动力学轨迹场 | 4 阶龙格库塔积分 + `0.002 rad` 蝴蝶效应三重对比与拖拽释放 | `src/components/PendulumChaos.tsx` |
| **34** | 机场 3D 机械翻牌与折纸画册 | 12 位 `rotateX` 机场出发翻牌屏 + 3D 三折交互宣传册 | `src/components/OrigamiFold.tsx` |
| **35** | 特斯拉分形高压电弧台 | 递归中点位移分支闪电 + 鼠标吸引与长按超载爆发 | `src/components/PlasmaLightning.tsx` |
| **36** | 电磁铁屑力线与洛伦兹粒子场 | 900 根磁针实时定向 + 可拖拽 N/S 磁极与带电粒子偏转束 | `src/components/MagneticField.tsx` |
| **37** | 液态波浪进度球与发布状态机 | 双层正弦波玻璃进度球 + 4 步发布流水线与报错重试动画 | `src/components/LiquidProgress.tsx` |
| **38** | Blender 级径向星盘快捷轮盘 | 任意处点击唤出 8 扇区磁吸轮盘 + 空间涟漪与指令日志 | `src/components/RadialMenu.tsx` |
| **39** | 四季风动分形樱花树 | 递归分形生长 + 春日晴空樱花/翠林/红枫/赛博霓虹飘落物理 | `src/components/FractalTree.tsx` |
| **40** | 复古 1-Bit 抖动像素滤镜台 | Bayer 4×4 / Atkinson / Floyd-Steinberg 实时 3D 光照抖动 | `src/components/PixelDither.tsx` |
| **41** | 泰森多边形彩色琉璃万花窗 | 实时 Voronoi 建筑琉璃分割 + 点击新增流光碎片 | `src/components/VoronoiGlass.tsx` |
| **42** | 交互式星座连线与引力星网 | 95 星点邻近三角面 + 鼠标引力/斥力与点击金色星震波纹 | `src/components/StarConstellation.tsx` |
| **43** | N 体引力弹弓与行星轨道沙盘 | 牛顿万有引力拖拽拉弓 + 60 步 RK2 预测轨道实时预览 | `src/components/GravityOrbits.tsx` |
| **44** | 2D 波动方程光学泳池 | 180×105 离散波动方程 + 法线镜面高光与池底折射焦散 | `src/components/WavePool2D.tsx` |
| **45** | 电影级动态排版与文字解码台 | 自定义输入中英文 · 矩阵解码 / 3D 滚筒 / 弹性波 / 聚光灯显影 | `src/components/TextScramble.tsx` |
| **46** | 有机呼吸形变 SVG 液态雕塑 | Catmull-Rom 闭合样条果冻凹陷 + 一键复制动态 SVG | `src/components/MorphBlobHero.tsx` |
| **47** | 数字滚动 SaaS 智能定价表 | 月付/年付滑动切换 + 席位滑条平滑数值滚动与追光主推卡 | `src/components/SmartPricing.tsx` |
| **48** | 多轨非线性视频剪辑时间轴 | 3 轨拖拽裁切片段 + 同步实时合成预览监看屏与双声道电平表 | `src/components/TimelineScrub.tsx` |
| **49** | 迷宫生成与 A* / BFS 寻路实验室 | 递归回溯迷宫 + 手绘墙体与 A*/BFS/贪心光波寻路对比 | `src/components/MazePathfinder.tsx` |
| **50** | 终极庆典 · 物理重力烟花秀 | 菊花球 / 金色垂柳 / 星环 / 心形礼花 + 十连齐射天际线烟花 | `src/components/FireworksShow.tsx` |

---

## 技术栈与依赖极简原则

- **React 19 + TypeScript (`strict: true`) + Vite 6**
- **Lenis**：提供带物理阻尼惯性的电影级平滑滚动
- **Lucide React**：轻量矢量图标
- **零重型图形/物理框架**：全部 WebGL、Canvas 2D、SVG 滤镜与 Web Audio 合成均基于浏览器原生标准 API 手写实现，完整架构与二次开发规范详见 [docs/DEVELOPMENT.md](./docs/DEVELOPMENT.md)。

---

## 如何将任意动效复用给自己的 AI Agent？

1. 打开页面（本地 `npm run dev` 或直接双击单文件便携 HTML）。
2. 在喜欢的动效右上角点击 **`</> 给 Agent 引用 / 源码`**。
3. 点击 **`一键复制给 Agent`**（或 **`导出 .md`**），直接粘贴给 Cursor / Claude Code / Antigravity / Codex / v0，即可自动适配并集成到目标项目。
