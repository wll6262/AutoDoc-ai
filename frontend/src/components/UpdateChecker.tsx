import { useState, useEffect } from 'react'
import { Download, X, AlertTriangle, Sparkles } from 'lucide-react'
import { APP_VERSION } from '../config/version'

interface UpdateInfo {
    has_update: boolean
    current_version: string
    latest_version?: string
    download_url?: string
    release_notes?: string
    force_update: boolean
    build_date?: string
}

export default function UpdateChecker() {
    const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null)
    const [showModal, setShowModal] = useState(false)

    useEffect(() => {
        checkForUpdate()
    }, [])

    const checkForUpdate = async () => {
        try {
            const res = await fetch(`/api/update/check?current_version=${APP_VERSION}`)
            if (res.ok) {
                const data: UpdateInfo = await res.json()
                if (data.has_update) {
                    setUpdateInfo(data)
                    setShowModal(true)
                }
            }
        } catch (e) {
            // 静默处理，更新检查失败不影响正常使用
            console.log('Update check failed, continuing normally')
        }
    }

    const handleUpdate = () => {
        if (updateInfo?.download_url) {
            window.open(updateInfo.download_url, '_blank')
        }
    }

    const handleClose = () => {
        // 允许关闭，即时不强制更新
        // if (updateInfo?.force_update) {
        //     return
        // }
        setShowModal(false)
    }

    if (!showModal || !updateInfo) return null

    return (
        <div className="fixed inset-0 bg-black/60 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
            <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-300">
                {/* Header */}
                <div className={`px-6 py-5 flex justify-between items-center ${updateInfo.force_update
                    ? 'bg-gradient-to-r from-red-500 to-orange-500'
                    : 'bg-gradient-to-r from-blue-500 to-purple-500'
                    }`}>
                    <div className="flex items-center gap-3 text-white">
                        {updateInfo.force_update ? (
                            <AlertTriangle className="w-6 h-6" />
                        ) : (
                            <Sparkles className="w-6 h-6" />
                        )}
                        <h3 className="font-bold text-lg">
                            {updateInfo.force_update ? '需要更新' : '发现新版本'}
                        </h3>
                    </div>
                    {/* Always show close button */}
                    <button
                        onClick={handleClose}
                        className="p-2 hover:bg-white/20 rounded-full transition-colors"
                    >
                        <X className="w-5 h-5 text-white" />
                    </button>
                </div>

                {/* Content */}
                <div className="p-6 space-y-5">
                    {/* Version Info */}
                    <div className="flex items-center justify-between bg-gray-50 rounded-xl p-4">
                        <div className="text-center">
                            <p className="text-xs text-gray-500 mb-1">当前版本</p>
                            <p className="text-lg font-bold text-gray-700">{updateInfo.current_version}</p>
                        </div>
                        <div className="text-2xl text-gray-300">→</div>
                        <div className="text-center">
                            <p className="text-xs text-gray-500 mb-1">最新版本</p>
                            <p className="text-lg font-bold text-blue-600">{updateInfo.latest_version}</p>
                        </div>
                    </div>

                    {/* Force Update Warning - Keep the warning text but allow skip */}
                    {updateInfo.force_update && (
                        <div className="bg-red-50 border border-red-200 rounded-xl p-4">
                            <p className="text-red-700 text-sm font-medium flex items-center gap-2">
                                <AlertTriangle className="w-4 h-4" />
                                推荐您立即更新以获得最佳体验
                            </p>
                        </div>
                    )}

                    {/* Release Notes */}
                    {updateInfo.release_notes && (
                        <div className="space-y-2">
                            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">更新内容</p>
                            <div className="bg-gray-50 rounded-xl p-4 max-h-40 overflow-y-auto">
                                <pre className="text-sm text-gray-700 whitespace-pre-wrap font-sans">
                                    {updateInfo.release_notes}
                                </pre>
                            </div>
                        </div>
                    )}

                    {/* Actions */}
                    <div className="flex gap-3 pt-2">
                        {/* Always show 'Later' button */}
                        <button
                            onClick={handleClose}
                            className="flex-1 px-4 py-3 bg-white border border-gray-200 text-gray-700 rounded-xl font-medium hover:bg-gray-50 transition-colors"
                        >
                            稍后再说
                        </button>
                        <button
                            onClick={handleUpdate}
                            className={`flex-1 px-4 py-3 text-white rounded-xl font-medium transition-all shadow-lg flex items-center justify-center gap-2 ${updateInfo.force_update
                                ? 'bg-red-600 hover:bg-red-700 shadow-red-600/30'
                                : 'bg-blue-600 hover:bg-blue-700 shadow-blue-600/30'
                                }`}
                        >
                            <Download className="w-5 h-5" />
                            立即更新
                        </button>
                    </div>
                </div>
            </div>
        </div>
    )
}
