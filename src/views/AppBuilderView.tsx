import React, { useEffect, useState } from 'react';
import {
  Bug,
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  FileCode2,
  FlaskConical,
  HelpCircle,
  Loader2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  deleteProject,
  loadProjectFiles,
  saveGeneratedProject,
  updateProjectFileContent,
  type GeneratedAppFileDoc,
  type GeneratedAppProjectDoc,
} from '../lib/firestoreStore';
import { MarkdownBlock } from '../components/MarkdownBlock';
import type { AppBuilderResult, AppInspectResult } from '../shared/schemas';

interface AppBuilderViewProps {
  uid: string;
  projects: GeneratedAppProjectDoc[];
}

const STACK_OPTIONS = [
  'TypeScript + React + Express',
  'HTML + CSS + Vanilla JS',
  'Node.js + Express + REST API',
  'Python + FastAPI',
  'TypeScript CLI Tool + Vitest',
];

const BUILDER_PRESETS = [
  {
    label: 'Focus Timer Web App',
    stack: 'HTML + CSS + Vanilla JS',
    prompt:
      'Build a responsive dark-mode Pomodoro & session timer web app in index.html, styles.css, and app.js with audio chime and task list.',
  },
  {
    label: 'Task Queue REST API',
    stack: 'Node.js + Express + REST API',
    prompt:
      'Build a RESTful task queue service with Zod validation, rate limiting, in-memory job retry, and Vitest integration tests.',
  },
  {
    label: 'Metrics Dashboard',
    stack: 'TypeScript + React + Express',
    prompt:
      'Build a full-stack telemetry monitor with TypeScript, Express API endpoints, and React chart cards.',
  },
];

function buildSandboxedHtml(files: GeneratedAppFileDoc[]): string | null {
  const htmlFile =
    files.find((f) => f.path.toLowerCase().endsWith('index.html')) ??
    files.find((f) => f.path.toLowerCase().endsWith('.html'));
  if (!htmlFile) return null;

  let html = htmlFile.content;
  const cssFiles = files.filter((f) => f.path.toLowerCase().endsWith('.css'));
  const jsFiles = files.filter((f) => f.path.toLowerCase().endsWith('.js'));

  const styleBlock = cssFiles.map((f) => `<style>\n${f.content}\n</style>`).join('\n');
  const scriptBlock = jsFiles.map((f) => `<script>\n${f.content}\n</script>`).join('\n');

  if (styleBlock) {
    html = html.includes('</head>')
      ? html.replace('</head>', `${styleBlock}\n</head>`)
      : `${styleBlock}\n${html}`;
  }
  if (scriptBlock) {
    html = html.includes('</body>')
      ? html.replace('</body>', `${scriptBlock}\n</body>`)
      : `${html}\n${scriptBlock}`;
  }
  return html;
}

export const AppBuilderView: React.FC<AppBuilderViewProps> = ({ uid, projects }) => {
  const [prompt, setPrompt] = useState('');
  const [stack, setStack] = useState(STACK_OPTIONS[0]);
  const [generating, setGenerating] = useState(false);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [files, setFiles] = useState<GeneratedAppFileDoc[]>([]);
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'code' | 'preview'>('code');
  const [inspecting, setInspecting] = useState<'explain' | 'test' | 'debug' | null>(null);
  const [debugPrompt, setDebugPrompt] = useState('');
  const [inspectResult, setInspectResult] = useState<AppInspectResult | null>(null);
  const [appliedPatches, setAppliedPatches] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null;
  const activeFile = files.find((f) => f.id === selectedFileId) ?? files[0] ?? null;
  const previewHtml = buildSandboxedHtml(files);

  useEffect(() => {
    if (!activeProjectId && projects.length > 0) {
      setActiveProjectId(projects[0].id);
    }
  }, [activeProjectId, projects]);

  useEffect(() => {
    if (!activeProjectId) {
      setFiles([]);
      setSelectedFileId(null);
      return;
    }
    let cancelled = false;
    loadProjectFiles(uid, activeProjectId)
      .then((loaded) => {
        if (!cancelled) {
          setFiles(loaded);
          setSelectedFileId(loaded[0]?.id ?? null);
          setInspectResult(null);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load project files.');
      });
    return () => {
      cancelled = true;
    };
  }, [uid, activeProjectId]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (prompt.trim().length < 10 || generating) return;
    setGenerating(true);
    setError(null);
    setInspectResult(null);

    try {
      const generated = await apiRequest<AppBuilderResult>('/api/builder/generate', {
        prompt: prompt.trim(),
        stack,
      });
      const projId = await saveGeneratedProject(uid, generated);
      setActiveProjectId(projId);
      setPrompt('');
      const loaded = await loadProjectFiles(uid, projId);
      setFiles(loaded);
      setSelectedFileId(loaded[0]?.id ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Project generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  const handleInspect = async (action: 'explain' | 'test' | 'debug') => {
    if (files.length === 0 || inspecting) return;
    setInspecting(action);
    setError(null);
    try {
      const res = await apiRequest<AppInspectResult>('/api/builder/inspect', {
        action,
        files: files.map((f) => ({
          path: f.path,
          language: f.language,
          content: f.content,
        })),
        prompt: debugPrompt.trim() || undefined,
      });
      setInspectResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Code inspection failed.');
    } finally {
      setInspecting(null);
    }
  };

  const handleApplyPatch = async (patch: { path: string; updatedContent: string }) => {
    if (!activeProjectId) return;
    const target = files.find((f) => f.path === patch.path);
    if (!target) return;
    await updateProjectFileContent(uid, activeProjectId, target.id, patch.updatedContent);
    setFiles((prev) =>
      prev.map((f) => (f.id === target.id ? { ...f, content: patch.updatedContent } : f)),
    );
    setAppliedPatches((prev) => ({ ...prev, [patch.path]: true }));
  };

  const handleDownloadBundle = () => {
    if (!activeProject || files.length === 0) return;
    const bundle = [
      `# ${activeProject.title}`,
      `Stack: ${activeProject.stack}`,
      '',
      activeProject.architectureNotes,
      '',
      ...files.map((f) => `## ${f.path}\n\`\`\`${f.language}\n${f.content}\n\`\`\`\n`),
    ].join('\n');

    const blob = new Blob([bundle], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeProject.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="border-b border-slate-800/80 pb-5">
        <h1 className="font-display text-2xl font-semibold text-white">
          AI Application Builder
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Generate multi-file project source code, inspect architecture, synthesize tests, and
          debug with real file patches.
        </p>
      </div>

      {/* Generator Prompt */}
      <form
        onSubmit={handleGenerate}
        className="p-5 rounded-xl bg-[#0C1220] border border-slate-800/80 space-y-4"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-8">
            <label className="block text-xs text-slate-400 mb-1.5" htmlFor="builder-prompt">
              Application Specification
            </label>
            <input
              id="builder-prompt"
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g., Build a RESTful task queue service with rate limiting, Zod validation, and unit tests."
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#060911] border border-slate-800 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
            />
          </div>
          <div className="lg:col-span-4 flex flex-col justify-end">
            <label className="block text-xs text-slate-400 mb-1.5" htmlFor="builder-stack">
              Target Stack
            </label>
            <div className="flex gap-2">
              <select
                id="builder-stack"
                value={stack}
                onChange={(e) => setStack(e.target.value)}
                className="flex-1 px-3 py-2.5 rounded-lg bg-[#060911] border border-slate-800 text-sm text-slate-100 focus:outline-none focus:border-cyan-500"
              >
                {STACK_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={generating || prompt.trim().length < 10}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white text-sm font-medium transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {generating ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>{generating ? 'Building...' : 'Build App'}</span>
              </button>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-[11px] text-slate-500">Templates:</span>
          {BUILDER_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setPrompt(preset.prompt);
                setStack(preset.stack);
              }}
              className="px-2.5 py-1 rounded bg-[#060911] border border-slate-800 hover:border-cyan-500/40 text-[11px] text-slate-300 hover:text-cyan-300 transition-colors cursor-pointer"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </form>

      {error && (
        <div className="p-3.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
          {error}
        </div>
      )}

      {/* Workspace Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Saved Projects & File Explorer */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="p-4 rounded-xl bg-[#0C1220] border border-slate-800/80 space-y-3">
            <h2 className="font-display text-sm font-semibold text-white">
              Saved Projects ({projects.length})
            </h2>
            {projects.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">
                Generate a project above to inspect its files and tests.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {projects.map((proj) => (
                  <div
                    key={proj.id}
                    className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border transition-colors ${
                      proj.id === activeProjectId
                        ? 'bg-cyan-500/10 border-cyan-500/35 text-white'
                        : 'border-transparent hover:bg-slate-800/40 text-slate-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveProjectId(proj.id)}
                      className="flex-1 text-left min-w-0 cursor-pointer"
                    >
                      <div className="text-xs font-medium truncate">{proj.title}</div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {proj.stack} · {proj.fileCount} files
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (activeProjectId === proj.id) setActiveProjectId(null);
                        void deleteProject(uid, proj.id);
                      }}
                      aria-label={`Delete ${proj.title}`}
                      className="p-1 text-slate-500 hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {activeProject && (
            <div className="p-4 rounded-xl bg-[#0C1220] border border-slate-800/80 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-300">Project Files</h3>
                <button
                  type="button"
                  onClick={handleDownloadBundle}
                  className="inline-flex items-center gap-1 text-xs text-cyan-400 hover:text-cyan-300 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export</span>
                </button>
              </div>
              <div className="space-y-1">
                {files.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSelectedFileId(f.id)}
                    className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-xs font-mono transition-colors cursor-pointer ${
                      activeFile?.id === f.id
                        ? 'bg-blue-600/20 text-cyan-300 border border-blue-500/30'
                        : 'text-slate-300 hover:bg-slate-800/50'
                    }`}
                  >
                    <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{f.path}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>

        {/* Code Viewer & Explain / Test / Debug Console */}
        <section className="lg:col-span-8 space-y-4">
          {activeProject && activeFile ? (
            <>
              <div className="rounded-xl bg-[#0C1220] border border-slate-800/80 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-800/80 bg-[#090E1A] flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2 min-w-0">
                    <Code2 className="w-4 h-4 text-cyan-400 shrink-0" />
                    <span className="text-xs font-mono text-white truncate">
                      {activeFile.path}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {previewHtml && (
                      <div className="flex items-center gap-1 p-0.5 rounded-md bg-[#060911] border border-slate-800">
                        <button
                          type="button"
                          onClick={() => setViewMode('code')}
                          className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer ${
                            viewMode === 'code'
                              ? 'bg-slate-800 text-white'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          Code
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewMode('preview')}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer ${
                            viewMode === 'preview'
                              ? 'bg-cyan-500/20 text-cyan-300'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          <Eye className="w-3 h-3" />
                          <span>Preview</span>
                        </button>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(activeFile.content);
                        setCopied(true);
                        setTimeout(() => setCopied(false), 1500);
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-800 text-xs text-slate-200 hover:text-cyan-300 cursor-pointer"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-cyan-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copied ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>
                {viewMode === 'preview' && previewHtml ? (
                  <iframe
                    title={`${activeProject.title} sandbox preview`}
                    sandbox="allow-scripts"
                    srcDoc={previewHtml}
                    className="w-full h-[420px] bg-white"
                  />
                ) : (
                  <pre className="p-4 overflow-x-auto max-h-[420px] text-xs font-mono text-slate-200 leading-relaxed bg-[#060911]">
                    <code>{activeFile.content}</code>
                  </pre>
                )}
              </div>

              {/* Explain / Test / Debug Toolbar */}
              <div className="p-4 rounded-xl bg-[#0C1220] border border-slate-800/80 space-y-3">
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={debugPrompt}
                    onChange={(e) => setDebugPrompt(e.target.value)}
                    placeholder="Optional question, test requirement, or error trace for Explain / Test / Debug..."
                    className="flex-1 px-3 py-2 rounded-lg bg-[#060911] border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
                  />
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={Boolean(inspecting)}
                      onClick={() => void handleInspect('explain')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium cursor-pointer disabled:opacity-50"
                    >
                      <HelpCircle className="w-3.5 h-3.5 text-cyan-400" />
                      <span>{inspecting === 'explain' ? 'Explaining...' : 'Explain'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(inspecting)}
                      onClick={() => void handleInspect('test')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium cursor-pointer disabled:opacity-50"
                    >
                      <FlaskConical className="w-3.5 h-3.5 text-blue-400" />
                      <span>{inspecting === 'test' ? 'Testing...' : 'Test'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(inspecting)}
                      onClick={() => void handleInspect('debug')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-cyan-500/15 border border-cyan-500/30 hover:bg-cyan-500/25 text-cyan-300 text-xs font-medium cursor-pointer disabled:opacity-50"
                    >
                      <Bug className="w-3.5 h-3.5" />
                      <span>{inspecting === 'debug' ? 'Debugging...' : 'Debug'}</span>
                    </button>
                  </div>
                </div>

                {inspectResult && (
                  <div className="pt-3 border-t border-slate-800/80 space-y-4">
                    <MarkdownBlock content={inspectResult.summary} />

                    {inspectResult.findings.length > 0 && (
                      <div className="space-y-2">
                        <div className="text-xs font-semibold text-slate-300">Findings</div>
                        {inspectResult.findings.map((finding, idx) => (
                          <div
                            key={idx}
                            className="p-2.5 rounded-lg bg-[#060911] border border-slate-800 text-xs flex items-start gap-2.5"
                          >
                            <span
                              className={`font-mono uppercase text-[11px] shrink-0 ${
                                finding.severity === 'error'
                                  ? 'text-red-400'
                                  : finding.severity === 'warning'
                                    ? 'text-amber-400'
                                    : 'text-cyan-400'
                              }`}
                            >
                              {finding.severity}
                            </span>
                            <div className="text-slate-300">
                              <span className="font-mono text-slate-400 mr-1.5">
                                {finding.file}:
                              </span>
                              {finding.message}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {inspectResult.testReport && (
                      <div className="space-y-1.5">
                        <div className="text-xs font-semibold text-slate-300">
                          Verification &amp; Test Cases
                        </div>
                        <MarkdownBlock content={inspectResult.testReport} />
                      </div>
                    )}

                    {inspectResult.patches.length > 0 && (
                      <div className="space-y-2">
                        <div className="text-xs font-semibold text-cyan-300">
                          Recommended File Patches
                        </div>
                        {inspectResult.patches.map((patch, idx) => (
                          <div
                            key={idx}
                            className="p-3 rounded-lg bg-[#060911] border border-cyan-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="text-xs">
                              <div className="font-mono text-white">{patch.path}</div>
                              <div className="text-slate-400 mt-0.5">{patch.explanation}</div>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleApplyPatch(patch)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-cyan-500 text-slate-950 text-xs font-medium hover:bg-cyan-400 shrink-0 cursor-pointer"
                            >
                              {appliedPatches[patch.path] ? (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Applied</span>
                                </>
                              ) : (
                                <span>Apply Patch</span>
                              )}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="p-12 rounded-xl bg-[#0C1220] border border-slate-800/80 text-center space-y-2">
              <Code2 className="w-8 h-8 text-cyan-400 mx-auto" />
              <h3 className="font-display text-base font-semibold text-white">
                No Active Project Selected
              </h3>
              <p className="text-sm text-slate-400 max-w-md mx-auto">
                Describe the application you want to build above. SAM NEXUS will generate a
                complete multi-file codebase and save it to your private workspace.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
