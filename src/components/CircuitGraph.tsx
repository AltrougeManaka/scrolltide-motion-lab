import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Code2,
  Cpu,
  Eye,
  GitBranch,
  Layers,
  Monitor,
  Radio,
  Rocket,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Sun,
  Terminal,
  Zap,
} from 'lucide-react';
import './CircuitGraph.css';

type TopologyId = 'agent' | 'render';
type AccentKey = 'cyan' | 'amber' | 'vermilion' | 'emerald';
type NodeIconKey =
  | 'terminal'
  | 'branch'
  | 'code'
  | 'eye'
  | 'shield'
  | 'rocket'
  | 'box'
  | 'cpu'
  | 'sun'
  | 'sparkles'
  | 'layers'
  | 'monitor';

interface NodeBlueprint {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  metric: string;
  accent: AccentKey;
  icon: NodeIconKey;
  rx: number;
  ry: number;
  isRoot?: boolean;
}

interface EdgeSpec {
  id: string;
  from: string;
  to: string;
}

interface TopologyPreset {
  id: TopologyId;
  pillLabel: string;
  hudLabel: string;
  nodes: NodeBlueprint[];
  edges: EdgeSpec[];
}

interface GraphNode extends NodeBlueprint {
  x: number;
  y: number;
}

interface PulsePacket {
  edgeId: string;
  fromId: string;
  toId: string;
  t: number;
  color: string;
  rgb: [number, number, number];
  waveId: number;
}

interface ImpactRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  rgb: [number, number, number];
}

interface PulseSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  rgb: [number, number, number];
}

interface CubicBezier {
  x1: number;
  y1: number;
  cx1: number;
  cy1: number;
  cx2: number;
  cy2: number;
  x2: number;
  y2: number;
  approxLen: number;
}

interface DragSession {
  nodeId: string;
  pointerId: number;
  startClientX: number;
  startClientY: number;
  startNodeX: number;
  startNodeY: number;
  moved: boolean;
}

const ACCENT_PALETTE: Record<AccentKey, { hex: string; rgb: [number, number, number] }> = {
  cyan: { hex: '#38bdf8', rgb: [56, 189, 248] },
  amber: { hex: '#f59e0b', rgb: [245, 158, 11] },
  vermilion: { hex: '#ff5b37', rgb: [255, 91, 55] },
  emerald: { hex: '#10b981', rgb: [16, 185, 129] },
};

const TOPOLOGIES: Record<TopologyId, TopologyPreset> = {
  agent: {
    id: 'agent',
    pillLabel: 'AI 多智能体编排 · Agent Pipeline',
    hudLabel: 'AI 多智能体编排 · AGENT PIPELINE',
    nodes: [
      {
        id: 'intent',
        title: '需求解析',
        subtitle: 'Intent AST',
        badge: 'INPUT',
        metric: '12ms',
        accent: 'cyan',
        icon: 'terminal',
        rx: 0.0,
        ry: 0.5,
        isRoot: true,
      },
      {
        id: 'router',
        title: '规划路由',
        subtitle: 'DAG Planner',
        badge: 'ROUTE',
        metric: '3-Way',
        accent: 'amber',
        icon: 'branch',
        rx: 0.31,
        ry: 0.5,
      },
      {
        id: 'coder',
        title: '并行代码分身',
        subtitle: 'Code Worker',
        badge: 'AGENT',
        metric: '4x GPU',
        accent: 'vermilion',
        icon: 'code',
        rx: 0.66,
        ry: 0.12,
      },
      {
        id: 'vision',
        title: '视觉审查',
        subtitle: 'Visual QA',
        badge: 'AGENT',
        metric: '99.4%',
        accent: 'cyan',
        icon: 'eye',
        rx: 0.66,
        ry: 0.5,
      },
      {
        id: 'audit',
        title: '安全审计',
        subtitle: 'Sec Guard',
        badge: 'AGENT',
        metric: '0 CVE',
        accent: 'amber',
        icon: 'shield',
        rx: 0.66,
        ry: 0.88,
      },
      {
        id: 'deliver',
        title: '自动聚合交付',
        subtitle: 'Auto Ship',
        badge: 'OUTPUT',
        metric: 'PASS',
        accent: 'emerald',
        icon: 'rocket',
        rx: 1.0,
        ry: 0.5,
      },
    ],
    edges: [
      { id: 'e-a1', from: 'intent', to: 'router' },
      { id: 'e-a2', from: 'router', to: 'coder' },
      { id: 'e-a3', from: 'router', to: 'vision' },
      { id: 'e-a4', from: 'router', to: 'audit' },
      { id: 'e-a5', from: 'coder', to: 'deliver' },
      { id: 'e-a6', from: 'vision', to: 'deliver' },
      { id: 'e-a7', from: 'audit', to: 'deliver' },
    ],
  },
  render: {
    id: 'render',
    pillLabel: '实时图形渲染管线 · Render Graph',
    hudLabel: '实时图形渲染管线 · RENDER GRAPH',
    nodes: [
      {
        id: 'vbo',
        title: '顶点缓冲',
        subtitle: 'Vertex VBO',
        badge: 'GEOM',
        metric: '1.2M V',
        accent: 'cyan',
        icon: 'box',
        rx: 0.0,
        ry: 0.5,
        isRoot: true,
      },
      {
        id: 'xform',
        title: '几何变换',
        subtitle: 'MVP Stage',
        badge: 'VS',
        metric: '0.6ms',
        accent: 'amber',
        icon: 'cpu',
        rx: 0.25,
        ry: 0.5,
      },
      {
        id: 'shadow',
        title: '阴影贴图',
        subtitle: 'Shadow CSM',
        badge: 'DEPTH',
        metric: '4K Map',
        accent: 'amber',
        icon: 'sun',
        rx: 0.5,
        ry: 0.18,
      },
      {
        id: 'frag',
        title: '片元着色',
        subtitle: 'PBR Shader',
        badge: 'FRAG',
        metric: '2.1ms',
        accent: 'vermilion',
        icon: 'sparkles',
        rx: 0.5,
        ry: 0.82,
      },
      {
        id: 'post',
        title: '色散后处理',
        subtitle: 'Chromatic FX',
        badge: 'POST',
        metric: 'ACES',
        accent: 'cyan',
        icon: 'layers',
        rx: 0.75,
        ry: 0.5,
      },
      {
        id: 'present',
        title: '120FPS 输出',
        subtitle: 'Swapchain',
        badge: 'OUT',
        metric: '8.3ms',
        accent: 'emerald',
        icon: 'monitor',
        rx: 1.0,
        ry: 0.5,
      },
    ],
    edges: [
      { id: 'e-r1', from: 'vbo', to: 'xform' },
      { id: 'e-r2', from: 'xform', to: 'shadow' },
      { id: 'e-r3', from: 'xform', to: 'frag' },
      { id: 'e-r4', from: 'shadow', to: 'post' },
      { id: 'e-r5', from: 'frag', to: 'post' },
      { id: 'e-r6', from: 'post', to: 'present' },
    ],
  },
};

const PAD_X = 24;
const PAD_TOP = 64;
const PAD_BOTTOM = 62;

function getNodeDims(stageW: number, topology: TopologyId): { w: number; h: number } {
  if (stageW < 760) {
    return { w: topology === 'render' ? 122 : 138, h: 78 };
  }
  if (stageW < 1020) {
    return { w: topology === 'render' ? 142 : 156, h: 82 };
  }
  return { w: topology === 'render' ? 156 : 168, h: 86 };
}

function buildLayoutNodes(
  topology: TopologyId,
  stageW: number,
  stageH: number
): GraphNode[] {
  const preset = TOPOLOGIES[topology];
  const { w: nodeW, h: nodeH } = getNodeDims(stageW, topology);
  const usableW = Math.max(10, stageW - PAD_X * 2 - nodeW);
  const usableH = Math.max(10, stageH - PAD_TOP - PAD_BOTTOM - nodeH);

  return preset.nodes.map((bp) => ({
    ...bp,
    x: Math.round(PAD_X + bp.rx * usableW),
    y: Math.round(PAD_TOP + bp.ry * usableH),
  }));
}

function clampNodePosition(
  x: number,
  y: number,
  stageW: number,
  stageH: number,
  nodeW: number,
  nodeH: number
): { x: number; y: number } {
  const minX = 14;
  const maxX = Math.max(minX, stageW - nodeW - 14);
  const minY = 56;
  const maxY = Math.max(minY, stageH - nodeH - 54);
  return {
    x: Math.max(minX, Math.min(maxX, x)),
    y: Math.max(minY, Math.min(maxY, y)),
  };
}

function getEdgeBezier(
  from: GraphNode,
  to: GraphNode,
  nodeW: number,
  nodeH: number
): CubicBezier {
  const x1 = from.x + nodeW;
  const y1 = from.y + nodeH * 0.5;
  const x2 = to.x;
  const y2 = to.y + nodeH * 0.5;

  const dx = x2 - x1;
  const dy = y2 - y1;

  let cx1: number;
  let cy1: number;
  let cx2: number;
  let cy2: number;

  if (dx >= 0) {
    const handle = Math.max(46, Math.min(200, dx * 0.5 + Math.abs(dy) * 0.14));
    cx1 = x1 + handle;
    cy1 = y1;
    cx2 = x2 - handle;
    cy2 = y2;
  } else {
    const handle = Math.max(76, Math.min(220, Math.abs(dx) * 0.45 + 62));
    const dir = dy >= 0 ? 1 : -1;
    const bow = dir * Math.min(82, Math.abs(dx) * 0.2 + 26);
    cx1 = x1 + handle;
    cy1 = y1 + bow * 0.5;
    cx2 = x2 - handle;
    cy2 = y2 - bow * 0.5;
  }

  const chord = Math.hypot(x2 - x1, y2 - y1);
  const poly =
    Math.hypot(cx1 - x1, cy1 - y1) +
    Math.hypot(cx2 - cx1, cy2 - cy1) +
    Math.hypot(x2 - cx2, y2 - cy2);
  const approxLen = Math.max(80, (chord + poly) * 0.5);

  return { x1, y1, cx1, cy1, cx2, cy2, x2, y2, approxLen };
}

function evalCubicBezier(b: CubicBezier, t: number): { x: number; y: number } {
  const u = 1 - t;
  const uu = u * u;
  const tt = t * t;
  return {
    x: uu * u * b.x1 + 3 * uu * t * b.cx1 + 3 * u * tt * b.cx2 + tt * t * b.x2,
    y: uu * u * b.y1 + 3 * uu * t * b.cy1 + 3 * u * tt * b.cy2 + tt * t * b.y2,
  };
}

function renderNodeIcon(icon: NodeIconKey) {
  switch (icon) {
    case 'terminal':
      return <Terminal size={13} />;
    case 'branch':
      return <GitBranch size={13} />;
    case 'code':
      return <Code2 size={13} />;
    case 'eye':
      return <Eye size={13} />;
    case 'shield':
      return <ShieldCheck size={13} />;
    case 'rocket':
      return <Rocket size={13} />;
    case 'box':
      return <Box size={13} />;
    case 'cpu':
      return <Cpu size={13} />;
    case 'sun':
      return <Sun size={13} />;
    case 'sparkles':
      return <Sparkles size={13} />;
    case 'layers':
      return <Layers size={13} />;
    case 'monitor':
      return <Monitor size={13} />;
  }
}

export function CircuitGraph() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nodeElRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const pulseTimersRef = useRef<Map<string, number>>(new Map());
  const dragRef = useRef<DragSession | null>(null);

  const [topology, setTopology] = useState<TopologyId>('agent');
  const [autoStream, setAutoStream] = useState<boolean>(true);
  const [pulseSpeed, setPulseSpeed] = useState<number>(58);
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 1120, h: 560 });
  const [nodes, setNodes] = useState<GraphNode[]>(() => buildLayoutNodes('agent', 1120, 560));
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [frontId, setFrontId] = useState<string | null>(null);
  const [telemetry, setTelemetry] = useState<{ active: number; delivered: number }>({
    active: 0,
    delivered: 0,
  });

  const simRef = useRef({
    inView: true,
    topology: 'agent' as TopologyId,
    autoStream: true,
    pulseSpeed: 58,
    width: 1120,
    height: 560,
    nodeW: 168,
    nodeH: 86,
    hasCustomDrag: false,
    nodes: buildLayoutNodes('agent', 1120, 560),
    packets: [] as PulsePacket[],
    rings: [] as ImpactRing[],
    sparks: [] as PulseSpark[],
    nextWaveId: 1,
    deliveredCount: 0,
    lastAutoSpawn: 0,
    lastTelemetrySync: 0,
    cascadedWaves: new Map<string, { waveId: number; at: number }>(),
  });

  const preset = TOPOLOGIES[topology];
  const nodeDims = useMemo(
    () => getNodeDims(stageSize.w, topology),
    [stageSize.w, topology]
  );

  // Sync live parameters into simulation ref
  simRef.current.topology = topology;
  simRef.current.autoStream = autoStream;
  simRef.current.pulseSpeed = pulseSpeed;
  simRef.current.nodeW = nodeDims.w;
  simRef.current.nodeH = nodeDims.h;

  // Compute port connectivity sets for current topology
  const { incomingSet, outgoingSet } = useMemo(() => {
    const inc = new Set<string>();
    const out = new Set<string>();
    for (const edge of preset.edges) {
      out.add(edge.from);
      inc.add(edge.to);
    }
    return { incomingSet: inc, outgoingSet: out };
  }, [preset.edges]);

  // Trigger crisp DOM ripple glow on a node element without React re-render
  const flashNodeRipple = useCallback((nodeId: string) => {
    const el = nodeElRefs.current.get(nodeId);
    if (!el) return;

    const prevTimer = pulseTimersRef.current.get(nodeId);
    if (prevTimer !== undefined) {
      window.clearTimeout(prevTimer);
    }

    el.classList.remove('is-pulsing');
    // Force reflow so rapid consecutive arrivals restart the ripple cleanly
    void el.offsetWidth;
    el.classList.add('is-pulsing');

    const timer = window.setTimeout(() => {
      el.classList.remove('is-pulsing');
      pulseTimersRef.current.delete(nodeId);
    }, 560);
    pulseTimersRef.current.set(nodeId, timer);
  }, []);

  // Spawn an expanding ring + spark burst on Canvas at a specific point
  const spawnImpactBurst = useCallback(
    (x: number, y: number, accent: AccentKey, intense = false) => {
      const sim = simRef.current;
      const { rgb } = ACCENT_PALETTE[accent];

      if (sim.rings.length < 48) {
        sim.rings.push({
          x,
          y,
          radius: 4,
          maxRadius: intense ? 42 : 28,
          alpha: intense ? 0.95 : 0.78,
          rgb,
        });
      }

      const sparkCount = intense ? 9 : 5;
      for (let i = 0; i < sparkCount; i++) {
        if (sim.sparks.length >= 120) break;
        const angle = (Math.PI * 2 * i) / sparkCount + (Math.random() - 0.5) * 0.5;
        const spd = (intense ? 1.8 : 1.2) + Math.random() * 2.2;
        sim.sparks.push({
          x,
          y,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          life: 1,
          rgb,
        });
      }
    },
    []
  );

  // Emit data packets from any node along all outgoing edges
  const emitFromNode = useCallback(
    (sourceNodeId: string, existingWaveId?: number) => {
      const sim = simRef.current;
      const currentPreset = TOPOLOGIES[sim.topology];
      const sourceNode = sim.nodes.find((n) => n.id === sourceNodeId);
      if (!sourceNode) return;

      const waveId = existingWaveId ?? sim.nextWaveId++;
      const outEdges = currentPreset.edges.filter((e) => e.from === sourceNodeId);
      const { hex, rgb } = ACCENT_PALETTE[sourceNode.accent];

      flashNodeRipple(sourceNodeId);

      if (outEdges.length === 0) {
        // Terminal sink node: trigger an output completion beacon burst
        spawnImpactBurst(
          sourceNode.x + sim.nodeW,
          sourceNode.y + sim.nodeH * 0.5,
          sourceNode.accent,
          true
        );
        return;
      }

      spawnImpactBurst(
        sourceNode.x + sim.nodeW,
        sourceNode.y + sim.nodeH * 0.5,
        sourceNode.accent,
        false
      );

      for (const edge of outEdges) {
        if (sim.packets.length >= 72) {
          sim.packets.shift();
        }
        sim.packets.push({
          edgeId: edge.id,
          fromId: edge.from,
          toId: edge.to,
          t: 0,
          color: hex,
          rgb,
          waveId,
        });
      }
    },
    [flashNodeRipple, spawnImpactBurst]
  );

  // Fire a pulse wave from root node(s) of the active topology
  const triggerRootPulse = useCallback(() => {
    const sim = simRef.current;
    const currentPreset = TOPOLOGIES[sim.topology];
    const waveId = sim.nextWaveId++;
    const roots = currentPreset.nodes.filter((n) => n.isRoot);
    const targets = roots.length > 0 ? roots : currentPreset.nodes.slice(0, 1);
    for (const root of targets) {
      emitFromNode(root.id, waveId);
    }
  }, [emitFromNode]);

  // Switch topology preset
  const handleSelectTopology = (nextTopology: TopologyId) => {
    if (nextTopology === topology) return;
    const sim = simRef.current;
    const nextNodes = buildLayoutNodes(nextTopology, sim.width, sim.height);
    const nextDims = getNodeDims(sim.width, nextTopology);

    sim.topology = nextTopology;
    sim.nodeW = nextDims.w;
    sim.nodeH = nextDims.h;
    sim.nodes = nextNodes;
    sim.packets = [];
    sim.rings = [];
    sim.sparks = [];
    sim.cascadedWaves.clear();
    sim.hasCustomDrag = false;
    sim.lastAutoSpawn = 0;

    setTopology(nextTopology);
    setNodes(nextNodes);
    setDraggingId(null);
    setHoveredId(null);

    // Fire an immediate welcome pulse wave on the newly selected graph
    window.setTimeout(() => {
      triggerRootPulse();
    }, 60);
  };

  // Reset node layout cleanly
  const handleResetLayout = () => {
    const sim = simRef.current;
    const freshNodes = buildLayoutNodes(sim.topology, sim.width, sim.height);
    sim.nodes = freshNodes;
    sim.hasCustomDrag = false;
    setNodes(freshNodes);
    triggerRootPulse();
  };

  // Auto-pause animation loop via IntersectionObserver
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        simRef.current.inView = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Clean up ripple timers on unmount
  useEffect(() => {
    const timers = pulseTimersRef.current;
    return () => {
      for (const timer of timers.values()) {
        window.clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  // ResizeObserver for stage & HiDPI canvas + responsive node layout clamping
  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let initialized = false;

    const syncSize = () => {
      const rect = stage.getBoundingClientRect();
      const w = Math.max(320, Math.round(rect.width));
      const h = Math.max(320, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const sim = simRef.current;
      const prevW = sim.width;
      const prevH = sim.height;
      const dims = getNodeDims(w, sim.topology);

      sim.width = w;
      sim.height = h;
      sim.nodeW = dims.w;
      sim.nodeH = dims.h;
      setStageSize({ w, h });

      if (!initialized || !sim.hasCustomDrag) {
        initialized = true;
        const laidOut = buildLayoutNodes(sim.topology, w, h);
        sim.nodes = laidOut;
        setNodes(laidOut);
      } else if (prevW > 0 && prevH > 0) {
        const scaleX = w / prevW;
        const scaleY = h / prevH;
        const scaled = sim.nodes.map((n) => {
          const clamped = clampNodePosition(
            n.x * scaleX,
            n.y * scaleY,
            w,
            h,
            dims.w,
            dims.h
          );
          return { ...n, x: Math.round(clamped.x), y: Math.round(clamped.y) };
        });
        sim.nodes = scaled;
        setNodes(scaled);
      }
    };

    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(stage);

    return () => ro.disconnect();
  }, []);

  // Main 60fps Canvas Data-Packet Pulse & Cascade Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastNow = performance.now();

    // Launch initial pulse immediately when mounted
    const initTimer = window.setTimeout(() => {
      triggerRootPulse();
    }, 180);

    const frame = (now: number) => {
      const sim = simRef.current;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) * 0.001));
      lastNow = now;

      if (sim.inView) {
        const { width: w, height: h, nodeW, nodeH } = sim;
        const currentPreset = TOPOLOGIES[sim.topology];

        // Speed factor from slider (15..100 -> 130..520 px/sec)
        const speedNorm = sim.pulseSpeed / 100;
        const pxPerSec = 135 + speedNorm * 395;

        // Auto-pulse stream cadence
        const autoIntervalMs = 2350 - speedNorm * 1350;
        if (sim.autoStream && now - sim.lastAutoSpawn >= autoIntervalMs) {
          sim.lastAutoSpawn = now;
          triggerRootPulse();
        }

        // Map nodes by id for O(1) lookup
        const nodeById = new Map<string, GraphNode>();
        for (let i = 0; i < sim.nodes.length; i++) {
          const n = sim.nodes[i];
          nodeById.set(n.id, n);
        }

        // Clear transparent pulse canvas
        ctx.clearRect(0, 0, w, h);

        // Advance and render packets along live cubic-Bezier paths
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';

        for (let i = sim.packets.length - 1; i >= 0; i--) {
          const pkt = sim.packets[i];
          const fromNode = nodeById.get(pkt.fromId);
          const toNode = nodeById.get(pkt.toId);
          if (!fromNode || !toNode) {
            sim.packets.splice(i, 1);
            continue;
          }

          const bez = getEdgeBezier(fromNode, toNode, nodeW, nodeH);
          const stepT = (pxPerSec * dt) / bez.approxLen;
          pkt.t += stepT;

          if (pkt.t >= 1) {
            // Packet arrived at downstream node
            sim.packets.splice(i, 1);
            sim.deliveredCount += 1;

            const isSink = !currentPreset.edges.some((e) => e.from === pkt.toId);
            spawnImpactBurst(bez.x2, bez.y2, toNode.accent, isSink);
            flashNodeRipple(toNode.id);

            // Cascade onward (deduplicate simultaneous fan-in arrivals of the same wave)
            if (!isSink) {
              const prevCascade = sim.cascadedWaves.get(toNode.id);
              const isSameBurst =
                prevCascade !== undefined &&
                prevCascade.waveId === pkt.waveId &&
                now - prevCascade.at < 150;

              if (!isSameBurst) {
                sim.cascadedWaves.set(toNode.id, { waveId: pkt.waveId, at: now });
                emitFromNode(toNode.id, pkt.waveId);
              }
            }
            continue;
          }

          const [r, g, b] = pkt.rgb;

          // 1. Glowing tapered comet trail right along the Bezier wire
          const trailSpan = 0.24;
          const tailStart = Math.max(0, pkt.t - trailSpan);
          const segments = 12;

          let prevPt = evalCubicBezier(bez, tailStart);
          for (let s = 1; s <= segments; s++) {
            const frac = s / segments;
            const st = tailStart + (pkt.t - tailStart) * frac;
            const pt = evalCubicBezier(bez, st);

            ctx.beginPath();
            ctx.moveTo(prevPt.x, prevPt.y);
            ctx.lineTo(pt.x, pt.y);
            ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${(frac * frac * 0.78).toFixed(3)})`;
            ctx.lineWidth = 1.4 + frac * 3.8;
            ctx.lineCap = 'round';
            ctx.stroke();

            prevPt = pt;
          }

          // 2. Luminous radial bloom aura around packet head
          const head = evalCubicBezier(bez, pkt.t);
          const glow = ctx.createRadialGradient(head.x, head.y, 1, head.x, head.y, 18);
          glow.addColorStop(0, `rgba(255, 255, 255, 0.95)`);
          glow.addColorStop(0.28, `rgba(${r}, ${g}, ${b}, 0.85)`);
          glow.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(head.x, head.y, 18, 0, Math.PI * 2);
          ctx.fill();

          // 3. Crisp incandescent core
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(head.x, head.y, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }

        // Advance and render arrival shockwave rings
        for (let i = sim.rings.length - 1; i >= 0; i--) {
          const ring = sim.rings[i];
          ring.radius += (ring.maxRadius - ring.radius) * Math.min(1, dt * 8.5) + dt * 16;
          ring.alpha -= dt * 1.95;
          if (ring.alpha <= 0.02) {
            sim.rings.splice(i, 1);
            continue;
          }
          const [r, g, b] = ring.rgb;
          ctx.beginPath();
          ctx.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${ring.alpha.toFixed(3)})`;
          ctx.lineWidth = 1.75 * ring.alpha + 0.5;
          ctx.stroke();
        }

        // Advance and render micro arrival sparks
        for (let i = sim.sparks.length - 1; i >= 0; i--) {
          const sp = sim.sparks[i];
          sp.x += sp.vx;
          sp.y += sp.vy;
          sp.vx *= 0.93;
          sp.vy *= 0.93;
          sp.life -= dt * 2.4;
          if (sp.life <= 0.03) {
            sim.sparks.splice(i, 1);
            continue;
          }
          const [r, g, b] = sp.rgb;
          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${sp.life.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, 1.5 * sp.life + 0.5, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();

        // Sync HUD telemetry gently (~6Hz) only when values change
        if (now - sim.lastTelemetrySync > 160) {
          sim.lastTelemetrySync = now;
          const activeNow = sim.packets.length;
          const deliveredNow = sim.deliveredCount;
          setTelemetry((prev) =>
            prev.active === activeNow && prev.delivered === deliveredNow
              ? prev
              : { active: activeNow, delivered: deliveredNow }
          );
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      window.clearTimeout(initTimer);
      cancelAnimationFrame(rafId);
    };
  }, [emitFromNode, flashNodeRipple, spawnImpactBurst, triggerRootPulse]);

  // Smooth per-node pointer capture drag & click-to-pulse handlers
  const handleNodePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    node: GraphNode
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);

    setFrontId(node.id);
    dragRef.current = {
      nodeId: node.id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startNodeX: node.x,
      startClientY: e.clientY,
      startNodeY: node.y,
      moved: false,
    };
  };

  const handleNodePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;

    if (!drag.moved && Math.hypot(dx, dy) > 4) {
      drag.moved = true;
      simRef.current.hasCustomDrag = true;
      setDraggingId(drag.nodeId);
    }

    if (!drag.moved) return;

    const sim = simRef.current;
    const clamped = clampNodePosition(
      drag.startNodeX + dx,
      drag.startNodeY + dy,
      sim.width,
      sim.height,
      sim.nodeW,
      sim.nodeH
    );

    const nextNodes = sim.nodes.map((n) =>
      n.id === drag.nodeId ? { ...n, x: clamped.x, y: clamped.y } : n
    );
    sim.nodes = nextNodes;
    setNodes(nextNodes);
  };

  const handleNodePointerUp = (
    e: React.PointerEvent<HTMLDivElement>,
    cancelled = false
  ) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const wasClick = !cancelled && !drag.moved;
    const targetId = drag.nodeId;
    dragRef.current = null;
    setDraggingId(null);

    if (wasClick) {
      emitFromNode(targetId);
    }
  };

  const handleNodeKeyDown = (e: React.KeyboardEvent<HTMLDivElement>, nodeId: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      emitFromNode(nodeId);
    }
  };

  const nodeMap = useMemo(() => {
    const map = new Map<string, GraphNode>();
    for (const n of nodes) map.set(n.id, n);
    return map;
  }, [nodes]);

  const activeFocusId = draggingId ?? hoveredId;
  const speedMultiplier = (0.35 + (pulseSpeed / 100) * 1.85).toFixed(1);

  return (
    <section ref={sectionRef} id="circuit" className="circuit-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 23 / 可视化节点编排与脉冲拓扑 · NODE PULSE GRAPH
            </div>
            <h2 className="specimen-title">
              可拖拽节点电路拓扑 <span className="serif-italic">Node Circuit</span>
            </h2>
          </div>
          <p className="specimen-desc">
            融合 HTML 磨砂玻璃节点、SVG 实时三次贝塞尔线缆与 HiDPI Canvas 光束脉冲引擎：任意拖拽节点重构连线弧度，点击节点或发射脉冲即可沿拓扑链路级联点亮全网。
          </p>
        </div>

        <div className="circuit-toolbar">
          <div className="mode-pills" role="tablist" aria-label="拓扑结构预设">
            {(['agent', 'render'] as TopologyId[]).map((id) => {
              const item = TOPOLOGIES[id];
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={topology === id}
                  className={`mode-pill ${topology === id ? 'active' : ''}`}
                  onClick={() => handleSelectTopology(id)}
                >
                  {item.pillLabel}
                </button>
              );
            })}
          </div>

          <div className="circuit-controls-group">
            <button type="button" className="shockwave-btn" onClick={triggerRootPulse}>
              <Zap size={12} />
              发射数据脉冲
            </button>

            <button
              type="button"
              className={`dock-icon-btn ${autoStream ? 'stream-on' : ''}`}
              aria-pressed={autoStream}
              onClick={() => setAutoStream((prev) => !prev)}
            >
              <Radio size={13} />
              <span className="circuit-stream-dot" aria-hidden="true" />
              {autoStream ? '自动脉冲流：开' : '自动脉冲流：关'}
            </button>

            <label className="slider-field circuit-slider-box">
              <span>脉冲流速</span>
              <input
                type="range"
                min={15}
                max={100}
                step={1}
                value={pulseSpeed}
                onChange={(e) => setPulseSpeed(Number(e.target.value))}
                aria-label="脉冲流速"
              />
              <span className="circuit-slider-val">{speedMultiplier}x</span>
            </label>

            <button type="button" className="dock-icon-btn" onClick={handleResetLayout}>
              <RotateCcw size={13} />
              重置节点布局
            </button>
          </div>
        </div>

        <div
          ref={stageRef}
          className={`circuit-stage ${draggingId ? 'is-dragging' : ''}`}
        >
          {/* SVG Glowing Cubic-Bezier Cable Layer */}
          <svg
            className="circuit-svg"
            viewBox={`0 0 ${stageSize.w} ${stageSize.h}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              {preset.edges.map((edge) => {
                const from = nodeMap.get(edge.from);
                const to = nodeMap.get(edge.to);
                if (!from || !to) return null;
                const bez = getEdgeBezier(from, to, nodeDims.w, nodeDims.h);
                const c1 = ACCENT_PALETTE[from.accent].hex;
                const c2 = ACCENT_PALETTE[to.accent].hex;
                return (
                  <linearGradient
                    key={`grad-${edge.id}`}
                    id={`circuit-grad-${edge.id}`}
                    gradientUnits="userSpaceOnUse"
                    x1={bez.x1}
                    y1={bez.y1}
                    x2={Math.abs(bez.x2 - bez.x1) < 1 && Math.abs(bez.y2 - bez.y1) < 1 ? bez.x2 + 1 : bez.x2}
                    y2={bez.y2}
                  >
                    <stop offset="0%" stopColor={c1} stopOpacity="0.88" />
                    <stop offset="100%" stopColor={c2} stopOpacity="0.88" />
                  </linearGradient>
                );
              })}
            </defs>

            {preset.edges.map((edge) => {
              const from = nodeMap.get(edge.from);
              const to = nodeMap.get(edge.to);
              if (!from || !to) return null;

              const bez = getEdgeBezier(from, to, nodeDims.w, nodeDims.h);
              const d = `M ${bez.x1.toFixed(1)} ${bez.y1.toFixed(1)} C ${bez.cx1.toFixed(
                1
              )} ${bez.cy1.toFixed(1)}, ${bez.cx2.toFixed(1)} ${bez.cy2.toFixed(
                1
              )}, ${bez.x2.toFixed(1)} ${bez.y2.toFixed(1)}`;

              const isConnected =
                activeFocusId !== null &&
                (edge.from === activeFocusId || edge.to === activeFocusId);
              const isDimmed = activeFocusId !== null && !isConnected;

              return (
                <g
                  key={edge.id}
                  className={`circuit-wire-group ${
                    isConnected ? 'is-highlighted' : ''
                  } ${isDimmed ? 'is-dimmed' : ''}`}
                >
                  <path d={d} className="circuit-wire-casing" />
                  <path
                    d={d}
                    className="circuit-wire-base"
                    style={
                      isConnected
                        ? { stroke: `url(#circuit-grad-${edge.id})` }
                        : undefined
                    }
                  />
                  <path
                    d={d}
                    className="circuit-wire-flow"
                    stroke={`url(#circuit-grad-${edge.id})`}
                  />
                </g>
              );
            })}
          </svg>

          {/* HiDPI Canvas Data-Packet & Impact Spark Layer */}
          <canvas ref={canvasRef} className="circuit-canvas" aria-hidden="true" />

          {/* HTML Draggable Glass Node Layer */}
          <div className="circuit-nodes-layer">
            {nodes.map((node) => {
              const isDragged = draggingId === node.id;
              const isFront = frontId === node.id || isDragged;
              const hasIn = incomingSet.has(node.id);
              const hasOut = outgoingSet.has(node.id);

              return (
                <div
                  key={node.id}
                  ref={(el) => {
                    if (el) {
                      nodeElRefs.current.set(node.id, el);
                    } else {
                      nodeElRefs.current.delete(node.id);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  aria-label={`${node.title} (${node.subtitle})，拖拽移动位置，点击发射数据脉冲`}
                  className={`circuit-node accent-${node.accent} ${
                    isDragged ? 'is-dragging' : ''
                  }`}
                  style={{
                    width: nodeDims.w,
                    height: nodeDims.h,
                    transform: `translate3d(${node.x}px, ${node.y}px, 0)`,
                    zIndex: isDragged ? 30 : isFront ? 15 : 6,
                  }}
                  onPointerDown={(e) => handleNodePointerDown(e, node)}
                  onPointerMove={handleNodePointerMove}
                  onPointerUp={(e) => handleNodePointerUp(e, false)}
                  onPointerCancel={(e) => handleNodePointerUp(e, true)}
                  onPointerEnter={() => setHoveredId(node.id)}
                  onPointerLeave={() =>
                    setHoveredId((prev) => (prev === node.id ? null : prev))
                  }
                  onKeyDown={(e) => handleNodeKeyDown(e, node.id)}
                >
                  {hasIn && <span className="circuit-port circuit-port-in" aria-hidden="true" />}
                  {hasOut && <span className="circuit-port circuit-port-out" aria-hidden="true" />}

                  <div className="circuit-node-top">
                    <span className="circuit-node-icon" aria-hidden="true">
                      {renderNodeIcon(node.icon)}
                    </span>
                    <span className="circuit-node-badge">{node.badge}</span>
                  </div>

                  <div className="circuit-node-body">
                    <div className="circuit-node-title">{node.title}</div>
                    <div className="circuit-node-meta">
                      <span className="circuit-node-sub">{node.subtitle}</span>
                      <span className="circuit-node-stat">{node.metric}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Stage Telemetry HUD */}
          <div className="circuit-hud-top">
            <span className="circuit-chip">
              <span
                className={`circuit-chip-dot ${topology === 'render' ? 'amber' : ''}`}
              />
              {preset.hudLabel} · 拖拽移动节点 / 点击节点发射脉冲
            </span>
            <span className="circuit-chip">
              <Zap size={12} color="#ff5b37" />
              在途脉冲 {telemetry.active} · 累计到达 {telemetry.delivered} ·{' '}
              {preset.nodes.length} 节点 / {preset.edges.length} 链路
            </span>
          </div>

          <div className="circuit-hud-bottom">
            <span className="circuit-chip">
              CUBIC BEZIER GRAPH · SVG WIRE + HIDPI CANVAS PULSE · POINTER CAPTURE
            </span>
            <span className="circuit-chip">
              青蓝 输入/后处理 · 琥珀 路由/几何 · 朱红 核心算力 · 翠绿 终态输出
            </span>
          </div>
        </div>

        <div className="circuit-hint-row">
          <span>
            小技巧：按住任意玻璃节点拖拽（甚至拖到上游节点左侧形成回环），相连的三次贝塞尔线缆与飞行脉冲都会 60fps 实时自适应弯曲！
          </span>
          <span>
            轻点任意中间节点可局部注入脉冲波，观察并行分支汇合与下游涟漪级联点亮效果。
          </span>
        </div>
      </div>
    </section>
  );
}
