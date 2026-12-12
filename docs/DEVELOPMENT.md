# 开发与架构指南（Development & Architecture Guide）

本文档介绍 **Scrolltide Motion & Shader Lab** 的整体工程架构、性能优化机制、单文件打包方案，以及如何快速新增第 31 个交互标本。

---

## 1. 目录结构

```text
.
├── index.html                          # 入口 HTML 与字体加载
├── package.json                        # 极简依赖清单与构建脚本
├── vite.config.ts                      # Vite 6 开发服务器与构建配置
├── tsconfig.json                       # TypeScript 严格模式配置
├── scripts/
│   └── build-portable.mjs              # 零依赖单文件便携 HTML 打包脚本
├── docs/
│   └── DEVELOPMENT.md                  # 本文档
└── src/
    ├── main.tsx                        # React 19 挂载入口
    ├── App.tsx                         # 全馆编排、双浏览模式、Ctrl+K 检索与代码弹窗总控
    ├── vite-env.d.ts                   # Vite ?raw 静态源码导入类型声明
    ├── styles/
    │   ├── tokens.css                  # 设计系统 Design Tokens 与 Emil 缓动曲线
    │   └── global.css                  # 全局样式、悬浮导航、展厅目录与命令面板样式
    ├── lib/
    │   ├── useLenisScroll.ts           # Lenis 平滑滚动与零重渲染 scrollMetrics 桥接
    │   └── specimenCodeRegistry.ts     # 30 标本 ?raw 源码注册中心与 Agent 提示词生成器
    ├── shaders/
    │   └── presets.ts                  # 5 套纯手写 GLSL 片段着色器（含 3D 史瓦西光追黑洞）
    └── components/
        ├── ViewportMount.tsx           # 精确锁高视口虚拟化挂载/卸载容器
        ├── CodeInspectorModal.tsx/css  # AI Agent 引用工作台弹窗
        └── [30 个独立动效标本].tsx/css   # 每个标本严格隔离为同名 .tsx + .css
```

---

## 2. 核心架构设计

### 2.1 零跳动视口虚拟化（`ViewportMount.tsx`）

30 个交互标本中包含 3 个独立 WebGL 上下文和 20+ 个高分屏 Canvas 2D / 物理仿真循环。如果同时全部常驻内存，会导致显存占用飙升与大量后台 `requestAnimationFrame` 空转。

`ViewportMount` 的生命周期策略如下：
1. **近视口挂载**：通过 `IntersectionObserver({ rootMargin: '380px 0px 380px 0px' })` 在标本即将进入视口前提前挂载。
2. **精确锁高**：挂载期间通过 `ResizeObserver` 实时记录标本的实际渲染高度 `lockedHeight`。
3. **离屏彻底卸载**：滚动离开视口超过 `380px` 后彻底卸载整个 React 子树——立即触发组件 `useEffect` 清理函数（取消 `rAF`、销毁 WebGL buffer/program、释放 Canvas 显存），并用精确等于 `lockedHeight` 的轻量占位节点撑住文档高度，确保 Lenis 与原生滚动条 **0 像素跳动**。
4. **首屏直出**：Specimen 01 通过 `initialMounted={true}` 绕过首次观察延迟，首帧零闪烁直接渲染。

### 2.2 零重渲染滚动桥接（`useLenisScroll.ts`）

- 滚动驱动动效（如 `PinnedStory`、`VelocityMarquee`）直接读取模块级可变对象 `scrollMetrics`（`{ scrollY, progress, velocity, limit }`），在各自 `requestAnimationFrame` 内直接操作 DOM `transform` / `opacity` 或 Canvas 绘图，完全避免高频 `setState` 触发 React 重渲染。
- 自动检测 `prefers-reduced-motion: reduce`，在用户开启减少动态效果时优雅降级为原生滚动。

### 2.3 3D 史瓦西测地线光追黑洞（`src/shaders/presets.ts`）

`Event Horizon` 着色器在单次片元着色器中执行真实 3D 广义相对论零测地线光线步进（92 步自适应步长）：
- 设事件视界半径 $r_s = 1.0$、光子球半径 $r_{\text{ph}} = 1.5$。
- 每步计算守恒比角动量平方 $h^2 = |\mathbf{r} \times \mathbf{v}|^2$，并按精确史瓦西引力偏折加速度更新光线方向：
  $$\mathbf{a} = -\frac{3}{2} h^2 \frac{\mathbf{r}}{|\mathbf{r}|^5}$$
- 吸积盘体积云采用**前后向 Beer-Lambert 透射吸收积分**（`accum += trans * diskCol * stepEm; trans *= exp(-absorb);`），同时呈现内圈炽白高光与前景暗褐尘埃遮挡。
- 通过 `ShaderHero.tsx` 的自适应 DPR（默认 `maxDpr = 1.15` 流畅档，一键切换 `2.0` 极清档）保证高分屏与集显设备均稳定满帧。

### 2.4 AI Agent 引用源码注册中心（`specimenCodeRegistry.ts`）

- 利用 Vite 原生 `?raw` 导入在构建期将每个标本的 `.tsx`、`.css` 及必要辅助文件（如 `presets.ts`、`useLenisScroll.ts`、`tokens.css`）打包为纯字符串常量，不增加任何运行时渲染开销。
- `CodeInspectorModal.tsx` 提供 **AI Agent 完整提示词**、单文件切换、一键复制（含本地 `file://` 的 `execCommand('copy')` 兜底）以及 `.md` 文件导出。

### 2.5 单文件便携 HTML 构建（`scripts/build-portable.mjs`）

通过 Vite JavaScript API 以 `format: 'iife'` + `inlineDynamicImports: true` + `cssCodeSplit: false` 构建单份 JS 与单份 CSS，随后直接内联进 `index.html`（并对 `</script` / `</style` 做安全转义），生成可直接双击通过 `file://` 打开、无 CORS 报错的独立便携 HTML。

---

## 3. 新增第 31 个动效标本的步骤

1. **创建独立组件文件**：在 `src/components/` 下新建 `MySpecimen.tsx` 与 `MySpecimen.css`，复用 `tokens.css` 中的变量与 `.wrap` / `.specimen-header` / `.mode-pills` / `.dock-icon-btn` 等通用类。
2. **遵守性能约定**：
   - 组件根 `<section>` 设置 `scroll-margin-top: 24px`。
   - 任何 `requestAnimationFrame` 或定时器在 `useEffect` 清理函数内必须彻底 `cancelAnimationFrame` / `clearInterval`，并结合 `IntersectionObserver` 离屏暂停。
   - 动画仅操作 GPU 合成属性（`transform`、`opacity`、`clip-path`），Canvas 限制 `dpr <= 2`。
3. **注册源码**：在 `src/lib/specimenCodeRegistry.ts` 中通过 `?raw` 导入 `MySpecimen.tsx` 与 `MySpecimen.css`，并在 `SPECIMEN_SOURCES` 中添加条目。
4. **接入主应用**：在 `src/App.tsx` 的 `ALL_SPECIMENS` 数组与 `renderSpecimen()` 的 `switch` 中登记该标本。
5. **构建与导出验证**：
   ```bash
   npm run build
   npm run build:portable
   ```

---

## 4. 常见问题排查

- **为什么单文件 HTML 有 ~1.9 MB？**  
  因为里面不仅打包了 30 个标本的运行代码，还内联了全部 30 套完整、未压缩的可读 `.tsx` / `.css` / GLSL 源码，供离线打开时一键复制给其他 AI Agent。如果仅用于在线部署，直接执行 `npm run build` 部署 `dist/` 目录即可（gzip 后约 516 KB）。
- **如何在 `file://` 模式下使用音频标本（合成器 / 机械键盘 / 竖琴）？**  
  浏览器安全策略要求 `AudioContext` 必须在用户首次点击或按键后解锁，所有音频标本均已实现自动按需初始化与静音可视化降级。
