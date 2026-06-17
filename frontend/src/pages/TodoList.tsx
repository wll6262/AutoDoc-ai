import { useState, useEffect } from 'react'
import { Plus, CheckCircle2, Circle, Trash2, AlertTriangle, FolderGit2, Inbox, Calendar, Clock } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useNavigate } from 'react-router-dom'

interface Task {
    id: string
    content: string
    project_id?: string  // UUID string from JSON storage
    priority: 'high' | 'medium' | 'low'
    status: 'todo' | 'done'
    created_at: string
    completed_at?: string
}


interface Project {
    id: string  // UUID string from JSON storage
    name: string
    status?: string
}

export default function TodoList() {
    const { token, logout } = useAuth()
    const navigate = useNavigate()
    const [tasks, setTasks] = useState<Task[]>([])
    const [projects, setProjects] = useState<Project[]>([])
    const [loading, setLoading] = useState(true)
    const [backendStatus, setBackendStatus] = useState<'up' | 'down'>('up')

    // Create Mode
    const [showCreate, setShowCreate] = useState(false)
    const [newTaskContent, setNewTaskContent] = useState('')
    const [newTaskProject, setNewTaskProject] = useState('')
    const [newTaskPriority, setNewTaskPriority] = useState<'high' | 'medium' | 'low'>('medium')

    useEffect(() => {
        checkBackend()
        if (token) {
            fetchData()
        }
    }, [token])

    const checkBackend = async () => {
        try {
            const res = await fetch('/health')
            if (!res.ok) setBackendStatus('down')
        } catch (e) {
            console.error("Health check failed", e)
            setBackendStatus('down')
        }
    }

    const fetchData = async () => {
        try {
            const [tasksRes, projectsRes] = await Promise.all([
                fetch('/api/tasks/', {
                    headers: { 'Authorization': `Bearer ${token}` }
                }),
                fetch('/api/projects?archived=false', {
                    headers: { 'Authorization': `Bearer ${token}` }
                })
            ])

            if (tasksRes.status === 403 || projectsRes.status === 403) {
                alert("登录凭证已过期，请重新登录。")
                logout()
                navigate('/login')
                return
            }

            if (tasksRes.ok) setTasks(await tasksRes.json())
            if (projectsRes.ok) setProjects(await projectsRes.json())
        } catch (error) {
            console.error("Failed to load data", error)
        } finally {
            setLoading(false)
        }
    }

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault()
        try {
            const res = await fetch('/api/tasks/', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                    content: newTaskContent,
                    project_id: newTaskProject || null,
                    priority: newTaskPriority
                })
            })

            if (res.status === 403) {
                alert("登录凭证已过期，请重新登录。")
                logout()
                navigate('/login')
                return
            }

            if (res.ok) {
                setNewTaskContent('')
                setNewTaskProject('')
                setNewTaskPriority('medium')
                setShowCreate(false)
                fetchData()
            } else {
                const errText = await res.text()
                alert(`创建失败 (${res.status}): ${errText}`)
            }
        } catch (error) {
            console.error("Network error during task creation:", error)
            alert(`网络请求失败: ${error}`)
        }
    }

    const toggleStatus = async (task: Task) => {
        const newStatus = task.status === 'todo' ? 'done' : 'todo'
        try {
            const res = await fetch(`/api/tasks/${task.id}`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ status: newStatus })
            })

            if (res.status === 403) {
                alert("登录凭证已过期，请重新登录。")
                logout()
                navigate('/login')
                return
            }

            if (res.ok) {
                setTasks(prev => prev.map(t => t.id === task.id ? { ...t, status: newStatus } : t))
            }
        } catch (error) {
            console.error(error)
        }
    }

    const deleteTask = async (taskId: string) => {
        if (!confirm('确定删除此待办吗？')) return
        try {
            const res = await fetch(`/api/tasks/${taskId}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            })

            if (res.status === 403) {
                alert("登录凭证已过期，请重新登录。")
                logout()
                navigate('/login')
                return
            }

            if (res.ok) {
                setTasks(prev => prev.filter(t => t.id !== taskId))
            }
        } catch (error) {
            console.error(error)
        }
    }

    // --- Layout Logic ---
    // Ensure Map keys are strings for safe lookup
    const projectMap = new Map(projects.map(p => [String(p.id), p]))

    // 1. Urgent Column (High Priority - All Statuses)
    // Gather ALL urgent tasks regardless of project or completion status
    const urgentTasks = tasks.filter(t => t.priority === 'high')

    // 2. Daily Tasks (No Project - All Priorities - All Statuses)
    // Include high priority here too for duplicate display as requested
    const dailyTasks = tasks.filter(t => !t.project_id)

    // 3. Project Tasks (Has Project - All Priorities - All Statuses)
    const projectTasksAll = tasks.filter(t => t.project_id)

    // Group by Project ID
    const projectGroupsList: { id: string, name: string, tasks: Task[] }[] = []

    // Helper map
    const tempGroupMap = new Map<string, Task[]>()
    projectTasksAll.forEach(t => {
        if (t.project_id) {
            const pidStr = String(t.project_id)
            if (!tempGroupMap.has(pidStr)) tempGroupMap.set(pidStr, [])
            tempGroupMap.get(pidStr)?.push(t)
        }
    })

    tempGroupMap.forEach((ts, pid) => {
        if (projectMap.has(pid)) {
            projectGroupsList.push({ id: pid, name: projectMap.get(pid)?.name || 'Unknown', tasks: ts })
        }
    })


    const getPriorityColor = (p: string) => {
        switch (p) {
            case 'high': return 'text-red-600 bg-red-50 border-red-200'
            case 'medium': return 'text-amber-600 bg-amber-50 border-amber-200'
            case 'low': return 'text-blue-600 bg-blue-50 border-blue-200'
            default: return 'text-gray-600 bg-gray-50 border-gray-200'
        }
    }

    const TaskItem = ({ task, showAllSource = false }: { task: Task, showAllSource?: boolean }) => (
        <div key={task.id} className={`flex items-start gap-3 p-3 rounded-xl border mb-2 transition-all hover:shadow-md bg-white group ${task.status === 'done' ? 'opacity-60 grayscale' : 'opacity-100'} ${task.priority === 'high' && task.status !== 'done' ? 'border-red-100 bg-red-50/10' : 'border-gray-100'}`}>
            <button onClick={() => toggleStatus(task)} className="mt-0.5 flex-shrink-0 text-gray-400 hover:text-primary-600 transition-colors">
                {task.status === 'done' ? <CheckCircle2 className="w-5 h-5 text-green-500" /> : <Circle className="w-5 h-5" />}
            </button>

            <div className="flex-1 min-w-0">
                <div className={`text-sm font-medium break-words leading-snug ${task.status === 'done' ? 'line-through text-gray-400' : 'text-gray-900'}`}>
                    {task.content}
                </div>
                <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                    <span className={`text-[10px] px-2 py-0.5 rounded-full border border-opacity-50 ${getPriorityColor(task.priority)}`}>
                        {task.priority === 'high' ? '紧急' : task.priority === 'medium' ? '中等' : '普通'}
                    </span>

                    {/* Source Badge: Show if it has a project OR if explicitly requested (e.g. for Urgent column showing 'Daily') */}
                    {(task.project_id && projectMap.get(String(task.project_id))) ? (
                        <span className="text-[10px] text-gray-400 flex items-center gap-1 bg-gray-50 px-1.5 py-0.5 rounded">
                            <FolderGit2 className="w-3 h-3" />
                            {projectMap.get(String(task.project_id))?.name}
                        </span>
                    ) : showAllSource ? (
                        <span className="text-[10px] text-gray-400 flex items-center gap-1 bg-gray-50 px-1.5 py-0.5 rounded">
                            <Inbox className="w-3 h-3" />
                            日常
                        </span>
                    ) : null}

                    <span className="text-[10px] text-gray-400 flex items-center gap-1 bg-gray-50 px-1.5 py-0.5 rounded" title={`创建于: ${new Date(task.created_at).toLocaleString()}`}>
                        <Calendar className="w-3 h-3" />
                        {new Date(task.created_at).toLocaleDateString()}
                    </span>
                    {task.status === 'done' && task.completed_at && (
                        <span className="text-[10px] text-green-600 flex items-center gap-1 bg-green-50 px-1.5 py-0.5 rounded font-medium" title={`完成于: ${new Date(task.completed_at).toLocaleString()}`}>
                            <Clock className="w-3 h-3" />
                            {new Date(task.completed_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                    )}
                </div>
            </div>

            <button onClick={() => deleteTask(task.id)} className="opacity-0 group-hover:opacity-100 transition-all p-1.5 hover:bg-red-50 rounded-lg text-gray-300 hover:text-red-500">
                <Trash2 className="w-4 h-4" />
            </button>
        </div>
    )

    if (loading) return <div className="p-8 flex items-center justify-center text-gray-500">Loading...</div>

    return (
        <div className="h-full bg-gradient-to-br from-gray-50 to-gray-100/50 p-8 overflow-hidden flex flex-col">
            {/* Custom scrollbar hide style */}
            <style>{`
                .scrollbar-hide::-webkit-scrollbar { display: none; }
                .scrollbar-hide { -ms-overflow-style: none; scrollbar-width: none; }
            `}</style>

            {backendStatus === 'down' && (
                <div className="bg-red-50 border-l-4 border-red-500 p-4 mb-4 flex-shrink-0">
                    <div className="flex items-center gap-3">
                        <AlertTriangle className="h-5 w-5 text-red-500" />
                        <p className="text-sm text-red-700">无法连接到服务器。请确保后端服务已启动。</p>
                    </div>
                </div>
            )}

            <div className="flex items-center justify-between mb-6 flex-shrink-0">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 tracking-tight">我的待办</h1>
                    <p className="text-sm text-gray-500 mt-1">集中管理您的个人任务与项目工作</p>
                </div>
                <button
                    onClick={() => setShowCreate(true)}
                    className="flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-xl hover:bg-primary-700 shadow-sm hover:shadow-md transition-all active:scale-95"
                >
                    <Plus className="w-4 h-4" />
                    新建待办
                </button>
            </div>

            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-3 gap-5">
                {/* Column 1: Urgent Zone (Red) */}
                <div className="flex flex-col bg-white rounded-2xl border border-red-100/60 shadow-lg shadow-red-100/20 overflow-hidden">
                    <div className="p-4 border-b border-red-50 bg-gradient-to-r from-red-50/80 to-red-50/30 flex items-center gap-3 text-red-700">
                        <div className="p-2 bg-red-100 rounded-xl shadow-sm">
                            <AlertTriangle className="w-5 h-5" />
                        </div>
                        <div className="flex-1">
                            <h2 className="font-bold text-sm">需优先处理</h2>
                            <p className="text-[10px] opacity-60">Urgent Tasks</p>
                        </div>
                        <span className="text-xs bg-red-500 text-white px-2.5 py-1 rounded-full font-bold shadow-sm">{urgentTasks.length}</span>
                    </div>
                    <div className="flex-1 overflow-y-auto scrollbar-hide p-4 space-y-2 bg-gradient-to-b from-red-50/20 to-transparent">
                        {urgentTasks.length === 0 && (
                            <div className="h-32 flex flex-col items-center justify-center text-gray-400 text-sm border-2 border-dashed border-red-100 rounded-xl">
                                <span className="text-xs">太棒了，没有紧急任务！</span>
                            </div>
                        )}
                        {urgentTasks.map(t => <TaskItem key={t.id} task={t} showAllSource={true} />)}
                    </div>
                </div>

                {/* Column 2: Daily Tasks (Blue) */}
                <div className="flex flex-col bg-white rounded-2xl border border-blue-100/60 shadow-lg shadow-blue-100/20 overflow-hidden">
                    <div className="p-4 border-b border-blue-50 bg-gradient-to-r from-blue-50/80 to-blue-50/30 flex items-center gap-3 text-blue-700">
                        <div className="p-2 bg-blue-100 rounded-xl shadow-sm">
                            <Inbox className="w-5 h-5" />
                        </div>
                        <div className="flex-1">
                            <h2 className="font-bold text-sm">日常任务</h2>
                            <p className="text-[10px] opacity-60">Daily Tasks</p>
                        </div>
                        <span className="text-xs bg-blue-500 text-white px-2.5 py-1 rounded-full font-bold shadow-sm">{dailyTasks.length}</span>
                    </div>
                    <div className="flex-1 overflow-y-auto scrollbar-hide p-4 space-y-2 bg-gradient-to-b from-blue-50/20 to-transparent">
                        {dailyTasks.length === 0 && (
                            <div className="h-32 flex flex-col items-center justify-center text-gray-400 text-sm border-2 border-dashed border-blue-100 rounded-xl">
                                <span className="text-xs">暂无日常任务</span>
                            </div>
                        )}
                        {dailyTasks.map(t => <TaskItem key={t.id} task={t} />)}
                    </div>
                </div>

                {/* Column 3: Projects (Stacked) */}
                <div className="flex flex-col overflow-y-auto scrollbar-hide space-y-4">
                    {projectGroupsList.map(group => (
                        <div key={group.id} className="bg-white rounded-2xl border border-purple-100/60 shadow-lg shadow-purple-100/20 overflow-hidden flex-shrink-0">
                            <div className="p-4 border-b border-purple-50 bg-gradient-to-r from-purple-50/80 to-purple-50/30 flex items-center gap-3 text-purple-700">
                                <div className="p-2 bg-purple-100 rounded-xl shadow-sm">
                                    <FolderGit2 className="w-5 h-5" />
                                </div>
                                <h2 className="font-bold text-sm flex-1">{group.name}</h2>
                                <span className="text-xs bg-purple-500 text-white px-2.5 py-1 rounded-full font-bold shadow-sm">{group.tasks.length}</span>
                            </div>
                            <div className="p-3 bg-gradient-to-b from-purple-50/10 to-transparent">
                                {group.tasks.map(t => <TaskItem key={t.id} task={t} />)}
                            </div>
                        </div>
                    ))}
                    {projectGroupsList.length === 0 && (
                        <div className="flex-1 flex items-center justify-center">
                            <div className="text-center text-gray-400 text-sm opacity-50">
                                <FolderGit2 className="w-8 h-8 mx-auto mb-2 opacity-30" />
                                <span>暂无项目任务</span>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Create Modal */}
            {
                showCreate && (
                    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50">
                        <form onSubmit={handleCreate} className="bg-white rounded-2xl p-6 w-96 max-w-full shadow-2xl border border-gray-100 scale-100 animate-in fade-in zoom-in-95 duration-200">
                            <h3 className="text-lg font-bold mb-6 text-gray-800">新建待办任务</h3>

                            <div className="space-y-5">
                                <div>
                                    <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">任务内容</label>
                                    <input
                                        autoFocus
                                        className="w-full border border-gray-200 rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-all text-sm"
                                        placeholder="接下来要做什么..."
                                        value={newTaskContent}
                                        onChange={e => setNewTaskContent(e.target.value)}
                                        required
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">关联项目</label>
                                    <select
                                        className="w-full border border-gray-200 rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-all text-sm bg-white"
                                        value={newTaskProject}
                                        onChange={e => setNewTaskProject(e.target.value)}
                                    >
                                        <option value="">--放入日常任务--</option>
                                        {projects.map(p => (
                                            <option key={p.id} value={p.id}>{p.name}</option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">优先级</label>
                                    <div className="flex gap-2">
                                        {[
                                            { v: 'low', l: '普通', c: 'hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200', active: 'bg-blue-50 text-blue-700 border-blue-500 ring-1 ring-blue-500' },
                                            { v: 'medium', l: '中等', c: 'hover:bg-amber-50 hover:text-amber-700 hover:border-amber-200', active: 'bg-amber-50 text-amber-700 border-amber-500 ring-1 ring-amber-500' },
                                            { v: 'high', l: '紧急', c: 'hover:bg-red-50 hover:text-red-700 hover:border-red-200', active: 'bg-red-50 text-red-700 border-red-500 ring-1 ring-red-500' },
                                        ].map(opt => (
                                            <button
                                                key={opt.v}
                                                type="button"
                                                onClick={() => setNewTaskPriority(opt.v as any)}
                                                className={`flex-1 py-2 rounded-xl text-sm font-medium border transition-all ${newTaskPriority === opt.v ? opt.active : `bg-white text-gray-600 border-gray-200 ${opt.c}`}`}
                                            >
                                                {opt.l}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            <div className="flex justify-end gap-3 mt-8 pt-4 border-t border-gray-50">
                                <button type="button" onClick={() => setShowCreate(false)} className="px-5 py-2.5 text-sm text-gray-500 hover:bg-gray-50 rounded-xl transition-colors font-medium">取消</button>
                                <button type="submit" className="px-5 py-2.5 text-sm bg-primary-600 text-white rounded-xl hover:bg-primary-700 shadow-md hover:shadow-lg transition-all font-medium">确认创建</button>
                            </div>
                        </form>
                    </div>
                )
            }
        </div >
    )
}
