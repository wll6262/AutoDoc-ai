import { useState, useRef } from 'react'
import { FileText, Download, Eye, PenTool, Columns, Monitor, Tablet, Smartphone, Layout } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { remarkRemoveEmptyTableColumns } from '../utils/markdownPlugins'

export default function MarkdownEditor() {
    // Editor State
    const [editorContent, setEditorContent] = useState('')
    const [viewMode, setViewMode] = useState<'edit' | 'split' | 'preview'>('split')
    const [deviceMode, setDeviceMode] = useState<'desktop' | 'tablet' | 'mobile' | 'wechat'>('desktop')

    // Refs for Sync Scroll
    const editorRef = useRef<HTMLTextAreaElement>(null)
    const previewRef = useRef<HTMLDivElement>(null)
    const isScrolling = useRef<'editor' | 'preview' | null>(null)
    const timeoutRef = useRef<number | null>(null)

    // Export State
    const [outputFormat, setOutputFormat] = useState<'docx' | 'pdf'>('pdf')
    const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait')
    const [isGenerating, setIsGenerating] = useState(false)

    // Sync Scroll Handler
    const handleScroll = (source: 'editor' | 'preview') => {
        if (viewMode !== 'split') return

        // Prevent recursive scrolling loop
        const other = source === 'editor' ? 'preview' : 'editor'
        if (isScrolling.current === other) return

        isScrolling.current = source

        const editorEl = editorRef.current
        const previewEl = previewRef.current

        if (editorEl && previewEl) {
            const srcEl = source === 'editor' ? editorEl : previewEl
            const tgtEl = source === 'editor' ? previewEl : editorEl

            // Calculate percentage
            if (srcEl.scrollHeight > srcEl.clientHeight) {
                const percentage = srcEl.scrollTop / (srcEl.scrollHeight - srcEl.clientHeight)
                tgtEl.scrollTop = percentage * (tgtEl.scrollHeight - tgtEl.clientHeight)
            }
        }

        // Reset locking mechanism
        if (timeoutRef.current) clearTimeout(timeoutRef.current)
        timeoutRef.current = setTimeout(() => {
            isScrolling.current = null
        }, 50) as unknown as number
    }

    // Generate Document or Print
    const handleGenerate = async () => {
        if (!editorContent.trim()) {
            alert('请先编辑内容')
            return
        }

        if (outputFormat === 'pdf') {
            window.print();
            return;
        }

        setIsGenerating(true)
        try {
            const res = await fetch('/api/generate/raw', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    content: editorContent,
                    output_format: 'docx',
                    orientation: orientation
                })
            })

            if (!res.ok) throw new Error('Generation failed')

            const blob = await res.blob()
            const url = window.URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url
            a.download = `项目文档_${new Date().getTime()}.docx`

            document.body.appendChild(a)
            a.click()
            window.URL.revokeObjectURL(url)
            document.body.removeChild(a)
        } catch (error) {
            console.error(error)
            alert('生成失败')
        } finally {
            setIsGenerating(false)
        }
    }

    // Helper to get preview width class for "Preview Mode"
    const getDeviceStyle = () => {
        switch (deviceMode) {
            case 'tablet': return { width: '768px', padding: '40px' }
            case 'mobile': return { width: '375px', padding: '20px' }
            case 'wechat': return { width: '375px', padding: '20px', border: 'none' }
            default: return { width: '100%', maxWidth: '900px', padding: '40px' } // Desktop
        }
    }

    return (
        <div className="flex flex-col h-full bg-gray-50">
            <style>{`
                /* Shared Markdown Styles */
                .markdown-body {
                    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji";
                    color: #24292e;
                    line-height: 1.6;
                    font-size: 16px;
                }
                .markdown-body h1, .markdown-body h2, .markdown-body h3, .markdown-body h4 { margin-top: 24px; margin-bottom: 16px; font-weight: 600; line-height: 1.25; }
                .markdown-body h1 { font-size: 2em; padding-bottom: 0.3em; border-bottom: 1px solid #eaecef; }
                .markdown-body h2 { font-size: 1.5em; padding-bottom: 0.3em; border-bottom: 1px solid #eaecef; }
                .markdown-body h3 { font-size: 1.25em; }
                .markdown-body p { margin-top: 0; margin-bottom: 16px; }
                .markdown-body blockquote { margin: 0 0 16px; padding: 0 1em; color: #6a737d; border-left: 0.25em solid #dfe2e5; }
                .markdown-body ul, .markdown-body ol { padding-left: 2em; margin-bottom: 16px; }
                .markdown-body table { display: block; width: 100%; overflow-x: auto; margin-bottom: 16px; border-spacing: 0; border-collapse: collapse; }
                .markdown-body table tr { background-color: #fff; border-top: 1px solid #c6cbd1; }
                .markdown-body table tr:nth-child(2n) { background-color: #f6f8fa; }
                .markdown-body table th, .markdown-body table td { padding: 6px 13px; border: 1px solid #dfe2e5; white-space: nowrap; }
                .markdown-body table th { font-weight: 600; }
                .markdown-body pre { background-color: #f6f8fa; border-radius: 3px; font-size: 85%; line-height: 1.45; overflow: auto; padding: 16px; margin-bottom: 16px; }
                .markdown-body code { background-color: rgba(27,31,35,.05); border-radius: 3px; font-family: SFMono-Regular,Consolas,Liberation Mono,Menlo,Courier,monospace; padding: 0.2em 0.4em; font-size: 85%; }
                .markdown-body pre code { background-color: transparent; padding: 0; }
                .markdown-body img { max-width: 100%; box-sizing: content-box; background-color: #fff; }

                /* Print Overrides */
                @media print {
                    @page { margin: 20mm; size: A4 ${orientation}; }
                    body * { visibility: hidden; }
                    #printable-content, #printable-content * { visibility: visible; }
                    #printable-content {
                        position: absolute; left: 0; top: 0; width: 100%; display: block !important;
                        background: white;
                    }
                    /* Ensure table borders print and wrap correctly */
                    .markdown-body table { display: table; width: 100%; overflow: visible; } 
                    .markdown-body table th, .markdown-body table td { white-space: pre-wrap; } 
                }
            `}</style>

            {/* Toolbar */}
            <div className="bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between shadow-sm z-10 sticky top-0">
                <div className="flex items-center gap-6">
                    <h1 className="text-xl font-bold text-gray-800 flex items-center gap-2">
                        <FileText className="w-6 h-6 text-primary-600" />
                        Markdown
                    </h1>

                    {/* View Mode Switcher */}
                    <div className="flex bg-gray-100 rounded-lg p-0.5 border border-gray-200">
                        <button onClick={() => setViewMode('edit')} title="仅编辑" className={`p-1.5 rounded disabled:opacity-50 ${viewMode === 'edit' ? 'bg-white shadow text-primary-600' : 'text-gray-500 hover:text-gray-700'}`}>
                            <PenTool className="w-4 h-4" />
                        </button>
                        <button onClick={() => setViewMode('split')} title="分栏对比" className={`p-1.5 rounded disabled:opacity-50 ${viewMode === 'split' ? 'bg-white shadow text-primary-600' : 'text-gray-500 hover:text-gray-700'}`}>
                            <Columns className="w-4 h-4" />
                        </button>
                        <button onClick={() => setViewMode('preview')} title="排版预览" className={`p-1.5 rounded disabled:opacity-50 ${viewMode === 'preview' ? 'bg-white shadow text-primary-600' : 'text-gray-500 hover:text-gray-700'}`}>
                            <Eye className="w-4 h-4" />
                        </button>
                    </div>

                    {/* Device Simulation (Only in Preview Mode) */}
                    {viewMode === 'preview' && (
                        <>
                            <div className="h-6 w-px bg-gray-300 mx-1" />
                            <div className="flex bg-gray-100 rounded-lg p-0.5 border border-gray-200">
                                <button onClick={() => setDeviceMode('desktop')} title="桌面" className={`p-1.5 rounded transition-all ${deviceMode === 'desktop' ? 'bg-white shadow text-blue-600' : 'text-gray-500 hover:text-gray-700'}`}>
                                    <Monitor className="w-4 h-4" />
                                </button>
                                <button onClick={() => setDeviceMode('tablet')} title="平板" className={`p-1.5 rounded transition-all ${deviceMode === 'tablet' ? 'bg-white shadow text-blue-600' : 'text-gray-500 hover:text-gray-700'}`}>
                                    <Tablet className="w-4 h-4" />
                                </button>
                                <button onClick={() => setDeviceMode('mobile')} title="手机" className={`p-1.5 rounded transition-all ${deviceMode === 'mobile' ? 'bg-white shadow text-blue-600' : 'text-gray-500 hover:text-gray-700'}`}>
                                    <Smartphone className="w-4 h-4" />
                                </button>
                                <button onClick={() => setDeviceMode('wechat')} title="微信公众号" className={`p-1.5 rounded transition-all ${deviceMode === 'wechat' ? 'bg-white shadow text-green-600' : 'text-gray-500 hover:text-gray-700'}`}>
                                    <Layout className="w-4 h-4" />
                                </button>
                            </div>
                        </>
                    )}
                </div>

                <div className="flex items-center gap-4">
                    <div className="flex items-center bg-gray-100 rounded-lg p-0.5">
                        <button onClick={() => setOutputFormat('docx')} className={`px-3 py-1.5 text-sm font-medium rounded-md transition-all ${outputFormat === 'docx' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500'}`}>Word</button>
                        <button onClick={() => setOutputFormat('pdf')} className={`px-3 py-1.5 text-sm font-medium rounded-md transition-all ${outputFormat === 'pdf' ? 'bg-white text-red-600 shadow-sm' : 'text-gray-500'}`}>PDF</button>
                    </div>
                    {outputFormat === 'pdf' && (
                        <div className="flex bg-gray-100 rounded-lg p-0.5">
                            <button onClick={() => setOrientation('portrait')} title="纵向" className={`p-1.5 rounded-md ${orientation === 'portrait' ? 'bg-white text-purple-600 shadow-sm' : 'text-gray-400'}`}><div className="w-3 h-4 border border-current rounded-[1px]" /></button>
                            <button onClick={() => setOrientation('landscape')} title="横向" className={`p-1.5 rounded-md ${orientation === 'landscape' ? 'bg-white text-purple-600 shadow-sm' : 'text-gray-400'}`}><div className="w-4 h-3 border border-current rounded-[1px]" /></button>
                        </div>
                    )}
                    <button onClick={handleGenerate} disabled={isGenerating || !editorContent.trim()} className="bg-primary-600 text-white px-4 py-2 rounded-lg hover:bg-primary-700 disabled:opacity-50 flex items-center gap-2">
                        {isGenerating ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Download className="w-4 h-4" />}
                        导出
                    </button>
                </div>
            </div>

            {/* Main Content Area */}
            <div className="flex-1 flex overflow-hidden">

                {/* 1. LEFT: Text Editor */}
                <textarea
                    ref={editorRef}
                    onScroll={() => handleScroll('editor')}
                    className={`
                        h-full resize-none outline-none font-mono text-sm leading-relaxed bg-white p-6
                        transition-all duration-200
                        ${viewMode === 'edit' ? 'w-full' : ''}
                        ${viewMode === 'split' ? 'w-1/2 border-r border-gray-200' : ''}
                        ${viewMode === 'preview' ? 'w-0 hidden' : ''}
                    `}
                    placeholder="# 开始写作...\n\n这里支持标准的 Markdown 语法。"
                    value={editorContent}
                    onChange={e => setEditorContent(e.target.value)}
                />

                {/* 2. RIGHT: Preview */}
                <div
                    ref={previewRef}
                    onScroll={() => handleScroll('preview')}
                    className={`
                        h-full overflow-y-auto transition-all duration-200
                        ${viewMode === 'edit' ? 'w-0 hidden' : ''}
                        ${viewMode === 'split' ? 'w-1/2 bg-white' : ''}
                        ${viewMode === 'preview' ? 'w-full bg-gray-100/50' : ''}
                    `}
                >
                    {/* Inner Content Wrapper */}
                    {viewMode === 'split' ? (
                        // Split Mode: Consistent padding, no "page" look, flush content
                        <div className="p-6 markdown-body">
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                {editorContent || '*预览区域*'}
                            </ReactMarkdown>
                        </div>
                    ) : (
                        // Preview Mode: Page styling with Device constraints
                        <div className="p-8 min-h-full flex justify-center">
                            <div
                                className="bg-white shadow-lg border border-gray-200 transition-all duration-300 ease-in-out"
                                style={{
                                    ...getDeviceStyle(),
                                    minHeight: '297mm',
                                    margin: '0 auto'
                                }}
                            >
                                <div className="markdown-body">
                                    <ReactMarkdown remarkPlugins={[remarkGfm, remarkRemoveEmptyTableColumns]}>
                                        {editorContent || '*预览区域*'}
                                    </ReactMarkdown>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Hidden Print Content */}
            <div id="printable-content" className="hidden">
                <div className="markdown-body">
                    <ReactMarkdown remarkPlugins={[remarkGfm, remarkRemoveEmptyTableColumns]}>{editorContent}</ReactMarkdown>
                </div>
            </div>
        </div>
    )
}
