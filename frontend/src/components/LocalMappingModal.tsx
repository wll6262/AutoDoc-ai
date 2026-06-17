import { X, Folder, HardDrive, File, Trash2 } from 'lucide-react'
import { useState } from 'react'

interface LocalMappingModalProps {
    isOpen: boolean
    onClose: () => void
    onSubmit: (paths: string[]) => Promise<void>
}

export default function LocalMappingModal({ isOpen, onClose, onSubmit }: LocalMappingModalProps) {
    const [paths, setPaths] = useState<string[]>([])
    const [submitting, setSubmitting] = useState(false)

    if (!isOpen) return null

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (paths.length === 0) {
            if (!confirm('未选择任何路径，这将清空当前的映射。确定继续吗？')) {
                return
            }
        }

        setSubmitting(true)
        await onSubmit(paths)
        setSubmitting(false)
        setPaths([])
        onClose()
    }

    const handleBrowseFolder = async () => {
        try {
            const token = localStorage.getItem('token')
            const res = await fetch('/api/projects/system/pick-folder', {
                method: 'POST',
                headers: {
                    'Authorization': token ? `Bearer ${token}` : ''
                }
            })
            if (res.ok) {
                const data = await res.json()
                if (data.path && !paths.includes(data.path)) {
                    setPaths([...paths, data.path])
                }
            }
        } catch (e) {
            console.error('Failed to open folder picker')
        }
    }

    const handleBrowseFiles = async () => {
        try {
            const token = localStorage.getItem('token')
            const res = await fetch('/api/projects/system/pick-files', {
                method: 'POST',
                headers: {
                    'Authorization': token ? `Bearer ${token}` : ''
                }
            })
            if (res.ok) {
                const data = await res.json()
                if (data.paths && data.paths.length > 0) {
                    const newPaths = data.paths.filter((p: string) => !paths.includes(p))
                    setPaths([...paths, ...newPaths])
                }
            }
        } catch (e) {
            console.error('Failed to open file picker')
        }
    }

    const removePath = (index: number) => {
        setPaths(paths.filter((_, i) => i !== index))
    }

    return (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
            <div className="bg-white rounded-xl max-w-lg w-full shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200 flex flex-col max-h-[85vh]">
                <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50/50 flex-shrink-0">
                    <h3 className="font-bold text-lg text-gray-900 flex items-center gap-2">
                        <HardDrive className="w-5 h-5 text-primary-600" />
                        添加本地文件
                    </h3>
                    <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-full transition-colors">
                        <X className="w-5 h-5 text-gray-500" />
                    </button>
                </div>

                <div className="p-6 overflow-y-auto flex-1">
                    <div className="bg-blue-50 text-blue-700 p-4 rounded-lg text-sm mb-6">
                        <p className="font-semibold mb-1">功能说明</p>
                        <p>添加文件夹或文件到项目的资料中心。添加后，系统直接读取本地文件，无需上传。</p>
                        <p className="mt-1 text-xs opacity-75">* 仅支持本地运行模式 (localhost)</p>
                    </div>

                    <div className="space-y-4">
                        <div className="flex justify-between items-center">
                            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">已选路径 ({paths.length})</label>
                            <div className="flex gap-2">
                                <button
                                    type="button"
                                    onClick={handleBrowseFiles}
                                    className="px-3 py-1.5 bg-white border border-gray-200 text-gray-700 text-xs font-medium rounded hover:bg-gray-50 transition-colors flex items-center gap-1"
                                >
                                    <File className="w-3.5 h-3.5" />
                                    添加文件
                                </button>
                                <button
                                    type="button"
                                    onClick={handleBrowseFolder}
                                    className="px-3 py-1.5 bg-white border border-gray-200 text-gray-700 text-xs font-medium rounded hover:bg-gray-50 transition-colors flex items-center gap-1"
                                >
                                    <Folder className="w-3.5 h-3.5" />
                                    添加文件夹
                                </button>
                            </div>
                        </div>

                        {paths.length === 0 ? (
                            <div className="text-center py-8 border-2 border-dashed border-gray-200 rounded-lg text-gray-400 text-sm">
                                暂无映射路径，请点击上方按钮添加
                            </div>
                        ) : (
                            <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                                {paths.map((path, index) => (
                                    <div key={index} className="flex items-center gap-2 bg-gray-50 p-2 rounded-lg group border border-transparent hover:border-gray-200 transition-colors">
                                        <div className="p-1.5 bg-white rounded shadow-sm text-gray-400">
                                            {path.includes('.') ? <File className="w-4 h-4" /> : <Folder className="w-4 h-4" />}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="text-sm text-gray-700 truncate font-medium">{path}</p>
                                        </div>
                                        <button
                                            onClick={() => removePath(index)}
                                            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors opacity-0 group-hover:opacity-100"
                                            title="移除"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                <div className="px-6 py-4 border-t border-gray-100 bg-gray-50/50 flex justify-end gap-3 flex-shrink-0">
                    <button
                        type="button"
                        onClick={() => {
                            if (confirm('确定要移除所有添加的本地文件吗？')) {
                                onSubmit([])
                                onClose()
                            }
                        }}
                        className="px-4 py-2.5 border border-red-200 text-red-600 font-medium rounded-lg hover:bg-red-50 transition-colors"
                    >
                        全部清空
                    </button>
                    <button
                        onClick={handleSubmit}
                        disabled={submitting}
                        className="px-6 py-2.5 bg-primary-600 text-white font-medium rounded-lg hover:bg-primary-700 transition-colors shadow-lg shadow-primary-500/30 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {submitting ? '保存中...' : '确定添加'}
                    </button>
                </div>
            </div>
        </div>
    )
}
