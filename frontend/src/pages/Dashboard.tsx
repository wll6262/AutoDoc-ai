import { useState, useEffect } from 'react'
import {
    Upload,
    Calendar,
    FileText,
    Wand2,
    ChevronRight,
    Settings2,
    Check,
    FolderOpen
} from 'lucide-react'
import SettingsModal from '../components/SettingsModal'
import LogConsole from '../components/LogConsole'

interface Phase {
    name: string
    files: string[]
    startDate: string
    endDate: string
}

interface AIScheduleState {
    show: boolean
    loading: boolean
    error: string | null
    message: string
}

export default function Dashboard() {
    const [step, setStep] = useState(1)
    const [projectName, setProjectName] = useState('')
    const [startDate, setStartDate] = useState('')
    const [endDate, setEndDate] = useState('')
    const [outputDir, setOutputDir] = useState('') // User must select output directory
    const [templateInfo, setTemplateInfo] = useState<{ name: string; phases: number; files: number } | null>(null)
    const [phases, setPhases] = useState<Phase[]>([])
    // Removed style mapper state
    const [tenderFile, setTenderFile] = useState<File | null>(null)
    const [contextFilePath, setContextFilePath] = useState<string | null>(null)

    // Custom Prompt State
    const [customPrompt, setCustomPrompt] = useState('')

    // Load Global Template Structure on Mount
    useEffect(() => {
        const loadGlobalStructure = async () => {
            try {
                const token = localStorage.getItem('token')
                const res = await fetch('/api/templates/structure/current', {
                    headers: {
                        'Authorization': token ? `Bearer ${token}` : ''
                    }
                })
                const data = await res.json()

                if (data.exists) {
                    // Set template info
                    setTemplateInfo({
                        name: '全局结构模板',
                        phases: data.stats.phases_count,
                        files: data.stats.files_count
                    })


                    // Set phases
                    const initialPhases: Phase[] = data.phases.map((p: { name: string; files: any[] }) => ({
                        name: p.name,
                        files: p.files.map((f: any) => typeof f === 'string' ? f : f.name),
                        startDate: '',
                        endDate: ''
                    }))
                    setPhases(initialPhases)
                }
            } catch (error) {
                console.error("Failed to load global structure:", error)
            }
        }

        loadGlobalStructure()
    }, [])


    // New State for Phase 2
    const [taskId, setTaskId] = useState<string | null>(localStorage.getItem('active_task_id'))
    const [taskState, setTaskState] = useState<{ status: string; progress: number; logs: any[]; project_name?: string } | null>(null)

    // Polling effect
    useEffect(() => {
        if (!taskId) return

        // Switch to step 3 if we have a task (Resume) - Was 4, now 3
        if (step !== 3) setStep(3)

        const poll = async () => {
            try {
                const token = localStorage.getItem('token')
                const res = await fetch(`/api/generate/status/${taskId}`, {
                    headers: {
                        'Authorization': token ? `Bearer ${token}` : ''
                    }
                })
                if (!res.ok) {
                    if (res.status === 404) {
                        console.warn("Task not found (404), resetting state");
                        localStorage.removeItem('active_task_id')
                        setTaskId(null)
                        setStep(1)
                        setTaskState(null) // Ensure state is cleared
                    }
                    return
                }
                const data = await res.json()
                // Defensive check
                if (data.error || !data.status) {
                    console.warn("Invalid task data received:", data);
                    // Optionally reset if truly invalid?
                    // For now just don't set invalid state
                    return;
                }
                setTaskState(data)

                if (data.status === 'completed') {
                    localStorage.removeItem('active_task_id')
                }
            } catch (e) {
                console.error("Poll failed", e)
            }
        }

        const interval = setInterval(poll, 2000)
        poll()
        return () => clearInterval(interval)
    }, [taskId])

    const handleGenerate = async () => {
        setStep(3) // Was 4, now 3
        const payload = {
            project_id: 1,
            template_id: 1,
            phases: phases.map(p => ({
                name: p.name,
                files: p.files,
                start_date: p.startDate,
                end_date: p.endDate
            })),
            style_mapping: null, // Use global mapping
            output_dir: outputDir || undefined,
            context_file_path: contextFilePath || undefined,
            output_format: 'docx',
            custom_prompt: customPrompt || null
        }

        try {
            const token = localStorage.getItem('token')
            const res = await fetch('/api/generate', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': token ? `Bearer ${token}` : ''
                },
                body: JSON.stringify(payload)
            })

            if (!res.ok) {
                const errorData = await res.json().catch(() => ({ detail: '未知错误' }))
                throw new Error(errorData.detail || `HTTP ${res.status}`)
            }

            const data = await res.json()
            setTaskId(data.task_id)
            localStorage.setItem('active_task_id', data.task_id)
        } catch (e) {
            console.error("Start failed", e)
            setStep(1)
            const errorMsg = e instanceof Error ? e.message : '未知错误'
            alert(`启动生成任务失败: ${errorMsg}`)
        }
    }



    // New tender upload handler
    const handleTenderUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return

        setTenderFile(file)

        // Immediate upload to get path
        const formData = new FormData()
        formData.append('file', file)

        try {
            const token = localStorage.getItem('token')
            const res = await fetch('/api/generate/upload-context', {
                method: 'POST',
                headers: {
                    'Authorization': token ? `Bearer ${token}` : ''
                },
                body: formData
            })
            if (!res.ok) {
                const errorData = await res.json().catch(() => ({ detail: '未知错误' }))
                throw new Error(errorData.detail || `HTTP ${res.status}`)
            }

            const data = await res.json()
            setContextFilePath(data.context_file_path)
            console.log("Context file uploaded:", data.context_file_path)
        } catch (error) {
            console.error(error)
            const errorMsg = error instanceof Error ? error.message : '未知错误'
            alert(`投标文件上传失败: ${errorMsg}\n请重试或检查文件格式`)
            setTenderFile(null)
        }
    }

    const proposeSchedule = async (currentPhases: Phase[], start: string, end: string) => {
        if (!start || !end || currentPhases.length === 0) return

        // Show modal with loading state
        setAIScheduleState({
            show: true,
            loading: true,
            error: null,
            message: '🤖 AI 正在分析项目阶段...'
        })

        try {
            const token = localStorage.getItem('token')
            const res = await fetch('/api/scheduler/propose', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': token ? `Bearer ${token}` : ''
                },
                body: JSON.stringify({
                    phase_names: currentPhases.map(p => p.name),
                    start_date: start,
                    end_date: end
                })
            })

            if (!res.ok) {
                const errorData = await res.json().catch(() => ({ detail: '未知错误' }))
                throw new Error(errorData.detail || `HTTP ${res.status}`)
            }

            const data = await res.json()

            // Check if schedules exist in response
            if (!data.schedules || !Array.isArray(data.schedules)) {
                console.warn('No schedules returned from API, using default dates')
                return
            }

            // Map returned schedules to phases
            const scheduleMap = new Map<string, { name: string, start_date: string, end_date: string }>(data.schedules.map((s: { name: string; start_date: string; end_date: string }) => [s.name, s]))

            setPhases(currentPhases.map(p => {
                const schedule = scheduleMap.get(p.name)
                if (schedule) {
                    return {
                        ...p,
                        startDate: schedule.start_date,
                        endDate: schedule.end_date
                    }
                }
                return p
            }))

            // Success - close modal after short delay
            setAIScheduleState({
                show: true,
                loading: false,
                error: null,
                message: '✅ AI 排期完成！'
            })
            setTimeout(() => setAIScheduleState(prev => ({ ...prev, show: false })), 1500)

        } catch (error) {
            const errorMsg = error instanceof Error ? error.message : '未知错误'
            console.error('Failed to propose schedule:', error)
            setAIScheduleState(prev => ({
                ...prev,
                loading: false,
                error: errorMsg,
                message: `排期失败: ${errorMsg}`
            }))
        }
    }

    const [showSettings, setShowSettings] = useState(false)
    const [isConfigured, setIsConfigured] = useState(false)
    const [aiScheduleState, setAIScheduleState] = useState<AIScheduleState>({
        show: false,
        loading: false,
        error: null,
        message: ''
    })

    // Check configuration on load
    useEffect(() => {
        checkConfiguration()
    }, [])

    const checkConfiguration = async () => {
        try {
            const token = localStorage.getItem('token')
            const res = await fetch('/api/settings/llm', {
                headers: {
                    'Authorization': token ? `Bearer ${token}` : ''
                }
            })
            const data = await res.json()
            if (!data.api_key_set) {
                setIsConfigured(false)
            } else {
                setIsConfigured(true)
            }
        } catch (error) {
            console.error('Failed to check configuration:', error)
            setIsConfigured(false)
        }
    }

    return (
        <div className="p-8 space-y-8">
            <SettingsModal
                isOpen={showSettings}
                onClose={() => {
                    setShowSettings(false)
                    checkConfiguration() // Refresh after closing
                }}
                closable={true}
            />

            {/* AI Config Warning Banner */}
            {!isConfigured && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-amber-100 rounded-full flex items-center justify-center">
                            <Settings2 className="w-5 h-5 text-amber-600" />
                        </div>
                        <div>
                            <p className="font-medium text-amber-800">请先配置AI大模型</p>
                            <p className="text-sm text-amber-600">您还未配置AI大模型API Key，请点击右侧按钮进行配置后再使用文档生成功能。</p>
                        </div>
                    </div>
                    <button
                        onClick={() => setShowSettings(true)}
                        className="px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-colors text-sm font-medium"
                    >
                        立即配置
                    </button>
                </div>
            )}

            {/* Page Header */}
            <div className="flex justify-between items-start">
                <div>
                    <h2 className="text-2xl font-bold text-gray-900">项目资料生成</h2>
                    <p className="text-gray-500 mt-1">上传模板和项目资料，一键生成全套实施文档</p>
                </div>
                <button
                    onClick={() => setShowSettings(true)}
                    className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
                    title="API 设置"
                >
                    <Settings2 className="w-5 h-5" />
                </button>
            </div>

            {/* Progress Steps */}
            <div className="flex items-center gap-2">
                {[
                    { num: 1, label: '项目信息' },
                    { num: 2, label: '时间配置' },
                    { num: 3, label: '生成文档' },
                ].map((s, i) => (
                    <div key={s.num} className="flex items-center">
                        <div
                            className={`
                w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium transition-colors
                ${step >= s.num ? 'bg-primary-600 text-white' : 'bg-gray-200 text-gray-500'}
              `}
                        >
                            {s.num}
                        </div>
                        <span className={`ml-2 text-sm ${step >= s.num ? 'text-gray-900' : 'text-gray-400'}`}>
                            {s.label}
                        </span>
                        {i < 2 && <ChevronRight className="w-4 h-4 text-gray-300 mx-3" />}
                    </div>
                ))}
            </div>

            {/* Step 1: Project Info & Context */}
            {step === 1 && (
                <div className="card">
                    <h3 className="text-lg font-semibold text-gray-900 mb-6">项目基本信息</h3>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="md:col-span-2">
                            <label className="block text-sm font-medium text-gray-700 mb-2">
                                项目名称 <span className="text-red-500">*</span>
                            </label>
                            <input
                                type="text"
                                value={projectName}
                                onChange={e => setProjectName(e.target.value)}
                                placeholder="输入项目名称（用于定位标书中的相关内容）"
                                className="input"
                            />
                            <p className="text-xs text-gray-500 mt-1">
                                此名称将用于从标书中检索与该项目相关的内容
                            </p>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">
                                <Calendar className="w-4 h-4 inline mr-1" />
                                项目开始日期
                            </label>
                            <input
                                type="date"
                                value={startDate}
                                onChange={e => setStartDate(e.target.value)}
                                className="input"
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">
                                <Calendar className="w-4 h-4 inline mr-1" />
                                项目结束日期
                            </label>
                            <input
                                type="date"
                                value={endDate}
                                onChange={e => setEndDate(e.target.value)}
                                className="input"
                            />
                        </div>

                        {/* Context File Upload Moved Here */}
                        <div className="md:col-span-2">
                            <label className="block text-sm font-medium text-gray-700 mb-2">
                                <FileText className="w-4 h-4 inline mr-1" />
                                投标文件/招标文件 (上下文)
                            </label>
                            <div className="flex items-center gap-4">
                                <input
                                    type="file"
                                    accept=".pdf,.docx"
                                    className="hidden"
                                    id="tender-file"
                                    onChange={handleTenderUpload}
                                />
                                <label
                                    htmlFor="tender-file"
                                    className={`
                                        flex-1 border border-dashed rounded-lg p-4 cursor-pointer transition-colors
                                        ${tenderFile ? 'border-green-300 bg-green-50' : 'border-gray-300 hover:border-primary-400 hover:bg-gray-50'}
                                    `}
                                >
                                    {tenderFile ? (
                                        <div className="flex items-center justify-center gap-2 text-green-700">
                                            <Check className="w-5 h-5" />
                                            <span className="font-medium">{tenderFile.name}</span>
                                            <span className="text-xs opacity-75">(点击更换)</span>
                                        </div>
                                    ) : (
                                        <div className="flex items-center justify-center gap-2 text-gray-500">
                                            <Upload className="w-5 h-5" />
                                            <span>点击上传 PDF 或 Word 文件作为 AI 分析依据</span>
                                        </div>
                                    )}
                                </label>
                            </div>
                        </div>

                        <div className="md:col-span-2">
                            <label className="block text-sm font-medium text-gray-700 mb-2">
                                <FolderOpen className="w-4 h-4 inline mr-1" />
                                输出目录 <span className="text-red-500">*</span>
                            </label>
                            <div className="flex items-center gap-3">
                                <div className="flex-1 bg-gray-50 border border-gray-200 rounded-lg px-4 py-2.5 text-sm text-gray-700 truncate">
                                    {outputDir || '未选择输出目录'}
                                </div>
                                <button
                                    type="button"
                                    onClick={async () => {
                                        try {
                                            const token = localStorage.getItem('token')
                                            const res = await fetch('/api/projects/system/pick-folder', {
                                                method: 'POST',
                                                headers: {
                                                    'Authorization': token ? `Bearer ${token}` : ''
                                                }
                                            })
                                            const data = await res.json()
                                            if (data.path) {
                                                setOutputDir(data.path)
                                            }
                                        } catch (error) {
                                            console.error('Failed to pick folder:', error)
                                        }
                                    }}
                                    className="btn-secondary flex items-center gap-2 shrink-0"
                                >
                                    <FolderOpen className="w-4 h-4" />
                                    选择目录
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Structure Preview */}
                    <div className="mt-8 pt-6 border-t border-gray-100">
                        <label className="block text-sm font-medium text-gray-700 mb-4">
                            已加载的项目结构 (来自全局模板)
                        </label>
                        {templateInfo ? (
                            <div className="bg-gray-50 rounded-xl p-4 border border-gray-200">
                                <div className="flex items-center gap-3 mb-2">
                                    <Check className="w-5 h-5 text-green-600" />
                                    <span className="font-medium text-gray-900">全局模板已加载</span>
                                    <span className="text-sm text-gray-500">
                                        共 {templateInfo.phases} 个阶段，{templateInfo.files} 个文件
                                    </span>
                                </div>
                                <div className="flex gap-2">
                                    {phases.map((p: Phase, i: number) => (
                                        <span key={i} className="px-2 py-1 bg-gray-100 text-gray-700 text-xs rounded">
                                            {p.name}
                                        </span>
                                    ))}
                                    {phases.length > 5 && <span className="text-xs text-gray-400">...</span>}
                                </div>
                            </div>
                        ) : (
                            <div className="bg-yellow-50 rounded-xl p-4 border border-yellow-200 flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <FolderOpen className="w-5 h-5 text-yellow-600" />
                                    <span className="text-yellow-800 text-sm">尚未配置全局项目结构模板</span>
                                </div>
                                <a href="/templates" className="text-sm text-primary-600 hover:text-primary-700 font-medium hover:underline">
                                    去配置 &rarr;
                                </a>
                            </div>
                        )}
                    </div>

                    <div className="mt-8 pt-6 border-t border-gray-100 flex justify-end">
                        <button
                            onClick={() => setStep(2)} // To Config
                            disabled={!projectName || !startDate || !endDate || !templateInfo || !outputDir}
                            className="btn-primary"
                        >
                            下一步：配置时间
                        </button>
                    </div>
                </div>
            )}

            {/* Step 2: Configuration */}
            {step === 2 && (
                <div className="card">
                    <div className="flex items-center justify-between mb-6">
                        <div>
                            <h3 className="text-lg font-semibold text-gray-900">流程与时间配置</h3>
                            <p className="text-sm text-gray-500 mt-1">确认各阶段时间安排，样式将使用全局默认配置</p>
                        </div>
                        <div className="flex gap-3">
                            <button
                                onClick={async () => {
                                    if (!startDate || !endDate || phases.length === 0) {
                                        alert('请先设置项目起止日期并上传模板')
                                        return
                                    }
                                    if (!confirm('确定要使用 AI 重新排期吗？这将覆盖当前的手动设置。')) return

                                    await proposeSchedule(phases, startDate, endDate)
                                    // Alert removed - modal now handles feedback
                                }}
                                className="px-3 py-2 bg-purple-50 text-purple-700 hover:bg-purple-100 rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
                            >
                                ✨ AI 智能排期
                            </button>
                        </div>
                    </div>

                    {/* Custom Prompt Settings */}
                    <div className="bg-gray-50 rounded-xl p-4 border border-gray-200 mb-6">
                        <h4 className="text-sm font-medium text-gray-900 mb-3 flex items-center gap-2">
                            <Settings2 className="w-4 h-4" />
                            AI 设定
                        </h4>
                        <div>
                            <label className="text-xs text-gray-500 block mb-2">
                                自定义提示词 (System Prompt) - 可选
                            </label>
                            <textarea
                                value={customPrompt}
                                onChange={(e) => setCustomPrompt(e.target.value)}
                                placeholder="在此输入自定义提示词以覆盖默认的 AI 角色设定。例如：'你是一位严谨的审计专家...'。留空则使用默认配置。"
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 text-sm h-24 resize-none"
                            />
                            <p className="text-xs text-gray-400 mt-1">
                                注意：自定义提示词将完全替换内置的项目经理角色设定。
                            </p>
                        </div>
                    </div>

                    {/* Phase List */}
                    <div className="space-y-4">
                        {phases.map((phase: Phase, idx: number) => (
                            <div key={idx} className="border border-gray-200 rounded-lg p-4">
                                <div className="flex items-center justify-between">
                                    <div className="font-medium text-gray-900">{phase.name}</div>
                                    <div className="text-sm text-gray-500">{phase.files.length} 个文件</div>
                                </div>
                                <div className="mt-3 flex gap-4">
                                    <div className="flex-1">
                                        <label className="text-xs text-gray-500">开始日期</label>
                                        <input
                                            type="date"
                                            value={phase.startDate}
                                            onChange={e => {
                                                const updated = [...phases]
                                                updated[idx].startDate = e.target.value
                                                setPhases(updated)
                                            }}
                                            className="input mt-1"
                                        />
                                    </div>
                                    <div className="flex-1">
                                        <label className="text-xs text-gray-500">结束日期</label>
                                        <input
                                            type="date"
                                            value={phase.endDate}
                                            onChange={e => {
                                                const updated = [...phases]
                                                updated[idx].endDate = e.target.value
                                                setPhases(updated)
                                            }}
                                            className="input mt-1"
                                        />
                                    </div>
                                </div>
                                <div className="mt-3 flex flex-wrap gap-2">
                                    {phase.files.map((file: string, fileIdx: number) => (
                                        <span key={fileIdx} className="px-2 py-1 bg-gray-100 text-gray-700 text-xs rounded">
                                            {file}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>

                    <div className="mt-8 pt-6 border-t border-gray-100 flex justify-between">
                        <button onClick={() => setStep(1)} className="btn-secondary">
                            上一步
                        </button>
                        <button onClick={handleGenerate} className="btn-primary flex items-center gap-2">
                            <Wand2 className="w-4 h-4" />
                            开始生成文档
                        </button>
                    </div>
                </div>
            )}

            {/* Step 3: Generation */}
            {step === 3 && (
                <div className="card text-center py-12">
                    {!taskState ? (
                        <div className="flex flex-col items-center">
                            <Wand2 className="w-8 h-8 text-primary-600 animate-pulse mb-4" />
                            <p className="text-gray-500">正在启动生成引擎...</p>
                        </div>
                    ) : (
                        <div className="text-left">
                            <div className="text-center mb-6">
                                <h3 className="text-xl font-semibold text-gray-900">
                                    {taskState.status === 'completed' ? '✅ 文档生成完成' : '🚀 文档生成进行中'}
                                </h3>
                                <div className="mt-2 flex items-center justify-center gap-2">
                                    <p className="text-gray-500">
                                        {taskState.status === 'completed'
                                            ? '所有文件已保存到输出目录。'
                                            : 'AI 正在分析并生成文档，请保持网络畅通'
                                        }
                                    </p>
                                    {taskState.status === 'completed' && (
                                        <button
                                            onClick={() => {
                                                const token = localStorage.getItem('token')
                                                fetch(`/api/generate/open_folder/${taskId}`, {
                                                    method: 'POST',
                                                    headers: {
                                                        'Authorization': token ? `Bearer ${token}` : ''
                                                    }
                                                })
                                            }}
                                            className="text-xs flex items-center gap-1 text-primary-600 hover:text-primary-800 underline"
                                        >
                                            <FolderOpen className="w-3 h-3" />
                                            打开文件夹
                                        </button>
                                    )}
                                </div>
                            </div>

                            <LogConsole
                                logs={taskState.logs || []}
                                status={taskState.status}
                                progress={taskState.progress}
                                taskName={taskState.project_name}
                            />

                            {/* Control Actions */}
                            <div className="flex justify-center gap-4 mt-8">
                                {taskState.status === 'completed' ? (
                                    <button
                                        onClick={() => {
                                            localStorage.removeItem('active_task_id')
                                            setTaskId(null)
                                            setTaskState(null)
                                            setStep(1)
                                        }}
                                        className="btn-primary"
                                    >
                                        开始新任务
                                    </button>
                                ) : (
                                    <button
                                        onClick={async () => {
                                            if (!confirm('确定要强行终止任务吗？这将删除所有已生成的文件！')) return

                                            try {
                                                await fetch(`/api/generate/cancel/${taskId}`, { method: 'POST' })
                                                localStorage.removeItem('active_task_id')
                                                setTaskId(null)
                                                setTaskState(null)
                                                setStep(1)
                                                alert('任务已终止，缓存已清理')
                                            } catch (e) {
                                                console.error('Cancel failed', e)
                                                alert('终止失败，请检查网络')
                                            }
                                        }}
                                        className="px-4 py-2 text-sm font-medium text-red-600 bg-red-50 hover:bg-red-100 rounded-lg transition-colors border border-red-200"
                                    >
                                        终止任务并清理
                                    </button>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* AI Schedule Progress Modal */}
            {aiScheduleState.show && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                    <div className="bg-white rounded-xl shadow-2xl p-6 max-w-md w-full mx-4">
                        <div className="text-center">
                            {aiScheduleState.loading ? (
                                <>
                                    <div className="w-12 h-12 border-4 border-purple-200 border-t-purple-600 rounded-full animate-spin mx-auto mb-4"></div>
                                    <h3 className="text-lg font-semibold text-gray-900 mb-2">AI 智能排期</h3>
                                    <p className="text-gray-500">{aiScheduleState.message}</p>
                                    <p className="text-xs text-gray-400 mt-2">正在根据项目周期智能分配各阶段时间...</p>
                                </>
                            ) : aiScheduleState.error ? (
                                <>
                                    <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
                                        <span className="text-2xl">❌</span>
                                    </div>
                                    <h3 className="text-lg font-semibold text-red-600 mb-2">排期失败</h3>
                                    <p className="text-gray-600 mb-2">{aiScheduleState.message}</p>
                                    <div className="text-sm text-gray-500 bg-gray-50 rounded-lg p-3 text-left mt-3">
                                        <p className="font-medium mb-1">可能的原因：</p>
                                        <ul className="list-disc list-inside space-y-1">
                                            <li>未配置 AI API Key（请在设置中配置）</li>
                                            <li>API Key 无效或已过期</li>
                                            <li>网络连接问题</li>
                                            <li>AI 服务暂时不可用</li>
                                        </ul>
                                    </div>
                                    <button
                                        onClick={() => setAIScheduleState(prev => ({ ...prev, show: false }))}
                                        className="mt-4 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition-colors"
                                    >
                                        关闭
                                    </button>
                                </>
                            ) : (
                                <>
                                    <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                                        <span className="text-2xl">✅</span>
                                    </div>
                                    <h3 className="text-lg font-semibold text-green-600 mb-2">排期完成</h3>
                                    <p className="text-gray-500">{aiScheduleState.message}</p>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}

