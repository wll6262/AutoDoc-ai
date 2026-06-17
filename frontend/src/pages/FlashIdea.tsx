import React, { useState, useEffect, useRef, useCallback } from 'react'
import { Zap, Plus, Trash2, Sparkles, X, Send, Loader2, Wand2 } from 'lucide-react'
import { authFetch } from '../utils/authFetch'

// ============================================
// 颜色配置
// ============================================
const COLORS = {
    blue: { bg: 'bg-gradient-to-br from-blue-50 to-cyan-50', border: 'border-blue-200', accent: 'text-blue-600', pill: 'bg-blue-100 text-blue-700' },
    purple: { bg: 'bg-gradient-to-br from-purple-50 to-pink-50', border: 'border-purple-200', accent: 'text-purple-600', pill: 'bg-purple-100 text-purple-700' },
    pink: { bg: 'bg-gradient-to-br from-pink-50 to-rose-50', border: 'border-pink-200', accent: 'text-pink-600', pill: 'bg-pink-100 text-pink-700' },
    gold: { bg: 'bg-gradient-to-br from-yellow-50 to-orange-50', border: 'border-yellow-200', accent: 'text-yellow-600', pill: 'bg-yellow-100 text-yellow-700' },
}

// ============================================
// 类型定义
// ============================================
interface Idea {
    id: number
    content: string
    color: keyof typeof COLORS
    expanded_content?: string
    created_at: string
}

// ============================================
// 胶囊卡片组件
// ============================================
interface CapsuleCardProps {
    idea: Idea
    onDelete: (id: number) => void
    onAIExpand: (id: number) => void
    isSelected: boolean
    onSelect: (id: number) => void
    isExpanding?: boolean
}

function CapsuleCard({ idea, onDelete, onAIExpand, isSelected, onSelect, isExpanding }: CapsuleCardProps) {
    const colorConfig = COLORS[idea.color] || COLORS.blue

    return (
        <div
            className={`
                relative group p-4 rounded-2xl border-2 transition-all duration-200 cursor-pointer
                ${colorConfig.bg} ${colorConfig.border}
                hover:shadow-lg hover:scale-[1.01]
                ${isSelected ? 'ring-2 ring-primary-500 ring-offset-2' : ''}
            `}
            onClick={() => onSelect(idea.id)}
        >
            {/* 选中指示器 */}
            {isSelected && (
                <div className="absolute -top-1 -right-1 w-5 h-5 bg-primary-500 rounded-full flex items-center justify-center shadow-md">
                    <span className="text-white text-xs">✓</span>
                </div>
            )}

            {/* 内容 */}
            <p className="text-gray-800 text-sm leading-relaxed whitespace-pre-wrap mb-3">
                {idea.content}
            </p>

            {idea.expanded_content && (
                <div className="mt-3 p-3 bg-white/60 rounded-xl border border-white/80">
                    <div className="flex items-center gap-1.5 text-purple-600 text-xs font-medium mb-1.5">
                        <Sparkles className="w-3 h-3" />
                        AI 扩充
                    </div>
                    <p className="text-gray-600 text-xs leading-relaxed">
                        {idea.expanded_content}
                    </p>
                </div>
            )}

            <div className="flex items-center justify-between mt-3 pt-3 border-t border-black/5">
                <span className="text-gray-400 text-xs">
                    {new Date(idea.created_at).toLocaleString('zh-CN', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                    })}
                </span>

                <div className="flex gap-1">
                    <button
                        onClick={(e) => { e.stopPropagation(); onAIExpand(idea.id) }}
                        disabled={isExpanding}
                        className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg bg-purple-100 hover:bg-purple-200 text-purple-600 transition-all disabled:opacity-50"
                        title="AI 扩充"
                    >
                        {isExpanding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
                    </button>
                    <button
                        onClick={(e) => { e.stopPropagation(); onDelete(idea.id) }}
                        className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg bg-red-100 hover:bg-red-200 text-red-600 transition-all"
                    >
                        <Trash2 className="w-3.5 h-3.5" />
                    </button>
                </div>
            </div>
        </div>
    )
}

// ============================================
// AI 助手对话框
// ============================================
interface AIAssistantProps {
    isOpen: boolean
    onClose: () => void
    selectedIds: number[]
    onProcessComplete: () => void
}

function AIAssistant({ isOpen, onClose, selectedIds, onProcessComplete }: AIAssistantProps) {
    const [action, setAction] = useState<'expand' | 'organize' | 'summarize'>('expand')
    const [result, setResult] = useState('')
    const [loading, setLoading] = useState(false)

    const handleProcess = async () => {
        if (selectedIds.length === 0) return

        setLoading(true)
        setResult('')

        try {
            const res = await authFetch('/api/ideas/ai-process', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ idea_ids: selectedIds, action })
            })

            if (res.ok) {
                const data = await res.json()
                setResult(data.result)
                onProcessComplete()
            } else {
                const error = await res.json()
                setResult(`处理失败: ${error.detail || '未知错误'}`)
            }
        } catch (e) {
            setResult('网络错误，请稍后重试')
        } finally {
            setLoading(false)
        }
    }

    if (!isOpen) return null

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />

            <div className="relative w-full max-w-2xl bg-white rounded-2xl border border-gray-200 shadow-2xl overflow-hidden">
                {/* 头部 */}
                <div className="flex items-center justify-between p-4 border-b border-gray-100 bg-gradient-to-r from-purple-50 to-pink-50">
                    <div className="flex items-center gap-2">
                        <div className="p-2 bg-purple-100 rounded-xl">
                            <Sparkles className="w-5 h-5 text-purple-600" />
                        </div>
                        <h3 className="text-gray-800 font-semibold">AI 思维助手</h3>
                    </div>
                    <button onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* 操作选择 */}
                <div className="p-4 border-b border-gray-100">
                    <p className="text-gray-500 text-sm mb-3">已选择 {selectedIds.length} 个念头，选择处理方式：</p>
                    <div className="flex gap-2">
                        {[
                            { key: 'expand', label: '扩充想法', icon: '💡' },
                            { key: 'organize', label: '整理归类', icon: '📋' },
                            { key: 'summarize', label: '总结要点', icon: '📝' },
                        ].map(item => (
                            <button
                                key={item.key}
                                onClick={() => setAction(item.key as typeof action)}
                                className={`
                                    flex items-center gap-2 px-4 py-2 rounded-xl border transition-all
                                    ${action === item.key
                                        ? 'bg-purple-100 border-purple-300 text-purple-700'
                                        : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100'}
                                `}
                            >
                                <span>{item.icon}</span>
                                <span className="text-sm">{item.label}</span>
                            </button>
                        ))}
                    </div>
                </div>

                {/* 结果区域 */}
                <div className="p-4 min-h-[200px] max-h-[400px] overflow-auto bg-gray-50">
                    {loading ? (
                        <div className="flex items-center justify-center h-32 gap-3">
                            <Loader2 className="w-6 h-6 text-purple-600 animate-spin" />
                            <span className="text-gray-500">AI 正在思考...</span>
                        </div>
                    ) : result ? (
                        <div className="text-gray-700 text-sm leading-relaxed whitespace-pre-wrap bg-white p-4 rounded-xl border border-gray-200">
                            {result}
                        </div>
                    ) : (
                        <div className="flex items-center justify-center h-32 text-gray-400">
                            点击下方按钮开始处理
                        </div>
                    )}
                </div>

                {/* 底部操作 */}
                <div className="p-4 border-t border-gray-100 flex justify-end gap-2 bg-white">
                    <button
                        onClick={onClose}
                        className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-600 transition-colors"
                    >
                        关闭
                    </button>
                    <button
                        onClick={handleProcess}
                        disabled={loading || selectedIds.length === 0}
                        className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-purple-500 to-pink-500 text-white font-medium hover:opacity-90 disabled:opacity-50 transition-opacity"
                    >
                        <Send className="w-4 h-4" />
                        开始处理
                    </button>
                </div>
            </div>
        </div>
    )
}

// ============================================
// 主页面
// ============================================
export default function FlashIdea() {
    const [ideas, setIdeas] = useState<Idea[]>([])
    const [newContent, setNewContent] = useState('')
    const [selectedColor, setSelectedColor] = useState<keyof typeof COLORS>('blue')
    const [selectedIds, setSelectedIds] = useState<number[]>([])
    const [showAI, setShowAI] = useState(false)
    const [loading, setLoading] = useState(true)
    const [expandingId, setExpandingId] = useState<number | null>(null)
    const inputRef = useRef<HTMLTextAreaElement>(null)

    // 加载数据
    const fetchIdeas = useCallback(async () => {
        try {
            const res = await authFetch('/api/ideas')
            if (res.ok) {
                const data = await res.json()
                setIdeas(data)
            }
        } catch (e) {
            console.error('Failed to fetch ideas', e)
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        fetchIdeas()
    }, [fetchIdeas])

    // 创建念头
    const handleCreate = async () => {
        if (!newContent.trim()) return

        try {
            const res = await authFetch('/api/ideas', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ content: newContent.trim(), color: selectedColor })
            })

            if (res.ok) {
                const idea = await res.json()
                setIdeas(prev => [idea, ...prev])
                setNewContent('')
                inputRef.current?.focus()
            }
        } catch (e) {
            console.error('Failed to create idea', e)
        }
    }

    // 删除念头
    const handleDelete = async (id: number) => {
        try {
            const res = await authFetch(`/api/ideas/${id}`, { method: 'DELETE' })
            if (res.ok) {
                setIdeas(prev => prev.filter(i => i.id !== id))
                setSelectedIds(prev => prev.filter(i => i !== id))
            }
        } catch (e) {
            console.error('Failed to delete idea', e)
        }
    }

    // 选择/取消选择
    const handleSelect = (id: number) => {
        setSelectedIds(prev =>
            prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
        )
    }

    // 单个念头 AI 扩充
    const handleAIExpand = async (id: number) => {
        setExpandingId(id)
        try {
            const res = await authFetch('/api/ideas/ai-process', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ idea_ids: [id], action: 'expand' })
            })
            if (res.ok) {
                const data = await res.json()
                // 更新念头的扩充内容
                await authFetch(`/api/ideas/${id}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ expanded_content: data.result })
                })
                fetchIdeas()
            }
        } catch (e) {
            console.error('Failed to expand idea', e)
        } finally {
            setExpandingId(null)
        }
    }

    // 键盘快捷键
    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            handleCreate()
        }
    }

    return (
        <div className="h-full bg-gradient-to-br from-gray-50 to-gray-100/50 p-8 overflow-hidden flex flex-col">
            {/* 页面标题 */}
            <div className="flex items-center justify-between mb-6 flex-shrink-0">
                <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-gradient-to-br from-purple-500 to-pink-500 rounded-xl shadow-lg shadow-purple-200">
                        <Zap className="w-5 h-5 text-white" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 tracking-tight">灵感速记</h1>
                        <p className="text-sm text-gray-500 mt-0.5">捕捉灵感瞬间 · 点击卡片可多选</p>
                    </div>
                </div>

                <button
                    onClick={() => {
                        if (selectedIds.length === 0 && ideas.length > 0) {
                            setSelectedIds(ideas.map(i => i.id))
                        }
                        setShowAI(true)
                    }}
                    className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-purple-500 to-pink-500 text-white rounded-xl hover:opacity-90 shadow-md hover:shadow-lg transition-all active:scale-95"
                >
                    <Sparkles className="w-4 h-4" />
                    AI 整理{selectedIds.length > 0 ? ` (${selectedIds.length})` : ''}
                </button>
            </div>

            {/* 输入区域 */}
            <div className="mb-6 p-4 bg-white rounded-2xl border border-gray-200 shadow-sm flex-shrink-0">
                <div className="flex gap-2 mb-3">
                    {(Object.keys(COLORS) as Array<keyof typeof COLORS>).map(color => (
                        <button
                            key={color}
                            onClick={() => setSelectedColor(color)}
                            className={`
                                w-7 h-7 rounded-full transition-all border-2
                                ${COLORS[color].bg} ${COLORS[color].border}
                                ${selectedColor === color ? 'ring-2 ring-primary-500 ring-offset-2 scale-110' : 'opacity-70 hover:opacity-100'}
                            `}
                            title={color}
                        />
                    ))}
                </div>

                <div className="flex gap-3">
                    <textarea
                        ref={inputRef}
                        value={newContent}
                        onChange={(e) => setNewContent(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder="有什么新想法？按 Enter 快速保存..."
                        className="flex-1 bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-all text-sm resize-none"
                        rows={2}
                    />
                    <button
                        onClick={handleCreate}
                        disabled={!newContent.trim()}
                        className="self-end p-3 bg-gradient-to-r from-purple-500 to-pink-500 rounded-xl text-white hover:opacity-90 disabled:opacity-50 shadow-md hover:shadow-lg transition-all active:scale-95"
                    >
                        <Plus className="w-5 h-5" />
                    </button>
                </div>
            </div>

            {/* 胶囊列表 */}
            <div className="flex-1 min-h-0 overflow-auto">
                {loading ? (
                    <div className="flex items-center justify-center py-20">
                        <Loader2 className="w-8 h-8 text-purple-500 animate-spin" />
                    </div>
                ) : ideas.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-20 text-gray-400">
                        <div className="w-20 h-20 bg-gradient-to-br from-purple-100 to-pink-100 rounded-full flex items-center justify-center mb-4">
                            <Zap className="w-10 h-10 text-purple-400" />
                        </div>
                        <p className="text-lg font-medium text-gray-500">还没有任何念头</p>
                        <p className="text-sm mt-1">开始记录你的灵感吧！</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                        {ideas.map(idea => (
                            <CapsuleCard
                                key={idea.id}
                                idea={idea}
                                onDelete={handleDelete}
                                onAIExpand={handleAIExpand}
                                isSelected={selectedIds.includes(idea.id)}
                                onSelect={handleSelect}
                                isExpanding={expandingId === idea.id}
                            />
                        ))}
                    </div>
                )}
            </div>

            {/* AI 助手 */}
            <AIAssistant
                isOpen={showAI}
                onClose={() => setShowAI(false)}
                selectedIds={selectedIds}
                onProcessComplete={fetchIdeas}
            />
        </div>
    )
}
