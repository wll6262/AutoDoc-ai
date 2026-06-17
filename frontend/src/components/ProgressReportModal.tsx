import { X, Calendar, Sliders, FileText, Lock } from 'lucide-react'
import { useState, useEffect } from 'react'

interface NodeState {
    percent: number
    completed_at?: string
}

interface ProgressReportModalProps {
    isOpen: boolean
    onClose: () => void
    onSubmit: (content: string, date: string, nodeId: number, percent: number) => Promise<void>
    currentNodes: any[]
    activeNodeId: number
    nodeStates?: { [key: string]: NodeState }  // 各节点的当前状态
    initialData?: {
        id: string
        content: string
        date: string
        percent: number
        node_id: number
    } | null
}

export default function ProgressReportModal({ isOpen, onClose, onSubmit, currentNodes, activeNodeId, nodeStates = {}, initialData = null }: ProgressReportModalProps) {
    const [submitting, setSubmitting] = useState(false)
    const [percent, setPercent] = useState(0)
    const [selectedNodeId, setSelectedNodeId] = useState(activeNodeId)
    const [content, setContent] = useState('')
    const [date, setDate] = useState(new Date().toISOString().split('T')[0])

    const isEditing = !!initialData

    // 获取指定节点的当前进度百分比
    const getNodePercent = (nodeId: number): number => {
        return nodeStates[String(nodeId)]?.percent || 0
    }

    // 计算下一个可用的进度值（必须大于上次填报值，step=5）
    const getNextPercent = (nodeId: number): number => {
        // If editing, we can set any value (user might be correcting)
        // But maybe we still want to show range?
        // Let's allow full range for editing for now, or respect the logic?
        // If editing, the current record's percent is the starting point.
        if (isEditing) return initialData!.percent

        const current = getNodePercent(nodeId)
        if (current === 0) return 0  // 首次填报从 0 开始
        if (current >= 100) return 100  // 已完成保持 100
        return Math.min(current + 5, 100)  // 必须大于上次值
    }

    // 当前选中节点的最小进度值（必须大于上次填报值）
    // For editing, we remove the "min" constraint to allow correction
    const minPercent = isEditing ? 0 : getNextPercent(selectedNodeId)

    // Reset state when modal opens or selected node changes
    useEffect(() => {
        if (isOpen) {
            if (initialData) {
                // Edit Mode
                setSelectedNodeId(initialData.node_id)
                setPercent(initialData.percent)
                setContent(initialData.content)
                setDate(initialData.date)
            } else {
                // New Mode
                setSelectedNodeId(activeNodeId)
                const nextPercent = getNextPercent(activeNodeId)
                setPercent(nextPercent)
                setContent('')
                setDate(new Date().toISOString().split('T')[0])
            }
            setSubmitting(false)
        }
    }, [isOpen, activeNodeId, initialData])

    // 当节点切换时，更新进度值
    useEffect(() => {
        const nextPercent = getNextPercent(selectedNodeId)
        setPercent(nextPercent)
    }, [selectedNodeId, nodeStates])

    if (!isOpen) return null

    const handleNodeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        const newNodeId = parseInt(e.target.value)
        setSelectedNodeId(newNodeId)
    }

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault()
        setSubmitting(true)

        try {
            await onSubmit(
                content,
                date,
                selectedNodeId,
                percent
            )
            onClose()
        } catch (error) {
            console.error(error)
        } finally {
            setSubmitting(false)
        }
    }

    return (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
            <div className="bg-white rounded-xl max-w-lg w-full shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200">
                <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
                    <h3 className="font-bold text-lg text-gray-900">{isEditing ? '修改进度记录' : '填报项目进度'}</h3>
                    <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-full transition-colors">
                        <X className="w-5 h-5 text-gray-500" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-6">
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">当前节点</label>
                            <div className="relative">
                                <select
                                    name="node_id"
                                    className={`w-full pl-3 pr-8 py-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm font-medium text-gray-700 focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none appearance-none transition-all ${isEditing ? 'opacity-60 cursor-not-allowed' : ''}`}
                                    value={selectedNodeId}
                                    onChange={handleNodeChange}
                                    disabled={isEditing}
                                >
                                    {currentNodes.map((n: any) => (
                                        <option key={n.id} value={n.id}>{n.name}</option>
                                    ))}
                                </select>
                                <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                                    <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
                                </div>
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">日期</label>
                            <div className="relative">
                                <input
                                    type="date"
                                    name="date"
                                    required
                                    className="w-full pl-9 pr-3 py-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm font-medium text-gray-700 focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-all"
                                    value={date}
                                    onChange={(e) => setDate(e.target.value)}
                                />
                                <Calendar className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            </div>
                        </div>
                    </div>

                    <div className="space-y-3 bg-gray-50 p-4 rounded-xl border border-gray-100">
                        <div className="flex justify-between items-center">
                            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider flex items-center gap-2">
                                <Sliders className="w-4 h-4" />
                                节点完成度
                            </label>
                            <span className={`text-sm font-bold px-2 py-0.5 rounded ${percent === 100 ? 'bg-green-100 text-green-700' : 'bg-primary-50 text-primary-700'}`}>
                                {percent}%
                            </span>
                        </div>
                        {/* 进度条区域 */}
                        <div className="relative">
                            {/* 已锁定区域的背景提示 (仅新增模式显示) */}
                            {!isEditing && minPercent > 0 && (
                                <div
                                    className="absolute top-0 left-0 h-2 bg-blue-200 rounded-l-lg pointer-events-none z-0"
                                    style={{ width: `${minPercent}%` }}
                                />
                            )}
                            <input
                                type="range"
                                name="percent"
                                min={minPercent}
                                max="100"
                                step="5"
                                value={percent}
                                onChange={(e) => {
                                    const newValue = parseInt(e.target.value)
                                    // 强制限制不能低于 minPercent
                                    setPercent(Math.max(newValue, minPercent))
                                }}
                                className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-primary-600 relative z-10"
                            />
                        </div>
                        {/* 提示信息 */}
                        {(!isEditing && minPercent > 0) ? (
                            <p className="text-xs text-amber-600 flex items-center gap-1">
                                <Lock className="w-3 h-3" />
                                上次填报 {getNodePercent(selectedNodeId)}%，本次从 {minPercent}% 起
                            </p>
                        ) : (
                            <p className="text-xs text-gray-400">拖动滑块更新当前节点的完成百分比</p>
                        )}
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider flex items-center gap-2">
                            <FileText className="w-4 h-4" />
                            内容描述
                        </label>
                        <textarea
                            name="content"
                            required
                            className="w-full p-3 bg-white border border-gray-200 rounded-xl text-sm text-gray-700 focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-all min-h-[120px] resize-none"
                            placeholder="请详细描述今日工作内容、遇到的问题及解决方案..."
                            value={content}
                            onChange={(e) => setContent(e.target.value)}
                        ></textarea>
                    </div>

                    <div className="pt-2 flex gap-3">
                        <button
                            type="button"
                            onClick={onClose}
                            className="flex-1 px-4 py-2.5 bg-white border border-gray-200 text-gray-700 rounded-lg font-medium hover:bg-gray-50 hover:border-gray-300 transition-colors"
                        >
                            取消
                        </button>
                        <button
                            type="submit"
                            disabled={submitting}
                            className="flex-1 px-4 py-2.5 bg-primary-600 text-white rounded-lg font-medium hover:bg-primary-700 transition-all shadow-lg shadow-primary-600/20 disabled:opacity-70 disabled:cursor-not-allowed"
                        >
                            {submitting ? '提交中...' : '确认填报'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    )
}
