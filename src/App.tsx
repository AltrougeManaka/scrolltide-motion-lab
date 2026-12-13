import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, ChevronLeft, ChevronRight, Code2, Command, Search, X } from 'lucide-react';
import { scrollToSection, useLenisScroll } from './lib/useLenisScroll';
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

type ViewMode = 'gallery' | 'scroll';
type FilterGroup = '全部' | 'WebGL与光学' | '物理与流体' | '实用UI' | '艺术与生成' | '音频与硬件' | '滚动与3D';

interface SpecimenMeta extends CommandSpecimenItem {
  group: Exclude<FilterGroup, '全部'>;
  minHeight?: number;
}

const ALL_SPECIMENS: SpecimenMeta[] = [
  { id: 'shaders', code: '01', title: '视界黑洞 & 5套 GLSL 着色器', subtitle: '3D 史瓦西光追黑洞 / 水银 / 波普 / 极光 / 焦散', category: 'WebGL 着色器', group: 'WebGL与光学', minHeight: 860 },
  { id: 'particles', code: '02', title: '22,000 GPU 3D 星尘粒子变形场', subtitle: '4 种 3D 星云螺旋变形 · 长按坍缩冲击波', category: '3D 粒子', group: 'WebGL与光学', minHeight: 820 },
  { id: 'glass', code: '03', title: 'WebGL 液态光学玻璃折射镜', subtitle: '球面色散透镜 / 水波冲击 / 自定义文字折射', category: 'WebGL 光学', group: 'WebGL与光学', minHeight: 780 },
  { id: 'metaballs', code: '04', title: '亮色瑞士风 · 液态融球物理池', subtitle: 'SVG Gooey 粘性融合 / 重力与引力切换', category: '亮色物理', group: '物理与流体', minHeight: 740 },
  { id: 'morph', code: '05', title: '灵动岛形态演变 & 3D 全息金属卡', subtitle: '5 态弹簧灵动岛 / 全息衍射卡 / 机械翻牌器', category: '实用产品 UI', group: '实用UI', minHeight: 780 },
  { id: 'ascii', code: '06', title: '复古 CRT · 3D ASCII 字符矩阵', subtitle: '实时 Z-Buffer 甜甜圈 / 干涉波 / 字符雨', category: '复古终端', group: '艺术与生成', minHeight: 700 },
  { id: 'synth', code: '07', title: '交互式 Web Audio 声波合成器', subtitle: '五声音阶打击垫 · 实时极坐标与丝带频谱', category: '音频视觉', group: '音频与硬件', minHeight: 720 },
  { id: 'story', code: '08', title: 'Pinned 滚动擦洗电影分镜', subtitle: 'Lenis 惯性滚动逐词点亮 + 240 帧 3D 擦洗', category: '滚动叙事', group: '滚动与3D', minHeight: 2880 },
  { id: 'carousel', code: '09', title: '3D 空间动量海报轮播舞台', subtitle: '拖拽动量预测 · 弧形 / 360° 圆柱 / 叠卡', category: '3D 交互', group: '滚动与3D', minHeight: 740 },
  { id: 'kinetic', code: '10', title: '滚动速度联动排版 & 光学幕布', subtitle: '速度感应斜切跑马灯 + 3大可互动 clip-path 光学遮罩台', category: '动态排版', group: '滚动与3D', minHeight: 960 },
  { id: 'micro', code: '11', title: '聚光灯微交互 Bento 实验室', subtitle: '跨卡 1px 聚光灯 / 零串色标签 / 长按确认', category: '微交互工艺', group: '实用UI', minHeight: 820 },
  { id: 'physics', code: '12', title: '2D 物理弹簧示波器 & 曲线竞速', subtitle: '可甩飞弹簧球 · 实时位移波形与 4 曲线对比', category: '物理曲线', group: '物理与流体', minHeight: 820 },
  { id: 'fluid', code: '13', title: '实时流体烟雾 & 东方水墨画板', subtitle: 'Stable Fluids 网格平流 · 宣纸水墨 / 霓虹', category: '流体模拟', group: '物理与流体', minHeight: 780 },
  { id: 'spatial', code: '14', title: 'macOS 磁吸 Dock & Sonner 通知栈', subtitle: '物理放大 Dock · 3D 堆叠通知 · Ctrl+K 面板', category: '实用产品 UI', group: '实用UI', minHeight: 740 },
  { id: 'bio', code: '15', title: '图灵反应扩散生命斑图实验室', subtitle: 'Gray-Scott PDE 珊瑚/细胞/斑马纹实时生长', category: '生物生成', group: '艺术与生成', minHeight: 760 },
  { id: 'voxel', code: '16', title: '等距 3D 体素城市 & 动态光影积木', subtitle: '点击堆叠/拆除 · 太阳光照旋转 · 波浪呼吸', category: '3D 体素', group: '滚动与3D', minHeight: 780 },
  { id: 'cloth', code: '17', title: '可撕裂 Verlet 物理布料模拟器', subtitle: '抓手拉扯甩动 · 剪刀一刀撕裂 · 阵风物理', category: '物理模拟', group: '物理与流体', minHeight: 780 },
  { id: 'kaleido', code: '18', title: '对称光学万花筒 & 自动繁花画板', subtitle: '6–16 折镜像曼陀罗 · 一键导出高清 PNG 壁纸', category: '生成艺术', group: '艺术与生成', minHeight: 780 },
  { id: 'raylight', code: '19', title: '实时 2D 光线追踪与软阴影光源台', subtitle: '2D 可见性多边形投影 · 多色混光与随手摆墙', category: '光线追踪', group: 'WebGL与光学', minHeight: 780 },
  { id: 'kanban', code: '20', title: '丝滑 FLIP 布局过渡交互看板', subtitle: '拖拽跨列排序 · 标签过滤真 FLIP 丝滑滑行', category: '实用产品 UI', group: '实用UI', minHeight: 760 },
  { id: 'warp', code: '21', title: '曲速星际跃迁隧道 · Hyperspace', subtitle: '按住曲速推进器瞬间飙升 14x 超空间星轨', category: '科幻视觉', group: 'WebGL与光学', minHeight: 760 },
  { id: 'boids', code: '22', title: '枯山水锦鲤池 & Boids 群体智能', subtitle: '亮色日式锦鲤水波 / 暗夜流光飞鸟群算法', category: '群体智能', group: '艺术与生成', minHeight: 780 },
  { id: 'circuit', code: '23', title: '可拖拽节点电路 & 数据脉冲拓扑', subtitle: 'ComfyUI 风格拖拽连线 · 贝塞尔光包脉冲流', category: '节点编辑', group: '实用UI', minHeight: 780 },
  { id: 'swipe', code: '24', title: '手势物理甩卡堆叠器 · Swipe Deck', subtitle: '速度预测甩卡 · 收藏/跳过印章与一键撤销', category: '手势交互', group: '实用UI', minHeight: 760 },
  { id: 'topo', code: '25', title: '3D 地形等高线雷达扫描仪', subtitle: 'Marching Squares 等高线 · 鼠标塑山/挖谷', category: '地形测绘', group: '艺术与生成', minHeight: 780 },
  { id: 'keyboard', code: '26', title: '机械键盘物理声学与灯效台', subtitle: '真实键盘联动 · 青/茶/麻将轴音效 + RGB 波纹', category: '工业硬件', group: '音频与硬件', minHeight: 760 },
  { id: 'sand', code: '27', title: '像素粒子物理沙盒炼金术', subtitle: '流沙 / 清水 / 烈火 / 木块 / 蒸汽实时反应', category: '粒子沙盒', group: '物理与流体', minHeight: 780 },
  { id: 'strings', code: '28', title: '可拨动弹性物理竖琴弦', subtitle: '10 根驻波发光琴弦 · 划过扫弦与竖琴音色', category: '弦乐物理', group: '音频与硬件', minHeight: 740 },
  { id: 'chart', code: '29', title: '金融级实时交互数据图表', subtitle: '流光面积图 / 蜡烛 K 线 / 磁吸十字准星', category: '数据可视化', group: '实用UI', minHeight: 760 },
  { id: 'globe', code: '30', title: '3D 全球航线点阵地球仪', subtitle: '1,360 斐波那契点阵 · 14 条大圆航线与城市聚焦', category: '3D 压轴', group: '滚动与3D', minHeight: 800 },
  { id: 'quantum', code: '31', title: '量子双缝干涉与波函数坍缩', subtitle: '惠更斯干涉波场 · 观测器坍缩切换与光子直方图', category: '量子光学', group: 'WebGL与光学', minHeight: 780 },
  { id: 'fourier', code: '32', title: '傅里叶本轮圆圈绘画机', subtitle: '手绘任意闭合图形 · 实时 DFT 谐波圆轨迹复现', category: '数学艺术', group: '艺术与生成', minHeight: 780 },
  { id: 'pendulum', code: '33', title: 'RK4 双摆混沌动力学轨迹场', subtitle: '0.002 rad 蝴蝶效应三重对比 · 可拖拽释放角度', category: '混沌力学', group: '物理与流体', minHeight: 780 },
  { id: 'origami', code: '34', title: '机场 3D 机械翻牌与折纸画册', subtitle: '12 位机场出发翻牌屏 + 3D 三折纸艺交互画册', category: '3D 工艺', group: '滚动与3D', minHeight: 780 },
  { id: 'lightning', code: '35', title: '特斯拉分形高压电弧台', subtitle: '中点位移递归分支闪电 · 鼠标吸引与长按超载爆发', category: '高能视觉', group: 'WebGL与光学', minHeight: 780 },
  { id: 'magnet', code: '36', title: '电磁铁屑力线与洛伦兹粒子场', subtitle: '900 根磁针铁屑实时定向 · 可拖拽 N/S 磁极', category: '电磁物理', group: '物理与流体', minHeight: 780 },
  { id: 'liquidui', code: '37', title: '液态波浪进度球与发布状态机', subtitle: '双层正弦波玻璃进度球 + 4 步发布流水线微交互', category: '实用产品 UI', group: '实用UI', minHeight: 760 },
  { id: 'radial', code: '38', title: 'Blender 级径向星盘快捷轮盘', subtitle: '任意处点击唤出 8 扇区磁吸轮盘与指令日志', category: '实用产品 UI', group: '实用UI', minHeight: 760 },
  { id: 'tree', code: '39', title: '四季风动分形樱花树', subtitle: '春日晴空樱花 / 翠林 / 红枫 / 赛博霓虹落花摇曳', category: '亮色艺术', group: '艺术与生成', minHeight: 780 },
  { id: 'dither', code: '40', title: '复古 1-Bit 抖动像素滤镜台', subtitle: 'Bayer / Atkinson / Floyd 误差扩散 · 鼠标控光', category: '复古像素', group: '艺术与生成', minHeight: 780 },
  { id: 'voronoi', code: '41', title: '泰森多边形彩色琉璃万花窗', subtitle: '实时 Voronoi 建筑琉璃分割 · 点击新增流光碎片', category: '几何艺术', group: '艺术与生成', minHeight: 780 },
  { id: 'constellation', code: '42', title: '交互式星座连线与引力星网', subtitle: '邻近三角面与引力星网 · 点击释放金色星震波纹', category: '星图网络', group: 'WebGL与光学', minHeight: 780 },
  { id: 'orbits', code: '43', title: 'N 体引力弹弓与行星轨道沙盘', subtitle: '拖拽拉弓瞄准 · 60 步 RK2 预测轨道实时预览', category: '天体物理', group: '物理与流体', minHeight: 780 },
  { id: 'wavepool', code: '44', title: '2D 波动方程光学泳池', subtitle: '亮色晴空泳池法线高光与池底折射焦散 + 自动雨滴', category: '亮色流体', group: '物理与流体', minHeight: 780 },
  { id: 'textlab', code: '45', title: '电影级动态排版与文字解码台', subtitle: '自定义输入文字 · 矩阵解码 / 3D 滚筒 / 聚光灯显影', category: '动态排版', group: '实用UI', minHeight: 740 },
  { id: 'morphblob', code: '46', title: '有机呼吸形变 SVG 液态雕塑', subtitle: 'Catmull-Rom 闭合样条果冻凹陷 + 一键复制 SVG', category: '矢量艺术', group: '艺术与生成', minHeight: 760 },
  { id: 'pricing', code: '47', title: '数字滚动 SaaS 智能定价表', subtitle: '月付/年付滑动切换 + 席位滑条数字丝滑插值滚动', category: '实用产品 UI', group: '实用UI', minHeight: 760 },
  { id: 'timeline', code: '48', title: '多轨非线性视频剪辑时间轴', subtitle: '3 轨增删切移/拖拽磁性互换/撤销 + 实时合成监看屏', category: '专业工具 UI', group: '实用UI', minHeight: 960 },
  { id: 'maze', code: '49', title: '迷宫生成与 A* / BFS 寻路实验室', subtitle: '递归回溯迷宫 · 手绘障碍墙与 A* 启发寻路光波', category: '算法可视化', group: '物理与流体', minHeight: 780 },
  { id: 'fireworks', code: '50', title: '终极庆典 · 物理重力烟花秀', subtitle: '3–24寸尺玉口径 · 7种烟花/二次裂珠/三波16连齐射与海湾倒影', category: '压轴庆典', group: 'WebGL与光学', minHeight: 980 },
];

const GROUPS: FilterGroup[] = ['全部', 'WebGL与光学', '物理与流体', '实用UI', '艺术与生成', '音频与硬件', '滚动与3D'];

export function App() {
  useLenisScroll();

  // Default to full seamless scroll mode with smart auto-unmounting virtualization!
  const [viewMode, setViewMode] = useState<ViewMode>('scroll');
  const [selectedId, setSelectedId] = useState<string>('shaders');
  const [activeGroup, setActiveGroup] = useState<FilterGroup>('全部');
  const [fps, setFps] = useState(60);
  const mountedSetRef = useRef<Set<string>>(new Set(['shaders']));
  const [mountedCount, setMountedCount] = useState(1);

  const handleMountChange = useCallback((id: string, isMounted: boolean) => {
    const set = mountedSetRef.current;
    const prevSize = set.size;
    if (isMounted) set.add(id);
    else set.delete(id);
    if (set.size !== prevSize) {
      setMountedCount(set.size);
    }
  }, []);

  // Instant Global Command Palette (works across all 30 specimens in both modes)
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [cmdIdx, setCmdIdx] = useState(0);
  const cmdInputRef = useRef<HTMLInputElement>(null);

  // Per-specimen AI Agent Code Inspector modal
  const [codeModalMeta, setCodeModalMeta] = useState<CodeInspectorMeta | null>(null);

  useEffect(() => {
    let frames = 0;
    let lastSample = performance.now();
    let rafId = 0;

    const sample = (now: number) => {
      frames += 1;
      if (now - lastSample >= 500) {
        setFps(Math.min(240, Math.round((frames * 1000) / (now - lastSample))));
        frames = 0;
        lastSample = now;
      }
      rafId = requestAnimationFrame(sample);
    };
    rafId = requestAnimationFrame(sample);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Global Ctrl+K / custom event handler
  useEffect(() => {
    const onOpenEvent = () => {
      setCmdQuery('');
      setCmdIdx(0);
      setCmdOpen(true);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdQuery('');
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
  }, []);

  useEffect(() => {
    if (cmdOpen) {
      window.setTimeout(() => cmdInputRef.current?.focus(), 0);
    }
  }, [cmdOpen]);

  // Scroll-spy observes the permanent [data-specimen-host] wrappers so it stays accurate across virtual unmounts
  useEffect(() => {
    if (viewMode !== 'scroll') return;
    const hosts = Array.from(document.querySelectorAll<HTMLElement>('[data-specimen-host]'));
    if (!hosts.length) return;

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
    return () => io.disconnect();
  }, [viewMode]);

  const jumpToSpecimen = (id: string) => {
    setCmdOpen(false);
    setSelectedId(id);
    if (viewMode === 'gallery') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    } else {
      window.setTimeout(() => scrollToSection(`#${id}`), 30);
    }
  };

  const stepSpecimen = (delta: number) => {
    const curIndex = ALL_SPECIMENS.findIndex((s) => s.id === selectedId);
    const nextIndex = (curIndex + delta + ALL_SPECIMENS.length) % ALL_SPECIMENS.length;
    jumpToSpecimen(ALL_SPECIMENS[nextIndex].id);
  };

  const renderSpecimen = (id: string): ReactNode => {
    switch (id) {
      case 'shaders':
        return <ShaderHero onExplore={() => jumpToSpecimen('particles')} />;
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
      default:
        return <ShaderHero onExplore={() => jumpToSpecimen('particles')} />;
    }
  };

  const renderWithCodeButton = (item: SpecimenMeta): ReactNode => (
    <div className="specimen-frame">
      <div className={`specimen-code-fab-wrap ${item.id === 'shaders' ? 'is-hero' : ''}`}>
        <div className="wrap specimen-code-fab-inner">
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
  );

  const filteredAtlas = useMemo(
    () => (activeGroup === '全部' ? ALL_SPECIMENS : ALL_SPECIMENS.filter((s) => s.group === activeGroup)),
    [activeGroup]
  );

  const cmdMatches = useMemo(() => {
    const q = cmdQuery.trim().toLowerCase();
    if (!q) return ALL_SPECIMENS;
    return ALL_SPECIMENS.filter(
      (s) =>
        s.code.includes(q) ||
        s.title.toLowerCase().includes(q) ||
        s.subtitle.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.group.toLowerCase().includes(q)
    );
  }, [cmdQuery]);

  const activeItem = ALL_SPECIMENS.find((s) => s.id === selectedId) ?? ALL_SPECIMENS[0];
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
          onClick={() => jumpToSpecimen('shaders')}
          aria-label="回到首屏视界黑洞"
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
            title="全馆 50 标本无缝滚动，离开视口自动卸载释放显存"
          >
            全馆长卷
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
              setCmdIdx(0);
              setCmdOpen(true);
            }}
            style={{ maxWidth: 210, overflow: 'hidden', textOverflow: 'ellipsis' }}
            title="点击打开 50 标本快速目录"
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
            setCmdIdx(0);
            setCmdOpen(true);
          }}
          title="打开全部 50 个动效标本极速目录 (Ctrl+K)"
          style={{ cursor: 'pointer', color: 'var(--ink-primary)' }}
        >
          <Command size={11} color="#ff5b37" />
          <span>全部 50 标本</span>
          <span style={{ opacity: 0.45 }}>|</span>
          <span>
            活跃 {viewMode === 'gallery' ? 1 : mountedCount}/50 · {fps} FPS
          </span>
        </button>
      </header>

      <main>
        {viewMode === 'gallery' ? (
          <div key={selectedId}>{renderWithCodeButton(activeItem)}</div>
        ) : (
          ALL_SPECIMENS.map((item) => (
            <ViewportMount
              key={item.id}
              id={item.id}
              title={`${item.code} ${item.title}`}
              minHeight={item.id === 'story' ? 2880 : Math.max(960, item.minHeight ?? 960)}
              initialMounted={item.id === 'shaders'}
              onMountChange={handleMountChange}
            >
              {renderWithCodeButton(item)}
            </ViewportMount>
          ))
        )}
      </main>

      <section className="gallery-atlas-bar" aria-label="全馆 50 标本分类切换目录">
        <div className="wrap">
          <div className="gallery-cat-row">
            <div>
              <div className="specimen-eyebrow" style={{ marginBottom: 6 }}>
                全馆 50 大标本快捷目录 · {viewMode === 'scroll' ? `智能视口虚拟化运行中（当前仅挂载 ${mountedCount} / 50 件，其余自动卸载释放显存）` : '当前为单展厅聚焦模式（仅挂载当前 1 件）'}
              </div>
              <div className="mode-pills" role="tablist" aria-label="标本分类筛选">
                {GROUPS.map((g) => (
                  <button
                    key={g}
                    type="button"
                    role="tab"
                    aria-selected={activeGroup === g}
                    className={`mode-pill ${activeGroup === g ? 'active' : ''}`}
                    onClick={() => setActiveGroup(g)}
                  >
                    {g}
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
            {filteredAtlas.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`gallery-item-btn ${selectedId === item.id ? 'active' : ''}`}
                onClick={() => jumpToSpecimen(item.id)}
              >
                <span className="mono" style={{ color: 'var(--accent-vermilion)', fontSize: 11, fontWeight: 700 }}>
                  {item.code}
                </span>
                <div style={{ minWidth: 0 }}>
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
                    {item.category}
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
              Scrolltide 终极交互动效实验室 · 50 标本终极典藏版
            </strong>
            <span style={{ marginLeft: 12 }}>
              智能视口按需挂载 · 零后台显存堆积 · 任意处按 Ctrl+K 秒切标本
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
          aria-label="50 大动效标本快速检索"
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
                    setCmdIdx((i) => Math.min(Math.max(0, cmdMatches.length - 1), i + 1));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setCmdIdx((i) => Math.max(0, i - 1));
                  } else if (e.key === 'Enter' && cmdMatches[cmdIdx]) {
                    e.preventDefault();
                    jumpToSpecimen(cmdMatches[cmdIdx].id);
                  }
                }}
                placeholder="输入关键词秒搜 50 个动效标本（如：黑洞、量子、樱花、时间轴、烟花、地球仪...）"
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

            <div className="quick-cmd-list">
              {cmdMatches.length === 0 ? (
                <div style={{ padding: 24, textAlign: 'center', color: 'var(--ink-secondary)', fontSize: 13 }}>
                  没有找到匹配的标本，试试搜“黑洞 / 粒子 / 融球 / 锦鲤 / 地球仪”
                </div>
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
                      <span className="mono" style={{ color: 'var(--accent-vermilion)', fontSize: 12 }}>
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
                    <span
                      className="mono"
                      style={{
                        fontSize: 10.5,
                        padding: '3px 8px',
                        borderRadius: 999,
                        background: 'rgba(255,255,255,0.06)',
                        color: 'var(--ink-secondary)',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {item.category}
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
