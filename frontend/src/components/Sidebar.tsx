import { Link, useLocation } from 'react-router-dom'
import { MessageSquare, FileText, CheckSquare, Settings, Clock, Lock, Unlock, GripVertical, LogOut, LayoutTemplate, BookOpen, Home, BarChart3, Zap, PenTool } from 'lucide-react'
import { useState, useEffect } from 'react'
import { useAuth } from '../contexts/AuthContext'
import SettingsModal from './SettingsModal'

const VALID_ITEMS = [
    { id: 'dashboard', to: "/dashboard", icon: FileText, label: "项目资料生成" },
    { id: 'projects', to: "/projects", icon: Clock, label: "项目进度看板" },
    { id: 'gantt', to: "/gantt", icon: BarChart3, label: "项目甘特图" },
    { id: 'chat', to: "/chat", icon: MessageSquare, label: "AI对话" },
    { id: 'editor', to: "/editor", icon: PenTool, label: "Markdown编辑" },
    { id: 'books', to: "/books", icon: BookOpen, label: "我的知识书库" },
    { id: 'tasks', to: "/tasks", icon: CheckSquare, label: "我的待办事项" },
    { id: 'ideas', to: "/ideas", icon: Zap, label: "灵感速记" },
    { id: 'templates', to: "/templates", icon: LayoutTemplate, label: "模板格式设置" },
]

export default function Sidebar() {
    const { logout } = useAuth()
    const location = useLocation()
    const [isLocked, setIsLocked] = useState(true)
    const [items, setItems] = useState(VALID_ITEMS)
    const [draggedItemIndex, setDraggedItemIndex] = useState<number | null>(null)
    const [showSettings, setShowSettings] = useState(false)

    useEffect(() => {
        const saved = localStorage.getItem('sidebar_order')
        if (saved) {
            try {
                const savedOrder = JSON.parse(saved)
                const reordered = savedOrder.map((id: string) => VALID_ITEMS.find(item => item.id === id)).filter(Boolean)
                const newItems = VALID_ITEMS.filter(item => !savedOrder.includes(item.id))
                setItems([...reordered, ...newItems])
            } catch (e) {
                console.error("Failed to parse sidebar order")
            }
        }
    }, [])

    const saveOrder = (newItems: typeof VALID_ITEMS) => {
        setItems(newItems)
        localStorage.setItem('sidebar_order', JSON.stringify(newItems.map(i => i.id)))
    }

    const handleDragStart = (index: number) => {
        setDraggedItemIndex(index)
    }

    const handleDragOver = (e: React.DragEvent, index: number) => {
        e.preventDefault()
        if (draggedItemIndex === null || draggedItemIndex === index) return

        const newItems = [...items]
        const draggedItem = newItems[draggedItemIndex]
        newItems.splice(draggedItemIndex, 1)
        newItems.splice(index, 0, draggedItem)

        setDraggedItemIndex(index)
        saveOrder(newItems)
    }

    const handleDragEnd = () => {
        setDraggedItemIndex(null)
    }

    const isHomeActive = location.pathname === '/'

    return (
        <div className="w-56 bg-slate-900 h-screen flex flex-col font-sans border-r border-slate-800 text-slate-300">
            <div className="p-6 flex items-center gap-3 border-b border-slate-800">
                <div className="w-8 h-8 bg-primary-500 rounded-lg flex items-center justify-center text-white font-bold text-xl shadow-lg shadow-primary-900/20">
                    <FileText className="w-5 h-5" />
                </div>
                <h1 className="font-bold text-xl text-white tracking-wide">AutoDoc AI</h1>
            </div>

            <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
                <div className="text-xs font-bold text-slate-500 px-4 py-2 uppercase tracking-wider mb-2">
                    Menu
                </div>

                {/* Fixed Home Link - Not Draggable */}
                <Link
                    to="/"
                    className={`
                        relative group flex items-center gap-3 px-4 py-3 rounded-lg transition-all duration-200
                        ${isHomeActive
                            ? 'bg-primary-600/10 text-primary-400 border border-primary-500/20 shadow-sm'
                            : 'text-slate-400 hover:bg-slate-800 hover:text-white border border-transparent'}
                    `}
                >
                    <Home className={`w-5 h-5 ${isHomeActive ? 'text-primary-400' : 'text-slate-400 group-hover:text-white'}`} />
                    <span>首页</span>
                </Link>

                {items.map((item, index) => {
                    const isActive = location.pathname === item.to || (item.to !== '/' && location.pathname.startsWith(item.to))
                    const Icon = item.icon

                    return (
                        <div
                            key={item.id}
                            draggable={!isLocked}
                            onDragStart={() => handleDragStart(index)}
                            onDragOver={(e) => handleDragOver(e, index)}
                            onDragEnd={handleDragEnd}
                            className={`
                                relative group flex items-center gap-3 px-4 py-3 rounded-lg transition-all duration-200
                                ${isActive
                                    ? 'bg-primary-600/10 text-primary-400 border border-primary-500/20 shadow-sm'
                                    : 'text-slate-400 hover:bg-slate-800 hover:text-white border border-transparent'}
                                ${!isLocked ? 'cursor-move hover:border-slate-600 border-dashed' : ''}
                            `}
                        >
                            {!isLocked && (
                                <GripVertical className="w-4 h-4 text-slate-600 absolute left-1 opacity-50" />
                            )}
                            <Link to={item.to} className="flex items-center gap-3 w-full" onClick={(e) => !isLocked && e.preventDefault()}>
                                <Icon className={`w-5 h-5 ${isActive ? 'text-primary-400' : 'text-slate-400 group-hover:text-white'}`} />
                                <span className={!isLocked ? 'ml-2' : ''}>{item.label}</span>
                            </Link>
                        </div>
                    )
                })}
            </nav>

            <div className="p-4 border-t border-slate-800 space-y-2">
                <button
                    onClick={() => setIsLocked(!isLocked)}
                    className="flex items-center gap-2 text-xs text-slate-500 hover:text-slate-300 transition-colors w-full px-4 py-2 hover:bg-slate-800 rounded-lg"
                >
                    {isLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                    {isLocked ? "解锁排序" : "完成排序"}
                </button>

                <button
                    onClick={() => setShowSettings(true)}
                    className="w-full flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-slate-800 hover:text-white transition-colors text-slate-400 group"
                >
                    <Settings className="w-5 h-5 group-hover:rotate-90 transition-transform duration-500" />
                    <span className="font-medium text-sm">系统设置</span>
                </button>

                <button
                    onClick={logout}
                    className="w-full flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-red-900/20 hover:text-red-400 transition-colors text-slate-400"
                >
                    <LogOut className="w-5 h-5" />
                    <span className="font-medium text-sm">退出登录</span>
                </button>
            </div>

            <SettingsModal
                isOpen={showSettings}
                onClose={() => setShowSettings(false)}
            />
        </div>
    )
}
