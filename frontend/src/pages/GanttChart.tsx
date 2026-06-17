import { useState, useEffect, useRef } from 'react'
import { Download, Plus, Trash2, Calendar, ChevronDown, Loader2, X } from 'lucide-react'
import html2canvas from 'html2canvas'
import jsPDF from 'jspdf'

// ========== Types ==========
interface Project {
    id: string
    name: string
    types: string[]
}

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
    software: GanttItem[]
    hardware: GanttItem[]
    holidays: string[]
}

// ========== Helper Functions ==========
const getDateRange = (items: GanttItem[]): { start: Date, end: Date } => {
    let minDate = new Date()
    let maxDate = new Date()
    let hasData = false

    items.forEach(item => {
        item.tasks.forEach(task => {
            const start = new Date(task.start_date)
            const end = new Date(task.end_date)
            if (!hasData || start < minDate) minDate = start
            if (!hasData || end > maxDate) maxDate = end
            hasData = true
        })
    })

    if (!hasData) {
        minDate = new Date()
        maxDate = new Date()
        maxDate.setDate(maxDate.getDate() + 30)
    }

    // Extend range a bit
    minDate.setDate(minDate.getDate() - 3)
    maxDate.setDate(maxDate.getDate() + 7)

    return { start: minDate, end: maxDate }
}

const getDaysArray = (start: Date, end: Date, holidays: Set<string>): Date[] => {
    const days: Date[] = []
    const current = new Date(start)

    while (current <= end) {
        const dateStr = current.toISOString().split('T')[0]
        const dayOfWeek = current.getDay()
        // Skip weekends and holidays
        if (dayOfWeek !== 0 && dayOfWeek !== 6 && !holidays.has(dateStr)) {
            days.push(new Date(current))
        }
        current.setDate(current.getDate() + 1)
    }

    return days
}

const formatDate = (date: Date): string => {
    return `${date.getMonth() + 1}/${date.getDate()}`
}

const formatDateISO = (date: Date): string => {
    return date.toISOString().split('T')[0]
}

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
    if (customColor) return customColor
    return DEPARTMENT_COLORS[department] || '#6B7280'
}

// ========== Main Component ==========
export default function GanttChart() {
    const [projects, setProjects] = useState<Project[]>([])
    const [selectedProjectId, setSelectedProjectId] = useState<string>('')
    const [ganttData, setGanttData] = useState<GanttData | null>(null)
    const [loading, setLoading] = useState(false)
    const [viewMode, setViewMode] = useState<'day' | 'month'>('day')
    const [holidays, setHolidays] = useState<Set<string>>(new Set())

    // Add item modal
    const [showAddItemModal, setShowAddItemModal] = useState(false)
    const [addItemType, setAddItemType] = useState<'software' | 'hardware'>('software')
    const [newItemName, setNewItemName] = useState('')

    // Add task modal
    const [showAddTaskModal, setShowAddTaskModal] = useState(false)
    const [addTaskItemId, setAddTaskItemId] = useState('')
    const [newTask, setNewTask] = useState({ department: '', start_date: '', end_date: '' })

    // Export
    const [exporting, setExporting] = useState(false)
    const chartRef = useRef<HTMLDivElement>(null)

    // Fetch projects
    useEffect(() => {
        const fetchProjects = async () => {
            const token = localStorage.getItem('token')
            const res = await fetch('/api/projects', {
                headers: { 'Authorization': token ? `Bearer ${token}` : '' }
            })
            if (res.ok) {
                const data = await res.json()
                setProjects(data)
            }
        }
        fetchProjects()
    }, [])

    // Fetch gantt data when project selected
    useEffect(() => {
        if (!selectedProjectId) {
            setGanttData(null)
            return
        }

        const fetchGantt = async () => {
            setLoading(true)
            const token = localStorage.getItem('token')
            const year = new Date().getFullYear()
            const res = await fetch(`/api/projects/${selectedProjectId}/gantt?year=${year}`, {
                headers: { 'Authorization': token ? `Bearer ${token}` : '' }
            })
            if (res.ok) {
                const data = await res.json()
                setGanttData(data)
                setHolidays(new Set(data.holidays || []))
            }
            setLoading(false)
        }
        fetchGantt()
    }, [selectedProjectId])

    // Add item
    const handleAddItem = async () => {
        if (!newItemName.trim() || !selectedProjectId) return
        const token = localStorage.getItem('token')
        const res = await fetch(`/api/projects/${selectedProjectId}/gantt/items`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': token ? `Bearer ${token}` : ''
            },
            body: JSON.stringify({ type: addItemType, name: newItemName })
        })
        if (res.ok) {
            setShowAddItemModal(false)
            setNewItemName('')
            // Refresh
            const year = new Date().getFullYear()
            const res2 = await fetch(`/api/projects/${selectedProjectId}/gantt?year=${year}`, {
                headers: { 'Authorization': token ? `Bearer ${token}` : '' }
            })
            if (res2.ok) setGanttData(await res2.json())
        }
    }

    // Delete item
    const handleDeleteItem = async (itemId: string) => {
        if (!confirm('确定删除此排期项？')) return
        const token = localStorage.getItem('token')
        await fetch(`/api/projects/${selectedProjectId}/gantt/items/${itemId}`, {
            method: 'DELETE',
            headers: { 'Authorization': token ? `Bearer ${token}` : '' }
        })
        // Refresh
        const year = new Date().getFullYear()
        const res = await fetch(`/api/projects/${selectedProjectId}/gantt?year=${year}`, {
            headers: { 'Authorization': token ? `Bearer ${token}` : '' }
        })
        if (res.ok) setGanttData(await res.json())
    }

    // Add task
    const handleAddTask = async () => {
        if (!newTask.department || !newTask.start_date || !newTask.end_date) return
        const token = localStorage.getItem('token')
        const res = await fetch(`/api/projects/${selectedProjectId}/gantt/items/${addTaskItemId}/tasks`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': token ? `Bearer ${token}` : ''
            },
            body: JSON.stringify(newTask)
        })
        if (res.ok) {
            setShowAddTaskModal(false)
            setNewTask({ department: '', start_date: '', end_date: '' })
            // Refresh
            const year = new Date().getFullYear()
            const res2 = await fetch(`/api/projects/${selectedProjectId}/gantt?year=${year}`, {
                headers: { 'Authorization': token ? `Bearer ${token}` : '' }
            })
            if (res2.ok) setGanttData(await res2.json())
        }
    }

    // Delete task
    const handleDeleteTask = async (taskId: string) => {
        if (!confirm('确定删除此任务？')) return
        const token = localStorage.getItem('token')
        await fetch(`/api/projects/${selectedProjectId}/gantt/tasks/${taskId}`, {
            method: 'DELETE',
            headers: { 'Authorization': token ? `Bearer ${token}` : '' }
        })
        // Refresh
        const year = new Date().getFullYear()
        const res = await fetch(`/api/projects/${selectedProjectId}/gantt?year=${year}`, {
            headers: { 'Authorization': token ? `Bearer ${token}` : '' }
        })
        if (res.ok) setGanttData(await res.json())
    }

    // Export to PNG
    const handleExportPNG = async () => {
        if (!chartRef.current) return
        setExporting(true)
        try {
            const canvas = await html2canvas(chartRef.current, { scale: 2 })
            const link = document.createElement('a')
            link.download = `gantt-${ganttData?.project_name || 'chart'}.png`
            link.href = canvas.toDataURL()
            link.click()
        } finally {
            setExporting(false)
        }
    }

    // Export to PDF
    const handleExportPDF = async () => {
        if (!chartRef.current) return
        setExporting(true)
        try {
            const canvas = await html2canvas(chartRef.current, { scale: 2 })
            const imgData = canvas.toDataURL('image/png')
            const pdf = new jsPDF('l', 'mm', 'a4')
            const pdfWidth = pdf.internal.pageSize.getWidth()
            const pdfHeight = (canvas.height * pdfWidth) / canvas.width
            pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight)
            pdf.save(`gantt-${ganttData?.project_name || 'chart'}.pdf`)
        } finally {
            setExporting(false)
        }
    }

    // Render gantt section
    const renderGanttSection = (title: string, items: GanttItem[], type: 'software' | 'hardware') => {
        const allItems = [...(ganttData?.software || []), ...(ganttData?.hardware || [])]
        const { start, end } = getDateRange(allItems)
        const days = getDaysArray(start, end, holidays)

        if (days.length === 0) {
            return (
                <div className="bg-white rounded-lg border border-gray-200 p-6 mb-6">
                    <div className="flex items-center justify-between mb-4">
                        <h3 className="font-semibold text-gray-900">{title}</h3>
                        <button
                            onClick={() => { setAddItemType(type); setShowAddItemModal(true) }}
                            className="flex items-center gap-1 text-sm text-primary-600 hover:text-primary-700"
                        >
                            <Plus className="w-4 h-4" /> 添加{type === 'software' ? '功能' : '施工项'}
                        </button>
                    </div>
                    <p className="text-gray-500 text-center py-8">暂无排期数据</p>
                </div>
            )
        }

        const dayWidth = viewMode === 'day' ? 40 : 20
        const chartWidth = days.length * dayWidth

        return (
            <div className="bg-white rounded-lg border border-gray-200 mb-6 overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3 bg-gray-50 border-b">
                    <h3 className="font-semibold text-gray-900">{title}</h3>
                    <button
                        onClick={() => { setAddItemType(type); setShowAddItemModal(true) }}
                        className="flex items-center gap-1 text-sm text-primary-600 hover:text-primary-700"
                    >
                        <Plus className="w-4 h-4" /> 添加{type === 'software' ? '功能' : '施工项'}
                    </button>
                </div>

                <div className="overflow-x-auto">
                    <div style={{ minWidth: chartWidth + 200 }}>
                        {/* Header */}
                        <div className="flex border-b bg-gray-50">
                            <div className="w-48 shrink-0 px-4 py-2 font-medium text-gray-600 border-r">
                                {type === 'software' ? '功能/部门' : '施工项/部门'}
                            </div>
                            <div className="flex">
                                {days.map((day, i) => (
                                    <div
                                        key={i}
                                        className="text-center text-xs text-gray-500 border-r"
                                        style={{ width: dayWidth }}
                                    >
                                        {formatDate(day)}
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Items */}
                        {items.length === 0 ? (
                            <div className="px-4 py-8 text-center text-gray-400">
                                点击上方按钮添加{type === 'software' ? '功能模块' : '施工项'}
                            </div>
                        ) : (
                            items.map(item => (
                                <div key={item.id} className="border-b last:border-b-0">
                                    {/* Item header */}
                                    <div className="flex items-center bg-gray-50/50 border-b">
                                        <div className="w-48 shrink-0 px-4 py-2 flex items-center justify-between border-r">
                                            <span className="font-medium text-gray-800">{item.name}</span>
                                            <div className="flex gap-1">
                                                <button
                                                    onClick={() => { setAddTaskItemId(item.id); setShowAddTaskModal(true) }}
                                                    className="p-1 hover:bg-gray-200 rounded"
                                                    title="添加部门任务"
                                                >
                                                    <Plus className="w-3 h-3 text-gray-500" />
                                                </button>
                                                <button
                                                    onClick={() => handleDeleteItem(item.id)}
                                                    className="p-1 hover:bg-red-100 rounded"
                                                    title="删除"
                                                >
                                                    <Trash2 className="w-3 h-3 text-red-400" />
                                                </button>
                                            </div>
                                        </div>
                                        <div style={{ width: chartWidth }} />
                                    </div>

                                    {/* Tasks */}
                                    {item.tasks.map(task => {


                                        // Find positions
                                        const startIdx = days.findIndex(d => formatDateISO(d) >= task.start_date)
                                        const endIdx = days.findIndex(d => formatDateISO(d) > task.end_date)
                                        const actualEndIdx = endIdx === -1 ? days.length : endIdx

                                        if (startIdx === -1) return null

                                        const left = startIdx * dayWidth
                                        const width = Math.max((actualEndIdx - startIdx) * dayWidth - 4, 20)

                                        return (
                                            <div key={task.id} className="flex items-center h-10 border-b last:border-b-0">
                                                <div className="w-48 shrink-0 px-4 flex items-center justify-between border-r text-sm text-gray-600">
                                                    <span className="pl-4">├ {task.department}</span>
                                                    <button
                                                        onClick={() => handleDeleteTask(task.id)}
                                                        className="p-1 hover:bg-red-100 rounded opacity-0 group-hover:opacity-100"
                                                    >
                                                        <X className="w-3 h-3 text-red-400" />
                                                    </button>
                                                </div>
                                                <div className="relative h-full flex items-center" style={{ width: chartWidth }}>
                                                    <div
                                                        className="absolute h-6 rounded text-white text-xs flex items-center justify-center px-2 shadow-sm cursor-pointer hover:opacity-90"
                                                        style={{
                                                            left: left + 2,
                                                            width,
                                                            backgroundColor: getTaskColor(task.department, task.color)
                                                        }}
                                                        title={`${task.start_date} ~ ${task.end_date}`}
                                                    >
                                                        {width > 60 && task.department}
                                                    </div>
                                                </div>
                                            </div>
                                        )
                                    })}

                                    {item.tasks.length === 0 && (
                                        <div className="flex items-center h-10">
                                            <div className="w-48 shrink-0 px-4 text-sm text-gray-400 border-r">
                                                暂无任务
                                            </div>
                                        </div>
                                    )}
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </div>
        )
    }

    return (
        <div className="p-6 space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <h1 className="text-2xl font-bold text-gray-900">项目甘特图</h1>
                <div className="flex items-center gap-4">
                    {/* Project selector */}
                    <select
                        value={selectedProjectId}
                        onChange={e => setSelectedProjectId(e.target.value)}
                        className="px-4 py-2 border border-gray-300 rounded-lg bg-white text-gray-700 focus:ring-2 focus:ring-primary-500"
                    >
                        <option value="">选择项目...</option>
                        {projects.map(p => (
                            <option key={p.id} value={p.id}>{p.name}</option>
                        ))}
                    </select>

                    {/* View mode */}
                    <div className="flex bg-gray-100 rounded-lg p-1">
                        <button
                            onClick={() => setViewMode('day')}
                            className={`px-3 py-1.5 text-sm rounded-md ${viewMode === 'day' ? 'bg-white shadow text-primary-600' : 'text-gray-600'}`}
                        >
                            按天
                        </button>
                        <button
                            onClick={() => setViewMode('month')}
                            className={`px-3 py-1.5 text-sm rounded-md ${viewMode === 'month' ? 'bg-white shadow text-primary-600' : 'text-gray-600'}`}
                        >
                            按月
                        </button>
                    </div>

                    {/* Export */}
                    {ganttData && (
                        <div className="relative group">
                            <button className="flex items-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-gray-700">
                                <Download className="w-4 h-4" />
                                导出
                                <ChevronDown className="w-4 h-4" />
                            </button>
                            <div className="absolute right-0 mt-1 bg-white border rounded-lg shadow-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-10">
                                <button
                                    onClick={handleExportPNG}
                                    disabled={exporting}
                                    className="block w-full px-4 py-2 text-left text-sm hover:bg-gray-50"
                                >
                                    导出 PNG
                                </button>
                                <button
                                    onClick={handleExportPDF}
                                    disabled={exporting}
                                    className="block w-full px-4 py-2 text-left text-sm hover:bg-gray-50"
                                >
                                    导出 PDF
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Content */}
            {loading && (
                <div className="flex items-center justify-center py-20">
                    <Loader2 className="w-8 h-8 animate-spin text-primary-600" />
                </div>
            )}

            {!loading && !selectedProjectId && (
                <div className="text-center py-20 text-gray-500">
                    <Calendar className="w-16 h-16 mx-auto mb-4 text-gray-300" />
                    <p>请先选择一个项目</p>
                </div>
            )}

            {!loading && ganttData && (
                <div ref={chartRef} className="space-y-6 bg-gray-50 p-4 rounded-xl">
                    {/* Software section */}
                    {ganttData.types.includes('software') && (
                        renderGanttSection('软件建设排期', ganttData.software, 'software')
                    )}

                    {/* Hardware section */}
                    {ganttData.types.includes('hardware') && (
                        renderGanttSection('硬件建设排期', ganttData.hardware, 'hardware')
                    )}

                    <p className="text-xs text-gray-400 text-center">注: 周末及法定节假日已自动跳过</p>
                </div>
            )}

            {/* Add Item Modal */}
            {showAddItemModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                    <div className="bg-white rounded-xl p-6 w-96 shadow-xl">
                        <h3 className="text-lg font-semibold mb-4">
                            添加{addItemType === 'software' ? '功能模块' : '施工项'}
                        </h3>
                        <input
                            type="text"
                            value={newItemName}
                            onChange={e => setNewItemName(e.target.value)}
                            placeholder={addItemType === 'software' ? '如：用户管理' : '如：机房改造'}
                            className="w-full px-4 py-2 border rounded-lg mb-4"
                            autoFocus
                        />
                        <div className="flex justify-end gap-2">
                            <button
                                onClick={() => setShowAddItemModal(false)}
                                className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg"
                            >
                                取消
                            </button>
                            <button
                                onClick={handleAddItem}
                                className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700"
                            >
                                添加
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Add Task Modal */}
            {showAddTaskModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                    <div className="bg-white rounded-xl p-6 w-96 shadow-xl">
                        <h3 className="text-lg font-semibold mb-4">添加部门任务</h3>
                        <div className="space-y-4">
                            <input
                                type="text"
                                value={newTask.department}
                                onChange={e => setNewTask({ ...newTask, department: e.target.value })}
                                placeholder="部门名称（如：产品、UI、前端）"
                                className="w-full px-4 py-2 border rounded-lg"
                            />
                            <div className="flex gap-2">
                                <input
                                    type="date"
                                    value={newTask.start_date}
                                    onChange={e => setNewTask({ ...newTask, start_date: e.target.value })}
                                    className="flex-1 px-4 py-2 border rounded-lg"
                                />
                                <input
                                    type="date"
                                    value={newTask.end_date}
                                    onChange={e => setNewTask({ ...newTask, end_date: e.target.value })}
                                    className="flex-1 px-4 py-2 border rounded-lg"
                                />
                            </div>
                        </div>
                        <div className="flex justify-end gap-2 mt-4">
                            <button
                                onClick={() => setShowAddTaskModal(false)}
                                className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg"
                            >
                                取消
                            </button>
                            <button
                                onClick={handleAddTask}
                                className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700"
                            >
                                添加
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
