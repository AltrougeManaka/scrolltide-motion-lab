import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Code2,
  Command,
  Filter,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import {
  scrollImmediateTop,
  scrollToSection,
  syncLenisDimensions,
  useLenisScroll,
} from './lib/useLenisScroll';
import { ViewportMount } from './components/ViewportMount';
import { CodeInspectorMeta, CodeInspectorModal } from './components/CodeInspectorModal';
import { ShaderHero } from './components/ShaderHero';
import { ParticleSculptor } from './components/ParticleSculptor';
import { LiquidGlassStage } from './components/LiquidGlassStage';
import { MetaballLab } from './components/MetaballLab';
import { MorphIsland } from './components/MorphIsland';
import { AsciiMatrix } from './components/AsciiMatrix';
import { AudioVisualizer } from './components/AudioVisualizer';
import { PinnedStory } from './components/PinnedStory';
import { Carousel3D } from './components/Carousel3D';
import { VelocityMarquee } from './components/VelocityMarquee';
import { MicroLab } from './components/MicroLab';
import { SpringStudio } from './components/SpringStudio';
import { FluidInkCanvas } from './components/FluidInkCanvas';
import { CommandSpecimenItem, SpatialWidgets } from './components/SpatialWidgets';
import { GenerativeBio } from './components/GenerativeBio';
import { IsoVoxelStage } from './components/IsoVoxelStage';
import { VerletCloth } from './components/VerletCloth';
import { KaleidoStudio } from './components/KaleidoStudio';
import { RayLightLab } from './components/RayLightLab';
import { FlipKanban } from './components/FlipKanban';
import { WarpTunnel } from './components/WarpTunnel';
import { BoidsFlock } from './components/BoidsFlock';
import { CircuitGraph } from './components/CircuitGraph';
import { SwipeDeck } from './components/SwipeDeck';
import { TopoTerrain } from './components/TopoTerrain';
import { MechKeyboard } from './components/MechKeyboard';
import { FallingSand } from './components/FallingSand';
import { PhysicsStrings } from './components/PhysicsStrings';
import { ProChartLab } from './components/ProChartLab';
import { OrbitalGlobe } from './components/OrbitalGlobe';
import { QuantumWave } from './components/QuantumWave';
import { FourierDraw } from './components/FourierDraw';
import { PendulumChaos } from './components/PendulumChaos';
import { OrigamiFold } from './components/OrigamiFold';
import { PlasmaLightning } from './components/PlasmaLightning';
import { MagneticField } from './components/MagneticField';
import { LiquidProgress } from './components/LiquidProgress';
import { RadialMenu } from './components/RadialMenu';
import { FractalTree } from './components/FractalTree';
import { PixelDither } from './components/PixelDither';
import { VoronoiGlass } from './components/VoronoiGlass';
import { StarConstellation } from './components/StarConstellation';
import { GravityOrbits } from './components/GravityOrbits';
import { WavePool2D } from './components/WavePool2D';
import { TextScramble } from './components/TextScramble';
import { MorphBlobHero } from './components/MorphBlobHero';
import { SmartPricing } from './components/SmartPricing';
import { TimelineScrub } from './components/TimelineScrub';
import { MazePathfinder } from './components/MazePathfinder';
import { FireworksShow } from './components/FireworksShow';
import { ParticleText } from './components/ParticleText';
import { LiquidChromeText } from './components/LiquidChromeText';
import { KineticCylinderText } from './components/KineticCylinderText';
import { GlitchHoloText } from './components/GlitchHoloText';
import { CalligraphyBrushText } from './components/CalligraphyBrushText';
import { GravityWordDrop } from './components/GravityWordDrop';
import { MagneticGlyphField } from './components/MagneticGlyphField';
import { NeonSignText } from './components/NeonSignText';
import { PathRibbonText } from './components/PathRibbonText';
import { SplitShutterText } from './components/SplitShutterText';
import { RubiksCube3D } from './components/RubiksCube3D';
import { InfiniteCorridor3D } from './components/InfiniteCorridor3D';
import { PolyhedronMorph3D } from './components/PolyhedronMorph3D';
import { ParallaxDiorama3D } from './components/ParallaxDiorama3D';
import { SolarSystem3D } from './components/SolarSystem3D';
import { DNAHelix3D } from './components/DNAHelix3D';
import { AuroraCurtain } from './components/AuroraCurtain';
import { SpirographArt } from './components/SpirographArt';
import { CellularAutomata } from './components/CellularAutomata';
import { DrumMachine808 } from './components/DrumMachine808';
import { VinylTurntable } from './components/VinylTurntable';
import { OscilloscopeXY } from './components/OscilloscopeXY';
import { ModularSynthRack } from './components/ModularSynthRack';
import { SpectrumEQDesk } from './components/SpectrumEQDesk';
import { ThereminField } from './components/ThereminField';
import { NixieClockDesk } from './components/NixieClockDesk';
import { PvCameraLyrics } from './components/PvCameraLyrics';
import { PvBeatSlamText } from './components/PvBeatSlamText';
import { PvVerticalLyric } from './components/PvVerticalLyric';
import { PvKaraokeWave } from './components/PvKaraokeWave';
import { PvTacticalWipe } from './components/PvTacticalWipe';
import { PvSlashFlashCut } from './components/PvSlashFlashCut';
import { PvZzzPopCut } from './components/PvZzzPopCut';
import { PvInkBlurMorph } from './components/PvInkBlurMorph';
import { PvMatchCutZoom } from './components/PvMatchCutZoom';
import { PvTacticalHud } from './components/PvTacticalHud';
import { PvCharacterCardTitle } from './components/PvCharacterCardTitle';
import { PvChapterTitleCard } from './components/PvChapterTitleCard';
import { LiquidGlassButtons } from './components/LiquidGlassButtons';
import { PrecisionSliders } from './components/PrecisionSliders';
import { SegmentedDropdownLab } from './components/SegmentedDropdownLab';
import { ToggleInputCraft } from './components/ToggleInputCraft';
import { GlassModalSheet } from './components/GlassModalSheet';
import { SkeletonShimmerLab } from './components/SkeletonShimmerLab';
import { HoverCardTooltipLab } from './components/HoverCardTooltipLab';
import { CommandPaletteBar } from './components/CommandPaletteBar';
import { AccordionTabCraft } from './components/AccordionTabCraft';
import { PrismCausticStage } from './components/PrismCausticStage';
import { IridescentRibbon } from './components/IridescentRibbon';
import { EditorialKineticGrid } from './components/EditorialKineticGrid';

type ViewMode = 'gallery' | 'scroll';
type FilterGroup =
  | '全部'
  | '光影与 VFX'
  | '文字排版'
  | '前端 UI 设计'
  | '转场与遮罩'
  | '运镜与空间'
  | '趣味实验';

type ConcreteGroup = Exclude<FilterGroup, '全部'>;

interface GroupMeta {
  key: FilterGroup;
  label: string;
  accent: string;
  desc: string;
}

interface SpecimenMeta extends CommandSpecimenItem {
  group: ConcreteGroup;
  tags: string[];
  minHeight?: number;
}

const GROUP_META: GroupMeta[] = [
  { key: '全部', label: '全部', accent: '#f4f5f7', desc: '全馆 100 件典藏交互动效参考（高定光影、电影级排版与前端 UI 置顶，趣味实验沉底）' },
  { key: '光影与 VFX', label: '光影与 VFX', accent: '#10b981', desc: 'WebGL 视界黑洞、棱镜色散、虹彩丝绸、极地极光、体积烟雾烟花、22K 星尘粒子与光学玻璃' },
  { key: '文字排版', label: '文字排版', accent: '#ff5b37', desc: '电影级动态解码、百叶窗切割重影、瑞士网格画报、粒子文字、液态金属、水墨飞白与节奏歌词' },
  { key: '前端 UI 设计', label: '前端 UI 设计', accent: '#38bdf8', desc: '液态玻璃按钮、精密滑块与旋钮、分段器与下拉框、弹性开关与表单、拖拽抽屉、骨架屏与多级指令栏' },
  { key: '转场与遮罩', label: '转场与遮罩', accent: '#f59e0b', desc: '工业机能切镜、刀光碎屏转场、街头波普与 CRT 切台、胶片漏光抽焦与光学遮罩' },
  { key: '运镜与空间', label: '运镜与空间', accent: '#60a5fa', desc: '无限希区柯克深渊推镜、2.5D 微缩影盒、3D 无限画廊、曲速跃迁隧道、滚动分镜与地球仪' },
  { key: '趣味实验', label: '趣味实验', accent: '#94a3b8', desc: '物理沙盒、数学分形、算法演化、复古音频硬件与互动玩具（沉底归档）' },
];

const GROUP_ACCENT_MAP: Record<FilterGroup, string> = Object.fromEntries(
  GROUP_META.map((g) => [g.key, g.accent])
) as Record<FilterGroup, string>;

interface RawSpecimenMeta {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  group: ConcreteGroup;
  tags: string[];
  minHeight?: number;
}

/**
 * Curated 100-Specimen Showcase ordered from highest visual impact & design-engineering value
 * down to playful physics/audio experiments at the bottom.
 */
const RAW_SPECIMENS: RawSpecimenMeta[] = [
  // === 1. 顶级旗舰光影与 WebGL VFX ===
  { id: 'shaders', title: '视界黑洞 & 5套 GLSL 流光背景', subtitle: '3D 史瓦西光追黑洞 / 水银 / 波普 / 极光 / 焦散', category: 'WebGL 着色器', group: '光影与 VFX', tags: ['glsl', '黑洞', 'shader', '背景'], minHeight: 860 },
  { id: 'fireworks', title: '电影级物理烟花庆典 · 体积烟雾与眩光', subtitle: '3–24寸尺玉口径 · 体积照明烟雾/宽银幕眩光/6芒衍射星芒与海湾倒影', category: '烟火 VFX', group: '光影与 VFX', tags: ['烟花', '烟雾', '眩光', 'vfx', '庆典'], minHeight: 980 },
  { id: 'prismcaustic', title: 'WebGL 光学棱镜色散光谱与彩虹折射台', subtitle: '14 波段斯涅尔折射 + 柯西色散 + 全内反射焦散与鼠标控光', category: 'WebGL 光学', group: '光影与 VFX', tags: ['棱镜', '色散', '光谱', '折射', 'webgl', 'glsl'], minHeight: 820 },
  { id: 'iridescent', title: 'WebGL 虹彩丝绸流体波浪光幕', subtitle: '二阶域扭曲金属丝绸 + 薄膜干涉菲涅尔光泽 + 点击涟漪波环', category: 'WebGL 流体', group: '光影与 VFX', tags: ['丝绸', '虹彩', '流体', '波浪', 'webgl', '背景'], minHeight: 820 },
  { id: 'aurora', title: 'WebGL 极地极光帷幕与星空光幕', subtitle: '纯手写 24 层体积极光 GLSL 着色器 + 鼠标磁场扰动与冰湖倒影', category: 'WebGL 极光', group: '光影与 VFX', tags: ['极光', 'webgl', 'glsl', 'shader', '星空', 'vfx'], minHeight: 780 },
  { id: 'particles', title: '22,000 GPU 3D 星尘粒子变形场', subtitle: '4 种 3D 星云螺旋变形 · 长按坍缩冲击波', category: '3D 粒子 VFX', group: '光影与 VFX', tags: ['粒子', 'gpu', '星云', '3d', 'vfx'], minHeight: 820 },
  { id: 'glass', title: 'WebGL 液态光学玻璃折射镜', subtitle: '球面色散透镜 / 水波冲击 / 自定义文字折射', category: '光学色散 VFX', group: '光影与 VFX', tags: ['玻璃', '折射', '色散', '光学', 'vfx'], minHeight: 780 },
  { id: 'fluid', title: '实时流体烟雾 & 东方水墨画板', subtitle: 'Stable Fluids 网格平流 · 宣纸水墨 / 霓虹烟雾流场', category: '流体水墨 VFX', group: '光影与 VFX', tags: ['流体', '烟雾', '水墨', 'vfx'], minHeight: 780 },

  // === 2. 高级电影级文字排版王牌 ===
  { id: 'textlab', title: '电影级动态排版实验室', subtitle: '自定义输入文字 · 矩阵解码 / 3D 滚筒 / 弹性字符波 / 聚光灯显影 / 打字流', category: '动态排版', group: '文字排版', tags: ['文字', '解码', '排版', '滚筒', '聚光灯'], minHeight: 760 },
  { id: 'shuttertext', title: '电影级百叶窗切割与阶梯重影文字', subtitle: '百叶窗视差切片 / 3D 阶梯重影 / 镂空揭示 / 幕布翻折入场', category: '切割重影字效', group: '文字排版', tags: ['百叶窗', '切片', '重影', '镂空', '文字'], minHeight: 780 },
  { id: 'editorialgrid', title: '瑞士网格动态排版画报与字距呼吸台', subtitle: '暗曜石/瑞士白纸双模式 · 字距呼吸波 / clip-path 反色揭示与跑马灯', category: '瑞士动态排版', group: '文字排版', tags: ['瑞士', '画报', '字距', '排版', '文字'], minHeight: 820 },
  { id: 'particletext', title: '物理粒子文字聚合与炸散台', subtitle: '2,200 物理弹簧文字粒子 · 排斥/漩涡/吸引与一键炸散重组', category: '粒子消散字效', group: '文字排版', tags: ['粒子', '文字', '炸散', '弹簧'], minHeight: 780 },
  { id: 'chrometext', title: '液态金属与流光扫描文字台', subtitle: 'SVG 湍流液态置换 + 鼠标追踪金属高光与瑞士纸雕浮雕', category: '金属流光字效', group: '文字排版', tags: ['液态', '金属', '文字', '高光'], minHeight: 760 },
  { id: 'brushtext', title: '东方水墨飞白与动态笔迹描边', subtitle: '亮色宣纸飞白笔触 + 墨滴飞溅粒子与朱红落款印章动画', category: '国风书法字效', group: '文字排版', tags: ['水墨', '书法', '飞白', '宣纸', '国风', '文字'], minHeight: 780 },

  // === 3. Apple / Linear 级高定前端 UI 组件库 ===
  { id: 'glassbuttons', title: '液态玻璃按钮与高质感触控按钮库', subtitle: '3 大光学底图切换 + 鼠标追踪折射高光 / 扫边流光 / 磁吸 / 机械键 / 状态变形 8 款', category: '按钮设计', group: '前端 UI 设计', tags: ['液态玻璃', '按钮', 'button', '高光', '磁吸', 'ui'], minHeight: 860 },
  { id: 'precisionsliders', title: '精密触感滑块、刻度标尺与旋钮库', subtitle: 'iOS 橡皮筋液态滑块 / 直方图双端滑块 / 相机磁吸刻度尺 / 色温滑条与工业旋钮', category: '滑块与旋钮', group: '前端 UI 设计', tags: ['滑块', 'slider', '旋钮', '刻度尺', '区间', 'ui'], minHeight: 860 },
  { id: 'dropdownlab', title: '丝滑按钮组、分段切换与高级下拉框', subtitle: '液态玻璃自适应分段器 / 悬停光带滑行菜单 / 多选搜索框 / 分离动作按钮与状态弹窗', category: '按钮组与下拉框', group: '前端 UI 设计', tags: ['按钮组', '下拉框', 'dropdown', '分段器', '菜单', 'ui'], minHeight: 860 },
  { id: 'toggleinput', title: '液态弹性开关、验证码与高质感表单', subtitle: '拉伸液态开关 / 昼夜变形开关 / 光环浮动输入框 / 6 位弹跳验证码与滚轮计数器', category: '开关与表单', group: '前端 UI 设计', tags: ['开关', 'switch', '表单', '输入框', '验证码', 'ui'], minHeight: 860 },
  { id: 'glassmodal', title: '液态玻璃弹窗、弹性抽屉与气泡浮层', subtitle: 'Vaul 级跟手拖拽底抽屉 / 触发源定位 Popover / 毛玻璃确认弹窗与右侧检查器', category: '弹窗与抽屉', group: '前端 UI 设计', tags: ['弹窗', 'modal', '抽屉', 'drawer', 'popover', 'ui'], minHeight: 860 },
  { id: 'hovercardlab', title: '智能延迟提示组、玻璃预览卡与 3D 高光卡', subtitle: '组内 0ms 瞬切 Tooltip / 富媒体玻璃悬停卡 / 3D 折射高光卡与跟手浮动预览行', category: '悬停与提示', group: '前端 UI 设计', tags: ['tooltip', '提示', '悬停卡', 'hover', '高光卡', 'ui'], minHeight: 860 },
  { id: 'commandbar', title: 'Raycast 级多级指令栏与胶囊筛选器', subtitle: '多级子菜单指令面板 / 结构化胶囊筛选条 / 实体 3D 快捷键指示条', category: '指令与筛选', group: '前端 UI 设计', tags: ['指令栏', '搜索', '筛选', '快捷键', 'raycast', 'ui'], minHeight: 860 },
  { id: 'skeletonlab', title: '高质感流光骨架屏、上传队列与下拉刷新', subtitle: 'CLS=0 流光骨架淡入 / 并发文件上传队列 / 弹性下拉刷新容器与流式脉冲态', category: '加载与异步 UI', group: '前端 UI 设计', tags: ['骨架屏', '加载', '上传', '下拉刷新', 'ui'], minHeight: 860 },
  { id: 'accordiontab', title: '零跳动手风琴、文件树与弹性步骤条', subtitle: 'CSS Grid 0fr→1fr 手风琴 / 可折叠文件树 / 方向感知步骤向导与自适应高度选项卡', category: '容器与导航 UI', group: '前端 UI 设计', tags: ['手风琴', 'accordion', '文件树', '步骤条', 'tab', 'ui'], minHeight: 860 },
  { id: 'morph', title: '灵动岛形态演变 & 3D 全息金属卡', subtitle: '5 态弹簧灵动岛 / 全息衍射卡 / 机械翻牌器', category: '卡片与灵动岛', group: '前端 UI 设计', tags: ['灵动岛', '卡片', '全息', 'ui'], minHeight: 780 },
  { id: 'micro', title: '聚光灯微交互 Bento 实验室', subtitle: '跨卡 1px 聚光灯 / 零串色标签 / 长按确认', category: '微交互 UI', group: '前端 UI 设计', tags: ['bento', '聚光灯', '按钮', '微交互', 'ui'], minHeight: 820 },
  { id: 'spatial', title: 'macOS 磁吸 Dock & Sonner 通知栈', subtitle: '物理放大 Dock · 3D 堆叠通知 · Ctrl+K 面板', category: '桌面交互 UI', group: '前端 UI 设计', tags: ['dock', '通知', 'toast', 'macos', 'ui'], minHeight: 740 },
  { id: 'timeline', title: '多轨非线性视频剪辑时间轴', subtitle: '3 轨增删切移/拖拽磁性互换/撤销 + 实时合成监看屏', category: '专业工作台 UI', group: '前端 UI 设计', tags: ['时间轴', '剪辑', '视频', '专业', 'ui'], minHeight: 960 },

  // === 4. 其余高阶光影 VFX ===
  { id: 'lightning', title: '特斯拉分形高压电弧台', subtitle: '中点位移递归分支闪电 · 鼠标吸引与长按超载爆发', category: '雷电 VFX', group: '光影与 VFX', tags: ['闪电', '电弧', '特斯拉', '高能', 'vfx'], minHeight: 780 },
  { id: 'raylight', title: '实时 2D 光线追踪与软阴影光源台', subtitle: '2D 可见性多边形投影 · 多色混光与随手摆墙', category: '体积光影 VFX', group: '光影与 VFX', tags: ['光追', '阴影', '光源', '2d', 'vfx'], minHeight: 780 },
  { id: 'constellation', title: '交互式星座连线与引力星网', subtitle: '邻近三角面与引力星网 · 点击释放金色星震波纹', category: '星图 VFX', group: '光影与 VFX', tags: ['星座', '星网', '连线', '波纹', '星空'], minHeight: 780 },
  { id: 'dither', title: '复古 1-Bit 抖动像素滤镜台', subtitle: 'Bayer / Atkinson / Floyd 误差扩散 · 像素复古后期滤镜参考', category: '复古滤镜 VFX', group: '光影与 VFX', tags: ['像素', '抖动', 'dither', '滤镜', '复古'], minHeight: 780 },

  // === 5. 进阶文字排版与节奏字幕 ===
  { id: 'neontext', title: '真实物理玻璃霓虹灯管文字', subtitle: '多层霓虹灯管溢光 + 镇流器真实频闪火花 + 点击开关单字', category: '霓虹灯管字效', group: '文字排版', tags: ['霓虹', '灯管', '闪烁', '赛博', '文字'], minHeight: 780 },
  { id: 'magnetictext', title: '磁力字距排版与可变字重场', subtitle: '零重渲染弹簧字重膨胀 · 磁力放大 / 引力黑洞 / 声波涟漪', category: '可变字重排版', group: '文字排版', tags: ['磁力', '字重', '排版', '涟漪', '文字'], minHeight: 760 },
  { id: 'cylindertext', title: '3D 圆柱环绕与球面旋转文字', subtitle: '真 3D 透视滚筒 / 螺旋塔 / 经纬球面文字与拖拽惯性旋转', category: '3D 环绕字效', group: '文字排版', tags: ['圆柱', '3d', '球面', '文字', '旋转'], minHeight: 780 },
  { id: 'glitchtext', title: '赛博故障切片与 VHS 信号文字', subtitle: 'RGB 色散撕裂 / VHS 磁带追踪 / 全息重影与电磁脉冲触发', category: '故障文字', group: '文字排版', tags: ['故障', 'glitch', 'vhs', '赛博', '文字'], minHeight: 780 },
  { id: 'pathtext', title: '动态贝塞尔曲线与波浪路径文字', subtitle: '直接拖拽贝塞尔锚点弯折曲线 · 正弦波 / ∞ 无限 / 螺旋流字', category: '曲线路径字效', group: '文字排版', tags: ['贝塞尔', '路径', '波浪', '曲线', '文字'], minHeight: 780 },
  { id: 'pvcamera', title: '音乐节奏镜头推拉卡点歌词舞台', subtitle: 'BPM 节拍切镜 · 90° 甩镜推拉 / 黑白反色卡点闪帧与自定义歌词剧本', category: '音乐节奏字幕', group: '文字排版', tags: ['音乐', 'mv', '歌词', '卡点', '推拉', '文字'], minHeight: 820 },
  { id: 'pvbeatslam', title: '重拍砸字与漫画速度线爆裂字幕', subtitle: '巨幅海报字重拍砸落震屏 + 漫画速度线 / 冲击波与连砸节拍', category: '重拍冲击字幕', group: '文字排版', tags: ['mv', '砸字', '速度线', '节拍', '文字'], minHeight: 820 },
  { id: 'pvvertical', title: '日系竖排诗意浮现与光斩转场', subtitle: '竖排日系排版 + 斜向光斩显影 / 散焦浮光粒子与宣纸意境', category: '竖排诗意字幕', group: '文字排版', tags: ['竖排', '日系', '光斩', '文字', '字幕'], minHeight: 820 },
  { id: 'pvkaraoke', title: '律动卡拉 OK 流光扫字与频谱字幕', subtitle: '逐字流光扫色弹跳 + 实时节拍频谱背景与可拖拽歌词进度轴', category: '流光扫字字幕', group: '文字排版', tags: ['卡拉ok', '扫字', '频谱', '歌词', '文字'], minHeight: 820 },
  { id: 'pvchartitle', title: '角色登场姓名卡与阵营徽章片头', subtitle: '工业机能档案 / 星夜鎏金卡 / 绯红战报 / 街头涂鸦名牌 + 0.5× 慢放研究', category: '角色定格标题', group: '文字排版', tags: ['姓名卡', '机能', '涂鸦', '片头', '文字'], minHeight: 820 },
  { id: 'pvchapter', title: '电影章节幕间标题与版本定档落版', subtitle: 'ACT 幕间 / BOSS 红幕降临 / 定档落版 / 日系极简片头 + 0.5× 慢放逐帧研究', category: '章节落版标题', group: '文字排版', tags: ['章节', '落版', '定档', '片头', '文字'], minHeight: 800 },
  { id: 'gravitytext', title: '2D 物理重力掉落碰撞文字池', subtitle: '2D 刚体字母碰撞弹跳 · 拖拽甩飞 / 零重力 / 地震冲击波', category: '物理掉落字效', group: '文字排版', tags: ['重力', '碰撞', '抛洒', '物理', '文字'], minHeight: 780 },

  // === 6. 转场与遮罩参考 ===
  { id: 'pvtacticalwipe', title: '工业机能网格与战术色块转场', subtitle: '斜栅格 / 坐标方阵 / 战术气闸 / 扫描光刀 / 反色硬切 + 0–100% 逐帧拖轴', category: '工业机能转场', group: '转场与遮罩', tags: ['转场', '工业', '机能', '战术', '网格', '切镜'], minHeight: 820 },
  { id: 'pvslashcut', title: '二次元刀光斩切与空间碎屏转场', subtitle: '鼠标手划自定义斩击角度 · 居合劈裂 / 3D 碎镜崩裂 / 星轨冲镜 / 泼墨溶解', category: '动作斩切转场', group: '转场与遮罩', tags: ['转场', '刀光', '斩切', '碎屏', '星轨'], minHeight: 820 },
  { id: 'pvzzzcut', title: '街头波普色块快切与 CRT 电视切台转场', subtitle: 'CRT 关机线切台 / 波普三色斜冲 / 35mm 胶片快拉 / RGB 撕裂 + 132 BPM 卡点', category: '潮酷波普转场', group: '转场与遮罩', tags: ['转场', 'crt', '波普', '街头', '胶片', '快切'], minHeight: 820 },
  { id: 'pvinkmorph', title: '胶片漏光、电影抽焦散景与水墨转场', subtitle: '暖调胶片漏光 / 大光圈抽焦散景 / 光羽阈值溶解 / 宣纸水墨晕染软转场', category: '情绪光学转场', group: '转场与遮罩', tags: ['转场', '漏光', '抽焦', '散景', '水墨'], minHeight: 820 },
  { id: 'kinetic', title: '滚动速度联动排版 & CSS 光学遮罩幕布', subtitle: '速度感应斜切跑马灯 + 3 大可互动 clip-path 光学遮罩切镜台', category: '光学遮罩参考', group: '转场与遮罩', tags: ['跑马灯', '遮罩', 'clip-path', '转场', '幕布'], minHeight: 960 },
  { id: 'voronoi', title: '泰森多边形彩色琉璃碎片分割', subtitle: '实时 Voronoi 玻璃碎片几何分割 · 碎屏转场结构参考', category: '碎片遮罩参考', group: '转场与遮罩', tags: ['voronoi', '琉璃', '碎片', '多边形', '转场'], minHeight: 780 },

  // === 7. 运镜与空间 ===
  { id: 'pvmatchcut', title: '无限希区柯克深渊推镜与匹配剪辑', subtitle: '4 重几何世界传送门无缝深渊穿越 · 节拍急推冲镜与鼠标手动推拉', category: '匹配剪辑运镜', group: '运镜与空间', tags: ['运镜', '推镜', '匹配剪辑', '一镜到底', '穿越'], minHeight: 800 },
  { id: 'diorama3d', title: '2.5D 多层景深微缩立体影盒', subtitle: '6 层 preserve-3d 建筑影盒 · 富士站台/空中庭院/极地站展开透视', category: '2.5D 影盒空间', group: '运镜与空间', tags: ['影盒', '视差', '2.5d', '3d', '景深'], minHeight: 780 },
  { id: 'corridor3d', title: '3D 赛博无限画廊走廊漫游', subtitle: '3D 透视发光门拱画廊 · 镜面倒影 / 鼠标环视与 3 大空间主题', category: '3D 走廊漫游', group: '运镜与空间', tags: ['画廊', '走廊', '3d', '透视', '漫游', '运镜'], minHeight: 780 },
  { id: 'warp', title: '曲速星际跃迁冲镜隧道 · Hyperspace', subtitle: '按住曲速推进器瞬间飙升 14x 超空间星轨 · 星际跃迁参考', category: '曲速冲镜', group: '运镜与空间', tags: ['曲速', '星际', '隧道', '星空', '跃迁', '运镜'], minHeight: 760 },
  { id: 'story', title: 'Pinned 滚动擦洗电影分镜', subtitle: 'Lenis 惯性滚动逐词点亮 + 240 帧 3D 时间轴擦洗', category: '滚动分镜运镜', group: '运镜与空间', tags: ['滚动', '分镜', '叙事', '时间轴'], minHeight: 2880 },
  { id: 'carousel', title: '3D 空间动量海报轮播舞台', subtitle: '拖拽动量预测 · 弧形 / 360° 圆柱 / 叠卡展示', category: '3D 空间展示', group: '运镜与空间', tags: ['轮播', '3d', '海报', '拖拽'], minHeight: 740 },
  { id: 'globe', title: '3D 全球航线点阵地球仪', subtitle: '1,360 斐波那契点阵 · 14 条大圆航线与城市聚焦', category: '3D 地球仪', group: '运镜与空间', tags: ['地球仪', '航线', '点阵', '3d', '世界观'], minHeight: 800 },
  { id: 'topo', title: '3D 地形等高线雷达扫描仪', subtitle: 'Marching Squares 等高线 · 战术沙盘地形扫描参考', category: '3D 战术地形', group: '运镜与空间', tags: ['地形', '等高线', '雷达', '3d', '战术'], minHeight: 780 },
  { id: 'polyhedron3d', title: '3D 柏拉图多面体线框与光影雕塑', subtitle: '5 种 3D 几何体双光源着色 + 沿法线炸裂分解视图', category: '3D 几何雕塑', group: '运镜与空间', tags: ['多面体', '3d', '线框', '炸裂', '雕塑'], minHeight: 780 },

  // === 8. 其余实用前端 UI 组件 ===
  { id: 'pvtacticalhud', title: '战术瞄准镜与机能 HUD 叠加层', subtitle: '鼠标锁定准星 / 指南针标尺 / 人工地平线 / 目标测距与高能警报过载态', category: '战术机能 HUD', group: '前端 UI 设计', tags: ['hud', '瞄准镜', '机能', '战术', '叠加层', '雷达'], minHeight: 820 },
  { id: 'origami', title: '机场 3D 机械翻牌与折纸画册', subtitle: '12 位机场出发翻牌屏 + 3D 三折纸艺交互画册', category: '翻牌与折纸 UI', group: '前端 UI 设计', tags: ['翻牌', '机场', '折纸', '3d'], minHeight: 780 },
  { id: 'circuit', title: '可拖拽节点电路 & 数据脉冲拓扑', subtitle: '节点风格拖拽连线 · 贝塞尔光包脉冲流', category: '节点连线 UI', group: '前端 UI 设计', tags: ['节点', '连线', '工作流', '拓扑', 'ui'], minHeight: 780 },
  { id: 'radial', title: '径向星盘快捷轮盘菜单', subtitle: '任意处点击唤出 8 扇区磁吸轮盘 · 快捷动作轮盘 UI 参考', category: '快捷轮盘 UI', group: '前端 UI 设计', tags: ['轮盘', '菜单', '快捷', 'ui'], minHeight: 760 },
  { id: 'liquidui', title: '液态波浪进度球与发布状态机', subtitle: '双层正弦波玻璃进度球 + 4 步状态流水线微交互', category: '加载进度 UI', group: '前端 UI 设计', tags: ['进度球', '状态机', '波浪', 'ui'], minHeight: 760 },
  { id: 'chart', title: '金融级实时交互数据图表', subtitle: '流光面积图 / 蜡烛 K 线 / 磁吸十字准星', category: '数据可视化 UI', group: '前端 UI 设计', tags: ['图表', 'k线', '金融', '数据', 'ui'], minHeight: 760 },
  { id: 'kanban', title: '丝滑 FLIP 布局过渡交互看板', subtitle: '拖拽跨列排序 · 标签过滤真 FLIP 丝滑滑行', category: '布局过渡 UI', group: '前端 UI 设计', tags: ['看板', 'kanban', 'flip', '拖拽', 'ui'], minHeight: 760 },
  { id: 'swipe', title: '手势物理甩卡堆叠器 · Swipe Deck', subtitle: '速度预测甩卡 · 收藏/跳过印章与一键撤销', category: '手势卡片 UI', group: '前端 UI 设计', tags: ['甩卡', '手势', '卡片', '堆叠', 'ui'], minHeight: 760 },
  { id: 'pricing', title: '数字滚动 SaaS 智能定价表', subtitle: '月付/年付滑动切换 + 席位滑条数字丝滑插值滚动', category: '数字滚动 UI', group: '前端 UI 设计', tags: ['定价表', 'saas', '数字滚动', 'ui'], minHeight: 760 },

  // === 9. 趣味实验（物理沙盒、数学分形、复古硬件玩具 —— 统一沉底归档） ===
  { id: 'ascii', title: '复古 CRT · 3D ASCII 字符矩阵', subtitle: '实时 Z-Buffer 甜甜圈 / 干涉波 / 字符雨', category: '复古终端', group: '趣味实验', tags: ['ascii', '字符', 'crt', '终端'], minHeight: 700 },
  { id: 'metaballs', title: '亮色瑞士风 · 液态融球物理池', subtitle: 'SVG Gooey 粘性融合 / 重力与引力切换', category: '物理融球', group: '趣味实验', tags: ['融球', 'gooey', 'svg', '亮色'], minHeight: 740 },
  { id: 'physics', title: '2D 物理弹簧示波器 & 曲线竞速', subtitle: '可甩飞弹簧球 · 实时位移波形与 4 曲线对比', category: '物理曲线', group: '趣味实验', tags: ['弹簧', '缓动', '曲线', '示波器'], minHeight: 820 },
  { id: 'cloth', title: '可撕裂 Verlet 物理布料模拟器', subtitle: '抓手拉扯甩动 · 剪刀一刀撕裂 · 阵风物理', category: '物理布料', group: '趣味实验', tags: ['布料', 'verlet', '撕裂', '物理'], minHeight: 780 },
  { id: 'sand', title: '像素粒子物理沙盒炼金术', subtitle: '流沙 / 清水 / 烈火 / 木块 / 蒸汽实时反应', category: '粒子沙盒', group: '趣味实验', tags: ['沙盒', '流沙', '像素', '炼金'], minHeight: 780 },
  { id: 'pendulum', title: 'RK4 双摆混沌动力学轨迹场', subtitle: '0.002 rad 蝴蝶效应三重对比 · 可拖拽释放角度', category: '混沌力学', group: '趣味实验', tags: ['双摆', '混沌', '蝴蝶效应', '物理'], minHeight: 780 },
  { id: 'magnet', title: '电磁铁屑力线与洛伦兹粒子场', subtitle: '900 根磁针铁屑实时定向 · 可拖拽 N/S 磁极', category: '电磁物理', group: '趣味实验', tags: ['磁场', '铁屑', '洛伦兹', '物理'], minHeight: 780 },
  { id: 'orbits', title: 'N 体引力弹弓与行星轨道沙盘', subtitle: '拖拽拉弓瞄准 · 60 步 RK2 预测轨道实时预览', category: '天体物理', group: '趣味实验', tags: ['轨道', '行星', '引力', '天体'], minHeight: 780 },
  { id: 'wavepool', title: '2D 波动方程光学泳池', subtitle: '亮色晴空泳池法线高光与池底折射焦散 + 自动雨滴', category: '波动泳池', group: '趣味实验', tags: ['泳池', '水波', '焦散', '亮色'], minHeight: 780 },
  { id: 'maze', title: '迷宫生成与 A* / BFS 寻路实验室', subtitle: '递归回溯迷宫 · 手绘障碍墙与 A* 启发寻路光波', category: '寻路算法', group: '趣味实验', tags: ['迷宫', '寻路', 'a*', '算法'], minHeight: 780 },
  { id: 'quantum', title: '量子双缝干涉与波函数坍缩', subtitle: '惠更斯干涉波场 · 观测器坍缩切换与光子直方图', category: '量子模拟', group: '趣味实验', tags: ['量子', '双缝', '干涉', '光子'], minHeight: 780 },
  { id: 'bio', title: '图灵反应扩散生命斑图实验室', subtitle: 'Gray-Scott PDE 珊瑚/细胞/斑马纹实时生长', category: '生物斑图', group: '趣味实验', tags: ['图灵', '反应扩散', '细胞', '斑图'], minHeight: 760 },
  { id: 'voxel', title: '等距 3D 体素城市 & 动态光影积木', subtitle: '点击堆叠/拆除 · 太阳光照旋转 · 波浪呼吸', category: '体素积木', group: '趣味实验', tags: ['体素', '积木', '等距', '3d'], minHeight: 780 },
  { id: 'kaleido', title: '对称光学万花筒 & 自动繁花画板', subtitle: '6–16 折镜像曼陀罗 · 一键导出高清 PNG 壁纸', category: '万花筒画板', group: '趣味实验', tags: ['万花筒', '曼陀罗', '画板', '壁纸'], minHeight: 780 },
  { id: 'boids', title: '枯山水锦鲤池 & Boids 群体智能', subtitle: '亮色日式锦鲤水波 / 暗夜流光飞鸟群算法', category: '群体智能', group: '趣味实验', tags: ['锦鲤', 'boids', '群鸟', '水波'], minHeight: 780 },
  { id: 'fourier', title: '傅里叶本轮圆圈绘画机', subtitle: '手绘任意闭合图形 · 实时 DFT 谐波圆轨迹复现', category: '数学绘画', group: '趣味实验', tags: ['傅里叶', '数学', '绘画', '圆圈'], minHeight: 780 },
  { id: 'tree', title: '四季风动分形樱花树', subtitle: '春日晴空樱花 / 翠林 / 红枫 / 赛博霓虹落花摇曳', category: '分形植物', group: '趣味实验', tags: ['樱花', '分形树', '四季', '亮色'], minHeight: 780 },
  { id: 'morphblob', title: '有机呼吸形变 SVG 液态雕塑', subtitle: 'Catmull-Rom 闭合样条果冻凹陷 + 一键复制 SVG', category: '矢量雕塑', group: '趣味实验', tags: ['blob', 'svg', '果冻', '形变'], minHeight: 760 },
  { id: 'rubikscube', title: '可交互 3D 空间魔方实验室', subtitle: '真 3D 画家算法魔方 · 六面层转 / 12 步随机打乱与自动逆序还原', category: '3D 魔方', group: '趣味实验', tags: ['魔方', '3d', '立体', '还原'], minHeight: 780 },
  { id: 'solarsystem3d', title: '3D 倾斜视角太阳系行星运转仪', subtitle: '8 大行星倾斜轨道 + 土星 3D 光环 + 点击追踪聚焦与天文遥测', category: '天文运转仪', group: '趣味实验', tags: ['太阳系', '行星', '3d', '天文', '轨道'], minHeight: 780 },
  { id: 'dnahelix3d', title: '3D 双螺旋分子结构旋转台', subtitle: '24 对碱基 3D 深度排序双螺旋 + 一键解旋复制叉动画', category: '分子模型', group: '趣味实验', tags: ['dna', '双螺旋', '分子', '3d', '生物'], minHeight: 780 },
  { id: 'spirograph', title: '精密齿轮繁花规几何画板', subtitle: '内/外摆线可视齿轮联动绘制 + 极速补全一圈与导出高清 PNG', category: '齿轮画板', group: '趣味实验', tags: ['繁花规', '齿轮', '摆线', '几何', '绘图'], minHeight: 780 },
  { id: 'automata', title: '康威生命游戏与霓虹元胞演化台', subtitle: '4 套元胞规则 + 荧光余晖轨迹 + 滑翔机枪注入与手绘细胞', category: '元胞自动机', group: '趣味实验', tags: ['生命游戏', '康威', '元胞', '演化', '细胞'], minHeight: 780 },
  { id: 'synth', title: '交互式 Web Audio 声波合成器', subtitle: '五声音阶打击垫 · 实时极坐标与丝带频谱', category: '音频合成器', group: '趣味实验', tags: ['音频', '合成器', '频谱', '声音'], minHeight: 720 },
  { id: 'keyboard', title: '机械键盘物理声学与灯效台', subtitle: '真实键盘联动 · 青/茶/麻将轴音效 + RGB 波纹', category: '机械键盘', group: '趣味实验', tags: ['键盘', '机械', '音效', 'rgb'], minHeight: 760 },
  { id: 'strings', title: '可拨动弹性物理竖琴弦', subtitle: '10 根驻波发光琴弦 · 划过扫弦与竖琴音色', category: '物理竖琴', group: '趣味实验', tags: ['琴弦', '竖琴', '驻波', '音乐'], minHeight: 740 },
  { id: 'drummachine', title: 'TR-808 硬件步进鼓机与节奏台', subtitle: '6 轨纯 Web Audio 808 鼓组 + 16 步 LED 矩阵 + Swing 与示波器', category: '步进鼓机', group: '趣味实验', tags: ['鼓机', '808', '节奏', '音频', '编曲'], minHeight: 780 },
  { id: 'turntable', title: '黑胶唱机物理搓盘与唱针律动台', subtitle: '可拖拽物理搓盘变调 + 唱臂自动落针 + 33/45 RPM 与爆豆底噪', category: '黑胶唱机', group: '趣味实验', tags: ['黑胶', '唱机', '搓盘', '音频', '复古'], minHeight: 780 },
  { id: 'oscilloscope', title: '模拟示波器利萨如荧光波形台', subtitle: 'P31 翠绿荧光 CRT 示波器 · XY 频率比 / 相位漂移与双通道监听', category: 'CRT 示波器', group: '趣味实验', tags: ['示波器', '利萨如', 'crt', '波形', '硬件'], minHeight: 780 },
  { id: 'modularrack', title: 'Eurorack 模块化合成器与跳线台', subtitle: '4 模块铝制机架 + 物理垂坠 SVG 跳线插拔 + 实时音频路由琴键', category: '模块化合成器', group: '趣味实验', tags: ['合成器', 'eurorack', '跳线', '音频', '硬件'], minHeight: 820 },
  { id: 'spectrumdesk', title: '10 段模拟图形均衡器与 VU 指针表', subtitle: '双通道阻尼背光 VU 指针表 + 10 段真音频 EQ 推子与 32 段频谱', category: '均衡器控台', group: '趣味实验', tags: ['均衡器', 'eq', 'vu表', '频谱', '音频'], minHeight: 800 },
  { id: 'theremin', title: '隔空电磁感应特雷门琴舞台', subtitle: '胡桃木黄铜双天线电磁场 · 隔空控音高音量 + 音阶吸附与颤音', category: '特雷门琴', group: '趣味实验', tags: ['特雷门琴', '电磁', '乐器', '音频', '硬件'], minHeight: 780 },
  { id: 'nixieclock', title: '复古辉光管时钟与电子仪表台', subtitle: '6 枚苏联 IN-14 辉光管 + 防中毒阴极轮扫 + 相位变动率演算模式', category: '辉光管时钟', group: '趣味实验', tags: ['辉光管', '时钟', '复古', '硬件'], minHeight: 780 },
];

const ALL_SPECIMENS: SpecimenMeta[] = RAW_SPECIMENS.map((item, idx) => ({
  ...item,
  code: String(idx + 1).padStart(2, '0'),
}));

/** Zero-rerender live FPS counter so root <App /> NEVER re-renders on a 500ms timer */
function LiveFpsReadout() {
  const spanRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let frames = 0;
    let lastSample = performance.now();
    let rafId = 0;

    const sample = (now: number) => {
      frames += 1;
      if (now - lastSample >= 600) {
        const fps = Math.min(240, Math.round((frames * 1000) / (now - lastSample)));
        if (spanRef.current) {
          spanRef.current.textContent = `${fps} FPS`;
        }
        frames = 0;
        lastSample = now;
      }
      rafId = requestAnimationFrame(sample);
    };
    rafId = requestAnimationFrame(sample);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return <span ref={spanRef}>60 FPS</span>;
}

export function App() {
  useLenisScroll();

  const [viewMode, setViewMode] = useState<ViewMode>('scroll');
  const [activeGroup, setActiveGroup] = useState<FilterGroup>('全部');
  const [selectedId, setSelectedId] = useState<string>('shaders');
  const mountedSetRef = useRef<Set<string>>(new Set(['shaders']));
  const navActiveCountRef = useRef<HTMLSpanElement>(null);
  const atlasActiveCountRef = useRef<HTMLSpanElement>(null);
  const visibleLenRef = useRef<number>(ALL_SPECIMENS.length);

  // Command Palette state (with dedicated category filter pills inside)
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [cmdGroup, setCmdGroup] = useState<FilterGroup>('全部');
  const [cmdIdx, setCmdIdx] = useState(0);
  const cmdInputRef = useRef<HTMLInputElement>(null);

  // Per-specimen AI Agent Code Inspector modal
  const [codeModalMeta, setCodeModalMeta] = useState<CodeInspectorMeta | null>(null);

  const groupCounts = useMemo(() => {
    const counts: Record<FilterGroup, number> = {
      全部: ALL_SPECIMENS.length,
      '光影与 VFX': 0,
      文字排版: 0,
      '前端 UI 设计': 0,
      转场与遮罩: 0,
      运镜与空间: 0,
      趣味实验: 0,
    };
    for (const item of ALL_SPECIMENS) {
      counts[item.group] += 1;
    }
    return counts;
  }, []);

  const visibleSpecimens = useMemo(
    () => (activeGroup === '全部' ? ALL_SPECIMENS : ALL_SPECIMENS.filter((s) => s.group === activeGroup)),
    [activeGroup]
  );
  visibleLenRef.current = visibleSpecimens.length;

  const syncMountedText = useCallback((count: number) => {
    const clamped = Math.min(count, visibleLenRef.current);
    if (navActiveCountRef.current) {
      navActiveCountRef.current.textContent = String(clamped);
    }
    if (atlasActiveCountRef.current) {
      atlasActiveCountRef.current.textContent = String(clamped);
    }
  }, []);

  const handleMountChange = useCallback(
    (id: string, isMounted: boolean) => {
      const set = mountedSetRef.current;
      const prevSize = set.size;
      if (isMounted) set.add(id);
      else set.delete(id);
      if (set.size !== prevSize) {
        syncMountedText(set.size);
      }
    },
    [syncMountedText]
  );

  // Global Ctrl+K / custom event handler
  useEffect(() => {
    const onOpenEvent = () => {
      setCmdQuery('');
      setCmdGroup(activeGroup);
      setCmdIdx(0);
      setCmdOpen(true);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdQuery('');
        setCmdGroup(activeGroup);
        setCmdIdx(0);
        setCmdOpen((open) => !open);
      } else if (e.key === 'Escape') {
        setCmdOpen(false);
      }
    };
    window.addEventListener('open-command-palette', onOpenEvent);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('open-command-palette', onOpenEvent);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activeGroup]);

  useEffect(() => {
    if (cmdOpen) {
      window.setTimeout(() => cmdInputRef.current?.focus(), 0);
    }
  }, [cmdOpen]);

  // Keep Lenis dimensions & scroll-spy in sync whenever viewMode or activeGroup changes
  useEffect(() => {
    if (viewMode !== 'scroll') return;
    syncLenisDimensions();
    const resizeTimer = window.setTimeout(() => syncLenisDimensions(), 120);
    const hosts = Array.from(document.querySelectorAll<HTMLElement>('[data-specimen-host]'));
    if (!hosts.length) return () => window.clearTimeout(resizeTimer);

    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        const id = visible?.target.getAttribute('data-specimen-host');
        if (id) {
          setSelectedId(id);
        }
      },
      { rootMargin: '-25% 0px -45% 0px', threshold: [0.05, 0.25, 0.5] }
    );
    hosts.forEach((h) => io.observe(h));
    return () => {
      window.clearTimeout(resizeTimer);
      io.disconnect();
    };
  }, [viewMode, activeGroup]);

  const selectCategory = useCallback(
    (group: FilterGroup) => {
      setViewMode('scroll');
      if (group === activeGroup) {
        scrollImmediateTop();
        return;
      }
      const nextList = group === '全部' ? ALL_SPECIMENS : ALL_SPECIMENS.filter((s) => s.group === group);
      mountedSetRef.current = new Set(nextList[0] ? [nextList[0].id] : []);
      visibleLenRef.current = nextList.length;
      syncMountedText(nextList[0] ? 1 : 0);
      setActiveGroup(group);
      if (nextList.length > 0) {
        setSelectedId(nextList[0].id);
      }
      window.requestAnimationFrame(() => {
        scrollImmediateTop();
      });
    },
    [activeGroup, syncMountedText]
  );

  const jumpToSpecimen = useCallback(
    (id: string) => {
      setCmdOpen(false);
      const target = ALL_SPECIMENS.find((s) => s.id === id);
      const needsGroupReset =
        target && activeGroup !== '全部' && target.group !== activeGroup;

      if (needsGroupReset) {
        mountedSetRef.current = new Set([id]);
        visibleLenRef.current = ALL_SPECIMENS.length;
        syncMountedText(1);
        setActiveGroup('全部');
      }
      setSelectedId(id);

      if (viewMode === 'gallery') {
        window.scrollTo({ top: 0, behavior: 'auto' });
      } else {
        window.setTimeout(() => {
          syncLenisDimensions();
          scrollToSection(`#${id}`);
        }, needsGroupReset ? 75 : 30);
      }
    },
    [activeGroup, viewMode, syncMountedText]
  );

  const stepSpecimen = (delta: number) => {
    const list = visibleSpecimens.length ? visibleSpecimens : ALL_SPECIMENS;
    const curIndex = list.findIndex((s) => s.id === selectedId);
    const safeIndex = curIndex === -1 ? 0 : curIndex;
    const nextIndex = (safeIndex + delta + list.length) % list.length;
    jumpToSpecimen(list[nextIndex].id);
  };

  const renderSpecimen = useCallback(
    (id: string): ReactNode => {
      switch (id) {
        case 'shaders':
          return <ShaderHero onExplore={() => jumpToSpecimen('fireworks')} />;
        case 'particles':
          return <ParticleSculptor />;
        case 'glass':
          return <LiquidGlassStage />;
        case 'metaballs':
          return <MetaballLab />;
        case 'morph':
          return <MorphIsland />;
        case 'ascii':
          return <AsciiMatrix />;
        case 'synth':
          return <AudioVisualizer />;
        case 'story':
          return <PinnedStory />;
        case 'carousel':
          return <Carousel3D />;
        case 'kinetic':
          return <VelocityMarquee />;
        case 'micro':
          return <MicroLab />;
        case 'physics':
          return <SpringStudio />;
        case 'fluid':
          return <FluidInkCanvas />;
        case 'spatial':
          return <SpatialWidgets items={ALL_SPECIMENS} onJump={jumpToSpecimen} />;
        case 'bio':
          return <GenerativeBio />;
        case 'voxel':
          return <IsoVoxelStage />;
        case 'cloth':
          return <VerletCloth />;
        case 'kaleido':
          return <KaleidoStudio />;
        case 'raylight':
          return <RayLightLab />;
        case 'kanban':
          return <FlipKanban />;
        case 'warp':
          return <WarpTunnel />;
        case 'boids':
          return <BoidsFlock />;
        case 'circuit':
          return <CircuitGraph />;
        case 'swipe':
          return <SwipeDeck />;
        case 'topo':
          return <TopoTerrain />;
        case 'keyboard':
          return <MechKeyboard />;
        case 'sand':
          return <FallingSand />;
        case 'strings':
          return <PhysicsStrings />;
        case 'chart':
          return <ProChartLab />;
        case 'globe':
          return <OrbitalGlobe />;
        case 'quantum':
          return <QuantumWave />;
        case 'fourier':
          return <FourierDraw />;
        case 'pendulum':
          return <PendulumChaos />;
        case 'origami':
          return <OrigamiFold />;
        case 'lightning':
          return <PlasmaLightning />;
        case 'magnet':
          return <MagneticField />;
        case 'liquidui':
          return <LiquidProgress />;
        case 'radial':
          return <RadialMenu />;
        case 'tree':
          return <FractalTree />;
        case 'dither':
          return <PixelDither />;
        case 'voronoi':
          return <VoronoiGlass />;
        case 'constellation':
          return <StarConstellation />;
        case 'orbits':
          return <GravityOrbits />;
        case 'wavepool':
          return <WavePool2D />;
        case 'textlab':
          return <TextScramble />;
        case 'morphblob':
          return <MorphBlobHero />;
        case 'pricing':
          return <SmartPricing />;
        case 'timeline':
          return <TimelineScrub />;
        case 'maze':
          return <MazePathfinder />;
        case 'fireworks':
          return <FireworksShow />;
        case 'particletext':
          return <ParticleText />;
        case 'chrometext':
          return <LiquidChromeText />;
        case 'cylindertext':
          return <KineticCylinderText />;
        case 'glitchtext':
          return <GlitchHoloText />;
        case 'brushtext':
          return <CalligraphyBrushText />;
        case 'gravitytext':
          return <GravityWordDrop />;
        case 'magnetictext':
          return <MagneticGlyphField />;
        case 'neontext':
          return <NeonSignText />;
        case 'pathtext':
          return <PathRibbonText />;
        case 'shuttertext':
          return <SplitShutterText />;
        case 'rubikscube':
          return <RubiksCube3D />;
        case 'corridor3d':
          return <InfiniteCorridor3D />;
        case 'polyhedron3d':
          return <PolyhedronMorph3D />;
        case 'diorama3d':
          return <ParallaxDiorama3D />;
        case 'solarsystem3d':
          return <SolarSystem3D />;
        case 'dnahelix3d':
          return <DNAHelix3D />;
        case 'aurora':
          return <AuroraCurtain />;
        case 'spirograph':
          return <SpirographArt />;
        case 'automata':
          return <CellularAutomata />;
        case 'drummachine':
          return <DrumMachine808 />;
        case 'turntable':
          return <VinylTurntable />;
        case 'oscilloscope':
          return <OscilloscopeXY />;
        case 'modularrack':
          return <ModularSynthRack />;
        case 'spectrumdesk':
          return <SpectrumEQDesk />;
        case 'theremin':
          return <ThereminField />;
        case 'nixieclock':
          return <NixieClockDesk />;
        case 'pvcamera':
          return <PvCameraLyrics />;
        case 'pvbeatslam':
          return <PvBeatSlamText />;
        case 'pvvertical':
          return <PvVerticalLyric />;
        case 'pvkaraoke':
          return <PvKaraokeWave />;
        case 'pvtacticalwipe':
          return <PvTacticalWipe />;
        case 'pvslashcut':
          return <PvSlashFlashCut />;
        case 'pvzzzcut':
          return <PvZzzPopCut />;
        case 'pvinkmorph':
          return <PvInkBlurMorph />;
        case 'pvmatchcut':
          return <PvMatchCutZoom />;
        case 'pvtacticalhud':
          return <PvTacticalHud />;
        case 'pvchartitle':
          return <PvCharacterCardTitle />;
        case 'pvchapter':
          return <PvChapterTitleCard />;
        case 'glassbuttons':
          return <LiquidGlassButtons />;
        case 'precisionsliders':
          return <PrecisionSliders />;
        case 'dropdownlab':
          return <SegmentedDropdownLab />;
        case 'toggleinput':
          return <ToggleInputCraft />;
        case 'glassmodal':
          return <GlassModalSheet />;
        case 'skeletonlab':
          return <SkeletonShimmerLab />;
        case 'hovercardlab':
          return <HoverCardTooltipLab />;
        case 'commandbar':
          return <CommandPaletteBar />;
        case 'accordiontab':
          return <AccordionTabCraft />;
        case 'prismcaustic':
          return <PrismCausticStage />;
        case 'iridescent':
          return <IridescentRibbon />;
        case 'editorialgrid':
          return <EditorialKineticGrid />;
        default:
          return <ShaderHero onExplore={() => jumpToSpecimen('fireworks')} />;
      }
    },
    [jumpToSpecimen]
  );

  const renderWithCodeButton = useCallback(
    (item: SpecimenMeta): ReactNode => (
      <div className="specimen-frame">
        <div className={`specimen-code-fab-wrap ${item.id === 'shaders' ? 'is-hero' : ''}`}>
          <div className="wrap specimen-code-fab-inner">
            <span
              className="specimen-group-chip"
              style={{ ['--group-accent' as string]: GROUP_ACCENT_MAP[item.group] }}
            >
              <span className="specimen-group-chip-dot" />
              {item.group}
            </span>
            <button
              type="button"
              className="specimen-code-fab"
              onClick={() => setCodeModalMeta(item)}
              title={`打开 ${item.title} 的 AI Agent 引用提示词与完整源码`}
            >
              <Code2 size={13} color="#ff5b37" />
              <span>给 Agent 引用 / 源码</span>
            </button>
          </div>
        </div>
        {renderSpecimen(item.id)}
      </div>
    ),
    [renderSpecimen]
  );

  // Memoize the 100-item virtualized scroll list so scroll-spy `selectedId` updates NEVER re-diff <main>!
  const scrollSpecimenList = useMemo(
    () =>
      visibleSpecimens.map((item, idx) => (
        <ViewportMount
          key={`${activeGroup}-${item.id}`}
          id={item.id}
          title={`${item.code} ${item.title}`}
          minHeight={item.id === 'story' ? 2880 : Math.max(960, item.minHeight ?? 960)}
          initialMounted={idx === 0}
          onMountChange={handleMountChange}
          render={() => renderWithCodeButton(item)}
        />
      )),
    [visibleSpecimens, activeGroup, handleMountChange, renderWithCodeButton]
  );

  const cmdMatches = useMemo(() => {
    const base =
      cmdGroup === '全部' ? ALL_SPECIMENS : ALL_SPECIMENS.filter((s) => s.group === cmdGroup);
    const q = cmdQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (s) =>
        s.code.includes(q) ||
        s.title.toLowerCase().includes(q) ||
        s.subtitle.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.group.toLowerCase().includes(q) ||
        s.tags.some((t) => t.toLowerCase().includes(q))
    );
  }, [cmdGroup, cmdQuery]);

  // Grouped view when browsing all items without search query
  const cmdGroupedSections = useMemo(() => {
    if (cmdGroup !== '全部' || cmdQuery.trim() !== '') return null;
    const concreteGroups = GROUP_META.filter((g) => g.key !== '全部');
    return concreteGroups
      .map((g) => ({
        meta: g,
        items: cmdMatches.filter((item) => item.group === g.key),
      }))
      .filter((sec) => sec.items.length > 0);
  }, [cmdGroup, cmdQuery, cmdMatches]);

  // Flat list matching exact visual order for ArrowUp/ArrowDown & Enter
  const cmdVisualItems = useMemo(
    () => (cmdGroupedSections ? cmdGroupedSections.flatMap((s) => s.items) : cmdMatches),
    [cmdGroupedSections, cmdMatches]
  );

  const activeItem =
    visibleSpecimens.find((s) => s.id === selectedId) ??
    ALL_SPECIMENS.find((s) => s.id === selectedId) ??
    visibleSpecimens[0] ??
    ALL_SPECIMENS[0];

  const activeGroupMeta = GROUP_META.find((g) => g.key === activeGroup) ?? GROUP_META[0];
  const inBlueWhale =
    typeof window !== 'undefined' && window.location.pathname.startsWith('/motion-lab');

  return (
    <>
      <div id="lab-progress-bar" className="lab-progress-bar" aria-hidden="true" />

      <header className="lab-nav" aria-label="动效实验室主导航">
        {inBlueWhale && (
          <a
            href="/"
            className="lab-home-back"
            aria-label="返回蓝鲸工具箱首页"
            title="返回蓝鲸工具箱首页"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </a>
        )}
        <button
          type="button"
          className="lab-nav-brand"
          onClick={() => selectCategory('全部')}
          aria-label="回到全馆 100 标本首屏"
        >
          <span className="lab-nav-dot" />
          <span>动效实验室</span>
        </button>

        <div className="view-mode-switch" role="tablist" aria-label="浏览模式">
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'scroll'}
            className={`view-mode-btn ${viewMode === 'scroll' ? 'active' : ''}`}
            onClick={() => setViewMode('scroll')}
            title="按当前分类无缝长卷滚动，离开视口自动卸载释放显存"
          >
            长卷浏览
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'gallery'}
            className={`view-mode-btn ${viewMode === 'gallery' ? 'active' : ''}`}
            onClick={() => {
              setViewMode('gallery');
              window.scrollTo({ top: 0, behavior: 'auto' });
            }}
            title="单展厅聚焦模式，只展示当前选中的 1 件标本"
          >
            单展厅
          </button>
        </div>

        <div className="gallery-stepper">
          <button
            type="button"
            className="gallery-step-btn"
            onClick={() => stepSpecimen(-1)}
            aria-label="上一个标本"
            title="上一个标本"
          >
            <ChevronLeft size={14} />
          </button>
          <button
            type="button"
            className="lab-nav-link active"
            onClick={() => {
              setCmdQuery('');
              setCmdGroup(activeGroup);
              setCmdIdx(0);
              setCmdOpen(true);
            }}
            style={{ maxWidth: 210, overflow: 'hidden', textOverflow: 'ellipsis' }}
            title="点击打开 100 标本分类目录"
          >
            {activeItem.code} {activeItem.title}
          </button>
          <button
            type="button"
            className="gallery-step-btn"
            onClick={() => stepSpecimen(1)}
            aria-label="下一个标本"
            title="下一个标本"
          >
            <ChevronRight size={14} />
          </button>
        </div>

        <button
          type="button"
          className="lab-nav-telemetry"
          onClick={() => setCodeModalMeta(activeItem)}
          title={`复制当前标本「${activeItem.title}」给其他 Agent 引用`}
          style={{ cursor: 'pointer', color: 'var(--ink-primary)' }}
        >
          <Code2 size={12} color="#ff5b37" />
          <span>当前源码</span>
        </button>

        <button
          type="button"
          className="lab-nav-telemetry"
          onClick={() => {
            setCmdQuery('');
            setCmdGroup(activeGroup);
            setCmdIdx(0);
            setCmdOpen(true);
          }}
          title="打开全部 100 个动效标本分类极速检索 (Ctrl+K)"
          style={{ cursor: 'pointer', color: 'var(--ink-primary)' }}
        >
          <Command size={11} color="#ff5b37" />
          <span>分类目录</span>
          <span style={{ opacity: 0.45 }}>|</span>
          <span>
            活跃{' '}
            {viewMode === 'gallery' ? (
              '1'
            ) : (
              <span ref={navActiveCountRef}>{Math.min(mountedSetRef.current.size, visibleSpecimens.length)}</span>
            )}
            /{visibleSpecimens.length} · <LiveFpsReadout />
          </span>
        </button>
      </header>

      {/* Always-accessible floating Category Filter Dock */}
      <nav className="lab-category-dock" aria-label="动效分类快速筛选">
        <span className="lab-cat-dock-icon" aria-hidden="true">
          <Filter size={11} />
        </span>
        <div className="lab-cat-pills" role="tablist" aria-label="按分类筛选标本">
          {GROUP_META.map((g) => {
            const isActive = activeGroup === g.key;
            return (
              <button
                key={g.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`lab-cat-pill ${isActive ? 'active' : ''}`}
                style={{ ['--cat-accent' as string]: g.accent }}
                onClick={() => selectCategory(g.key)}
                title={`${g.label}（${groupCounts[g.key]} 件）— ${g.desc}`}
              >
                <span className="lab-cat-dot" />
                <span>{g.label}</span>
                <span className="lab-cat-count mono">{groupCounts[g.key]}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Active Category Banner when filtering */}
      {activeGroup !== '全部' && (
        <div className="lab-filter-banner">
          <div className="wrap lab-filter-banner-inner">
            <div className="lab-filter-banner-info">
              <span
                className="lab-filter-banner-dot"
                style={{ background: activeGroupMeta.accent }}
              />
              <strong>{activeGroupMeta.label}</strong>
              <span className="mono lab-filter-banner-count">
                共 {visibleSpecimens.length} 件参考
              </span>
              <span className="lab-filter-banner-desc">{activeGroupMeta.desc}</span>
            </div>
            <div className="lab-filter-banner-actions">
              <button
                type="button"
                className="lab-filter-reset-btn"
                onClick={() => selectCategory('全部')}
              >
                <RotateCcw size={12} />
                <span>查看全部 100 件</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <main className={activeGroup !== '全部' ? 'is-filtered-view' : ''}>
        {viewMode === 'gallery' ? (
          <div key={activeItem.id}>{renderWithCodeButton(activeItem)}</div>
        ) : (
          scrollSpecimenList
        )}
      </main>

      <section className="gallery-atlas-bar" aria-label="全馆 100 标本分类切换目录">
        <div className="wrap">
          <div className="gallery-cat-row">
            <div>
              <div className="specimen-eyebrow" style={{ marginBottom: 6 }}>
                动效实验室 · 100 大交互动效参考目录 ·{' '}
                {viewMode === 'scroll' ? (
                  <>
                    当前显示「{activeGroup}」{visibleSpecimens.length} 件（视口虚拟化仅挂载{' '}
                    <span ref={atlasActiveCountRef}>
                      {Math.min(mountedSetRef.current.size, visibleSpecimens.length)}
                    </span>{' '}
                    件）
                  </>
                ) : (
                  `单展厅聚焦模式 · 「${activeGroup}」共 ${visibleSpecimens.length} 件`
                )}
              </div>
              <div className="mode-pills" role="tablist" aria-label="标本分类筛选">
                {GROUP_META.map((g) => (
                  <button
                    key={g.key}
                    type="button"
                    role="tab"
                    aria-selected={activeGroup === g.key}
                    className={`mode-pill gallery-atlas-pill ${activeGroup === g.key ? 'active' : ''}`}
                    style={{ ['--cat-accent' as string]: g.accent }}
                    onClick={() => selectCategory(g.key)}
                  >
                    <span className="lab-cat-dot" />
                    <span>{g.label}</span>
                    <span className="mono" style={{ fontSize: 10.5, opacity: 0.72 }}>
                      {groupCounts[g.key]}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="dock-icon-btn" onClick={() => stepSpecimen(-1)}>
                <ChevronLeft size={13} />
                上一件
              </button>
              <button type="button" className="shockwave-btn" onClick={() => stepSpecimen(1)}>
                下一件
                <ChevronRight size={13} />
              </button>
            </div>
          </div>

          <div className="gallery-grid">
            {visibleSpecimens.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`gallery-item-btn ${selectedId === item.id ? 'active' : ''}`}
                onClick={() => jumpToSpecimen(item.id)}
              >
                <span
                  className="mono"
                  style={{ color: GROUP_ACCENT_MAP[item.group], fontSize: 11, fontWeight: 700 }}
                >
                  {item.code}
                </span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      fontSize: 12.5,
                      fontWeight: 600,
                      color: 'var(--ink-primary)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {item.title}
                  </div>
                  <div
                    style={{
                      fontSize: 11,
                      color: 'var(--ink-secondary)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {item.group} · {item.category}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      <footer className="lab-footer">
        <div className="wrap lab-footer-inner">
          <div>
            <strong style={{ color: 'var(--ink-primary)' }}>
              Scrolltide 终极交互动效实验室 · 100 标本终极典藏版
            </strong>
            <span style={{ marginLeft: 12 }}>
              光影 VFX · 文字排版 · 前端 UI 设计 · 转场遮罩 · 运镜空间 · 任意处按 Ctrl+K 秒搜
            </span>
          </div>

          <button
            type="button"
            className="dock-icon-btn"
            onClick={() => scrollToSection(0)}
          >
            <ArrowUp size={13} />
            返回顶部
          </button>
        </div>
      </footer>

      {cmdOpen && (
        <div
          className="quick-cmd-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="100 大动效参考分类检索"
          onClick={() => setCmdOpen(false)}
        >
          <div className="quick-cmd-modal" onClick={(e) => e.stopPropagation()}>
            <div className="quick-cmd-input-row">
              <Search size={15} color="var(--ink-secondary)" />
              <input
                ref={cmdInputRef}
                type="text"
                className="quick-cmd-input"
                value={cmdQuery}
                onChange={(e) => {
                  setCmdQuery(e.target.value);
                  setCmdIdx(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setCmdIdx((i) => Math.min(Math.max(0, cmdVisualItems.length - 1), i + 1));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setCmdIdx((i) => Math.max(0, i - 1));
                  } else if (e.key === 'Enter' && cmdVisualItems[cmdIdx]) {
                    e.preventDefault();
                    jumpToSpecimen(cmdVisualItems[cmdIdx].id);
                  }
                }}
                placeholder="搜动效或 UI 组件（如：液态玻璃、滑块、下拉框、弹窗、棱镜、丝绸、烟花、百叶窗...）"
              />
              <button
                type="button"
                className="dock-icon-btn"
                onClick={() => setCmdOpen(false)}
                aria-label="关闭目录"
              >
                <X size={13} />
              </button>
            </div>

            {/* Category filter strip inside Command Palette */}
            <div className="quick-cmd-cats" role="tablist" aria-label="弹窗内分类筛选">
              {GROUP_META.map((g) => {
                const isSelected = cmdGroup === g.key;
                return (
                  <button
                    key={g.key}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    className={`quick-cmd-cat-btn ${isSelected ? 'active' : ''}`}
                    style={{ ['--cat-accent' as string]: g.accent }}
                    onClick={() => {
                      setCmdGroup(g.key);
                      setCmdIdx(0);
                    }}
                  >
                    <span className="lab-cat-dot" />
                    <span>{g.label}</span>
                    <span className="mono">{groupCounts[g.key]}</span>
                  </button>
                );
              })}
            </div>

            <div className="quick-cmd-list">
              {cmdMatches.length === 0 ? (
                <div style={{ padding: 24, textAlign: 'center', color: 'var(--ink-secondary)', fontSize: 13 }}>
                  没有找到匹配的参考，试试搜“液态玻璃 / 滑块 / 下拉框 / 棱镜 / 丝绸 / 烟花 / 刀光”
                </div>
              ) : cmdGroupedSections ? (
                cmdGroupedSections.map((sec) => (
                  <div key={sec.meta.key} className="quick-cmd-group">
                    <div className="quick-cmd-group-head">
                      <span
                        className="lab-cat-dot"
                        style={{ background: sec.meta.accent, boxShadow: `0 0 8px ${sec.meta.accent}` }}
                      />
                      <span>{sec.meta.label}</span>
                      <span className="mono" style={{ opacity: 0.65 }}>
                        {sec.items.length}
                      </span>
                      <button
                        type="button"
                        className="quick-cmd-group-filter-btn"
                        onClick={() => {
                          setCmdOpen(false);
                          selectCategory(sec.meta.key);
                        }}
                      >
                        仅看此分类
                      </button>
                    </div>
                    {sec.items.map((item) => {
                      const flatIndex = cmdVisualItems.findIndex((m) => m.id === item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className={`quick-cmd-item ${flatIndex === cmdIdx ? 'selected' : ''}`}
                          onMouseEnter={() => setCmdIdx(flatIndex)}
                          onClick={() => jumpToSpecimen(item.id)}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                            <span
                              className="mono"
                              style={{ color: sec.meta.accent, fontSize: 12, fontWeight: 600 }}
                            >
                              {item.code}
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontSize: 13.5, fontWeight: 600 }}>{item.title}</div>
                              <div
                                style={{
                                  fontSize: 11.5,
                                  color: 'var(--ink-secondary)',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {item.subtitle}
                              </div>
                            </div>
                          </div>
                          <span className="quick-cmd-cat-tag mono">{item.category}</span>
                        </button>
                      );
                    })}
                  </div>
                ))
              ) : (
                cmdMatches.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`quick-cmd-item ${idx === cmdIdx ? 'selected' : ''}`}
                    onMouseEnter={() => setCmdIdx(idx)}
                    onClick={() => jumpToSpecimen(item.id)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <span
                        className="mono"
                        style={{ color: GROUP_ACCENT_MAP[item.group], fontSize: 12, fontWeight: 600 }}
                      >
                        {item.code}
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 600 }}>{item.title}</div>
                        <div
                          style={{
                            fontSize: 11.5,
                            color: 'var(--ink-secondary)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {item.subtitle}
                        </div>
                      </div>
                    </div>
                    <span className="quick-cmd-cat-tag mono">
                      {item.group} · {item.category}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <CodeInspectorModal meta={codeModalMeta} onClose={() => setCodeModalMeta(null)} />
    </>
  );
}
