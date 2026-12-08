import React, { useMemo, useState } from 'react';
import { Check, Edit3, Plus, Search, Trash2, X } from 'lucide-react';
import {
  createMemory,
  deleteMemory,
  updateMemory,
  type MemoryItemDoc,
} from '../lib/firestoreStore';
import { MEMORY_CATEGORIES, type MemoryCategory } from '../shared/schemas';

interface MemoryViewProps {
  uid: string;
  memories: MemoryItemDoc[];
  memoryEnabled: boolean;
}

export const MemoryView: React.FC<MemoryViewProps> = ({
  uid,
  memories,
  memoryEnabled,
}) => {
  const [category, setCategory] = useState<MemoryCategory>('preference');
  const [content, setContent] = useState('');
  const [filterCat, setFilterCat] = useState<'all' | MemoryCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState('');
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return memories.filter((m) => {
      if (filterCat !== 'all' && m.category !== filterCat) return false;
      if (q && !m.content.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [memories, filterCat, searchQuery]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() || saving) return;
    setSaving(true);
    try {
      await createMemory(uid, { category, content: content.trim() });
      setContent('');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async (id: string) => {
    if (!editingContent.trim()) return;
    await updateMemory(uid, id, { content: editingContent.trim() });
    setEditingId(null);
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-800/80 pb-5">
        <div>
          <h1 className="font-display text-2xl font-semibold text-white">
            Persistent Memory Vault
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            You own and control every fact SAM NEXUS remembers across conversations.{' '}
            {memoryEnabled
              ? 'Active memories are injected into assistant context.'
              : 'Memory injection is currently paused in Settings.'}
          </p>
        </div>
        <div className="text-xs text-slate-400 font-mono tabular-nums">
          {memories.filter((m) => m.active).length} active / {memories.length} stored
        </div>
      </div>

      {/* Add Memory Form */}
      <form
        onSubmit={handleAdd}
        className="p-5 rounded-xl bg-[#0C1220] border border-slate-800/80 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1.5" htmlFor="mem-cat">
              Category
            </label>
            <select
              id="mem-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value as MemoryCategory)}
              className="w-full px-3 py-2.5 rounded-lg bg-[#060911] border border-slate-800 text-sm text-slate-100 focus:outline-none focus:border-cyan-500"
            >
              {MEMORY_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c.charAt(0).toUpperCase() + c.slice(1)}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs text-slate-400 mb-1.5" htmlFor="mem-input">
              Memory Statement
            </label>
            <div className="flex gap-2">
              <input
                id="mem-input"
                type="text"
                maxLength={1000}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="e.g., Prefer TypeScript strict mode and concise architecture summaries."
                className="flex-1 px-3.5 py-2.5 rounded-lg bg-[#060911] border border-slate-800 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
              />
              <button
                type="submit"
                disabled={saving || !content.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add</span>
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#0C1220] border border-slate-800/80 rounded-lg overflow-x-auto">
          {(['all', ...MEMORY_CATEGORIES] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilterCat(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filterCat === tab
                  ? 'bg-cyan-500/20 text-cyan-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
            </button>
          ))}
        </div>

        <div className="relative sm:w-64">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter memories..."
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#0C1220] border border-slate-800 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
          />
        </div>
      </div>

      {/* Memory List */}
      <div className="divide-y divide-slate-800/80 border border-slate-800/80 rounded-xl bg-[#0C1220] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No memories match the current filter. Add preferences, constraints, or project context above.
          </div>
        ) : (
          filtered.map((item) => (
            <div
              key={item.id}
              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-800/20 transition-colors"
            >
              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <span className="text-cyan-300 font-medium capitalize">{item.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{item.active ? 'Active in context' : 'Paused'}</span>
                </div>

                {editingId === item.id ? (
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={editingContent}
                      onChange={(e) => setEditingContent(e.target.value)}
                      className="flex-1 px-3 py-1.5 rounded-md bg-[#060911] border border-cyan-500/50 text-sm text-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSaveEdit(item.id)}
                      className="p-1.5 rounded-md bg-cyan-500/20 text-cyan-300 hover:bg-cyan-500/30 cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="p-1.5 rounded-md text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <p
                    className={`text-sm ${
                      item.active ? 'text-slate-100' : 'text-slate-500 line-through'
                    }`}
                  >
                    {item.content}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void updateMemory(uid, item.id, { active: !item.active })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                    item.active
                      ? 'bg-cyan-500/10 border-cyan-500/30 text-cyan-300 hover:bg-cyan-500/20'
                      : 'bg-slate-800/50 border-slate-700 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {item.active ? 'Pause' : 'Enable'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(item.id);
                    setEditingContent(item.content);
                  }}
                  aria-label="Edit memory"
                  className="p-2 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-slate-800/60 cursor-pointer"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void deleteMemory(uid, item.id)}
                  aria-label="Delete memory"
                  className="p-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-800/60 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
