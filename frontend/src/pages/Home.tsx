import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Calendar, Sparkles, AlertTriangle, TrendingUp, RefreshCw, ChevronRight } from 'lucide-react'
import { authFetch } from '../utils/authFetch'

// ============================================
// 时钟组件
// ============================================
function ClockWidget() {
    const [time, setTime] = useState(new Date())

    useEffect(() => {
        const timer = setInterval(() => setTime(new Date()), 1000)
        return () => clearInterval(timer)
    }, [])

    const weekDays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']

    return (
        <div className="dashboard-card bg-gradient-to-br from-indigo-500/10 to-purple-500/10 h-full flex flex-col justify-center items-center overflow-hidden">
            <div className="text-3xl md:text-5xl lg:text-6xl font-bold text-gray-800 font-mono tracking-wider whitespace-nowrap">
                {time.toLocaleTimeString('zh-CN', { hour12: false })}
            </div>
            <div className="mt-2 md:mt-4 text-sm md:text-base lg:text-lg text-gray-500 whitespace-nowrap">
                {time.getFullYear()}年{time.getMonth() + 1}月{time.getDate()}日 {weekDays[time.getDay()]}
            </div>
        </div>
    )
}

// ============================================
// 日历组件
// ============================================
function CalendarWidget() {
    const today = new Date()
    const year = today.getFullYear()
    const month = today.getMonth()

    const firstDay = new Date(year, month, 1).getDay()
    const daysInMonth = new Date(year, month + 1, 0).getDate()

    const days: (number | null)[] = []
    for (let i = 0; i < firstDay; i++) {
        days.push(null)
    }
    for (let i = 1; i <= daysInMonth; i++) {
        days.push(i)
    }

    const monthNames = ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月']

    return (
        <div className="dashboard-card h-full flex flex-col overflow-hidden">
            <div className="flex items-center justify-between mb-2 shrink-0">
                <h3 className="font-bold text-gray-800 flex items-center gap-2 text-sm">
                    <Calendar className="w-4 h-4 text-blue-500" />
                    {monthNames[month]} {year}
                </h3>
            </div>
            <div className="grid grid-cols-7 gap-0.5 text-center content-start overflow-hidden">
                {['日', '一', '二', '三', '四', '五', '六'].map(d => (
                    <div key={d} className="text-gray-400 font-medium text-xs py-0.5">{d}</div>
                ))}
                {days.map((day, idx) => (
                    <div
                        key={idx}
                        className={`py-1 rounded text-xs transition-all ${day === today.getDate()
                            ? 'bg-primary-600 text-white font-bold'
                            : day ? 'text-gray-600 hover:bg-gray-100' : ''
                            }`}
                    >
                        {day}
                    </div>
                ))}
            </div>
        </div>
    )
}

// ============================================
// 假期倒计时组件
// ============================================
// ============================================
// 假期倒计时组件
// ============================================
function HolidayCountdown() {
    const [nextHoliday, setNextHoliday] = useState<{ name: string, date: Date, emoji: string } | null>(null)
    const [loading, setLoading] = useState(true)

    const fetchHolidays = async () => {
        try {
            const token = localStorage.getItem('token')
            const now = new Date()
            const year = now.getFullYear()

            // 获取今年和明年的数据
            const [resCurrent, resNext] = await Promise.all([
                fetch(`/api/projects/holidays?year=${year}`, {
                    headers: { 'Authorization': token ? `Bearer ${token}` : '' }
                }),
                fetch(`/api/projects/holidays?year=${year + 1}`, {
                    headers: { 'Authorization': token ? `Bearer ${token}` : '' }
                })
            ])

            let allHolidays: string[] = []
            let allDetails: Record<string, string> = {}

            if (resCurrent.ok) {
                const data = await resCurrent.json()
                allHolidays = [...allHolidays, ...(data.holidays || [])]
                allDetails = { ...allDetails, ...(data.details || {}) }
            }
            if (resNext.ok) {
                const data = await resNext.json()
                allHolidays = [...allHolidays, ...(data.holidays || [])]
                allDetails = { ...allDetails, ...(data.details || {}) }
            }

            // 找出所有未来假期
            const futureHolidays = allHolidays
                .filter((d: string) => d >= now.toISOString().split('T')[0])
                .sort()

            if (futureHolidays.length > 0) {
                // 找到第一个未来假期点
                let targetDateStr = futureHolidays[0]
                let name = allDetails[targetDateStr]

                // Fallback name
                if (!name) name = "假期"

                // Emoji map
                let emoji = '🎉'
                if (name.includes('元旦')) emoji = '🎉'
                else if (name.includes('春节')) emoji = '🧧'
                else if (name.includes('清明')) emoji = '🌸'
                else if (name.includes('劳动')) emoji = '💪'
                else if (name.includes('端午')) emoji = '🐲'
                else if (name.includes('中秋')) emoji = '🥮'
                else if (name.includes('国庆')) emoji = '🇨🇳'

                setNextHoliday({
                    name: name,
                    date: new Date(targetDateStr),
                    emoji: emoji
                })
            }
        } catch (e) {
            console.error("Failed to fetch holidays", e)
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        fetchHolidays()
    }, [])

    // 如果 API 失败或没有数据，回退到硬编码 (可选，或者显示无)
    // 这里为了体验，如果没有 API 数据，暂时显示加载中或空

    if (loading) {
        return (
            <div className="dashboard-card bg-gradient-to-br from-orange-500/10 to-rose-500/10 h-full flex flex-col justify-center items-center">
                <div className="animate-pulse text-gray-400">加载假期中...</div>
            </div>
        )
    }

    if (!nextHoliday) {
        return (
            <div className="dashboard-card bg-gradient-to-br from-orange-500/10 to-rose-500/10 h-full flex flex-col justify-center items-center">
                <div className="text-gray-500">暂无假期信息 📅</div>
            </div>
        )
    }

    const now = new Date()
    // Set to start of day for accurate day diff
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const targetStart = new Date(nextHoliday.date.getFullYear(), nextHoliday.date.getMonth(), nextHoliday.date.getDate())

    const diff = Math.max(0, targetStart.getTime() - todayStart.getTime())
    const days = Math.floor(diff / (1000 * 60 * 60 * 24))
    // Hours doesn't make much sense if we only have date precision, so just days is better or just ignore hours.
    // Original had hours. Let's keep it 0 or calculate from now to target 00:00?
    // Target date from API is 00:00 UTC? No, Parse date string in local.
    // "2024-05-01" -> new Date("2024-05-01") is usually UTC 00:00 or Local 00:00 depending on browser. 
    // Best to parse parts.

    // Actually nextHoliday.date is constructed via new Date(string).

    // Just show Days.

    return (
        <div className="dashboard-card bg-gradient-to-br from-orange-500/10 to-rose-500/10 h-full flex flex-col justify-center items-center">
            <div className="text-5xl mb-3">{nextHoliday.emoji}</div>
            <div className="text-lg text-gray-600 mb-2">距离 <span className="font-bold text-gray-800">{nextHoliday.name}</span></div>
            <div className="flex gap-4 items-end">
                <div className="text-center">
                    <div className="text-4xl font-bold text-orange-600">{days}</div>
                    <div className="text-sm text-gray-500">天</div>
                </div>
            </div>
        </div>
    )
}

// ============================================
// 励志名言组件
// ============================================
function QuoteWidget() {
    const [quote, setQuote] = useState('')
    const [loading, setLoading] = useState(true)

    const defaultQuotes = [
        "每一个今天都是明天的起点。",
        "成功不是终点，失败也不是终结，唯有前行的勇气才是永恒。",
        "不积跬步，无以至千里。",
        "机会总是留给有准备的人。",
        "星光不负赶路人，时光不负有心人。",
        "越努力，越幸运。",
        "梦想不会逃跑，逃跑的永远是自己。",
        "今日事，今日毕。"
    ]

    const fetchQuote = async () => {
        setLoading(true)
        try {
            const res = await fetch('/api/dashboard/quote')
            if (res.ok) {
                const data = await res.json()
                setQuote(data.quote)
            } else {
                // 使用默认名言
                setQuote(defaultQuotes[Math.floor(Math.random() * defaultQuotes.length)])
            }
        } catch {
            setQuote(defaultQuotes[Math.floor(Math.random() * defaultQuotes.length)])
        }
        setLoading(false)
    }

    useEffect(() => {
        fetchQuote()
    }, [])

    return (
        <div className="dashboard-card bg-gradient-to-br from-emerald-500/10 to-teal-500/10 h-full flex flex-col">
            <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-gray-800 flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-emerald-500" />
                    每日一言
                </h3>
                <button
                    onClick={fetchQuote}
                    disabled={loading}
                    className="p-1.5 hover:bg-white/50 rounded-lg transition-colors text-gray-400 hover:text-emerald-600"
                >
                    <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                </button>
            </div>
            <div className="flex-1 flex items-center justify-center">
                <p className="text-lg text-gray-700 text-center leading-relaxed italic">
                    "{quote || '加载中...'}"
                </p>
            </div>
        </div>
    )
}

// ============================================
// 紧急任务组件
// ============================================
function UrgentTasksWidget() {
    const navigate = useNavigate()
    const [tasks, setTasks] = useState<any[]>([])

    useEffect(() => {
        authFetch('/api/tasks/')
            .then(res => res.json())
            .then(data => {
                // 筛选紧急任务 (高优先级 + 未完成)
                // Filter: Priority is 'high' AND status is NOT 'done' (completed is not reliable if missing)
                const urgent = (data || [])
                    .filter((t: any) => t.priority === 'high' && t.status !== 'done')
                    .slice(0, 5)
                setTasks(urgent)
            })
            .catch(() => setTasks([]))
    }, [])

    return (
        <div className="dashboard-card h-full flex flex-col">
            <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-gray-800 flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5 text-red-500" />
                    紧急任务
                </h3>
                <button
                    onClick={() => navigate('/tasks')}
                    className="text-xs text-gray-400 hover:text-primary-600 flex items-center gap-1"
                >
                    查看全部 <ChevronRight className="w-3 h-3" />
                </button>
            </div>
            <div className="flex-1 space-y-2 overflow-auto">
                {tasks.length === 0 ? (
                    <div className="flex-1 flex items-center justify-center text-gray-400 text-sm h-full">
                        暂无紧急任务 🎉
                    </div>
                ) : (
                    tasks.map((task: any) => (
                        <div
                            key={task.id}
                            className="flex items-center gap-3 p-2.5 bg-red-50 rounded-lg border border-red-100 hover:border-red-200 transition-colors cursor-pointer"
                            onClick={() => navigate('/tasks')}
                        >
                            <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                            <div className="flex-1 min-w-0">
                                <p className="text-sm text-gray-800 truncate">{task.title || task.content}</p>
                                {task.due_date && (
                                    <p className="text-xs text-red-500">截止: {task.due_date}</p>
                                )}
                            </div>
                        </div>
                    ))
                )}
            </div>
        </div>
    )
}

// ============================================
// 项目进度组件
// ============================================
function ProjectProgressWidget() {
    const navigate = useNavigate()
    const [projects, setProjects] = useState<any[]>([])

    useEffect(() => {
        authFetch('/api/projects')
            .then(res => res.json())
            .then(data => {
                // 获取最近3个未完成项目
                const incomplete = (data || [])
                    .filter((p: any) => p.status !== 'Completed')
                    .slice(0, 3)
                setProjects(incomplete)
            })
            .catch(() => setProjects([]))
    }, [])

    return (
        <div className="dashboard-card h-full flex flex-col">
            <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-gray-800 flex items-center gap-2">
                    <TrendingUp className="w-5 h-5 text-blue-500" />
                    项目进度
                </h3>
                <button
                    onClick={() => navigate('/projects')}
                    className="text-xs text-gray-400 hover:text-primary-600 flex items-center gap-1"
                >
                    查看全部 <ChevronRight className="w-3 h-3" />
                </button>
            </div>
            <div className="flex-1 space-y-3 overflow-auto">
                {projects.length === 0 ? (
                    <div className="flex-1 flex items-center justify-center text-gray-400 text-sm h-full">
                        暂无进行中的项目
                    </div>
                ) : (
                    projects.map((project: any) => {
                        // 使用后端计算的总进度
                        const progress = project.stats?.progress?.total || 0
                        return (
                            <div
                                key={project.id}
                                className="flex items-center gap-4 p-3 bg-gray-50 rounded-xl hover:bg-gray-100 transition-colors cursor-pointer"
                                onClick={() => navigate(`/projects/${project.id}`)}
                            >
                                {/* 圆形进度条 */}
                                <div className="relative w-12 h-12 shrink-0">
                                    <svg className="w-12 h-12 transform -rotate-90">
                                        <circle
                                            cx="24"
                                            cy="24"
                                            r="20"
                                            stroke="#e5e7eb"
                                            strokeWidth="4"
                                            fill="none"
                                        />
                                        <circle
                                            cx="24"
                                            cy="24"
                                            r="20"
                                            stroke="url(#progress-gradient)"
                                            strokeWidth="4"
                                            fill="none"
                                            strokeLinecap="round"
                                            strokeDasharray={`${progress * 1.256} 125.6`}
                                        />
                                        <defs>
                                            <linearGradient id="progress-gradient" x1="0%" y1="0%" x2="100%" y2="0%">
                                                <stop offset="0%" stopColor="#6366f1" />
                                                <stop offset="100%" stopColor="#8b5cf6" />
                                            </linearGradient>
                                        </defs>
                                    </svg>
                                    <div className="absolute inset-0 flex items-center justify-center text-xs font-bold text-gray-700">
                                        {progress}%
                                    </div>
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="text-sm font-medium text-gray-800 truncate">{project.name}</p>
                                    <p className="text-xs text-gray-500">
                                        {project.types?.join(' / ') || '项目'}
                                    </p>
                                </div>
                            </div>
                        )
                    })
                )}
            </div>
        </div>
    )
}

// ============================================
// 主页面
// ============================================
export default function Home() {
    const [wallpaper, setWallpaper] = useState('')

    useEffect(() => {
        // Load wallpaper from localStorage
        const saved = localStorage.getItem('homepage_wallpaper') || ''
        setWallpaper(saved)

        // Listen for wallpaper changes
        const handleWallpaperChange = (e: CustomEvent) => {
            setWallpaper(e.detail || '')
        }
        window.addEventListener('wallpaperChange', handleWallpaperChange as EventListener)
        return () => window.removeEventListener('wallpaperChange', handleWallpaperChange as EventListener)
    }, [])

    // Build background style
    const bgStyle: React.CSSProperties = wallpaper
        ? wallpaper.startsWith('data:')
            ? { backgroundImage: `url(${wallpaper})`, backgroundSize: 'cover', backgroundPosition: 'center' }
            : { background: wallpaper }
        : {}

    return (
        <div
            className="min-h-screen p-8 transition-all duration-500"
            style={{
                background: wallpaper ? undefined : 'linear-gradient(to bottom right, #f8fafc, #f1f5f9)',
                ...bgStyle
            }}
        >
            <div className="max-w-7xl mx-auto">
                {/* 页面标题 */}
                <div className="mb-8">
                    <h1 className={`text-3xl font-bold ${wallpaper ? 'text-white drop-shadow-lg' : 'text-gray-800'}`}>
                        欢迎回来 👋
                    </h1>

                </div>

                {/* 小组件网格 */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {/* 第一行 */}
                    <div className="h-56">
                        <ClockWidget />
                    </div>
                    <div className="h-56">
                        <CalendarWidget />
                    </div>
                    <div className="h-56">
                        <HolidayCountdown />
                    </div>

                    {/* 第二行 */}
                    <div className="h-56">
                        <QuoteWidget />
                    </div>
                    <div className="h-56">
                        <UrgentTasksWidget />
                    </div>
                    <div className="h-56">
                        <ProjectProgressWidget />
                    </div>
                </div>
            </div>

            {/* 卡片样式 */}
            <style>{`
                .dashboard-card {
                    background: rgba(255, 255, 255, 0.7);
                    backdrop-filter: blur(12px);
                    border-radius: 1rem;
                    padding: 1.5rem;
                    border: 1px solid rgba(255, 255, 255, 0.6);
                    box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -2px rgba(0, 0, 0, 0.05);
                    transition: all 0.3s ease;
                }
                .dashboard-card:hover {
                    box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -4px rgba(0, 0, 0, 0.05);
                    transform: translateY(-2px);
                }
            `}</style>
        </div>
    )
}

