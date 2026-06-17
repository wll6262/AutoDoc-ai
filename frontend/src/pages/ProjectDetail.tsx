import { useState, useEffect, useRef, useMemo } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, ChevronRight, Clock, FileText, Folder, FolderOpen, Upload, X, Trash2, Home, ChevronLeft, HardDrive, Unlink, Download, Image as ImageIcon, Video, Sheet, Presentation, Check, PlayCircle, Eye, Edit2 } from 'lucide-react'
import { renderAsync } from 'docx-preview'
import * as XLSX from 'xlsx'
import ProgressReportModal from '../components/ProgressReportModal'
import LocalMappingModal from '../components/LocalMappingModal'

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
            [key: string]: number | undefined
        }
    }
    progress: {
        [key: string]: {
            current_node: number
            records: any[]
            node_states?: {
                [key: string]: {
                    percent: number
                    completed_at?: string
                }
            }
            stages?: { id: number; name: string }[]
        }
    }
}

// Default Stages (fallback for projects without stages defined)
const DEFAULT_STAGES: any = {
    software: [
        { id: 1, name: '项目启动' },
        { id: 2, name: '需求调研' },
        { id: 3, name: '系统设计' },
        { id: 4, name: '开发实施' },
        { id: 5, name: '系统测试' },
        { id: 6, name: '用户验收' },
        { id: 7, name: '上线试运行' },
        { id: 8, name: '项目验收' },
    ],
    hardware: [
        { id: 1, name: '项目启动' },
        { id: 2, name: '设备采购' },
        { id: 3, name: '到货验收' },
        { id: 4, name: '安装实施' },
        { id: 5, name: '系统调试' },
        { id: 6, name: '联调测试' },
        { id: 7, name: '试运行' },
        { id: 8, name: '项目验收' },
    ]
}


// DocxPreview component - renders .docx files using docx-preview library
function DocxPreview({ url }: { url: string }) {
    const containerRef = useRef<HTMLDivElement>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        if (!containerRef.current) return
        setLoading(true)
        setError(null)

        fetch(url)
            .then(res => res.blob())
            .then(blob => {
                if (containerRef.current) {
                    containerRef.current.innerHTML = ''
                    return renderAsync(blob, containerRef.current, undefined, {
                        className: 'docx-preview-container',
                        inWrapper: true,
                        ignoreWidth: false,
                        ignoreHeight: false,
                        ignoreFonts: false,
                        breakPages: true,
                        useBase64URL: true
                    })
                }
            })
            .then(() => setLoading(false))
            .catch(() => {
                setError('无法加载文档')
                setLoading(false)
            })
    }, [url])

    return (
        <div className="h-full w-full overflow-auto bg-gray-50 relative">
            {loading && (
                <div className="absolute inset-0 flex items-center justify-center bg-white/80 z-10">
                    <div className="text-gray-500">正在加载文档...</div>
                </div>
            )}
            {error && (
                <div className="absolute inset-0 flex items-center justify-center">
                    <div className="text-red-500">{error}</div>
                </div>
            )}
            <div ref={containerRef} className="p-4" />
        </div>
    )
}

// PdfPreview component - fetches as blob and uses object URL for proper cleanup
function PdfPreview({ url }: { url: string }) {
    const [blobUrl, setBlobUrl] = useState<string | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        let objectUrl: string | null = null
        let cancelled = false

        // Fetch PDF as blob and create object URL
        fetch(url)
            .then(res => {
                if (!res.ok) throw new Error('Failed to load PDF')
                return res.blob()
            })
            .then(blob => {
                if (cancelled) return
                objectUrl = URL.createObjectURL(blob)
                setBlobUrl(objectUrl)
                setLoading(false)
            })
            .catch(err => {
                if (cancelled) return
                console.error('PDF load error:', err)
                setError('无法加载 PDF')
                setLoading(false)
            })

        // Cleanup: revoke object URL to fully release resources
        return () => {
            cancelled = true
            if (objectUrl) {
                URL.revokeObjectURL(objectUrl)
            }
        }
    }, [url])

    // Also revoke when blobUrl changes or component unmounts
    useEffect(() => {
        return () => {
            if (blobUrl) {
                URL.revokeObjectURL(blobUrl)
            }
        }
    }, [blobUrl])

    if (loading) {
        return (
            <div className="w-full h-full flex items-center justify-center bg-white rounded-lg shadow-2xl">
                <div className="text-gray-500">正在加载 PDF...</div>
            </div>
        )
    }

    if (error || !blobUrl) {
        return (
            <div className="w-full h-full flex flex-col items-center justify-center bg-white rounded-lg shadow-2xl">
                <div className="text-red-500 mb-4">{error || '加载失败'}</div>
                <a href={url} download className="text-primary-600 hover:underline">点击下载</a>
            </div>
        )
    }

    return (
        <iframe
            src={blobUrl}
            className="w-full h-full bg-white rounded-lg shadow-2xl"
            title="PDF Preview"
        />
    )
}

// ExcelPreview component - renders .xlsx/.xls files using SheetJS
function ExcelPreview({ url }: { url: string }) {
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [sheets, setSheets] = useState<{ name: string; html: string }[]>([])
    const [activeSheet, setActiveSheet] = useState(0)

    useEffect(() => {
        setLoading(true)
        setError(null)

        fetch(url)
            .then(res => {
                if (!res.ok) throw new Error(`HTTP ${res.status}`)
                return res.arrayBuffer()
            })
            .then(buffer => {
                try {
                    // Use more compatible parsing options
                    const workbook = XLSX.read(buffer, {
                        type: 'array',
                        cellStyles: false,  // Disable styles for better compatibility
                        cellFormula: false, // Disable formulas
                        cellDates: true,    // Parse dates
                        cellNF: false,      // Disable number formats
                        sheetStubs: true,   // Include empty cells
                        WTF: false          // Don't throw on unexpected records
                    })

                    if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
                        throw new Error('空文件或无有效工作表')
                    }

                    const sheetData = workbook.SheetNames.map(name => {
                        const sheet = workbook.Sheets[name]
                        // Skip empty or invalid sheets
                        if (!sheet || !sheet['!ref']) {
                            return { name, html: '<p class="text-gray-400 text-center py-4">此工作表为空</p>' }
                        }
                        try {
                            const html = XLSX.utils.sheet_to_html(sheet, {
                                id: 'excel-table',
                                editable: false
                            })
                            return { name, html }
                        } catch (sheetError) {
                            console.warn(`Sheet "${name}" conversion failed:`, sheetError)
                            return { name, html: '<p class="text-red-400 text-center py-4">此工作表无法解析</p>' }
                        }
                    }).filter(s => s !== null)
                    setSheets(sheetData)
                    setLoading(false)
                } catch (parseError: any) {
                    console.error('Excel parse error:', parseError)
                    setError(`解析失败: ${parseError.message || '格式不兼容'}`)
                    setLoading(false)
                }
            })
            .catch((fetchError: any) => {
                console.error('Excel fetch error:', fetchError)
                if (fetchError.message?.includes('HTTP')) {
                    setError(`加载失败: ${fetchError.message}`)
                } else {
                    setError('网络错误或文件格式不支持')
                }
                setLoading(false)
            })
    }, [url])

    if (loading) {
        return (
            <div className="h-full flex items-center justify-center bg-white">
                <div className="text-gray-500">正在加载 Excel...</div>
            </div>
        )
    }

    if (error) {
        return (
            <div className="h-full flex flex-col items-center justify-center bg-white p-8">
                <div className="text-red-500 mb-4">{error}</div>
                <p className="text-gray-500 text-sm mb-4">部分 Excel 文件格式可能不支持在线预览</p>
                <a
                    href={url}
                    download
                    className="inline-flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm transition-colors"
                >
                    <Download className="w-4 h-4" />
                    下载后使用 Excel 打开
                </a>
            </div>
        )
    }

    return (
        <div className="h-full flex flex-col bg-white">
            {/* Sheet tabs */}
            {sheets.length > 1 && (
                <div className="flex border-b border-gray-200 bg-gray-50 px-2 pt-2 gap-1 overflow-x-auto">
                    {sheets.map((sheet, idx) => (
                        <button
                            key={sheet.name}
                            onClick={() => setActiveSheet(idx)}
                            className={`px-4 py-2 text-sm rounded-t-lg transition-colors whitespace-nowrap ${activeSheet === idx
                                ? 'bg-white border-t border-l border-r border-gray-200 text-green-600 font-medium -mb-px'
                                : 'text-gray-500 hover:text-gray-700 hover:bg-gray-100'
                                }`}
                        >
                            {sheet.name}
                        </button>
                    ))}
                </div>
            )}

            {/* Sheet content */}
            <div className="flex-1 overflow-auto p-4">
                <div
                    className="excel-preview-content"
                    dangerouslySetInnerHTML={{ __html: sheets[activeSheet]?.html || '' }}
                />
            </div>

            {/* Styles for Excel table */}
            <style>{`
                .excel-preview-content table {
                    border-collapse: collapse;
                    width: 100%;
                    font-size: 13px;
                }
                .excel-preview-content th, 
                .excel-preview-content td {
                    border: 1px solid #e5e7eb;
                    padding: 6px 10px;
                    text-align: left;
                }
                .excel-preview-content th {
                    background: #f9fafb;
                    font-weight: 600;
                }
                .excel-preview-content tr:nth-child(even) {
                    background: #f9fafb;
                }
                .excel-preview-content tr:hover {
                    background: #f3f4f6;
                }
            `}</style>
        </div>
    )
}

export default function ProjectDetail() {
    const { id } = useParams()
    const navigate = useNavigate()
    const [project, setProject] = useState<Project | null>(null)
    const [loading, setLoading] = useState(true)
    const [showReportModal, setShowReportModal] = useState(false)
    const [editingRecord, setEditingRecord] = useState<any>(null)

    // UI State
    const [activeTab, setActiveTab] = useState<string>('') // 'software' | 'hardware'
    const [viewMode, setViewMode] = useState<'progress' | 'documents'>('progress')

    // REDESIGN: Selected Stage (Node)
    const [actionTargetNodeId, setActionTargetNodeId] = useState<number>(1) // Node selected for actions (Upload) and VIEWING

    // Document Preview
    const [documents, setDocuments] = useState<any[]>([])
    const [previewFile, setPreviewFile] = useState<any>(null)
    const [currentSubpath, setCurrentSubpath] = useState<string>('')  // For folder navigation

    // Pagination
    const [currentPage, setCurrentPage] = useState(1)
    const ITEMS_PER_PAGE = 20

    // Refresh Trigger
    const [refreshKey, setRefreshKey] = useState(0)

    // Upload progress state
    const [uploadProgress, setUploadProgress] = useState<{
        isUploading: boolean
        current: number
        total: number
        currentFile: string
    } | null>(null)

    // Local mapping modal state
    const [showLocalMapModal, setShowLocalMapModal] = useState(false)

    // Toast notification state
    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)

    // Stage management state
    const [showStageModal, setShowStageModal] = useState(false)
    const [editingStage, setEditingStage] = useState<{ id: number; name: string } | null>(null)
    const [stageInputName, setStageInputName] = useState('')
    const [showDeleteStageConfirm, setShowDeleteStageConfirm] = useState<{ id: number; name: string } | null>(null)
    const [stageDocCount, setStageDocCount] = useState<{ uploaded: number; mapped: number } | null>(null)


    // Auto-hide toast after 2.5 seconds
    useEffect(() => {
        if (toast) {
            const timer = setTimeout(() => setToast(null), 2500)
            return () => clearTimeout(timer)
        }
    }, [toast])

    // Holiday Data & Duration Calculation
    const [holidayDates, setHolidayDates] = useState<Set<string>>(new Set())

    useEffect(() => {
        if (!project?.stats?.start_date) return

        const fetchHolidays = async () => {
            const startYear = new Date(project.stats!.start_date).getFullYear()
            const currentYear = new Date().getFullYear()
            const years = []
            for (let y = startYear; y <= currentYear; y++) {
                years.push(y)
            }
            // Deduplicate years
            const uniqueYears = Array.from(new Set(years))

            const promises = uniqueYears.map(year => {
                const token = localStorage.getItem('token')
                return fetch(`/api/projects/holidays?year=${year}`, {
                    headers: { 'Authorization': token ? `Bearer ${token}` : '' }
                }).then(r => r.ok ? r.json() : { holidays: [] })
            })

            try {
                const results = await Promise.all(promises)
                const allHolidays = new Set<string>()
                results.forEach(data => {
                    (data.holidays || []).forEach((h: string) => allHolidays.add(h))
                })
                setHolidayDates(allHolidays)
            } catch (e) {
                console.error('Failed to fetch holidays', e)
            }
        }

        fetchHolidays()
    }, [project?.stats?.start_date])

    const durationStats = useMemo(() => {
        if (!project?.stats?.start_date) return null

        // Parse start date (YYYY-MM-DD)
        const [sy, sm, sd] = project.stats.start_date.split('-').map(Number)
        const start = new Date(sy, sm - 1, sd) // Local time construction
        const now = new Date()

        // Set to midnight for accurate day diff
        start.setHours(0, 0, 0, 0)
        now.setHours(0, 0, 0, 0)

        // If start is in future, return 0
        if (start > now) return { calendar: 0, working: 0 }

        let calendar = 0
        let working = 0
        const current = new Date(start)

        while (current <= now) {
            calendar++
            const day = current.getDay()
            // Format to YYYY-MM-DD for holiday lookup
            const y = current.getFullYear()
            const m = String(current.getMonth() + 1).padStart(2, '0')
            const d = String(current.getDate()).padStart(2, '0')
            const dateStr = `${y}-${m}-${d}`

            const isWeekend = day === 0 || day === 6
            const isHoliday = holidayDates.has(dateStr)

            // Working day if NOT weekend AND NOT holiday
            if (!isWeekend && !isHoliday) {
                working++
            }
            current.setDate(current.getDate() + 1)
        }
        return { calendar, working }
    }, [project?.stats?.start_date, holidayDates])

    // Localhost detection for local path mapping feature
    const isLocalhost = window.location.hostname === 'localhost'
        || window.location.hostname === '127.0.0.1';

    useEffect(() => {
        if (!id) return
        const token = localStorage.getItem('token')
        fetch(`/api/projects/${id}`, {
            headers: {
                'Authorization': token ? `Bearer ${token}` : ''
            }
        })
            .then(res => res.json())
            .then(data => {
                setProject(data)
                // Set default tab if not set
                if (!activeTab && data.types.length > 0) {
                    setActiveTab(data.types[0])
                }
                setLoading(false)
            })
            .catch(console.error)
    }, [id, refreshKey])

    useEffect(() => {
        if (!id || !activeTab) return
        // Fetch documents filtered by current project type (software/hardware)
        const params = new URLSearchParams()
        params.append('type', activeTab)  // Filter by current tab type
        if (currentSubpath) params.append('subpath', currentSubpath)

        const token = localStorage.getItem('token')
        fetch(`/api/projects/${id}/documents?${params}`, {
            headers: {
                'Authorization': token ? `Bearer ${token}` : ''
            }
        })
            .then(res => res.json())
            .then(data => {
                setDocuments(data)
                setCurrentPage(1) // Reset to page 1 on refresh
            })
            .catch(console.error)
    }, [id, activeTab, currentSubpath, refreshKey])

    // Reset navigation state when switching tabs (software/hardware)
    useEffect(() => {
        setCurrentSubpath('')
        setActionTargetNodeId(1) // Reset to first stage
        setCurrentPage(1)
        setViewMode('progress')
    }, [activeTab])

    // Reset subpath when switching stages (project nodes)
    useEffect(() => {
        setCurrentSubpath('')
        setCurrentPage(1)
    }, [actionTargetNodeId])

    // ESC key handler for fullscreen preview
    useEffect(() => {
        const handleEsc = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && previewFile) {
                setPreviewFile(null)
            }
        }
        window.addEventListener('keydown', handleEsc)
        return () => window.removeEventListener('keydown', handleEsc)
    }, [previewFile])

    const [showDeleteRecordConfirm, setShowDeleteRecordConfirm] = useState<any>(null)

    const handleRecordSubmit = async (content: string, date: string, nodeId: number, percent: number) => {
        if (!id || !activeTab) return
        try {
            const token = localStorage.getItem('token')
            let res;
            if (editingRecord) {
                // UPDATE Mode
                res = await fetch(`/api/projects/${id}/record/${editingRecord.id}`, {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': token ? `Bearer ${token}` : ''
                    },
                    body: JSON.stringify({
                        type: activeTab,
                        node_id: nodeId, // Though backend might not move it, we pass it
                        content,
                        date,
                        percent
                    })
                })
            } else {
                // ADD Mode
                res = await fetch(`/api/projects/${id}/record`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': token ? `Bearer ${token}` : ''
                    },
                    body: JSON.stringify({
                        type: activeTab,
                        node_id: nodeId,
                        content,
                        date,
                        percent
                    })
                })
            }

            if (res.ok) {
                setRefreshKey(k => k + 1)
                // Reset state handled by close
            } else {
                const errorData = await res.json().catch(() => ({ detail: '操作失败' }))
                // 格式化错误信息，如果是对象则转为字符串
                const errorMsg = typeof errorData.detail === 'object'
                    ? JSON.stringify(errorData.detail)
                    : errorData.detail || '未知错误'
                alert(`保存失败: ${errorMsg}`)
            }
        } catch (e: any) {
            alert(`保存失败: ${e.message || '网络错误'}`)
        }
    }

    const handleDeleteRecord = (record: any) => {
        setShowDeleteRecordConfirm(record)
    }

    const confirmDeleteRecord = async () => {
        if (!id || !showDeleteRecordConfirm) return
        try {
            const token = localStorage.getItem('token')
            const res = await fetch(`/api/projects/${id}/record/${showDeleteRecordConfirm.id}?type=${activeTab}`, {
                method: 'DELETE',
                headers: {
                    'Authorization': token ? `Bearer ${token}` : ''
                }
            })
            if (res.ok) {
                setRefreshKey(k => k + 1)
                setToast({ message: '删除成功', type: 'success' })
                setShowDeleteRecordConfirm(null)
            } else {
                setToast({ message: '删除失败', type: 'error' })
            }
        } catch (e) {
            setToast({ message: '删除失败', type: 'error' })
        }
    }

    const handleEditRecord = (record: any) => {
        setEditingRecord(record)
        setShowReportModal(true)
    }

    const handleUpload = async (file: File) => {
        if (!id || !activeTab) return
        const fd = new FormData()
        fd.append('file', file)
        fd.append('type', activeTab)
        fd.append('node_id', actionTargetNodeId.toString())

        try {
            const token = localStorage.getItem('token')
            const res = await fetch(`/api/projects/${id}/documents/upload`, {
                method: 'POST',
                headers: {
                    'Authorization': token ? `Bearer ${token}` : ''
                },
                body: fd
            })
            if (res.ok) {
                setRefreshKey(k => k + 1)
            }
        } catch (e) {
            alert('上传失败')
        }
    }

    const handleFolderUpload = async (files: FileList) => {
        if (!id || !activeTab) return

        const total = files.length
        let successCount = 0
        let failCount = 0

        setUploadProgress({ isUploading: true, current: 0, total, currentFile: '' })

        for (let i = 0; i < files.length; i++) {
            const file = files[i] as File & { webkitRelativePath?: string }

            // Extract subfolder path from webkitRelativePath
            // Format: "folderName/subfolder/file.txt" -> "folderName/subfolder"
            const relativePath = file.webkitRelativePath || ''
            const pathParts = relativePath.split('/')
            pathParts.pop() // Remove filename
            const subfolder = pathParts.slice(1).join('/') // Remove root folder name

            setUploadProgress({ isUploading: true, current: i + 1, total, currentFile: file.name })

            const fd = new FormData()
            fd.append('file', file)
            fd.append('type', activeTab)
            fd.append('node_id', actionTargetNodeId.toString())
            if (subfolder) {
                fd.append('subfolder', subfolder)
            }

            try {
                console.log(`Uploading file ${i + 1}/${files.length}: ${file.name}, subfolder: ${subfolder}`)
                const token = localStorage.getItem('token')
                const res = await fetch(`/api/projects/${id}/documents/upload`, {
                    method: 'POST',
                    headers: {
                        'Authorization': token ? `Bearer ${token}` : ''
                    },
                    body: fd
                })
                if (res.ok) {
                    successCount++
                } else {
                    const errorText = await res.text()
                    console.error(`Upload failed for ${file.name}:`, res.status, errorText)
                    failCount++
                }
            } catch (e) {
                console.error(`Upload exception for ${file.name}:`, e)
                failCount++
            }
        }

        setUploadProgress(null)
        setRefreshKey(k => k + 1)

        alert(`上传完成：成功 ${successCount} 个${failCount > 0 ? `，失败 ${failCount} 个` : ''}`)
    }

    const handleUnmap = async (doc: any) => {
        if (!id || !confirm(`确定取消映射 "${doc.name}"?`)) return
        try {
            const params = new URLSearchParams({
                type: doc.type,
                node_id: doc.node_id.toString(),
                filename: doc.name,
                subpath: '',
                path: doc.local_abs_path || '' // Send absolute path for precise unmapping
            })
            const token = localStorage.getItem('token')
            const res = await fetch(`/api/projects/${id}/documents?${params}`, {
                method: 'DELETE',
                headers: {
                    'Authorization': token ? `Bearer ${token}` : ''
                }
            })
            if (res.ok) {
                setRefreshKey(k => k + 1)
            } else {
                alert('取消映射失败')
            }
        } catch (e) {
            alert('请求失败')
        }
    }

    const handleDelete = async (doc: any) => {
        if (!id || !confirm(`确定删除文件 "${doc.name}"?`)) return

        // Close preview first to release file handle (Windows file locking)
        if (previewFile?.real_name === doc.real_name) {
            setPreviewFile(null)
            // Wait for browser to release file handle
            await new Promise(resolve => setTimeout(resolve, 300))
        }

        try {
            const params = new URLSearchParams({
                type: doc.type,
                node_id: doc.node_id.toString(),
                filename: doc.real_name,
                subpath: doc.subpath || ''
            })
            const token = localStorage.getItem('token')
            const res = await fetch(`/api/projects/${id}/documents?${params}`, {
                method: 'DELETE',
                headers: {
                    'Authorization': token ? `Bearer ${token}` : ''
                }
            })
            if (res.ok) {
                setRefreshKey(k => k + 1)
            } else {
                alert('删除失败，文件可能仍在使用中')
            }
        } catch (e) {
            alert('删除失败')
        }
    }

    const handleSetMapping = async (paths: string[]) => {
        if (!id) return
        try {
            const token = localStorage.getItem('token')
            const res = await fetch(`/api/projects/${id}/mapping`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': token ? `Bearer ${token}` : ''
                },
                body: JSON.stringify({
                    type: activeTab,
                    node_id: actionTargetNodeId,
                    paths
                })
            })
            if (res.ok) {
                setRefreshKey(k => k + 1)
                setToast({ message: '映射成功！', type: 'success' })
            } else {
                setToast({ message: '映射失败，请检查路径是否正确', type: 'error' })
            }
        } catch (e) {
            setToast({ message: '映射请求失败', type: 'error' })
        }
    }

    // ========== Stage Management Functions ==========
    const handleAddStage = async () => {
        if (!stageInputName.trim()) return
        const token = localStorage.getItem('token')
        try {
            const res = await fetch(`/api/projects/${id}/stages`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': token ? `Bearer ${token}` : ''
                },
                body: JSON.stringify({ type: activeTab, name: stageInputName.trim() })
            })
            if (res.ok) {
                setRefreshKey(k => k + 1)
                setShowStageModal(false)
                setStageInputName('')
                setToast({ message: '阶段添加成功！', type: 'success' })
            } else {
                setToast({ message: '添加失败', type: 'error' })
            }
        } catch (e) {
            setToast({ message: '请求失败', type: 'error' })
        }
    }

    const handleUpdateStage = async () => {
        if (!editingStage || !stageInputName.trim()) return
        const token = localStorage.getItem('token')
        try {
            const res = await fetch(`/api/projects/${id}/stages/${editingStage.id}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': token ? `Bearer ${token}` : ''
                },
                body: JSON.stringify({ type: activeTab, name: stageInputName.trim() })
            })
            if (res.ok) {
                setRefreshKey(k => k + 1)
                setShowStageModal(false)
                setEditingStage(null)
                setStageInputName('')
                setToast({ message: '阶段更新成功！', type: 'success' })
            } else {
                setToast({ message: '更新失败', type: 'error' })
            }
        } catch (e) {
            setToast({ message: '请求失败', type: 'error' })
        }
    }

    const handleDeleteStageConfirm = async (stage: { id: number; name: string }) => {
        // First get doc count
        const token = localStorage.getItem('token')
        try {
            const res = await fetch(`/api/projects/${id}/stages/${stage.id}/doc-count?type=${activeTab}`, {
                headers: {
                    'Authorization': token ? `Bearer ${token}` : ''
                }
            })
            if (res.ok) {
                const data = await res.json()
                setStageDocCount(data)
                setShowDeleteStageConfirm(stage)
            }
        } catch (e) {
            setShowDeleteStageConfirm(stage)
        }
    }

    const handleDeleteStage = async () => {
        if (!showDeleteStageConfirm) return
        const token = localStorage.getItem('token')
        try {
            const res = await fetch(`/api/projects/${id}/stages/${showDeleteStageConfirm.id}?type=${activeTab}`, {
                method: 'DELETE',
                headers: {
                    'Authorization': token ? `Bearer ${token}` : ''
                }
            })
            if (res.ok) {
                setRefreshKey(k => k + 1)
                setShowDeleteStageConfirm(null)
                setStageDocCount(null)
                // Reset to first stage if current was deleted
                if (actionTargetNodeId === showDeleteStageConfirm.id) {
                    setActionTargetNodeId(1)
                }
                setToast({ message: '阶段已删除', type: 'success' })
            } else {
                setToast({ message: '删除失败', type: 'error' })
            }
        } catch (e) {
            setToast({ message: '请求失败', type: 'error' })
        }
    }

    if (loading || !project) return <div className="p-8 flex items-center justify-center min-h-screen bg-gray-50"><div className="text-gray-400">Loading Configuration...</div></div>

    // 从项目数据读取阶段，如果没有则使用默认值
    const progressData = project.progress[activeTab] || { current_node: 0, records: [], stages: [] }
    const stages = progressData.stages || []
    const currentNodes = stages.length > 0
        ? stages
        : DEFAULT_STAGES[activeTab] || []

    // Client-side pagination with sorting
    // node_id=0: 全部资料, node_id=-1: 其他资料（无对应阶段的文件）
    const validNodeIds = currentNodes.map((n: any) => n.id)
    const filteredDocs = documents.filter(d => {
        if (actionTargetNodeId === 0) return true  // 全部资料
        if (actionTargetNodeId === -1) return !validNodeIds.includes(d.node_id)  // 其他资料
        return d.node_id === actionTargetNodeId  // 特定阶段
    }).sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
    const totalPages = Math.ceil(filteredDocs.length / ITEMS_PER_PAGE)
    const paginatedDocs = filteredDocs.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE)

    // Filter Records for Timeline
    // 全部资料(node_id=0)显示所有记录，其他阶段显示对应的记录
    const timelineRecords = (actionTargetNodeId === 0)
        ? progressData.records
            .sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime())
        : progressData.records
            .filter((r: any) => r.node_id === actionTargetNodeId)
            .sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime())

    // Current Node Info (处理特殊 node_id)
    const currentNodeInfo = actionTargetNodeId === 0
        ? { name: '全部资料' }
        : actionTargetNodeId === -1
            ? { name: '其他资料' }
            : currentNodes.find((n: any) => n.id === actionTargetNodeId)

    const handleOpenLocal = async (doc: any) => {
        if (!id) return
        try {
            const params = new URLSearchParams({
                type: doc.type,
                node_id: doc.node_id.toString(),
                filename: doc.real_name || doc.name,
                path: doc.local_abs_path || ''
            })

            const token = localStorage.getItem('token')
            const res = await fetch(`/api/projects/${id}/documents/open?${params}`, {
                method: 'POST',
                headers: {
                    'Authorization': token ? `Bearer ${token}` : ''
                }
            })
            if (!res.ok) {
                const text = await res.text()
                console.error('Open failed:', text)
                alert('无法打开本地资源')
            }
        } catch (e) {
            console.error('Open error:', e)
            alert('请求失败')
        }
    }

    return (
        <div className="flex flex-col h-screen bg-white">
            <ProgressReportModal
                isOpen={showReportModal}
                onClose={() => {
                    setShowReportModal(false)
                    setEditingRecord(null)
                }}
                onSubmit={handleRecordSubmit}
                currentNodes={currentNodes}
                activeNodeId={actionTargetNodeId > 0 ? actionTargetNodeId : 1}
                nodeStates={progressData.node_states}
                initialData={editingRecord}
            />

            <LocalMappingModal
                isOpen={showLocalMapModal}
                onClose={() => setShowLocalMapModal(false)}
                onSubmit={handleSetMapping}
            />

            {/* Toast Notification */}
            {toast && (
                <div className={`fixed bottom-6 right-6 z-50 px-5 py-3 rounded-xl shadow-lg flex items-center gap-3 animate-in slide-in-from-bottom-4 fade-in duration-300 ${toast.type === 'success'
                    ? 'bg-green-600 text-white'
                    : 'bg-red-600 text-white'
                    }`}>
                    {toast.type === 'success' ? (
                        <CheckCircle2 className="w-5 h-5" />
                    ) : (
                        <X className="w-5 h-5" />
                    )}
                    <span className="font-medium">{toast.message}</span>
                </div>
            )}

            {/* Top Navigation Bar */}
            <div className="h-16 border-b border-gray-200 bg-white px-6 flex justify-between items-center shrink-0 z-20">
                <div className="flex items-center gap-4">
                    <button onClick={() => navigate('/projects')} className="p-2 hover:bg-gray-100 rounded-full transition-colors">
                        <ArrowLeft className="w-5 h-5 text-gray-500" />
                    </button>
                    <div>
                        <h2 className="text-lg font-bold text-gray-900 leading-tight">{project.name}</h2>
                        <div className="flex items-center gap-4 text-xs text-gray-500 mt-0.5">
                            {project.stats && (
                                <>
                                    <span>启动: {project.stats.start_date}</span>
                                    {durationStats ? (
                                        <>
                                            <span className="ml-2">
                                                日历天: <span className="text-primary-600 font-bold">{durationStats.calendar}</span>
                                            </span>
                                            <span className="text-gray-300 mx-1">|</span>
                                            <span>
                                                工作日: <span className="text-primary-600 font-bold">{durationStats.working}</span>
                                            </span>
                                        </>
                                    ) : (
                                        <span>进行中: <span className="text-primary-600 font-bold">{project.stats.calendar_days}</span> 天</span>
                                    )}
                                </>
                            )}
                        </div>
                    </div>
                </div>

                <div className="flex bg-gray-100 p-1 rounded-lg">
                    {project.types.map(type => (
                        <button
                            key={type}
                            onClick={() => { setActiveTab(type); }}
                            className={`
                                px-4 py-1.5 text-sm font-medium rounded-md transition-all
                                ${activeTab === type ? 'bg-white text-primary-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}
                            `}
                        >
                            {type === 'software' ? '软件建设' : '硬件建设'}
                        </button>
                    ))}
                </div>
            </div>

            {/* Dashboard Layout */}
            <div className="flex flex-1 overflow-hidden">
                {/* Left Sidebar - Stages */}
                <div className="w-72 bg-gray-50 border-r border-gray-200 flex flex-col overflow-hidden">
                    <div className="p-4 border-b border-gray-100">
                        <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">项目阶段</h3>
                        <p className="text-xs text-gray-500">点击阶段查看详情与填报</p>
                    </div>

                    <div className="flex-1 p-3 flex flex-col">
                        {/* 全部资料 + 其他资料 - 仅在资料库模式显示 */}
                        {viewMode === 'documents' && (
                            <div className="space-y-1 mb-3">
                                <button
                                    onClick={() => setActionTargetNodeId(0)}
                                    className={`
                                        w-full text-left px-3 py-2 rounded-lg transition-all duration-200
                                        ${actionTargetNodeId === 0 ? 'bg-primary-50 text-primary-700 font-medium' : 'hover:bg-gray-100 text-gray-600'}
                                    `}
                                >
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <Folder className="w-4 h-4" />
                                            <span className="text-sm">全部资料</span>
                                        </div>
                                        <span className="text-xs text-gray-400">{documents.length}</span>
                                    </div>
                                </button>
                                <button
                                    onClick={() => setActionTargetNodeId(-1)}
                                    className={`
                                        w-full text-left px-3 py-2 rounded-lg transition-all duration-200
                                        ${actionTargetNodeId === -1 ? 'bg-gray-200 text-gray-700 font-medium' : 'hover:bg-gray-100 text-gray-500'}
                                    `}
                                >
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <FolderOpen className="w-4 h-4" />
                                            <span className="text-sm">其他资料</span>
                                        </div>
                                        <span className="text-xs text-gray-400">{documents.filter(d => !validNodeIds.includes(d.node_id)).length}</span>
                                    </div>
                                </button>
                                <div className="border-t border-gray-200 mt-2 pt-1" />
                            </div>
                        )}

                        {/* 各阶段 - 紧凑布局 */}
                        <div className="flex-1 flex flex-col space-y-1">
                            {currentNodes.map((node: any, idx: number) => {
                                const nodeState = progressData.node_states?.[node.id] || { percent: 0 }
                                const percent = nodeState.percent || 0
                                const isCompleted = percent === 100
                                const isActive = actionTargetNodeId === node.id
                                const docCount = documents.filter(d => d.node_id === node.id).length

                                return (
                                    <div
                                        key={node.id}
                                        onClick={() => setActionTargetNodeId(node.id)}
                                        className={`
                                            w-full text-left px-3 py-2 rounded-lg transition-all duration-200 border cursor-pointer group
                                            ${isActive
                                                ? 'bg-white shadow-md border-blue-200 ring-1 ring-blue-100'
                                                : 'bg-white border-gray-100 hover:border-gray-200 hover:shadow-sm'}
                                        `}
                                    >
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-3">
                                                <div className={`
                                                    w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold border flex-shrink-0
                                                    ${isCompleted
                                                        ? 'bg-green-500 border-green-500 text-white'
                                                        : isActive
                                                            ? 'bg-blue-500 border-blue-500 text-white'
                                                            : 'bg-white border-gray-300 text-gray-400'}
                                                `}>
                                                    {isCompleted ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                                                </div>
                                                <span className={`font-medium truncate ${isActive ? 'text-gray-900' : 'text-gray-600'}`}>{node.name}</span>
                                            </div>
                                            {/* 状态标签 - hover时隐藏 */}
                                            <div className="flex items-center gap-1.5 group-hover:hidden">
                                                {docCount > 0 && (
                                                    <span className="text-xs text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded">{docCount}</span>
                                                )}
                                                {percent > 0 && percent < 100 && (
                                                    <span className="text-xs text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded">{percent}%</span>
                                                )}
                                                {isCompleted && (
                                                    <span className="text-xs text-green-600 bg-green-50 px-1.5 py-0.5 rounded">✓</span>
                                                )}
                                            </div>
                                            {/* 操作按钮 - hover时显示 */}
                                            <div className="hidden group-hover:flex items-center gap-1">
                                                <button
                                                    onClick={(e) => {
                                                        e.stopPropagation()
                                                        setEditingStage(node)
                                                        setStageInputName(node.name)
                                                        setShowStageModal(true)
                                                    }}
                                                    className="p-1.5 text-gray-400 hover:text-blue-500 hover:bg-blue-50 rounded transition-colors"
                                                    title="编辑阶段"
                                                >
                                                    <FileText className="w-3.5 h-3.5" />
                                                </button>
                                                <button
                                                    onClick={(e) => {
                                                        e.stopPropagation()
                                                        handleDeleteStageConfirm(node)
                                                    }}
                                                    className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded transition-colors"
                                                    title="删除阶段"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                )
                            })}

                            {/* 添加阶段按钮 */}
                            <button
                                onClick={() => {
                                    setEditingStage(null)
                                    setStageInputName('')
                                    setShowStageModal(true)
                                }}
                                className="w-full text-left px-3 py-2 rounded-lg border border-dashed border-gray-300 text-gray-500 hover:border-blue-300 hover:text-blue-600 hover:bg-blue-50/50 transition-all flex items-center justify-center gap-2"
                            >
                                <span className="text-lg">+</span>
                                <span className="text-sm">添加阶段</span>
                            </button>
                        </div>
                    </div>
                </div>

                {/* Main Content Area */}
                <div className="flex-1 flex flex-col min-w-0 bg-white">
                    {/* Header Toolbar */}
                    <div className="px-8 py-6 border-b border-gray-100 flex justify-between items-end">
                        <div>
                            <span className="text-sm font-bold text-gray-400 uppercase tracking-wider">
                                {actionTargetNodeId === 0 ? '资料总览' : actionTargetNodeId === -1 ? '未分类' : '当前阶段'}
                            </span>
                            <h1 className="text-2xl font-bold text-gray-900 mt-1 flex items-center gap-3">
                                {currentNodeInfo?.name}
                                {/* 全部资料和其他资料不显示进度标签 */}
                                {actionTargetNodeId > 0 && (
                                    <span className={`px-2.5 py-1 rounded-full text-sm font-medium flex items-center gap-1.5
                                        ${(progressData.node_states?.[actionTargetNodeId]?.percent || 0) === 100
                                            ? 'bg-green-50 text-green-700'
                                            : 'bg-blue-50 text-blue-700'}
                                    `}>
                                        {(progressData.node_states?.[actionTargetNodeId]?.percent || 0) === 100
                                            ? <><CheckCircle2 className="w-4 h-4" /> 已完成</>
                                            : <><PlayCircle className="w-4 h-4" /> 进度 {progressData.node_states?.[actionTargetNodeId]?.percent || 0}%</>
                                        }
                                    </span>
                                )}
                            </h1>
                        </div>
                        <div className="flex gap-3">
                            {/* 所有阶段都显示完整UI */}
                            <div className="bg-gray-100 p-1 rounded-lg flex mr-4">
                                <button
                                    onClick={() => setViewMode('progress')}
                                    className={`px-4 py-1.5 text-sm font-medium rounded-md transition-all flex items-center gap-2 ${viewMode === 'progress' ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}
                                >
                                    <Clock className="w-4 h-4" /> 时间轴
                                </button>
                                <button
                                    onClick={() => setViewMode('documents')}
                                    className={`px-4 py-1.5 text-sm font-medium rounded-md transition-all flex items-center gap-2 ${viewMode === 'documents' ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}
                                >
                                    <FolderOpen className="w-4 h-4" /> 资料库
                                </button>
                            </div>

                            <div className="h-8 w-px bg-gray-200 mx-2 self-center" />

                            <button
                                onClick={() => {
                                    setEditingRecord(null)
                                    setShowReportModal(true)
                                }}
                                className="btn-primary flex items-center gap-2 shadow-lg shadow-blue-500/20"
                            >
                                <FileText className="w-4 h-4" />
                                填报进度
                            </button>
                        </div>
                    </div>

                    {/* Content View */}
                    <div className="flex-1 overflow-y-auto bg-white p-8">
                        <div className="max-w-5xl mx-auto h-full flex flex-col">
                            {/* 所有阶段根据 viewMode 切换时间轴/资料库 */}
                            {viewMode === 'progress' ? (
                                <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                                    {/* Empty State */}
                                    {timelineRecords.length === 0 && (
                                        <div className="text-center py-20 bg-gray-50 rounded-2xl border border-dashed border-gray-200">
                                            <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center mx-auto mb-4 shadow-sm">
                                                <Clock className="w-8 h-8 text-gray-300" />
                                            </div>
                                            <h3 className="text-gray-900 font-medium">暂无进度记录</h3>
                                            <p className="text-gray-500 mb-6 mt-1">该阶段尚未填报任何工作进展</p>
                                            <button onClick={() => setShowReportModal(true)} className="text-primary-600 font-medium hover:underline">
                                                立即填报
                                            </button>
                                        </div>
                                    )}

                                    {/* Records List */}
                                    <div className="relative border-l-2 border-gray-100 ml-4 pl-8 space-y-12 pb-12">
                                        {timelineRecords.map((rec: any) => (
                                            <div key={rec.id} className="relative group">
                                                <div className="absolute -left-[41px] top-0 w-5 h-5 bg-white border-2 border-blue-500 rounded-full z-10 box-content"></div>
                                                <div className="bg-white rounded-xl p-6 border border-gray-100 shadow-sm hover:shadow-md transition-all">
                                                    <div className="flex justify-between items-start mb-4">
                                                        <div className="flex items-center gap-3">
                                                            <span className="font-mono text-gray-500 text-sm bg-gray-50 px-2 py-1 rounded">{rec.date}</span>
                                                            {rec.percent > 0 && (
                                                                <span className="text-xs font-bold text-blue-600 bg-blue-50 px-2 py-1 rounded-full">
                                                                    进度更新至 {rec.percent}%
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <p className="text-gray-700 leading-relaxed whitespace-pre-wrap">{rec.content}</p>
                                                    <div className="absolute top-4 right-4 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                                        <button
                                                            onClick={(e) => { e.stopPropagation(); handleEditRecord(rec); }}
                                                            className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
                                                            title="编辑"
                                                        >
                                                            <Edit2 className="w-4 h-4" />
                                                        </button>
                                                        <button
                                                            onClick={(e) => { e.stopPropagation(); handleDeleteRecord(rec); }}
                                                            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                                                            title="删除"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ) : (
                                <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 flex-1 flex flex-col">
                                    {/* Documents Actions Bar */}
                                    <div className="flex justify-between items-center mb-6">
                                        <div className="flex items-center gap-2 text-sm text-gray-500">
                                            <FolderOpen className="w-4 h-4" />
                                            共 {filteredDocs.length} 个文件
                                        </div>
                                        <div className="flex gap-2">
                                            {/* 全部资料不显示关联按钮 */}
                                            {actionTargetNodeId !== 0 && (
                                                <button
                                                    onClick={() => setShowLocalMapModal(true)}
                                                    className="btn-secondary text-sm py-1.5 px-3 flex items-center gap-1.5"
                                                >
                                                    <HardDrive className="w-4 h-4" />
                                                    关联本地文件
                                                </button>
                                            )}
                                            {!isLocalhost && (
                                                <>
                                                    <div className="relative">
                                                        <input
                                                            type="file"
                                                            multiple
                                                            onChange={(e) => {
                                                                if (e.target.files && e.target.files.length > 0) {
                                                                    Array.from(e.target.files).forEach(file => handleUpload(file))
                                                                }
                                                            }}
                                                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                                        />
                                                        <button className="btn-primary text-sm py-1.5 px-3 flex items-center gap-1.5">
                                                            <Upload className="w-4 h-4" />
                                                            上传文件
                                                        </button>
                                                    </div>
                                                    <div className="relative">
                                                        <input
                                                            type="file"
                                                            multiple
                                                            // @ts-ignore
                                                            webkitdirectory=""
                                                            onChange={(e) => {
                                                                if (e.target.files && e.target.files.length > 0) {
                                                                    handleFolderUpload(e.target.files)
                                                                }
                                                            }}
                                                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                                        />
                                                        <button className="btn-secondary text-sm py-1.5 px-3 flex items-center gap-1.5">
                                                            <Folder className="w-4 h-4" />
                                                            上传文件夹
                                                        </button>
                                                    </div>
                                                </>
                                            )}
                                        </div>
                                    </div>


                                    {/* Folder Navigation Bar */}
                                    {currentSubpath && (
                                        <div className="flex items-center gap-2 mb-4 pb-4 border-b border-gray-100">
                                            <button
                                                onClick={() => {
                                                    const parts = currentSubpath.split('/');
                                                    parts.pop();
                                                    setCurrentSubpath(parts.join('/'));
                                                }}
                                                className="p-2 hover:bg-gray-100 rounded-lg transition-colors text-gray-500 hover:text-gray-700"
                                                title="返回上级"
                                            >
                                                <ChevronLeft className="w-5 h-5" />
                                            </button>
                                            <button
                                                onClick={() => setCurrentSubpath('')}
                                                className="p-2 hover:bg-gray-100 rounded-lg transition-colors text-gray-500 hover:text-gray-700"
                                                title="返回根目录"
                                            >
                                                <Home className="w-5 h-5" />
                                            </button>
                                            <div className="flex items-center gap-1 text-sm text-gray-600 ml-2">
                                                <span
                                                    className="text-primary-600 hover:underline cursor-pointer"
                                                    onClick={() => setCurrentSubpath('')}
                                                >
                                                    根目录
                                                </span>
                                                {currentSubpath.split('/').map((part, idx, arr) => (
                                                    <span key={idx} className="flex items-center">
                                                        <ChevronRight className="w-4 h-4 text-gray-400 mx-1" />
                                                        <span
                                                            className={idx === arr.length - 1
                                                                ? "text-gray-900 font-medium"
                                                                : "text-primary-600 hover:underline cursor-pointer"}
                                                            onClick={() => {
                                                                if (idx < arr.length - 1) {
                                                                    setCurrentSubpath(arr.slice(0, idx + 1).join('/'));
                                                                }
                                                            }}
                                                        >
                                                            {part}
                                                        </span>
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* File List */}
                                    <div className="grid gap-3">
                                        {paginatedDocs.length === 0 ? (
                                            <div className="text-center py-20 bg-gray-50 rounded-2xl border border-dashed border-gray-200">
                                                <FolderOpen className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                                                <p className="text-gray-500">暂无文件</p>
                                            </div>
                                        ) : (
                                            paginatedDocs.map((doc: any) => {
                                                const ext = doc.name.split('.').pop()?.toLowerCase() || ''
                                                const isImage = ['jpg', 'png', 'jpeg', 'gif', 'webp'].includes(ext)
                                                const isPdf = ext === 'pdf'
                                                const isWord = ['doc', 'docx'].includes(ext)
                                                const isExcel = ['xls', 'xlsx'].includes(ext)
                                                const isPpt = ['ppt', 'pptx'].includes(ext)
                                                const isVideo = ['mp4', 'webm', 'mov'].includes(ext)

                                                const getFileColor = () => {
                                                    if (doc.is_mapped) return 'text-indigo-600 bg-indigo-50'
                                                    if (isImage) return 'text-purple-500 bg-purple-50'
                                                    if (isPdf) return 'text-red-500 bg-red-50'
                                                    if (isWord) return 'text-blue-500 bg-blue-50'
                                                    if (isExcel) return 'text-green-600 bg-green-50'
                                                    if (isPpt) return 'text-orange-500 bg-orange-50'
                                                    if (isVideo) return 'text-pink-500 bg-pink-50'
                                                    return 'text-gray-400 bg-gray-50'
                                                }

                                                const getTypeIcon = () => {
                                                    if (doc.is_folder) return <Folder className="w-4 h-4" />
                                                    if (isImage) return <ImageIcon className="w-4 h-4" />
                                                    if (isVideo) return <Video className="w-4 h-4" />
                                                    if (isExcel) return <Sheet className="w-4 h-4" />
                                                    if (isPpt) return <Presentation className="w-4 h-4" />
                                                    return <FileText className="w-4 h-4" />
                                                }

                                                const getTypeName = () => {
                                                    if (doc.is_mapped && doc.is_folder) return '本地文件夹'
                                                    if (doc.is_mapped) return '本地文件'
                                                    if (isImage) return '图片'
                                                    if (isPdf) return 'PDF'
                                                    if (isWord) return 'Word'
                                                    if (isExcel) return 'Excel'
                                                    if (isPpt) return 'PPT'
                                                    if (isVideo) return '视频'
                                                    return ext.toUpperCase()
                                                }

                                                return (
                                                    <div
                                                        key={`${doc.node_id}-${doc.type}-${doc.name}`}
                                                        className="flex items-center justify-between p-4 bg-white border border-gray-100 rounded-xl hover:shadow-md transition-all group"
                                                        onClick={() => {
                                                            if (doc.is_folder) {
                                                                // 文件夹：无论是否映射，都在浏览器中导航进入
                                                                const newPath = currentSubpath ? `${currentSubpath}/${doc.name}` : doc.name
                                                                setCurrentSubpath(newPath)
                                                            } else {
                                                                // 文件：在浏览器中预览（不支持的格式除外）
                                                                if (!['doc'].includes(ext)) {
                                                                    setPreviewFile(doc)
                                                                }
                                                            }
                                                        }}
                                                    >
                                                        <div className="flex items-center gap-4 min-w-0">
                                                            <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${getFileColor()}`}>
                                                                {getTypeIcon()}
                                                            </div>
                                                            <div className="min-w-0">
                                                                <h4 className="font-medium text-gray-900 truncate">{doc.name}</h4>
                                                                <div className="flex items-center gap-3 text-xs text-gray-500 mt-1">
                                                                    <span>{doc.uploaded_at?.split('T')[0]}</span>
                                                                    <span>{doc.size ? (doc.size / 1024).toFixed(1) + ' KB' : '-'}</span>
                                                                    <span className={`px-1.5 rounded ${getFileColor()}`}>{getTypeName()}</span>
                                                                </div>
                                                            </div>
                                                        </div>

                                                        <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                                            {!doc.is_mapped && !doc.is_folder && (
                                                                <a
                                                                    href={doc.url}
                                                                    download
                                                                    onClick={(e) => e.stopPropagation()}
                                                                    className="p-2 hover:bg-gray-100 rounded-lg text-gray-500 hover:text-primary-600"
                                                                    title="下载"
                                                                >
                                                                    <Download className="w-4 h-4" />
                                                                </a>
                                                            )}

                                                            {!doc.is_folder && (
                                                                <button
                                                                    onClick={(e) => { e.stopPropagation(); setPreviewFile(doc); }}
                                                                    className="p-2 hover:bg-blue-50 rounded-lg text-gray-400 hover:text-blue-500"
                                                                    title="预览"
                                                                >
                                                                    <Eye className="w-4 h-4" />
                                                                </button>
                                                            )}

                                                            {/* 使用默认应用打开（仅映射的文件） */}
                                                            {doc.is_mapped && !doc.is_folder && (
                                                                <button
                                                                    onClick={(e) => { e.stopPropagation(); handleOpenLocal(doc); }}
                                                                    className="p-2 hover:bg-indigo-50 rounded-lg text-gray-400 hover:text-indigo-600"
                                                                    title="使用默认应用打开"
                                                                >
                                                                    <PlayCircle className="w-4 h-4" />
                                                                </button>
                                                            )}
                                                            {(!doc.is_mapped) ? (
                                                                <button
                                                                    onClick={(e) => { e.stopPropagation(); handleDelete(doc); }}
                                                                    className="p-2 hover:bg-red-50 rounded-lg text-gray-400 hover:text-red-500"
                                                                    title="删除"
                                                                >
                                                                    <Trash2 className="w-4 h-4" />
                                                                </button>
                                                            ) : doc.is_mapped_root ? (
                                                                <button
                                                                    onClick={(e) => { e.stopPropagation(); handleUnmap(doc); }}
                                                                    className="p-2 hover:bg-orange-50 rounded-lg text-gray-400 hover:text-orange-500"
                                                                    title="取消映射"
                                                                >
                                                                    <Unlink className="w-4 h-4" />
                                                                </button>
                                                            ) : null}
                                                        </div>
                                                    </div>
                                                )
                                            })
                                        )}
                                    </div>

                                    {/* Pagination */}
                                    {totalPages > 1 && (
                                        <div className="flex justify-center mt-6 gap-2">
                                            <button
                                                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                                                disabled={currentPage === 1}
                                                className="px-3 py-1 bg-white border border-gray-200 rounded text-sm disabled:opacity-50"
                                            >
                                                上一页
                                            </button>
                                            <span className="px-3 py-1 text-sm text-gray-600 self-center">{currentPage} / {totalPages}</span>
                                            <button
                                                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                                                disabled={currentPage === totalPages}
                                                className="px-3 py-1 bg-white border border-gray-200 rounded text-sm disabled:opacity-50"
                                            >
                                                下一页
                                            </button>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Fullscreen Preview Modal */}
            {
                previewFile && (
                    <div className="fixed inset-0 bg-black/90 z-50 flex flex-col animate-in fade-in duration-200">
                        {/* Header */}
                        <div className="flex items-center justify-between px-6 py-4 bg-black/50 backdrop-blur-sm">
                            <div className="flex items-center gap-4">
                                <h4 className="text-white font-medium truncate max-w-md" title={previewFile.name}>{previewFile.name}</h4>
                                <span className="text-white/50 text-sm">{new Date(previewFile.uploaded_at).toLocaleDateString()}</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <a
                                    href={previewFile.url}
                                    download
                                    className="flex items-center gap-2 px-4 py-2 bg-white/10 hover:bg-white/20 rounded-lg text-white transition-colors"
                                >
                                    <Download className="w-4 h-4" />
                                    <span>下载</span>
                                </a>
                                <button
                                    onClick={() => setPreviewFile(null)}
                                    className="flex items-center gap-2 px-4 py-2 bg-white/10 hover:bg-red-500/80 rounded-lg text-white transition-colors"
                                >
                                    <X className="w-4 h-4" />
                                    <span>关闭</span>
                                </button>
                            </div>
                        </div>

                        {/* Content */}
                        <div className="flex-1 overflow-auto flex items-center justify-center p-8">
                            {(() => {
                                const ext = previewFile.name.split('.').pop().toLowerCase()
                                if (['jpg', 'png', 'jpeg', 'gif', 'webp'].includes(ext)) {
                                    return <img src={previewFile.url} className="max-w-full max-h-full object-contain rounded-lg shadow-2xl" />
                                }
                                if (['mp4', 'webm'].includes(ext)) {
                                    return <video src={previewFile.url} controls className="max-w-full max-h-full rounded-lg shadow-2xl" autoPlay />
                                }
                                if (['pdf'].includes(ext)) {
                                    let pdfPreviewUrl = previewFile.url
                                    if (!previewFile.is_mapped) {
                                        pdfPreviewUrl = `/api/projects/${id}/documents/preview?` + new URLSearchParams({
                                            type: previewFile.type,
                                            node_id: previewFile.node_id.toString(),
                                            filename: previewFile.real_name,
                                            subpath: previewFile.subpath || ''
                                        }).toString()
                                    }
                                    return <PdfPreview url={pdfPreviewUrl} />
                                }
                                if (['docx'].includes(ext)) {
                                    return (
                                        <div className="w-full max-w-4xl h-full bg-white rounded-lg shadow-2xl overflow-hidden">
                                            <DocxPreview url={previewFile.url} />
                                        </div>
                                    )
                                }
                                if (['xlsx', 'xls'].includes(ext)) {
                                    return (
                                        <div className="w-full max-w-5xl h-full bg-white rounded-lg shadow-2xl overflow-hidden">
                                            <ExcelPreview url={previewFile.url} />
                                        </div>
                                    )
                                }
                                // Other files - show nice placeholder
                                const isWord = ['doc', 'docx'].includes(ext)
                                const isExcel = ['xls', 'xlsx'].includes(ext)
                                const isPpt = ['ppt', 'pptx'].includes(ext)
                                const color = isWord ? 'blue' : isExcel ? 'green' : isPpt ? 'orange' : 'gray'
                                return (
                                    <div className="bg-white rounded-2xl shadow-2xl p-12 text-center max-w-md">
                                        <div className={`w-24 h-24 mx-auto mb-6 bg-${color}-50 rounded-2xl flex items-center justify-center`}>
                                            <FileText className={`w-12 h-12 text-${color}-500`} />
                                        </div>
                                        <h3 className="text-xl font-bold text-gray-800 mb-2">{previewFile.name}</h3>
                                        <p className="text-gray-500 mb-6">此文件格式（.{ext}）暂不支持在线预览</p>
                                        <a
                                            href={previewFile.url}
                                            download
                                            className="inline-flex items-center gap-2 px-6 py-3 bg-primary-600 hover:bg-primary-700 text-white rounded-xl font-medium transition-colors"
                                        >
                                            <Download className="w-5 h-5" />
                                            下载文件
                                        </a>
                                    </div>
                                )
                            })()}
                        </div>

                        {/* ESC hint */}
                        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 text-white/40 text-sm">
                            按 ESC 或点击关闭按钮退出预览
                        </div>
                    </div>
                )
            }

            {/* Upload Progress Modal */}
            {
                uploadProgress && (
                    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center backdrop-blur-sm">
                        <div className="bg-white rounded-2xl shadow-2xl p-8 max-w-md w-full mx-4">
                            <div className="text-center">
                                <div className="w-16 h-16 mx-auto mb-4 bg-primary-50 rounded-full flex items-center justify-center">
                                    <Upload className="w-8 h-8 text-primary-600 animate-pulse" />
                                </div>
                                <h3 className="text-lg font-bold text-gray-800 mb-2">正在上传文件夹</h3>
                                <p className="text-gray-500 mb-4">
                                    {uploadProgress.current} / {uploadProgress.total} 个文件
                                </p>

                                {/* Progress bar */}
                                <div className="h-3 bg-gray-100 rounded-full overflow-hidden mb-3">
                                    <div
                                        className="h-full bg-gradient-to-r from-primary-500 to-primary-600 transition-all duration-300 rounded-full"
                                        style={{ width: `${(uploadProgress.current / uploadProgress.total) * 100}%` }}
                                    />
                                </div>

                                <p className="text-sm text-gray-400 truncate" title={uploadProgress.currentFile}>
                                    {uploadProgress.currentFile}
                                </p>

                                <p className="text-xs text-gray-300 mt-4">
                                    请勿关闭页面...
                                </p>
                            </div>
                        </div>
                    </div>
                )
            }

            {/* Stage Management Modal */}
            {showStageModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-md p-6 animate-in fade-in zoom-in duration-200">
                        <h3 className="text-lg font-semibold text-gray-900 mb-4">
                            {editingStage ? '编辑阶段' : '添加阶段'}
                        </h3>
                        <input
                            type="text"
                            value={stageInputName}
                            onChange={(e) => setStageInputName(e.target.value)}
                            placeholder="请输入阶段名称"
                            className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            autoFocus
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    editingStage ? handleUpdateStage() : handleAddStage()
                                }
                            }}
                        />
                        <div className="flex justify-end gap-3 mt-6">
                            <button
                                onClick={() => {
                                    setShowStageModal(false)
                                    setEditingStage(null)
                                    setStageInputName('')
                                }}
                                className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                            >
                                取消
                            </button>
                            <button
                                onClick={editingStage ? handleUpdateStage : handleAddStage}
                                disabled={!stageInputName.trim()}
                                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {editingStage ? '保存' : '添加'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Delete Stage Confirmation Modal */}
            {showDeleteStageConfirm && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-md p-6 animate-in fade-in zoom-in duration-200">
                        <h3 className="text-lg font-semibold text-gray-900 mb-2">
                            删除阶段
                        </h3>
                        <p className="text-gray-600 mb-4">
                            确定要删除阶段 "<span className="font-medium">{showDeleteStageConfirm.name}</span>" 吗？
                        </p>

                        {stageDocCount && (stageDocCount.uploaded > 0 || stageDocCount.mapped > 0) && (
                            <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4">
                                <p className="text-red-700 font-medium mb-2">⚠️ 此阶段包含以下资料：</p>
                                <ul className="text-sm text-red-600 space-y-1">
                                    {stageDocCount.uploaded > 0 && (
                                        <li>• 已上传文件：<span className="font-medium">{stageDocCount.uploaded}</span> 个（将被删除）</li>
                                    )}
                                    {stageDocCount.mapped > 0 && (
                                        <li>• 映射文件：<span className="font-medium">{stageDocCount.mapped}</span> 个（映射关系将被清空）</li>
                                    )}
                                </ul>
                            </div>
                        )}

                        <div className="flex justify-end gap-3 mt-6">
                            <button
                                onClick={() => {
                                    setShowDeleteStageConfirm(null)
                                    setStageDocCount(null)
                                }}
                                className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                            >
                                取消
                            </button>
                            <button
                                onClick={handleDeleteStage}
                                className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
                            >
                                确认删除
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Delete Record Confirmation Modal */}
            {showDeleteRecordConfirm && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-md p-6 animate-in fade-in zoom-in duration-200">
                        <div className="flex items-center gap-3 mb-4 text-red-600">
                            <div className="w-10 h-10 rounded-full bg-red-50 flex items-center justify-center shrink-0">
                                <Trash2 className="w-5 h-5" />
                            </div>
                            <h3 className="text-lg font-bold text-gray-900">
                                删除进度记录
                            </h3>
                        </div>

                        <p className="text-gray-600 mb-6 leading-relaxed">
                            确定要删除这条进度记录吗？此操作无法撤销。
                            <br />
                            <span className="text-xs text-gray-400 mt-2 block border-l-2 border-gray-200 pl-2">
                                "{showDeleteRecordConfirm.content.length > 50
                                    ? showDeleteRecordConfirm.content.substring(0, 50) + '...'
                                    : showDeleteRecordConfirm.content}"
                            </span>
                        </p>

                        <div className="flex justify-end gap-3">
                            <button
                                onClick={() => setShowDeleteRecordConfirm(null)}
                                className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors font-medium border border-gray-200"
                            >
                                取消
                            </button>
                            <button
                                onClick={confirmDeleteRecord}
                                className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors shadow-lg shadow-red-500/30 font-medium"
                            >
                                确认删除
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div >
    )
}
