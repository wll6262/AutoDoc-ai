import { useState, useEffect } from 'react'
import { Plus, Folder, Calendar, ArrowRight, Loader2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { IS_LOCAL_MODE } from '../config'

interface Project {
    id: string
    name: string
    types: string[]
    description?: string
    stats?: {
        calendar_days: number
        working_days: number
        start_date: string
        progress?: {
            total: number
            software?: number
            hardware?: number
        }
    }
    created_at: string
    status: string
}

import { useAuth } from '../contexts/AuthContext'

export default function ProjectList() {
    const navigate = useNavigate()
    const { token } = useAuth()
    const [projects, setProjects] = useState<Project[]>([])
    const [loading, setLoading] = useState(true)
    const [showCreate, setShowCreate] = useState(false)

    // Delete Modal State
    const [showDelete, setShowDelete] = useState(false)
    const [projectToDelete, setProjectToDelete] = useState<Project | null>(null)
    const [deletePassword, setDeletePassword] = useState('')
    const [deleteFiles, setDeleteFiles] = useState(false)
    const [isDeleting, setIsDeleting] = useState(false)

    // Create Form State
    const [newName, setNewName] = useState('')
    const [newDescription, setNewDescription] = useState('')
    const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]) // Default to today
    const [selectedTypes, setSelectedTypes] = useState<string[]>(['software']) // Default software

    const fetchProjects = async () => {
        try {
            const res = await fetch('/api/projects', {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            })
            if (res.ok) {
                const data = await res.json()
                setProjects(data)
            }
        } catch (e) {
            console.error(e)
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        fetchProjects()
    }, [])

    const handleCreate = async () => {
        if (!newName || selectedTypes.length === 0) return

        try {
            const res = await fetch('/api/projects', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                    name: newName,
                    description: newDescription,
                    types: selectedTypes,
                    start_date: startDate
                })
            })
            if (res.ok) {
                setShowCreate(false)
                setNewName('')
                setNewDescription('')
                setStartDate(new Date().toISOString().split('T')[0])
                setSelectedTypes(['software'])
                fetchProjects()
            }
        } catch (e) {
            alert('创建失败')
        }
    }

    const handleDelete = async () => {
        if (!projectToDelete || !deletePassword) return
        setIsDeleting(true)
        try {
            const res = await fetch(`/api/projects/${projectToDelete.id}/delete`, {
                method: 'POST', // Using POST for Action-like behavior with body
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}` // Ensure token is passed if needed, though default fetch usually doesn't add it automatically unless using global interceptor. Assuming token management? 
                    // Actually, the app likely uses a context that doesn't intercept fetch globally?
                    // NOTE: The previous code didn't seem to explicit headers for Auth in simple fetches if they are relative? 
                    // Usually fetch needs manual header. Let's assume user is logged in and token is in localStorage or handled by proxy?
                    // Wait, `AuthContext` usually handles this or we need to add it. 
                    // Just adding standard Bearer header just in case.
                },
                body: JSON.stringify({
                    password: deletePassword,
                    // In Local Mode, we always hard delete (no archive), but mapped files are safe.
                    delete_files: IS_LOCAL_MODE ? true : deleteFiles
                })
            })

            if (res.ok) {
                setShowDelete(false)
                setProjectToDelete(null)
                setDeletePassword('')
                setDeleteFiles(false)
                fetchProjects()
            } else {
                const err = await res.json()
                alert(err.detail || '删除失败，请检查密码')
            }
        } catch (e) {
            alert('删除失败')
        } finally {
            setIsDeleting(false)
        }
    }

    const toggleType = (type: string) => {
        if (selectedTypes.includes(type)) {
            setSelectedTypes(selectedTypes.filter(t => t !== type))
        } else {
            setSelectedTypes([...selectedTypes, type])
        }
    }

    return (
        <div className="p-8 space-y-8">
            <div className="flex justify-between items-center">
                <div>
                    <h2 className="text-2xl font-bold text-gray-900">项目进度看板</h2>
                    <p className="text-gray-500 mt-1">管理软硬件建设项目，追踪全生命周期进度</p>
                </div>
                <div className="flex gap-3">
                    {!IS_LOCAL_MODE && (
                        <button
                            onClick={() => navigate('/history')}
                            className="btn-secondary flex items-center gap-2"
                        >
                            <Folder className="w-4 h-4" />
                            历史资料库
                        </button>
                    )}
                    <button
                        onClick={() => setShowCreate(true)}
                        className="btn-primary flex items-center gap-2"
                    >
                        <Plus className="w-4 h-4" />
                        新建项目
                    </button>
                </div>
            </div>

            {loading ? (
                <div className="flex justify-center py-12">
                    <Loader2 className="w-8 h-8 animate-spin text-primary-500" />
                </div>
            ) : projects.length === 0 ? (
                <div className="text-center py-16 bg-white rounded-xl border border-dashed border-gray-300">
                    <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-4">
                        <Folder className="w-8 h-8 text-gray-400" />
                    </div>
                    <h3 className="text-lg font-medium text-gray-900">暂无项目</h3>
                    <p className="text-gray-500 mt-1 mb-6">创建一个新项目开始记录进度</p>
                    <button onClick={() => setShowCreate(true)} className="btn-secondary">
                        创建第一个项目
                    </button>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {projects.map(project => (
                        <div
                            key={project.id}
                            className="group bg-white rounded-xl p-6 border border-gray-100 hover:border-primary-500/30 hover:shadow-xl hover:-translate-y-1 transition-all duration-300 relative overflow-hidden flex flex-col h-full"
                        >
                            <div
                                onClick={() => navigate(`/projects/${project.id}`)}
                                className="cursor-pointer flex-1"
                            >
                                <div className="absolute top-0 right-0 p-4 opacity-0 group-hover:opacity-100 transition-opacity">
                                    <ArrowRight className="w-5 h-5 text-primary-500" />
                                </div>

                                <div className="flex items-start gap-4 mb-4">
                                    <div className="w-12 h-12 bg-blue-50 rounded-lg flex items-center justify-center shrink-0">
                                        <Folder className="w-6 h-6 text-blue-600" />
                                    </div>
                                    <div className="min-w-0">
                                        <h3 className="font-bold text-gray-900 line-clamp-1 break-all">{project.name}</h3>
                                        <div className="relative group/desc mt-1 min-h-[2.5rem]">
                                            <p className="text-sm text-gray-500 line-clamp-2 group-hover/desc:line-clamp-none group-hover/desc:max-h-24 group-hover/desc:overflow-y-auto group-hover/desc:pr-1 transition-all scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-transparent">
                                                {project.description || '暂无简介'}
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-2 text-xs text-gray-400 mt-2">
                                            <Calendar className="w-3 h-3" />
                                            {project.stats?.start_date || new Date(project.created_at).toLocaleDateString()}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="flex flex-wrap gap-2 mt-4">
                                {project.types.includes('software') && (
                                    <span className="px-2 py-1 bg-indigo-50 text-indigo-700 text-xs rounded font-medium">
                                        软件建设
                                    </span>
                                )}
                                {project.types.includes('hardware') && (
                                    <span className="px-2 py-1 bg-orange-50 text-orange-700 text-xs rounded font-medium">
                                        硬件建设
                                    </span>
                                )}
                            </div>

                            {/* Progress Bar */}
                            {project.stats?.progress?.total !== undefined && (
                                <div className="mt-6">
                                    <div className="flex justify-between text-xs mb-1.5">
                                        <span className="text-gray-500 font-medium">总体进度</span>
                                        <span className="text-primary-600 font-bold">{project.stats.progress.total}%</span>
                                    </div>
                                    <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                                        <div
                                            className="h-full bg-gradient-to-r from-blue-500 to-indigo-600 rounded-full transition-all duration-1000 ease-out"
                                            style={{ width: `${project.stats.progress.total}%` }}
                                        />
                                    </div>
                                </div>
                            )}

                            {/* Actions */}
                            <div className="mt-4 pt-4 border-t border-gray-100 flex justify-end opacity-0 group-hover:opacity-100 transition-opacity">
                                <button
                                    onClick={(e) => { e.stopPropagation(); setProjectToDelete(project); setShowDelete(true); }}
                                    className="text-xs text-red-500 hover:text-red-700 hover:underline px-2"
                                >
                                    删除项目
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Create Modal */}
            {
                showCreate && (
                    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                        <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-2xl">
                            <h3 className="text-xl font-bold text-gray-900 mb-4">新建项目</h3>

                            <div className="space-y-4">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">
                                        项目名称
                                    </label>
                                    <input
                                        type="text"
                                        value={newName}
                                        onChange={e => setNewName(e.target.value)}
                                        className="input"
                                        placeholder="输入项目名称"
                                        autoFocus
                                    />
                                </div>

                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">
                                        项目简介
                                    </label>
                                    <textarea
                                        value={newDescription}
                                        onChange={e => setNewDescription(e.target.value)}
                                        className="input h-24 resize-none"
                                        placeholder="简要描述项目背景、目标、范围等..."
                                    />
                                </div>

                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">
                                        启动日期
                                    </label>
                                    <input
                                        type="date"
                                        value={startDate}
                                        onChange={e => setStartDate(e.target.value)}
                                        className="input"
                                    />
                                    <p className="text-xs text-gray-400 mt-1">工期统计将从此日期开始计算</p>
                                </div>

                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-2">
                                        建设内容 <span className="text-gray-400 font-normal">（可多选）</span>
                                    </label>
                                    <div className="flex gap-4">
                                        <label className="flex items-center gap-2 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={selectedTypes.includes('software')}
                                                onChange={() => toggleType('software')}
                                                className="w-4 h-4 text-primary-600 rounded border-gray-300 focus:ring-primary-500"
                                            />
                                            <span className="text-gray-900">软件建设</span>
                                        </label>

                                        <label className="flex items-center gap-2 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={selectedTypes.includes('hardware')}
                                                onChange={() => toggleType('hardware')}
                                                className="w-4 h-4 text-primary-600 rounded border-gray-300 focus:ring-primary-500"
                                            />
                                            <span className="text-gray-900">硬件建设</span>
                                        </label>
                                    </div>
                                </div>
                            </div>

                            <div className="mt-8 flex justify-end gap-3">
                                <button
                                    onClick={() => setShowCreate(false)}
                                    className="btn-secondary"
                                >
                                    取消
                                </button>
                                <button
                                    onClick={handleCreate}
                                    disabled={!newName || selectedTypes.length === 0}
                                    className="btn-primary"
                                >
                                    创建
                                </button>
                            </div>
                        </div>
                    </div>
                )
            }

            {/* Delete Modal */}
            {
                showDelete && projectToDelete && (
                    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                        <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-2xl border-2 border-red-100">
                            <h3 className="text-xl font-bold text-red-600 mb-2">删除项目确认</h3>
                            <p className="text-gray-600 text-sm mb-6">
                                您正在删除项目 <span className="font-bold text-gray-900">{projectToDelete.name}</span>。
                                此操作需验证管理员身份。
                            </p>

                            <div className="space-y-4">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">
                                        当前账户密码
                                    </label>
                                    <input
                                        type="password"
                                        value={deletePassword}
                                        onChange={e => setDeletePassword(e.target.value)}
                                        className="input border-red-200 focus:border-red-500 focus:ring-red-500"
                                        placeholder="请输入登录密码验证"
                                        autoFocus
                                    />
                                </div>

                                {IS_LOCAL_MODE ? (
                                    <div className="bg-blue-50 p-4 rounded-lg">
                                        <p className="text-sm text-blue-800 font-bold mb-1">
                                            确认删除此项目？
                                        </p>
                                        <p className="text-sm text-blue-700/80">
                                            删除后项目记录将无法恢复。
                                            <br />
                                            <span className="font-bold">您的本地文件（如D盘资料）绝对安全，仅会解除映射关系。</span>
                                        </p>
                                    </div>
                                ) : (
                                    <div className="bg-red-50 p-4 rounded-lg">
                                        <label className="flex items-start gap-3 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={deleteFiles}
                                                onChange={e => setDeleteFiles(e.target.checked)}
                                                className="mt-1 w-4 h-4 text-red-600 rounded border-red-300 focus:ring-red-500"
                                            />
                                            <div className="text-sm">
                                                <span className="font-bold text-red-800 block">
                                                    同时彻底物理删除项目资料？
                                                </span>
                                                <span className="text-red-600/80">
                                                    <>
                                                        未勾选时，项目将仅从列表中移除，所有资料保留并归档至【历史资料库】。<br />
                                                        <span className="font-bold">勾选后，所有上传的文件将被永久销毁，无法恢复！</span>
                                                    </>
                                                </span>
                                            </div>
                                        </label>
                                    </div>
                                )}
                            </div>

                            <div className="mt-8 flex justify-end gap-3">
                                <button
                                    onClick={() => { setShowDelete(false); setDeletePassword(''); setDeleteFiles(false); }}
                                    className="btn-secondary"
                                    disabled={isDeleting}
                                >
                                    取消
                                </button>
                                <button
                                    onClick={handleDelete}
                                    disabled={!deletePassword || isDeleting}
                                    className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium transition-colors disabled:opacity-50 flex items-center gap-2"
                                >
                                    {isDeleting && <Loader2 className="w-3 h-3 animate-spin" />}
                                    确认删除
                                </button>
                            </div>
                        </div>
                    </div>
                )
            }
        </div >
    )
}
