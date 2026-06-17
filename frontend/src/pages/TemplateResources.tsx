import { useState, useEffect } from 'react'
import { FileType, FolderTree, AlertCircle, Settings2 } from 'lucide-react'
import TemplateUploader from '../components/TemplateUploader'
import StyleMapperModal from '../components/StyleMapperModal'

export default function TemplateResources() {
    const [activeTab, setActiveTab] = useState<'style' | 'structure'>('style')
    const [styleInfo, setStyleInfo] = useState<{ name: string; info: string } | null>(null)
    const [structureInfo, setStructureInfo] = useState<{ name: string; info: string } | null>(null)

    // Style Mapper State
    const [showStyleMapper, setShowStyleMapper] = useState(false)
    const [availableStyles, setAvailableStyles] = useState<Array<{ id: string; name: string; type: string }>>([])
    const [currentMapping, setCurrentMapping] = useState<Record<string, string>>({})

    // Load initial status
    useEffect(() => {
        // Load Style Status
        fetch('/api/templates/reference-style/current')
            .then(res => res.json())
            .then(data => {
                if (data.exists) {
                    setStyleInfo({ name: data.filename, info: '全局生效中' })
                }
            })
            .catch(console.error)

        // Load Structure Status
        fetch('/api/templates/structure/current')
            .then(res => res.json())
            .then(data => {
                if (data.exists) {
                    setStructureInfo({
                        name: '全局项目结构',
                        info: `包含 ${data.stats.phases_count} 个阶段，${data.stats.files_count} 个文件模板`
                    })
                }
            })
            .catch(console.error)
    }, [])

    const handleStyleUpload = async (file: File) => {
        const formData = new FormData()
        formData.append('file', file)
        const res = await fetch('/api/templates/reference-style/upload', {
            method: 'POST',
            body: formData
        })
        if (!res.ok) throw new Error('Failed to upload style')
        const data = await res.json()
        setStyleInfo({ name: file.name, info: `解析成功: 包含 ${data.styles?.length || 0} 个样式` })
        // Update available styles if returned
        if (data.styles) {
            setAvailableStyles(data.styles)
        }
    }

    const handleStructureUpload = async (file: File) => {
        const formData = new FormData()
        formData.append('template_package', file)
        const res = await fetch('/api/templates/structure/upload', {
            method: 'POST',
            body: formData
        })
        if (!res.ok) throw new Error('Failed to upload structure')
        const data = await res.json()
        setStructureInfo({
            name: file.name,
            info: `包含 ${data.stats.phases_count} 个阶段，${data.stats.files_count} 个文件模板`
        })
    }

    const openStyleMapper = async () => {
        try {
            // Fetch current mapping
            const resMapping = await fetch('/api/templates/style-mapping')
            const mapping = await resMapping.json()
            setCurrentMapping(mapping)

            // Ideally we should also fetch available styles if not set
            // For now, if user hasn't just uploaded, valid styles might be missing in `availableStyles`
            // But StyleMapperModal handles basic predefined keys anyway.
            // If we really need document styles, we need an endpoint.
            // Let's rely on what we have.

            setShowStyleMapper(true)
        } catch (e) {
            console.error(e)
            alert('加载配置失败')
        }
    }

    return (
        <div className="p-8 space-y-6">
            <StyleMapperModal
                isOpen={showStyleMapper}
                onClose={() => setShowStyleMapper(false)}
                availableStyles={availableStyles}
                initialMapping={currentMapping}
                onSave={async (mapping) => {
                    await fetch('/api/templates/style-mapping', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(mapping)
                    })
                    setShowStyleMapper(false)
                    alert('全局映射已保存')
                }}
                onStylesLoaded={(newStyles) => setAvailableStyles(newStyles)}
            />

            <div>
                <h1 className="text-2xl font-bold text-gray-900">模板资源中心</h1>
                <p className="text-gray-500 mt-1">管理用于生成文档的全局样​​式和项目结构</p>
            </div>

            {/* Tabs */}
            <div className="flex border-b border-gray-200">
                <button
                    onClick={() => setActiveTab('style')}
                    className={`flex items-center gap-2 px-6 py-3 border-b-2 font-medium transition-colors ${activeTab === 'style'
                        ? 'border-primary-600 text-primary-700'
                        : 'border-transparent text-gray-500 hover:text-gray-700'
                        }`}
                >
                    <FileType className="w-4 h-4" />
                    样式模板 (Word)
                </button>
                <button
                    onClick={() => setActiveTab('structure')}
                    className={`flex items-center gap-2 px-6 py-3 border-b-2 font-medium transition-colors ${activeTab === 'structure'
                        ? 'border-primary-600 text-primary-700'
                        : 'border-transparent text-gray-500 hover:text-gray-700'
                        }`}
                >
                    <FolderTree className="w-4 h-4" />
                    项目结构 (Zip)
                </button>
            </div>

            {/* Content */}
            <div className="bg-white rounded-xl border border-gray-200 p-6 min-h-[400px]">
                {activeTab === 'style' ? (
                    <div className="max-w-xl mx-auto space-y-6">
                        <div className="text-center">
                            <h3 className="text-lg font-medium text-gray-900">全局样式模板</h3>
                            <p className="text-sm text-gray-500 mt-1">
                                上传一个包含标题、正文、表格等标准样式的 Word 文档。
                                所有生成的文档都将自动套用此文档的外观。
                            </p>
                        </div>

                        <TemplateUploader
                            onUpload={handleStyleUpload}
                            uploadedFile={styleInfo}
                            onReset={() => setStyleInfo(null)}
                            title="上传样式参考文档 (.docx)"
                            description="支持 .docx 格式，系统将自动提取样式"
                            accept=".docx"
                            icon={FileType}
                        />

                        {styleInfo && (
                            <div className="bg-blue-50 text-blue-800 text-sm p-4 rounded-lg">
                                <div className="flex items-start gap-3 mb-3">
                                    <AlertCircle className="w-5 h-5 flex-shrink-0" />
                                    <div>
                                        <p className="font-medium">全局生效中</p>
                                        <p className="mt-1 opacity-90">当前"项目生成器"和"智能对话提取"都将使用此模板生成文档。</p>
                                    </div>
                                </div>
                                <div className="pl-8">
                                    <button
                                        onClick={openStyleMapper}
                                        className="text-blue-700 font-medium hover:text-blue-900 flex items-center gap-1 border-b border-blue-300 hover:border-blue-900"
                                    >
                                        <Settings2 className="w-3 h-3" />
                                        配置样式映射
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="max-w-xl mx-auto space-y-6">
                        <div className="text-center">
                            <h3 className="text-lg font-medium text-gray-900">全局项目结构</h3>
                            <p className="text-sm text-gray-500 mt-1">
                                上传一个整理好的文件夹压缩包，系统将解析其目录结构作为项目生成的骨架。
                            </p>
                        </div>

                        <TemplateUploader
                            onUpload={handleStructureUpload}
                            uploadedFile={structureInfo}
                            onReset={() => setStructureInfo(null)}
                            title="上传项目结构包 (.zip)"
                            description="只包含文件夹和空模板文件的 .zip 压缩包"
                            accept=".zip"
                            icon={FolderTree}
                        />

                        {structureInfo && (
                            <div className="bg-green-50 text-green-800 text-sm p-4 rounded-lg flex items-start gap-3">
                                <AlertCircle className="w-5 h-5 flex-shrink-0" />
                                <div>
                                    <p className="font-medium">已就绪</p>
                                    <p className="mt-1 opacity-90">"项目生成器"已自动加载此结构，您可以直接开始生成项目。</p>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    )
}
