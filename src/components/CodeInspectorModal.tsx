import { useEffect, useMemo, useState } from 'react';
import { Bot, Check, Code2, Copy, Download, X } from 'lucide-react';
import { buildAgentPrompt, SPECIMEN_SOURCES } from '../lib/specimenCodeRegistry';
import './CodeInspectorModal.css';

type TabKey = 'agent' | 'tsx' | 'css' | 'extra';

export interface CodeInspectorMeta {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  category: string;
}

export function CodeInspectorModal({
  meta,
  onClose,
}: {
  meta: CodeInspectorMeta | null;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<TabKey>('agent');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    setTab('agent');
    setCopiedKey(null);
  }, [meta?.id]);

  useEffect(() => {
    if (!meta) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [meta, onClose]);

  const bundle = meta ? SPECIMEN_SOURCES[meta.id] : null;

  const agentPrompt = useMemo(() => {
    if (!meta) return '';
    return buildAgentPrompt(meta);
  }, [meta]);

  if (!meta || !bundle) return null;

  const activeContent =
    tab === 'agent'
      ? agentPrompt
      : tab === 'tsx'
        ? bundle.tsx.trim()
        : tab === 'css'
          ? bundle.css.trim()
          : bundle.extraFile?.content.trim() ?? '';

  const lineCount = activeContent.split('\n').length;

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback for file:// environments where navigator.clipboard may be restricted
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 2000);
  };

  const downloadPromptMd = () => {
    const blob = new Blob([agentPrompt], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${meta.code}-${bundle.componentName}-agent-prompt.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="agent-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`${meta.title} AI Agent 引用代码`}
      onClick={onClose}
    >
      <div className="agent-modal" onClick={(e) => e.stopPropagation()}>
        <div className="agent-modal-head">
          <div className="agent-modal-title-group">
            <div className="agent-modal-title">
              <Bot size={17} color="#ff5b37" />
              <span>
                {meta.code} {meta.title}
              </span>
            </div>
            <div className="agent-modal-sub">
              组件名：{bundle.componentName} · 依赖：{bundle.dependencies.join(', ')} · 可直接粘贴给 Cursor / Claude Code / Antigravity / Codex 复用
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button
              type="button"
              className="shockwave-btn"
              onClick={() => copyText(agentPrompt, 'agent-quick')}
            >
              {copiedKey === 'agent-quick' ? <Check size={13} /> : <Copy size={13} />}
              {copiedKey === 'agent-quick' ? '已复制 Agent 引用包！' : '一键复制给 Agent'}
            </button>
            <button
              type="button"
              className="dock-icon-btn"
              onClick={downloadPromptMd}
              title="下载为 .md 文件发给其他开发者或拖入 Agent"
            >
              <Download size={13} />
              导出 .md
            </button>
            <button
              type="button"
              className="dock-icon-btn"
              onClick={onClose}
              aria-label="关闭代码弹窗"
            >
              <X size={14} />
            </button>
          </div>
        </div>

        <div className="agent-modal-tabs">
          <div className="agent-tab-list" role="tablist" aria-label="代码视图切换">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'agent'}
              className={`agent-tab-btn ${tab === 'agent' ? 'active' : ''}`}
              onClick={() => setTab('agent')}
            >
              AI Agent 完整提示词（推荐）
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'tsx'}
              className={`agent-tab-btn ${tab === 'tsx' ? 'active' : ''}`}
              onClick={() => setTab('tsx')}
            >
              {bundle.fileName}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'css'}
              className={`agent-tab-btn ${tab === 'css' ? 'active' : ''}`}
              onClick={() => setTab('css')}
            >
              {bundle.cssFileName}
            </button>
            {bundle.extraFile && (
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'extra'}
                className={`agent-tab-btn ${tab === 'extra' ? 'active' : ''}`}
                onClick={() => setTab('extra')}
              >
                {bundle.extraFile.label}
              </button>
            )}
          </div>

          <button
            type="button"
            className="dock-icon-btn"
            onClick={() => copyText(activeContent, `tab-${tab}`)}
          >
            {copiedKey === `tab-${tab}` ? <Check size={12} /> : <Code2 size={12} />}
            {copiedKey === `tab-${tab}` ? '已复制当前标签内容' : '复制当前标签'}
          </button>
        </div>

        <div className="agent-modal-body">
          <pre className="agent-code-pre">
            <code>{activeContent}</code>
          </pre>
        </div>

        <div className="agent-modal-foot">
          <span>
            共 {lineCount} 行 · {(activeContent.length / 1024).toFixed(1)} KB · 已兼容本地 file:// 一键复制
          </span>
          <span>提示：点右上角「一键复制给 Agent」后，直接粘贴给任意编程 AI 即可复刻进目标项目</span>
        </div>
      </div>
    </div>
  );
}
