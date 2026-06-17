import { useState, useEffect } from 'react'
import { Folder, Calendar, ArrowRight, Loader2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

interface Project {
    id: string
    name: string
    types: string[]
    created_at: string
    status: string
    stats?: {
        calendar_days: number
        working_days: number
        start_date: string
    }
}

export default function HistoryLibrary() {
    const navigate = useNavigate()
    const [projects, setProjects] = useState<Project[]>([])
    const [loading, setLoading] = useState(true)

    const fetchArchived = async () => {
        try {
            const res = await fetch('/api/projects?archived=true')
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
        fetchArchived()
    }, [])

    return (
        <div className="space-y-8">
            <div className="flex justify-between items-center">
                <div>
                    <h2 className="text-2xl font-bold text-gray-900">历史资料库</h2>
                    <p className="text-gray-500 mt-1">查看和管理已归档的项目历史记录</p>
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
                    <h3 className="text-lg font-medium text-gray-900">暂无归档项目</h3>
                    <p className="text-gray-500 mt-1">删除项目时选择"保留资料"，项目将进入此处</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {projects.map(project => (
                        <div
                            key={project.id}
                            onClick={() => navigate(`/projects/${project.id}`)}
                            className="group bg-gray-50 rounded-xl p-6 border border-gray-200 hover:border-gray-400 hover:shadow-md transition-all cursor-pointer relative overflow-hidden"
                        >
                            <div className="absolute top-0 right-0 p-4 opacity-0 group-hover:opacity-100 transition-opacity">
                                <ArrowRight className="w-5 h-5 text-gray-400" />
                            </div>

                            <div className="flex items-start gap-4 mb-4">
                                <div className="w-12 h-12 bg-gray-200 rounded-lg flex items-center justify-center shrink-0">
                                    <Folder className="w-6 h-6 text-gray-500" />
                                </div>
                                <div>
                                    <h3 className="font-bold text-gray-700 line-clamp-1">{project.name}</h3>
                                    <div className="flex items-center gap-2 text-xs text-gray-400 mt-1">
                                        <Calendar className="w-3 h-3" />
                                        {new Date(project.created_at).toLocaleDateString()}
                                    </div>
                                </div>
                            </div>

                            <div className="flex flex-wrap gap-2 mt-4 opacity-75">
                                {project.types.includes('software') && (
                                    <span className="px-2 py-1 bg-gray-200 text-gray-600 text-xs rounded font-medium">
                                        软件建设
                                    </span>
                                )}
                                {project.types.includes('hardware') && (
                                    <span className="px-2 py-1 bg-gray-200 text-gray-600 text-xs rounded font-medium">
                                        硬件建设
                                    </span>
                                )}
                            </div>

                            <div className="mt-4 pt-4 border-t border-gray-200 text-xs text-gray-500 flex justify-between">
                                <span>已归档</span>
                                {project.stats && (
                                    <span>共进行 {project.stats.calendar_days} 天</span>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}
