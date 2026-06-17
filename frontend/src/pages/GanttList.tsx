import { useState, useEffect, useRef } from 'react'
import { Plus, Loader2, Calendar } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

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
    tasks: GanttTask[]
}

interface GanttProject {
    project_id: string
    project_name: string
    software: GanttItem[]
    hardware: GanttItem[]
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



const GanttProjectCard = ({ project }: { project: GanttProject }) => {
    const navigate = useNavigate()
    const [viewType, setViewType] = useState<'software' | 'hardware'>('software')
    const [items, setItems] = useState<GanttItem[]>(project.software)
    const [currentIndex, setCurrentIndex] = useState(0)
    const scrollContainerRef = useRef<HTMLDivElement>(null)
    const [isDragging, setIsDragging] = useState(false)
    const [startX, setStartX] = useState(0)
    const [scrollLeft, setScrollLeft] = useState(0)

    // 当类型切换时，重置 items 和 index
    useEffect(() => {
        const newItems = viewType === 'software' ? project.software : project.hardware
        setItems(newItems)
        setCurrentIndex(0)
    }, [viewType, project])

    // 处理滚动切换功能
    const handleScroll = () => {
        if (!scrollContainerRef.current || items.length === 0) return

        const container = scrollContainerRef.current
        const scrollX = container.scrollLeft

        // 简单的逻辑：根据滚动位置找到当前最合适的 Item
        // 这里我们可以根据 Item 的开始日期权重来切换，但在预览中，我们简单地根据滚动宽度分段
        // 或者更准确：每个 Item 占据一定的宽度区域。
        // 由于布局是动态的，且用户要求“滑动到下一个功能开始日期时自动切换”，详情页的逻辑更复杂。
        // 在预览中，我们可以按 Item 顺序排列。

        const itemWidth = 300 // 假设每个 Item 预览占位宽度
        const newIndex = Math.min(Math.floor(scrollX / itemWidth), items.length - 1)
        if (newIndex !== currentIndex && newIndex >= 0) {
            setCurrentIndex(newIndex)
        }
    }

    // 滚轮切换软件/硬件
    const handleWheel = (e: React.WheelEvent) => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            setViewType(prev => prev === 'software' ? 'hardware' : 'software')
        }
    }

    // 拖拽逻辑
    const handleMouseDown = (e: React.MouseEvent) => {
        if (!scrollContainerRef.current) return
        setIsDragging(true)
        setStartX(e.pageX - scrollContainerRef.current.offsetLeft)
        setScrollLeft(scrollContainerRef.current.scrollLeft)
    }

    const handleMouseMove = (e: React.MouseEvent) => {
        if (!isDragging || !scrollContainerRef.current) return
        e.preventDefault()
        const x = e.pageX - scrollContainerRef.current.offsetLeft
        const walk = (x - startX) * 1.5
        scrollContainerRef.current.scrollLeft = scrollLeft - walk
    }

    const stopDragging = () => setIsDragging(false)

    return (
        <div
            className="group flex border-b hover:bg-gray-50/50 transition-colors"
            onWheel={handleWheel}
        >
            {/* 左侧项目名 */}
            <div
                className="w-64 shrink-0 px-6 py-8 flex flex-col justify-center border-r cursor-pointer hover:bg-gray-100 transition-colors"
                onClick={() => navigate(`/gantt/${project.project_id}`)}
            >
                <h3 className="font-bold text-lg text-gray-900 truncate">{project.project_name}</h3>
                <span className="text-xs text-gray-400 mt-1 uppercase tracking-wider">
                    {viewType === 'software' ? '软件建设' : '硬件建设'}
                </span>
            </div>

            {/* 右侧预览区 */}
            <div className="flex-1 relative overflow-hidden flex items-center px-4">
                <div
                    ref={scrollContainerRef}
                    className="w-full h-32 overflow-x-auto scrollbar-hide select-none flex items-center"
                    onScroll={handleScroll}
                    onMouseDown={handleMouseDown}
                    onMouseMove={handleMouseMove}
                    onMouseUp={stopDragging}
                    onMouseLeave={stopDragging}
                    style={{ scrollBehavior: isDragging ? 'auto' : 'smooth' }}
                >
                    {items.length === 0 ? (
                        <div className="text-gray-300 text-sm italic w-full text-center">暂无排期配置</div>
                    ) : (
                        <div className="flex gap-4 pr-96"> {/* 增加间距和结尾留白以支持滑动 */}
                            {items.map((item) => (
                                <div key={item.id} className="min-w-[400px] bg-white/40 backdrop-blur-sm rounded-lg border border-gray-100 p-3 shadow-sm">
                                    <div className="flex items-center justify-between mb-2">
                                        <span className="text-xs font-bold text-gray-500 uppercase tracking-tight">{item.name}</span>
                                        <span className="text-[10px] text-gray-400">{item.tasks.length} 任务</span>
                                    </div>
                                    {(() => {
                                        if (item.tasks.length === 0) return <div className="text-[10px] text-gray-400 italic">暂无排期</div>

                                        // Calculate aggregates
                                        const dates = item.tasks.map(t => ({ start: new Date(t.start_date), end: new Date(t.end_date) }))
                                        const minDate = new Date(Math.min(...dates.map(d => d.start.getTime())))
                                        const maxDate = new Date(Math.max(...dates.map(d => d.end.getTime())))

                                        const startStr = minDate.toISOString().split('T')[0]
                                        const endStr = maxDate.toISOString().split('T')[0]
                                        const duration = Math.floor((maxDate.getTime() - minDate.getTime()) / (1000 * 3600 * 24)) + 1

                                        // Departments
                                        const depts = Array.from(new Set(item.tasks.map(t => t.department)))

                                        return (
                                            <div className="space-y-3">
                                                <div className="flex items-center gap-2 text-[11px] text-gray-600">
                                                    <span className="bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded font-bold">{duration}天</span>
                                                    <span className="text-gray-400">|</span>
                                                    <span className="font-mono">{startStr}</span>
                                                    <span className="text-gray-300">→</span>
                                                    <span className="font-mono">{endStr}</span>
                                                </div>
                                                <div className="flex flex-wrap gap-1">
                                                    {depts.map(dept => (
                                                        <span
                                                            key={dept}
                                                            className="text-[10px] px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200"
                                                            style={{
                                                                backgroundColor: `${DEPARTMENT_COLORS[dept]}15`,
                                                                color: DEPARTMENT_COLORS[dept],
                                                                borderColor: `${DEPARTMENT_COLORS[dept]}30`
                                                            }}
                                                        >
                                                            {dept}
                                                        </span>
                                                    ))}
                                                </div>
                                            </div>
                                        )
                                    })()}
                                </div>
                            ))}
                        </div>
                    )}
                </div>

            </div>
        </div>
    )
}

export default function GanttList() {
    const [projects, setProjects] = useState<GanttProject[]>([])
    const [allProjects, setAllProjects] = useState<{ id: string, name: string }[]>([])
    const [loading, setLoading] = useState(true)
    const [showProjectPicker, setShowProjectPicker] = useState(false)
    const [searchQuery, setSearchQuery] = useState('')
    const navigate = useNavigate()

    useEffect(() => {
        const fetchData = async () => {
            setLoading(true)
            const token = localStorage.getItem('token')
            const headers = { 'Authorization': token ? `Bearer ${token}` : '' }

            try {
                // 获取有甘特图的项目
                const res = await fetch('/api/projects/gantt/list', { headers })
                if (res.ok) setProjects(await res.json())

                // 获取所有项目（用于"创建"新甘特图）
                const resAll = await fetch('/api/projects', { headers })
                if (resAll.ok) setAllProjects(await resAll.json())
            } catch (err) {
                console.error(err)
            } finally {
                setLoading(false)
            }
        }
        fetchData()
    }, [])

    // 根据搜索过滤项目
    const filteredProjects = allProjects.filter(p =>
        p.name.toLowerCase().includes(searchQuery.toLowerCase())
    )

    return (
        <div className="p-0 min-h-screen bg-white">
            <div className="max-w-7xl mx-auto">
                {/* Header */}
                <div className="px-8 py-10 border-b flex items-center justify-between bg-white sticky top-0 z-20">
                    <div>
                        <h1 className="text-3xl font-black text-gray-900 tracking-tight">项目甘特图</h1>
                        <p className="text-gray-500 mt-2">预览排期进度，鼠标滚轮切换软硬件视图</p>
                    </div>

                    <button
                        onClick={() => setShowProjectPicker(true)}
                        className="flex items-center gap-2 px-6 py-3 bg-primary-600 hover:bg-primary-700 text-white rounded-full font-bold shadow-lg shadow-primary-200 transition-all active:scale-95"
                    >
                        <Plus className="w-5 h-5" />
                        设置新排期
                    </button>
                </div>

                {/* Content */}
                {loading ? (
                    <div className="flex flex-col items-center justify-center py-40">
                        <Loader2 className="w-12 h-12 animate-spin text-primary-500" />
                        <span className="text-gray-400 mt-4 font-medium">加载排期数据...</span>
                    </div>
                ) : projects.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-40 text-gray-400">
                        <Calendar className="w-20 h-20 mb-6 text-gray-100" />
                        <h2 className="text-xl font-bold text-gray-600">暂无已保存的排期记录</h2>
                        <p className="mt-2 text-sm">点击右上角按钮开始为项目设置第一个甘特图</p>
                    </div>
                ) : (
                    <div className="divide-y border-b">
                        {projects.map(p => (
                            <GanttProjectCard key={p.project_id} project={p} />
                        ))}
                    </div>
                )}

                <div className="p-8 text-center">
                    <p className="text-xs text-gray-300 uppercase tracking-widest font-bold">
                        - AutoDoc AI Project Management -
                    </p>
                </div>
            </div>

            {/* 项目选择弹窗 */}
            {showProjectPicker && (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200">
                        <div className="px-6 py-5 border-b bg-gray-50">
                            <h3 className="text-xl font-bold text-gray-900">选择项目</h3>
                            <p className="text-sm text-gray-500 mt-1">选择一个项目来设置或编辑甘特图排期</p>
                        </div>

                        {/* 搜索框 */}
                        <div className="px-6 py-4 border-b">
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="搜索项目..."
                                className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-all"
                                autoFocus
                            />
                        </div>

                        {/* 项目列表 */}
                        <div className="max-h-80 overflow-y-auto">
                            {filteredProjects.length === 0 ? (
                                <div className="py-12 text-center text-gray-400">
                                    {searchQuery ? '没有找到匹配的项目' : '暂无项目'}
                                </div>
                            ) : (
                                filteredProjects.map(p => (
                                    <button
                                        key={p.id}
                                        onClick={() => {
                                            setShowProjectPicker(false)
                                            setSearchQuery('')
                                            navigate(`/gantt/${p.id}`)
                                        }}
                                        className="w-full px-6 py-4 text-left hover:bg-primary-50 transition-colors flex items-center gap-4 border-b border-gray-50 last:border-b-0"
                                    >
                                        <div className="w-10 h-10 bg-primary-100 rounded-lg flex items-center justify-center shrink-0">
                                            <Calendar className="w-5 h-5 text-primary-600" />
                                        </div>
                                        <div className="min-w-0">
                                            <div className="font-medium text-gray-900 truncate">{p.name}</div>
                                            <div className="text-xs text-gray-400">点击设置排期</div>
                                        </div>
                                    </button>
                                ))
                            )}
                        </div>

                        {/* 底部按钮 */}
                        <div className="px-6 py-4 bg-gray-50 border-t flex justify-end">
                            <button
                                onClick={() => {
                                    setShowProjectPicker(false)
                                    setSearchQuery('')
                                }}
                                className="px-5 py-2 text-gray-600 hover:bg-gray-200 rounded-lg font-medium transition-colors"
                            >
                                取消
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
