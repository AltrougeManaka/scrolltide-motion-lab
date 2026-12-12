import tokensCss from '../styles/tokens.css?raw';

import ShaderHeroTsx from '../components/ShaderHero.tsx?raw';
import ShaderHeroCss from '../components/ShaderHero.css?raw';
import ShaderPresetsTs from '../shaders/presets.ts?raw';

import ParticleSculptorTsx from '../components/ParticleSculptor.tsx?raw';
import ParticleSculptorCss from '../components/ParticleSculptor.css?raw';

import LiquidGlassStageTsx from '../components/LiquidGlassStage.tsx?raw';
import LiquidGlassStageCss from '../components/LiquidGlassStage.css?raw';

import MetaballLabTsx from '../components/MetaballLab.tsx?raw';
import MetaballLabCss from '../components/MetaballLab.css?raw';

import MorphIslandTsx from '../components/MorphIsland.tsx?raw';
import MorphIslandCss from '../components/MorphIsland.css?raw';

import AsciiMatrixTsx from '../components/AsciiMatrix.tsx?raw';
import AsciiMatrixCss from '../components/AsciiMatrix.css?raw';

import AudioVisualizerTsx from '../components/AudioVisualizer.tsx?raw';
import AudioVisualizerCss from '../components/AudioVisualizer.css?raw';

import PinnedStoryTsx from '../components/PinnedStory.tsx?raw';
import PinnedStoryCss from '../components/PinnedStory.css?raw';
import UseLenisScrollTs from '../lib/useLenisScroll.ts?raw';

import Carousel3DTsx from '../components/Carousel3D.tsx?raw';
import Carousel3DCss from '../components/Carousel3D.css?raw';

import VelocityMarqueeTsx from '../components/VelocityMarquee.tsx?raw';
import VelocityMarqueeCss from '../components/VelocityMarquee.css?raw';

import MicroLabTsx from '../components/MicroLab.tsx?raw';
import MicroLabCss from '../components/MicroLab.css?raw';

import SpringStudioTsx from '../components/SpringStudio.tsx?raw';
import SpringStudioCss from '../components/SpringStudio.css?raw';

import FluidInkCanvasTsx from '../components/FluidInkCanvas.tsx?raw';
import FluidInkCanvasCss from '../components/FluidInkCanvas.css?raw';

import SpatialWidgetsTsx from '../components/SpatialWidgets.tsx?raw';
import SpatialWidgetsCss from '../components/SpatialWidgets.css?raw';

import GenerativeBioTsx from '../components/GenerativeBio.tsx?raw';
import GenerativeBioCss from '../components/GenerativeBio.css?raw';

import IsoVoxelStageTsx from '../components/IsoVoxelStage.tsx?raw';
import IsoVoxelStageCss from '../components/IsoVoxelStage.css?raw';

import VerletClothTsx from '../components/VerletCloth.tsx?raw';
import VerletClothCss from '../components/VerletCloth.css?raw';

import KaleidoStudioTsx from '../components/KaleidoStudio.tsx?raw';
import KaleidoStudioCss from '../components/KaleidoStudio.css?raw';

import RayLightLabTsx from '../components/RayLightLab.tsx?raw';
import RayLightLabCss from '../components/RayLightLab.css?raw';

import FlipKanbanTsx from '../components/FlipKanban.tsx?raw';
import FlipKanbanCss from '../components/FlipKanban.css?raw';

import WarpTunnelTsx from '../components/WarpTunnel.tsx?raw';
import WarpTunnelCss from '../components/WarpTunnel.css?raw';

import BoidsFlockTsx from '../components/BoidsFlock.tsx?raw';
import BoidsFlockCss from '../components/BoidsFlock.css?raw';

import CircuitGraphTsx from '../components/CircuitGraph.tsx?raw';
import CircuitGraphCss from '../components/CircuitGraph.css?raw';

import SwipeDeckTsx from '../components/SwipeDeck.tsx?raw';
import SwipeDeckCss from '../components/SwipeDeck.css?raw';

import TopoTerrainTsx from '../components/TopoTerrain.tsx?raw';
import TopoTerrainCss from '../components/TopoTerrain.css?raw';

import MechKeyboardTsx from '../components/MechKeyboard.tsx?raw';
import MechKeyboardCss from '../components/MechKeyboard.css?raw';

import FallingSandTsx from '../components/FallingSand.tsx?raw';
import FallingSandCss from '../components/FallingSand.css?raw';

import PhysicsStringsTsx from '../components/PhysicsStrings.tsx?raw';
import PhysicsStringsCss from '../components/PhysicsStrings.css?raw';

import ProChartLabTsx from '../components/ProChartLab.tsx?raw';
import ProChartLabCss from '../components/ProChartLab.css?raw';

import OrbitalGlobeTsx from '../components/OrbitalGlobe.tsx?raw';
import OrbitalGlobeCss from '../components/OrbitalGlobe.css?raw';

export interface SpecimenSourceBundle {
  componentName: string;
  fileName: string;
  cssFileName: string;
  dependencies: string[];
  tsx: string;
  css: string;
  extraFile?: {
    label: string;
    fileName: string;
    lang: string;
    content: string;
  };
}

export const SPECIMEN_SOURCES: Record<string, SpecimenSourceBundle> = {
  shaders: {
    componentName: 'ShaderHero',
    fileName: 'ShaderHero.tsx',
    cssFileName: 'ShaderHero.css',
    dependencies: ['react', 'lucide-react', 'lenis (可选平滑跳转)'],
    tsx: ShaderHeroTsx,
    css: ShaderHeroCss,
    extraFile: {
      label: 'GLSL 着色器 (presets.ts)',
      fileName: 'shaders/presets.ts',
      lang: 'ts',
      content: ShaderPresetsTs,
    },
  },
  particles: {
    componentName: 'ParticleSculptor',
    fileName: 'ParticleSculptor.tsx',
    cssFileName: 'ParticleSculptor.css',
    dependencies: ['react', 'lucide-react'],
    tsx: ParticleSculptorTsx,
    css: ParticleSculptorCss,
  },
  glass: {
    componentName: 'LiquidGlassStage',
    fileName: 'LiquidGlassStage.tsx',
    cssFileName: 'LiquidGlassStage.css',
    dependencies: ['react'],
    tsx: LiquidGlassStageTsx,
    css: LiquidGlassStageCss,
  },
  metaballs: {
    componentName: 'MetaballLab',
    fileName: 'MetaballLab.tsx',
    cssFileName: 'MetaballLab.css',
    dependencies: ['react', 'lucide-react'],
    tsx: MetaballLabTsx,
    css: MetaballLabCss,
  },
  morph: {
    componentName: 'MorphIsland',
    fileName: 'MorphIsland.tsx',
    cssFileName: 'MorphIsland.css',
    dependencies: ['react', 'lucide-react'],
    tsx: MorphIslandTsx,
    css: MorphIslandCss,
  },
  ascii: {
    componentName: 'AsciiMatrix',
    fileName: 'AsciiMatrix.tsx',
    cssFileName: 'AsciiMatrix.css',
    dependencies: ['react', 'lucide-react'],
    tsx: AsciiMatrixTsx,
    css: AsciiMatrixCss,
  },
  synth: {
    componentName: 'AudioVisualizer',
    fileName: 'AudioVisualizer.tsx',
    cssFileName: 'AudioVisualizer.css',
    dependencies: ['react', 'lucide-react'],
    tsx: AudioVisualizerTsx,
    css: AudioVisualizerCss,
  },
  story: {
    componentName: 'PinnedStory',
    fileName: 'PinnedStory.tsx',
    cssFileName: 'PinnedStory.css',
    dependencies: ['react', 'lenis'],
    tsx: PinnedStoryTsx,
    css: PinnedStoryCss,
    extraFile: {
      label: 'Lenis 滚动 Hook (useLenisScroll.ts)',
      fileName: 'lib/useLenisScroll.ts',
      lang: 'ts',
      content: UseLenisScrollTs,
    },
  },
  carousel: {
    componentName: 'Carousel3D',
    fileName: 'Carousel3D.tsx',
    cssFileName: 'Carousel3D.css',
    dependencies: ['react', 'lucide-react'],
    tsx: Carousel3DTsx,
    css: Carousel3DCss,
  },
  kinetic: {
    componentName: 'VelocityMarquee',
    fileName: 'VelocityMarquee.tsx',
    cssFileName: 'VelocityMarquee.css',
    dependencies: ['react', 'lucide-react', 'lenis'],
    tsx: VelocityMarqueeTsx,
    css: VelocityMarqueeCss,
    extraFile: {
      label: 'Lenis 滚动 Hook (useLenisScroll.ts)',
      fileName: 'lib/useLenisScroll.ts',
      lang: 'ts',
      content: UseLenisScrollTs,
    },
  },
  micro: {
    componentName: 'MicroLab',
    fileName: 'MicroLab.tsx',
    cssFileName: 'MicroLab.css',
    dependencies: ['react', 'lucide-react'],
    tsx: MicroLabTsx,
    css: MicroLabCss,
  },
  physics: {
    componentName: 'SpringStudio',
    fileName: 'SpringStudio.tsx',
    cssFileName: 'SpringStudio.css',
    dependencies: ['react', 'lucide-react'],
    tsx: SpringStudioTsx,
    css: SpringStudioCss,
  },
  fluid: {
    componentName: 'FluidInkCanvas',
    fileName: 'FluidInkCanvas.tsx',
    cssFileName: 'FluidInkCanvas.css',
    dependencies: ['react', 'lucide-react'],
    tsx: FluidInkCanvasTsx,
    css: FluidInkCanvasCss,
  },
  spatial: {
    componentName: 'SpatialWidgets',
    fileName: 'SpatialWidgets.tsx',
    cssFileName: 'SpatialWidgets.css',
    dependencies: ['react', 'lucide-react'],
    tsx: SpatialWidgetsTsx,
    css: SpatialWidgetsCss,
  },
  bio: {
    componentName: 'GenerativeBio',
    fileName: 'GenerativeBio.tsx',
    cssFileName: 'GenerativeBio.css',
    dependencies: ['react', 'lucide-react'],
    tsx: GenerativeBioTsx,
    css: GenerativeBioCss,
  },
  voxel: {
    componentName: 'IsoVoxelStage',
    fileName: 'IsoVoxelStage.tsx',
    cssFileName: 'IsoVoxelStage.css',
    dependencies: ['react', 'lucide-react'],
    tsx: IsoVoxelStageTsx,
    css: IsoVoxelStageCss,
  },
  cloth: {
    componentName: 'VerletCloth',
    fileName: 'VerletCloth.tsx',
    cssFileName: 'VerletCloth.css',
    dependencies: ['react', 'lucide-react'],
    tsx: VerletClothTsx,
    css: VerletClothCss,
  },
  kaleido: {
    componentName: 'KaleidoStudio',
    fileName: 'KaleidoStudio.tsx',
    cssFileName: 'KaleidoStudio.css',
    dependencies: ['react', 'lucide-react'],
    tsx: KaleidoStudioTsx,
    css: KaleidoStudioCss,
  },
  raylight: {
    componentName: 'RayLightLab',
    fileName: 'RayLightLab.tsx',
    cssFileName: 'RayLightLab.css',
    dependencies: ['react', 'lucide-react'],
    tsx: RayLightLabTsx,
    css: RayLightLabCss,
  },
  kanban: {
    componentName: 'FlipKanban',
    fileName: 'FlipKanban.tsx',
    cssFileName: 'FlipKanban.css',
    dependencies: ['react', 'lucide-react'],
    tsx: FlipKanbanTsx,
    css: FlipKanbanCss,
  },
  warp: {
    componentName: 'WarpTunnel',
    fileName: 'WarpTunnel.tsx',
    cssFileName: 'WarpTunnel.css',
    dependencies: ['react', 'lucide-react'],
    tsx: WarpTunnelTsx,
    css: WarpTunnelCss,
  },
  boids: {
    componentName: 'BoidsFlock',
    fileName: 'BoidsFlock.tsx',
    cssFileName: 'BoidsFlock.css',
    dependencies: ['react', 'lucide-react'],
    tsx: BoidsFlockTsx,
    css: BoidsFlockCss,
  },
  circuit: {
    componentName: 'CircuitGraph',
    fileName: 'CircuitGraph.tsx',
    cssFileName: 'CircuitGraph.css',
    dependencies: ['react', 'lucide-react'],
    tsx: CircuitGraphTsx,
    css: CircuitGraphCss,
  },
  swipe: {
    componentName: 'SwipeDeck',
    fileName: 'SwipeDeck.tsx',
    cssFileName: 'SwipeDeck.css',
    dependencies: ['react', 'lucide-react'],
    tsx: SwipeDeckTsx,
    css: SwipeDeckCss,
  },
  topo: {
    componentName: 'TopoTerrain',
    fileName: 'TopoTerrain.tsx',
    cssFileName: 'TopoTerrain.css',
    dependencies: ['react', 'lucide-react'],
    tsx: TopoTerrainTsx,
    css: TopoTerrainCss,
  },
  keyboard: {
    componentName: 'MechKeyboard',
    fileName: 'MechKeyboard.tsx',
    cssFileName: 'MechKeyboard.css',
    dependencies: ['react', 'lucide-react'],
    tsx: MechKeyboardTsx,
    css: MechKeyboardCss,
  },
  sand: {
    componentName: 'FallingSand',
    fileName: 'FallingSand.tsx',
    cssFileName: 'FallingSand.css',
    dependencies: ['react', 'lucide-react'],
    tsx: FallingSandTsx,
    css: FallingSandCss,
  },
  strings: {
    componentName: 'PhysicsStrings',
    fileName: 'PhysicsStrings.tsx',
    cssFileName: 'PhysicsStrings.css',
    dependencies: ['react', 'lucide-react'],
    tsx: PhysicsStringsTsx,
    css: PhysicsStringsCss,
  },
  chart: {
    componentName: 'ProChartLab',
    fileName: 'ProChartLab.tsx',
    cssFileName: 'ProChartLab.css',
    dependencies: ['react', 'lucide-react'],
    tsx: ProChartLabTsx,
    css: ProChartLabCss,
  },
  globe: {
    componentName: 'OrbitalGlobe',
    fileName: 'OrbitalGlobe.tsx',
    cssFileName: 'OrbitalGlobe.css',
    dependencies: ['react', 'lucide-react'],
    tsx: OrbitalGlobeTsx,
    css: OrbitalGlobeCss,
  },
};

export function buildAgentPrompt(meta: {
  code: string;
  title: string;
  subtitle: string;
  category: string;
  id: string;
}): string {
  const bundle = SPECIMEN_SOURCES[meta.id];
  if (!bundle) return '';

  const extraSection = bundle.extraFile
    ? `\n### 辅助依赖文件：\`src/${bundle.extraFile.fileName}\`\n\`\`\`${bundle.extraFile.lang}\n${bundle.extraFile.content.trim()}\n\`\`\`\n`
    : '';

  return `# AI Agent 动效组件复刻与集成参考包

> **标本编号**：${meta.code} · **名称**：${meta.title}
> **分类**：${meta.category}
> **效果简介**：${meta.subtitle}
> **运行时依赖**：${bundle.dependencies.join(', ')}（零 Three.js / GSAP 等重型依赖）

## 给 AI 编程 Agent 的执行说明
请参考下方完整可运行的源码，将 **\`${bundle.componentName}\`** 集成到当前项目中：
1. 自动适配我当前项目的框架（React / Next.js / Vue / Tailwind / 原生 HTML 等），保留核心渲染算法、物理参数与 60fps 离屏自动休眠优化（\`IntersectionObserver\`）。
2. 如需调整配色、文案或尺寸，保持高对比度可读性与 \`prefers-reduced-motion\` 无障碍降级。
3. 下方已附带该组件用到的 CSS Design Tokens（\`:root\` 变量），若项目已有主题变量可直接映射到对应 Token。

---

### 1. 基础样式变量：\`tokens.css\`
\`\`\`css
${tokensCss.trim()}
\`\`\`

### 2. 组件主源码：\`src/components/${bundle.fileName}\`
\`\`\`tsx
${bundle.tsx.trim()}
\`\`\`

### 3. 组件样式：\`src/components/${bundle.cssFileName}\`
\`\`\`css
${bundle.css.trim()}
\`\`\`
${extraSection}`;
}
