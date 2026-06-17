import { useState } from 'react'
import { X, Type, Table2, Heading1, Heading2, FileText } from 'lucide-react'

interface StyleMapperModalProps {
    isOpen: boolean
    onClose: () => void
    availableStyles: Array<{ id: string; name: string; display_name?: string; type: string }>
    initialMapping?: Record<string, string>
    onSave: (mapping: Record<string, string>) => void
    onStylesLoaded?: (styles: Array<{ id: string; name: string; display_name?: string; type: string }>) => void
}

const STRUCTURE_ELEMENTS = [
    { key: 'h1', label: '一级标题', icon: Heading1, default: 'Heading 1' },
    { key: 'h2', label: '二级标题', icon: Heading2, default: 'Heading 2' },
    { key: 'h3', label: '三级标题', icon: Type, default: 'Heading 3' },
    { key: 'h4', label: '四级标题', icon: Type, default: 'Heading 4' },
    { key: 'h5', label: '五级标题', icon: Type, default: 'Heading 5' },
    { key: 'p', label: '正文段落', icon: FileText, default: 'Normal' },
    { key: 'table', label: '表格', icon: Table2, default: 'Table Grid' },
]


export default function StyleMapperModal({
    isOpen,
    onClose,
    availableStyles,
    initialMapping = {},
    onSave,
    onStylesLoaded
}: StyleMapperModalProps) {
    const [mapping, setMapping] = useState<Record<string, string>>(() => {
        if (Object.keys(initialMapping).length > 0) {
            return { ...initialMapping }
        }

        const initial: Record<string, string> = {}
        STRUCTURE_ELEMENTS.forEach(el => {
            const matched = availableStyles.find(s =>
                s.id.toLowerCase().includes(el.key) ||
                s.name.toLowerCase().includes(el.default.toLowerCase())
            )
            initial[el.key] = matched?.id || el.default
        })
        return initial
    })

    if (!isOpen) return null

    const handleSave = () => {
        onSave(mapping)
        onClose()
    }

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={onClose}>
            <div
                className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl mx-4 overflow-hidden"
                onClick={e => e.stopPropagation()}
            >
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
                    <div>
                        <h2 className="text-lg font-semibold text-gray-900">格式样式映射</h2>
                        <p className="text-sm text-gray-500 mt-0.5">配置文档结构与 Word 样式的对应关系</p>
                    </div>
                    <button onClick={onClose} className="p-1 hover:bg-gray-100 rounded-lg transition-colors">
                        <X className="w-5 h-5 text-gray-500" />
                    </button>
                </div>

                {/* Content */}
                <div className="p-6">
                    <div className="bg-blue-50 text-blue-700 text-sm rounded-lg p-3 mb-6">
                        💡 请上传包含标准样式的 Word 文档（如《公司格式规范.docx》），系统将自动读取其中的样式供您选择。
                    </div>

                    <div className="mb-6">
                        <label className="block text-sm font-medium text-gray-700 mb-2">上传样式参考文档</label>
                        <input
                            type="file"
                            accept=".docx,.doc"
                            className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-primary-50 file:text-primary-700 hover:file:bg-primary-100"
                            onChange={async (e) => {
                                const file = e.target.files?.[0]
                                if (!file) return

                                const formData = new FormData()
                                formData.append('file', file)

                                try {
                                    const res = await fetch('/api/templates/reference-style/upload', {
                                        method: 'POST',
                                        body: formData
                                    })

                                    if (!res.ok) {
                                        const errorData = await res.json().catch(() => ({ detail: '未知错误' }))
                                        throw new Error(errorData.detail || `HTTP ${res.status}`)
                                    }

                                    const data = await res.json()

                                    if (onStylesLoaded) {
                                        onStylesLoaded(data.styles)
                                    }
                                    alert(`成功读取 ${data.styles.length} 个样式`)
                                } catch (error) {
                                    console.error('Style upload failed', error)
                                    const errorMsg = error instanceof Error ? error.message : '未知错误'
                                    alert(`解析失败: ${errorMsg}\n请确保上传的是有效的 Word 文档`)
                                }
                            }}
                        />
                    </div>

                    <div className="space-y-4">
                        {STRUCTURE_ELEMENTS.map(element => {
                            const Icon = element.icon
                            return (
                                <div key={element.key} className="flex items-center gap-4">
                                    <div className="w-40 flex items-center gap-2 text-gray-700">
                                        <Icon className="w-5 h-5 text-gray-400" />
                                        <span className="font-medium">{element.label}</span>
                                    </div>
                                    <div className="text-gray-400">→</div>
                                    <select
                                        value={mapping[element.key] || ''}
                                        onChange={e => setMapping(prev => ({ ...prev, [element.key]: e.target.value }))}
                                        className="flex-1 input"
                                    >
                                        <option value="">选择样式...</option>
                                        {availableStyles
                                            .filter(s => {
                                                if (element.key === 'table') {
                                                    // Allow both table and paragraph styles for table mapping
                                                    return s.type === 'table' || s.type === 'paragraph'
                                                }
                                                return s.type === 'paragraph'
                                            })
                                            .map(style => (
                                                <option key={style.id} value={style.id}>
                                                    {style.display_name || style.name}
                                                    {style.id !== (style.display_name || style.name) && ` (${style.id})`}
                                                </option>
                                            ))
                                        }
                                    </select>
                                </div>
                            )
                        })}
                    </div>
                </div>

                {/* Footer */}
                <div className="flex gap-3 px-6 py-4 bg-gray-50 border-t border-gray-100">
                    <button onClick={onClose} className="btn-secondary flex-1">
                        取消
                    </button>
                    <button onClick={handleSave} className="btn-primary flex-1">
                        确认保存
                    </button>
                </div>
            </div>
        </div>
    )
}
