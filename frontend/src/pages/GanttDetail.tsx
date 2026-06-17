import { useState, useEffect, useRef, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
    Download, Plus, Trash2, ChevronLeft,
    Save, Loader2, Settings2, X, Calendar
} from 'lucide-react'
import html2canvas from 'html2canvas'
import jsPDF from 'jspdf'
import { isWorkday } from 'chinese-days'
import { eachDayOfInterval } from 'date-fns'

// ========== Types ==========
interface GanttTask {
    id: string
    department: string
    start_date: string
    end_date: string
    progress: number
    color?: string
}

interface GanttItem {
    id: string
    type: string
    name: string
    sort_order: number
    tasks: GanttTask[]
}

interface GanttData {
    project_id: string
    project_name: string
    types: string[]
    software_departments: string[]
    software: GanttItem[]
    hardware: GanttItem[]
    holidays: string[]
}

// ========== Constants & Helpers ==========
const DEPARTMENT_COLORS: Record<string, string> = {
    '产品': '#3B82F6',
    'UI': '#8B5CF6',
    '前端': '#10B981',
    '后端': '#F59E0B',
    '测试': '#EF4444',
    '施工': '#6366F1',
    '验收': '#EC4899',
    '采购': '#14B8A6',
}

const getTaskColor = (department: string, customColor?: string): string => {
    return customColor || DEPARTMENT_COLORS[department] || '#6B7280'
}

const formatDate = (date: Date): string => `${date.getMonth() + 1}/${date.getDate()}`
const formatDateISO = (date: Date): string => {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
}

// 判断任务是否已设置真实的排期（非默认排期）
// 后端自动创建任务时设置 start_date=今天, end_date=今天+7天
const isTaskScheduled = (task: GanttTask): boolean => {
    const today = new Date()
    today.setHours(0, 0, 0, 0)

    const startDate = new Date(task.start_date)
    startDate.setHours(0, 0, 0, 0)

    const endDate = new Date(task.end_date)
    endDate.setHours(0, 0, 0, 0)

    // 检查是否是默认的7天排期（今天到今天+7天）
    const defaultEndDate = new Date(today)
    defaultEndDate.setDate(defaultEndDate.getDate() + 7)

    const isDefaultSchedule = (
        startDate.getTime() === today.getTime() &&
        endDate.getTime() === defaultEndDate.getTime()
    )

    // 也检查开始和结束日期都等于今天的情况（手动添加的任务默认）
    const isSameDayToday = (
        startDate.getTime() === today.getTime() &&
        endDate.getTime() === today.getTime()
    )

    return !isDefaultSchedule && !isSameDayToday
}

// 获取单个功能的日期范围（只考虑已设置排期的任务）
// 获取单个功能的日期范围（只考虑已设置排期的任务）
const getItemDateRange = (item: GanttItem): { start: Date, end: Date, hasScheduled: boolean } => {
    let minDate = new Date()
    let maxDate = new Date()
    let hasScheduled = false

    item.tasks.forEach(task => {
        if (!isTaskScheduled(task)) return
        const start = new Date(task.start_date)
        const end = new Date(task.end_date)
        if (!hasScheduled || start < minDate) minDate = start
        if (!hasScheduled || end > maxDate) maxDate = end
        hasScheduled = true
    })

    if (!hasScheduled) {
        // 如果没有已设置的排期，返回今天开始的45天范围
        minDate = new Date()
        maxDate = new Date()
        maxDate.setDate(maxDate.getDate() + 45)
    } else {
        // 向前扩展2天
        minDate = new Date(minDate)
        minDate.setDate(minDate.getDate() - 2)

        // 向后扩展，确保至少有30天日历天的范围
        const rangeEnd = new Date(maxDate)
        rangeEnd.setDate(rangeEnd.getDate() + 5)

        const rangeInDays = Math.floor((rangeEnd.getTime() - minDate.getTime()) / (1000 * 3600 * 24))
        const minDays = 45 // 至少显示45天，确保填满视图

        if (rangeInDays < minDays) {
            maxDate = new Date(minDate)
            maxDate.setDate(maxDate.getDate() + minDays)
        } else {
            maxDate = rangeEnd
        }
    }

    return { start: minDate, end: maxDate, hasScheduled }
}






// ========== Main Component ==========
export default function GanttDetail() {
    const { id: projectId } = useParams<{ id: string }>()
    const navigate = useNavigate()
    const [data, setData] = useState<GanttData | null>(null)
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)

    // UI States
    const [showPresetModal, setShowPresetModal] = useState(false)
    const [presets, setPresets] = useState<string[]>([])
    const [newPreset, setNewPreset] = useState('')

    // Drag to scroll state - 用于每个独立滚动容器
    const dragState = useRef<{
        isDragging: boolean
        startX: number
        scrollLeft: number
        target: HTMLDivElement | null
    }>({ isDragging: false, startX: 0, scrollLeft: 0, target: null })

    const handleDragStart = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
        const target = e.currentTarget
        dragState.current = {
            isDragging: true,
            startX: e.pageX - target.offsetLeft,
            scrollLeft: target.scrollLeft,
            target
        }
        target.style.cursor = 'grabbing'
    }, [])

    const handleDragMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
        if (!dragState.current.isDragging || !dragState.current.target) return
        e.preventDefault()
        const x = e.pageX - dragState.current.target.offsetLeft
        const walk = (x - dragState.current.startX) * 1.5
        dragState.current.target.scrollLeft = dragState.current.scrollLeft - walk
    }, [])

    const handleDragEnd = useCallback(() => {
        if (dragState.current.target) {
            dragState.current.target.style.cursor = 'grab'
        }
        dragState.current = { isDragging: false, startX: 0, scrollLeft: 0, target: null }
    }, [])

    // Date Range Modal Logic
    const [dateModalTask, setDateModalTask] = useState<{ id: string, name: string, start: string, end: string } | null>(null)

    // Add Item Modal (新增功能/施工项)
    const [addItemModal, setAddItemModal] = useState<{ type: 'software' | 'hardware', name: string } | null>(null)

    const fetchGantt = async () => {
        const token = localStorage.getItem('token')
        const res = await fetch(`/api/projects/${projectId}/gantt`, {
            headers: { 'Authorization': token ? `Bearer ${token}` : '' }
        })
        if (res.ok) {
            const json = await res.json()
            setData(json)
            setPresets(json.software_departments || [])
        }
        setLoading(false)
    }

    useEffect(() => { fetchGantt() }, [projectId])

    // Save Handling
    const handleSave = async () => {
        setSaving(true)
        try {
            await handleSavePresets(false) // 先保存预设
            navigate('/gantt')
        } finally {
            setSaving(false)
        }
    }

    const handleSavePresets = async (refresh: boolean = true) => {
        const token = localStorage.getItem('token')
        const res = await fetch(`/api/projects/${projectId}/gantt/config`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': token ? `Bearer ${token}` : ''
            },
            body: JSON.stringify({ software_departments: presets })
        })
        if (res.ok && refresh) {
            fetchGantt()
        }
    }

    // Item/Task Management
    const handleAddItem = (type: 'software' | 'hardware') => {
        if (type === 'software' && presets.length === 0) {
            alert('请先点击右上角「部门预设」设置参与部门，否则无法自动生成排期内容。')
            setShowPresetModal(true)
            return
        }
        setAddItemModal({ type, name: '' })
    }

    const submitAddItem = async () => {
        if (!addItemModal || !addItemModal.name.trim()) return
        const token = localStorage.getItem('token')
        const res = await fetch(`/api/projects/${projectId}/gantt/items`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': token ? `Bearer ${token}` : ''
            },
            body: JSON.stringify({ type: addItemModal.type, name: addItemModal.name.trim() })
        })
        if (res.ok) {
            setAddItemModal(null)
            fetchGantt()
        }
    }

    const handleAddTask = async (itemId: string) => {
        const department = prompt('请输入部门或执行单位名称:')
        if (!department) return
        const token = localStorage.getItem('token')
        const today = new Date().toISOString().split('T')[0]
        const res = await fetch(`/api/projects/${projectId}/gantt/items/${itemId}/tasks`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': token ? `Bearer ${token}` : ''
            },
            body: JSON.stringify({
                department,
                start_date: today,
                end_date: today,
                progress: 0
            })
        })
        if (res.ok) fetchGantt()
    }

    const handleDeleteItem = async (itemId: string) => {
        if (!confirm('确定删除此项吗？')) return
        const token = localStorage.getItem('token')
        await fetch(`/api/projects/${projectId}/gantt/items/${itemId}`, {
            method: 'DELETE',
            headers: { 'Authorization': token ? `Bearer ${token}` : '' }
        })
        fetchGantt()
    }

    const handleUpdateTask = async (taskId: string, updates: Partial<GanttTask>) => {
        const token = localStorage.getItem('token')
        await fetch(`/api/projects/${projectId}/gantt/tasks/${taskId}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': token ? `Bearer ${token}` : ''
            },
            body: JSON.stringify(updates)
        })
        fetchGantt()
    }

    // New Date Handler
    const handleSaveDateRange = async () => {
        if (!dateModalTask) return
        const { id, start, end } = dateModalTask
        if (!start || !end) {
            alert('请完整选择开始和结束日期')
            return
        }
        if (new Date(end) < new Date(start)) {
            alert('结束日期不能早于开始日期')
            return
        }
        await handleUpdateTask(id, { start_date: start, end_date: end })
        setDateModalTask(null)
    }

    const getDurationText = (start: string, end: string) => {
        const startDate = new Date(start)
        const endDate = new Date(end)
        const calendarDays = Math.floor((endDate.getTime() - startDate.getTime()) / (1000 * 3600 * 24)) + 1

        let workingDays = 0
        const cur = new Date(startDate)
        while (cur <= endDate) {
            // 使用 chinese-days 库判断是否为工作日
            if (isWorkday(cur)) {
                workingDays++
            }
            cur.setDate(cur.getDate() + 1)
        }
        return `${calendarDays}个日历天，${workingDays}个工作日`
    }

    const onExport = async (type: 'png' | 'pdf') => {
        const el = document.getElementById('gantt-capture-area')
        if (!el) return
        const canvas = await html2canvas(el, { scale: 2 })
        if (type === 'png') {
            const link = document.createElement('a')
            link.download = `gantt-${data?.project_name}.png`
            link.href = canvas.toDataURL()
            link.click()
        } else {
            const imgData = canvas.toDataURL('image/png')
            const pdf = new jsPDF('l', 'mm', 'a4')
            const pdfWidth = pdf.internal.pageSize.getWidth()
            const pdfHeight = (canvas.height * pdfWidth) / canvas.width
            pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, Math.min(pdfHeight, 200))
            pdf.save(`gantt-${data?.project_name}.pdf`)
        }
    }

    if (loading) return (
        <div className="flex flex-col items-center justify-center py-40 bg-white min-h-screen">
            <Loader2 className="w-12 h-12 animate-spin text-primary-500" />
            <span className="mt-4 text-gray-400 font-medium">准备排期详情...</span>
        </div>
    )

    const dayWidth = 40

    return (
        <div className="min-h-screen bg-slate-50 selection:bg-primary-100 pb-20">
            {/* Top Navigation */}
            <div className="bg-white border-b sticky top-0 z-40 px-6 py-4 flex items-center justify-between shadow-sm">
                <div className="flex items-center gap-4">
                    <button
                        onClick={() => navigate('/gantt')}
                        className="p-2 hover:bg-slate-100 rounded-full transition-colors"
                    >
                        <ChevronLeft className="w-6 h-6 text-slate-500" />
                    </button>
                    <div>
                        <h1 className="text-xl font-black text-slate-900 leading-tight">{data?.project_name}</h1>
                        <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">排期编辑模式</p>
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    <button
                        onClick={() => setShowPresetModal(true)}
                        className="flex items-center gap-2 px-4 py-2 text-slate-600 hover:text-primary-600 hover:bg-primary-50 rounded-lg font-bold transition-all"
                    >
                        <Settings2 className="w-4 h-4" />
                        部门预设
                    </button>
                    <div className="h-6 w-px bg-slate-200 mx-1" />
                    <button
                        onClick={() => onExport('png')}
                        className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg font-bold transition-all flex items-center gap-2"
                    >
                        <Download className="w-4 h-4" />
                        导出图表
                    </button>
                    <button
                        onClick={handleSave}
                        disabled={saving}
                        className="flex items-center gap-2 px-6 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg font-bold shadow-lg shadow-primary-200 transition-all active:scale-95 disabled:opacity-50"
                    >
                        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                        保存并返回
                    </button>
                </div>
            </div>

            {/* Editor Area */}
            <div className="max-w-[1600px] mx-auto p-6 space-y-8" id="gantt-capture-area">

                {/* 软件排期部分 */}
                <div className="bg-white rounded-3xl shadow-xl shadow-slate-200/50 border border-slate-100 overflow-hidden">
                    <div className="px-8 py-5 bg-slate-50 border-b flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="w-1.5 h-6 bg-blue-500 rounded-full" />
                            <h2 className="text-lg font-black text-slate-800">软件建设排期</h2>
                        </div>
                        <button
                            onClick={() => handleAddItem('software')}
                            className="bg-white border border-slate-200 hover:border-blue-300 hover:text-blue-600 px-4 py-1.5 rounded-xl text-sm font-bold flex items-center gap-2 transition-all shadow-sm active:bg-slate-50"
                        >
                            <Plus className="w-4 h-4" /> 新增功能
                        </button>
                    </div>

                    {/* 表头 */}
                    <div className="flex border-b bg-slate-50/50">
                        <div className="w-[340px] shrink-0 border-r flex items-center h-10 px-6 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                            <div className="w-40">功能模块</div>
                            <div className="flex-1 pl-4">执行部门</div>
                        </div>
                        <div className="flex-1 flex items-center px-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                            排期时间线（左右拖动可滚动）
                        </div>
                    </div>

                    {/* 每个功能独立一行，行内右侧可独立滚动 */}
                    {data?.software.map(item => {
                        const { start: itemStart, end: itemEnd } = getItemDateRange(item)
                        const itemDays = eachDayOfInterval({ start: itemStart, end: itemEnd }).filter(d => isWorkday(d))
                        const itemDayWidth = dayWidth
                        const itemTimelineWidth = itemDays.length * itemDayWidth

                        return (
                            <div key={item.id} className="flex border-b group bg-white">
                                {/* 左侧固定区 */}
                                <div className="w-[340px] shrink-0 border-r bg-slate-50/30">
                                    {/* 日期行对应的左侧占位 */}
                                    <div className="h-6 bg-blue-50/30 border-b border-blue-100/50 flex items-center px-6">
                                        <span className="text-[9px] font-bold text-blue-400">{item.name} - 排期日期</span>
                                    </div>
                                    {/* 功能名称和部门列表 */}
                                    <div className="flex">
                                        <div className="w-40 shrink-0 px-6 py-4 flex items-center justify-between border-r bg-slate-50/10">
                                            <span className="font-bold text-slate-900 text-sm leading-snug">{item.name}</span>
                                            <button
                                                onClick={(e) => { e.stopPropagation(); handleDeleteItem(item.id); }}
                                                className="opacity-0 group-hover:opacity-100 p-1.5 hover:bg-red-50 text-red-400 hover:text-red-600 rounded-lg transition-all"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                        <div className="flex-1">
                                            <div className="py-1.5 space-y-0">
                                                {item.tasks.map(t => (
                                                    <div key={t.id} className="text-[11px] font-bold text-slate-500 h-6 flex items-center px-4 border-b last:border-b-0 border-slate-50 justify-between group/task">
                                                        <span>{t.department}</span>
                                                        <div className="relative opacity-0 group-hover/task:opacity-100 transition-opacity">
                                                            <Calendar
                                                                className="w-3 h-3 text-slate-400 hover:text-primary-500 cursor-pointer"
                                                                onClick={() => setDateModalTask({
                                                                    id: t.id,
                                                                    name: t.department,
                                                                    start: t.start_date,
                                                                    end: t.end_date
                                                                })}
                                                            />
                                                        </div>
                                                    </div>
                                                ))}
                                                {item.tasks.length === 0 && <div className="h-6 text-[10px] text-slate-300 px-4 flex items-center italic">暂无任务</div>}
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* 右侧独立可滚动区 */}
                                <div
                                    className="flex-1 overflow-x-auto select-none cursor-grab"
                                    onMouseDown={handleDragStart}
                                    onMouseMove={handleDragMove}
                                    onMouseUp={handleDragEnd}
                                    onMouseLeave={handleDragEnd}
                                >
                                    {/* 日期头 */}
                                    <div className="h-6 flex bg-blue-50/30 border-b border-blue-100/50" style={{ width: itemTimelineWidth }}>
                                        {itemDays.map((day, i) => (
                                            <div
                                                key={i}
                                                className="flex-shrink-0 border-r border-blue-100/30 flex items-center justify-center text-[9px] font-bold text-blue-400 hover:bg-blue-100 hover:text-blue-600 transition-colors cursor-default"
                                                style={{ width: itemDayWidth }}
                                                title={formatDateISO(day)}
                                            >
                                                {formatDate(day)}
                                            </div>
                                        ))}
                                    </div>

                                    {/* 任务颜色条区域 */}
                                    <div className="relative" style={{ width: itemTimelineWidth }}>
                                        {/* Grid lines */}
                                        <div className="absolute inset-0 flex pointer-events-none">
                                            {itemDays.map((_, i) => (
                                                <div key={i} className="border-r border-slate-100/50 h-full" style={{ width: itemDayWidth }} />
                                            ))}
                                        </div>

                                        <div className="py-1.5 space-y-0 relative">
                                            {item.tasks.map(task => {
                                                if (!isTaskScheduled(task)) {
                                                    return (
                                                        <div key={task.id} className="relative h-6 flex items-center px-2">
                                                            <span className="text-[10px] text-slate-300 italic">点击日历图标设置排期</span>
                                                        </div>
                                                    )
                                                }

                                                const startIdx = itemDays.findIndex(d => formatDateISO(d) >= task.start_date)
                                                let endIdx = itemDays.findIndex(d => formatDateISO(d) > task.end_date)
                                                if (endIdx === -1) endIdx = itemDays.length - 1
                                                else endIdx = endIdx - 1
                                                if (startIdx === -1) return <div key={task.id} className="h-6" />

                                                const left = startIdx * itemDayWidth
                                                const width = (endIdx - startIdx + 1) * itemDayWidth

                                                return (
                                                    <div key={task.id} className="relative h-6 flex items-center">
                                                        <div
                                                            className="absolute h-4 rounded-full shadow-sm hover:scale-[1.01] transition-transform flex items-center px-2 text-[9px] font-black text-white whitespace-nowrap overflow-hidden"
                                                            style={{
                                                                left,
                                                                width: Math.max(width - 4, 16),
                                                                backgroundColor: getTaskColor(task.department, task.color)
                                                            }}
                                                        >
                                                            {task.progress > 0 && (
                                                                <div className="absolute inset-x-0 bottom-0 top-0 bg-white/20" style={{ width: `${task.progress}%` }} />
                                                            )}
                                                            <span className="relative z-10 font-medium">
                                                                {getDurationText(task.start_date, task.end_date)}
                                                            </span>
                                                        </div>
                                                    </div>
                                                )
                                            })}
                                            {item.tasks.length === 0 && <div className="h-6" />}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )
                    })}
                </div>

                {/* 硬件排期部分 */}
                <div className="bg-white rounded-3xl shadow-xl shadow-slate-200/50 border border-slate-100 overflow-hidden">
                    <div className="px-8 py-5 bg-slate-50 border-b flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="w-1.5 h-6 bg-purple-500 rounded-full" />
                            <h2 className="text-lg font-black text-slate-800">硬件建设排期</h2>
                        </div>
                        <button
                            onClick={() => handleAddItem('hardware')}
                            className="bg-white border border-slate-200 hover:border-purple-300 hover:text-purple-600 px-4 py-1.5 rounded-xl text-sm font-bold flex items-center gap-2 transition-all shadow-sm"
                        >
                            <Plus className="w-4 h-4" /> 新增施工项
                        </button>
                    </div>

                    {/* 表头 */}
                    <div className="flex border-b bg-slate-50/50">
                        <div className="w-[340px] shrink-0 border-r flex items-center h-10 px-6 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                            <div className="w-40">施工安排</div>
                            <div className="flex-1 pl-4">执行单位</div>
                        </div>
                        <div className="flex-1 flex items-center px-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                            排期时间线（左右拖动可滚动）
                        </div>
                    </div>

                    {/* 每个施工项独立一行，行内右侧可独立滚动 */}
                    {data?.hardware.map(item => {
                        const { start: itemStart, end: itemEnd } = getItemDateRange(item)
                        const itemDays = eachDayOfInterval({ start: itemStart, end: itemEnd }) // 硬件使用所有日历天
                        const itemDayWidth = dayWidth
                        const itemTimelineWidth = itemDays.length * itemDayWidth

                        return (
                            <div key={item.id} className="flex border-b group bg-white">
                                {/* 左侧固定区 */}
                                <div className="w-[340px] shrink-0 border-r bg-slate-50/30">
                                    {/* 日期行对应的左侧占位 */}
                                    <div className="h-6 bg-purple-50/30 border-b border-purple-100/50 flex items-center px-6">
                                        <span className="text-[9px] font-bold text-purple-400">{item.name} - 排期日期</span>
                                    </div>
                                    {/* 施工项名称行 */}
                                    <div className="flex h-10 border-b border-slate-50">
                                        <div className="w-40 shrink-0 px-6 flex items-center justify-between border-r bg-slate-50/10">
                                            <span className="font-bold text-slate-900 text-sm leading-snug line-clamp-1">{item.name}</span>
                                            <button
                                                onClick={(e) => { e.stopPropagation(); handleDeleteItem(item.id); }}
                                                className="opacity-0 group-hover:opacity-100 p-1 hover:bg-red-50 text-red-400 hover:text-red-600 rounded transition-all"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                        <div className="flex-1 flex items-center justify-center">
                                            <button
                                                onClick={() => handleAddTask(item.id)}
                                                className="h-6 flex items-center px-3 text-[10px] font-bold text-purple-500 hover:text-purple-700 hover:bg-purple-50 rounded transition-colors gap-1"
                                            >
                                                <Plus className="w-3 h-3" /> 添加执行项
                                            </button>
                                        </div>
                                    </div>
                                    {/* 每个任务行 */}
                                    {item.tasks.map(t => (
                                        <div key={t.id} className="flex h-6 border-b border-slate-50 last:border-b-0">
                                            <div className="w-40 shrink-0 border-r bg-slate-50/10" />
                                            <div className="flex-1 flex items-center justify-center px-4 relative group/task">
                                                <span className="text-[11px] font-bold text-slate-500">{t.department}</span>
                                                <div className="absolute right-2 opacity-0 group-hover/task:opacity-100 transition-opacity">
                                                    <Calendar
                                                        className="w-3 h-3 text-slate-400 hover:text-primary-500 cursor-pointer"
                                                        onClick={() => setDateModalTask({
                                                            id: t.id,
                                                            name: t.department,
                                                            start: t.start_date,
                                                            end: t.end_date
                                                        })}
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                    {item.tasks.length === 0 && (
                                        <div className="flex h-6">
                                            <div className="w-40 shrink-0 border-r bg-slate-50/10" />
                                            <div className="flex-1 flex items-center justify-center">
                                                <span className="text-[10px] text-slate-300 italic">暂无安排</span>
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* 右侧独立可滚动区 */}
                                <div
                                    className="flex-1 overflow-x-auto select-none cursor-grab"
                                    onMouseDown={handleDragStart}
                                    onMouseMove={handleDragMove}
                                    onMouseUp={handleDragEnd}
                                    onMouseLeave={handleDragEnd}
                                >
                                    {/* 日期头 */}
                                    <div className="h-6 flex bg-purple-50/30 border-b border-purple-100/50" style={{ width: itemTimelineWidth }}>
                                        {itemDays.map((day, i) => (
                                            <div
                                                key={i}
                                                className="flex-shrink-0 border-r border-purple-100/30 flex items-center justify-center text-[9px] font-bold text-purple-400 hover:bg-purple-100 hover:text-purple-600 transition-colors cursor-default"
                                                style={{ width: itemDayWidth }}
                                                title={formatDateISO(day)}
                                            >
                                                {formatDate(day)}
                                            </div>
                                        ))}
                                    </div>

                                    {/* 施工项名称行占位 */}
                                    <div className="h-10 border-b border-slate-50 relative" style={{ width: itemTimelineWidth }}>
                                        <div className="absolute inset-0 flex pointer-events-none">
                                            {itemDays.map((_, i) => (
                                                <div key={i} className="border-r border-slate-100/30 h-full" style={{ width: itemDayWidth }} />
                                            ))}
                                        </div>
                                    </div>

                                    {/* 每个任务颜色条行 */}
                                    {item.tasks.map(task => {
                                        if (!isTaskScheduled(task)) {
                                            return (
                                                <div key={task.id} className="relative h-6 flex items-center border-b border-slate-50 last:border-b-0" style={{ width: itemTimelineWidth }}>
                                                    <div className="absolute inset-0 flex pointer-events-none">
                                                        {itemDays.map((_, i) => (
                                                            <div key={i} className="border-r border-slate-100/30 h-full" style={{ width: itemDayWidth }} />
                                                        ))}
                                                    </div>
                                                    <span className="text-[10px] text-slate-300 italic px-2 relative z-10">点击日历图标设置排期</span>
                                                </div>
                                            )
                                        }

                                        const startIdx = itemDays.findIndex(d => formatDateISO(d) >= task.start_date)
                                        const endIdx = itemDays.findIndex(d => formatDateISO(d) >= task.end_date)
                                        const finalEndIdx = endIdx === -1 ? itemDays.length - 1 : endIdx
                                        if (startIdx === -1) return <div key={task.id} className="h-6 border-b border-slate-50" style={{ width: itemTimelineWidth }} />
                                        const left = startIdx * itemDayWidth
                                        const width = (finalEndIdx - startIdx + 1) * itemDayWidth

                                        return (
                                            <div key={task.id} className="relative h-6 flex items-center border-b border-slate-50 last:border-b-0" style={{ width: itemTimelineWidth }}>
                                                <div className="absolute inset-0 flex pointer-events-none">
                                                    {itemDays.map((_, i) => (
                                                        <div key={i} className="border-r border-slate-100/30 h-full" style={{ width: itemDayWidth }} />
                                                    ))}
                                                </div>
                                                <div
                                                    className="absolute h-4 rounded-full shadow-sm flex items-center px-2 text-[9px] font-black text-white overflow-hidden whitespace-nowrap hover:scale-[1.01] transition-transform"
                                                    style={{ left, width: Math.max(width - 4, 16), backgroundColor: getTaskColor(task.department, task.color) }}
                                                >
                                                    {task.progress > 0 && <div className="absolute inset-x-0 bottom-0 top-0 bg-white/20" style={{ width: `${task.progress}%` }} />}
                                                    <span className="relative z-10 font-medium">
                                                        {getDurationText(task.start_date, task.end_date)}
                                                    </span>
                                                </div>
                                            </div>
                                        )
                                    })}
                                    {item.tasks.length === 0 && (
                                        <div className="h-6 relative" style={{ width: itemTimelineWidth }}>
                                            <div className="absolute inset-0 flex pointer-events-none">
                                                {itemDays.map((_, i) => (
                                                    <div key={i} className="border-r border-slate-100/30 h-full" style={{ width: itemDayWidth }} />
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )
                    })}
                </div>
            </div>

            {/* Presets Modal */}
            {showPresetModal && (
                <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-[100] p-6">
                    <div className="bg-white w-[500px] rounded-[32px] overflow-hidden shadow-2xl animate-in fade-in zoom-in duration-200">
                        <div className="px-8 py-8 bg-slate-50 border-b flex items-center justify-between">
                            <div>
                                <h3 className="text-xl font-black text-slate-900 tracking-tight">软件部门预设</h3>
                                <p className="text-slate-400 text-sm font-bold mt-1">设置后，新增功能会自动带出排期任务</p>
                            </div>
                            <button onClick={() => setShowPresetModal(false)} className="p-2 hover:bg-slate-200 rounded-full"><X className="w-5 h-5" /></button>
                        </div>
                        <div className="p-8 space-y-6">
                            <div className="flex flex-wrap gap-2">
                                {presets.map(p => (
                                    <div key={p} className="pl-4 pr-2 py-2 bg-primary-50 text-primary-700 rounded-xl font-bold flex items-center gap-2 border border-primary-100">
                                        {p}
                                        <button onClick={() => setPresets(prev => prev.filter(x => x !== p))} className="p-1 hover:bg-primary-100 rounded-lg text-primary-400"><X className="w-3 h-3" /></button>
                                    </div>
                                ))}
                            </div>
                            <div className="flex gap-2">
                                <input
                                    type="text"
                                    className="flex-1 px-5 py-3 border border-slate-200 rounded-2xl font-medium focus:ring-4 focus:ring-primary-100 focus:border-primary-500 outline-none transition-all"
                                    placeholder="输入部门名 (如: 设计)..."
                                    value={newPreset}
                                    onChange={e => setNewPreset(e.target.value)}
                                    onKeyDown={e => { if (e.key === 'Enter') { setPresets([...presets, newPreset]); setNewPreset('') } }}
                                />
                                <button
                                    onClick={() => { if (newPreset) { setPresets([...presets, newPreset]); setNewPreset('') } }}
                                    className="px-5 bg-slate-900 text-white font-bold rounded-2xl hover:bg-slate-800 transition-colors"
                                >
                                    添加
                                </button>
                            </div>
                        </div>
                        <div className="px-8 py-6 bg-slate-50 border-t flex justify-end">
                            <button
                                onClick={() => { handleSavePresets(); setShowPresetModal(false); }}
                                className="px-8 py-3 bg-primary-600 text-white font-black rounded-2xl shadow-lg shadow-primary-200 hover:bg-primary-700 transition-all active:scale-95"
                            >
                                完成设置
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {/* Date Range Modal */}
            {dateModalTask && (
                <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-[110] p-6">
                    <div className="bg-white w-[400px] rounded-3xl overflow-hidden shadow-2xl animate-in fade-in zoom-in duration-200">
                        <div className="px-6 py-5 bg-slate-50 border-b flex items-center justify-between">
                            <h3 className="text-lg font-black text-slate-900">设置排期时间</h3>
                            <button onClick={() => setDateModalTask(null)} className="p-1.5 hover:bg-slate-200 rounded-full"><X className="w-5 h-5" /></button>
                        </div>
                        <div className="p-6 space-y-4">
                            <div className="flex items-center gap-2 mb-2">
                                <div className="w-1.5 h-4 bg-primary-500 rounded-full" />
                                <span className="text-sm font-bold text-slate-700">{dateModalTask.name}</span>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-bold text-slate-400 mb-1.5 uppercase">开始日期</label>
                                    <input
                                        type="date"
                                        className="w-full px-3 py-2 border border-slate-200 rounded-xl font-medium focus:ring-2 focus:ring-primary-100 outline-none"
                                        value={dateModalTask.start}
                                        onChange={e => setDateModalTask({ ...dateModalTask, start: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-400 mb-1.5 uppercase">结束日期</label>
                                    <input
                                        type="date"
                                        className="w-full px-3 py-2 border border-slate-200 rounded-xl font-medium focus:ring-2 focus:ring-primary-100 outline-none"
                                        value={dateModalTask.end}
                                        onChange={e => setDateModalTask({ ...dateModalTask, end: e.target.value })}
                                    />
                                </div>
                            </div>
                        </div>
                        <div className="px-6 py-4 bg-slate-50 border-t flex justify-end gap-2">
                            <button
                                onClick={() => setDateModalTask(null)}
                                className="px-4 py-2 text-slate-600 font-bold hover:bg-slate-200 rounded-xl transition-colors"
                            >
                                取消
                            </button>
                            <button
                                onClick={handleSaveDateRange}
                                className="px-6 py-2 bg-primary-600 text-white font-bold rounded-xl shadow-lg shadow-primary-200 hover:bg-primary-700 transition-all active:scale-95"
                            >
                                确认保存
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Add Item Modal (新增功能/施工项) */}
            {addItemModal && (
                <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-[110] p-6">
                    <div className="bg-white w-[400px] rounded-3xl overflow-hidden shadow-2xl animate-in fade-in zoom-in duration-200">
                        <div className="px-6 py-5 bg-slate-50 border-b flex items-center justify-between">
                            <h3 className="text-lg font-black text-slate-900">
                                {addItemModal.type === 'software' ? '新增功能模块' : '新增施工项'}
                            </h3>
                            <button onClick={() => setAddItemModal(null)} className="p-1.5 hover:bg-slate-200 rounded-full"><X className="w-5 h-5" /></button>
                        </div>
                        <div className="p-6 space-y-4">
                            <div className="flex items-center gap-2 mb-2">
                                <div className={`w-1.5 h-4 rounded-full ${addItemModal.type === 'software' ? 'bg-blue-500' : 'bg-purple-500'}`} />
                                <span className="text-sm font-bold text-slate-700">
                                    {addItemModal.type === 'software' ? '软件建设' : '硬件建设'}
                                </span>
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-400 mb-1.5 uppercase">
                                    {addItemModal.type === 'software' ? '功能名称' : '施工项名称'}
                                </label>
                                <input
                                    type="text"
                                    className="w-full px-4 py-3 border border-slate-200 rounded-xl font-medium focus:ring-2 focus:ring-primary-100 focus:border-primary-500 outline-none transition-all"
                                    placeholder={addItemModal.type === 'software' ? '例如：用户登录、订单管理' : '例如：服务器采购、网络布线'}
                                    value={addItemModal.name}
                                    onChange={e => setAddItemModal({ ...addItemModal, name: e.target.value })}
                                    onKeyDown={e => { if (e.key === 'Enter' && addItemModal.name.trim()) submitAddItem() }}
                                    autoFocus
                                />
                            </div>
                        </div>
                        <div className="px-6 py-4 bg-slate-50 border-t flex justify-end gap-2">
                            <button
                                onClick={() => setAddItemModal(null)}
                                className="px-4 py-2 text-slate-600 font-bold hover:bg-slate-200 rounded-xl transition-colors"
                            >
                                取消
                            </button>
                            <button
                                onClick={submitAddItem}
                                disabled={!addItemModal.name.trim()}
                                className="px-6 py-2 bg-primary-600 text-white font-bold rounded-xl shadow-lg shadow-primary-200 hover:bg-primary-700 transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                确认添加
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
