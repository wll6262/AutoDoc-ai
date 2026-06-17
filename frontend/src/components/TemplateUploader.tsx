import { useCallback, useState } from 'react'
import { FolderArchive, Check, AlertCircle } from 'lucide-react'

interface TemplateUploaderProps {
    onUpload: (file: File) => Promise<void>
    onReset?: () => void
    uploadedFile?: { name: string; info?: string } | null
    accept?: string
    title?: string
    description?: string
    icon?: React.ElementType
}

export default function TemplateUploader({
    onUpload,
    onReset,
    uploadedFile,
    accept = ".zip",
    title = "点击或拖拽上传模板包",
    description = "请上传 .zip 压缩包",
    icon: Icon = FolderArchive
}: TemplateUploaderProps) {
    const [isDragging, setIsDragging] = useState(false)
    const [isUploading, setIsUploading] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const validateFile = (file: File) => {
        const acceptedExtensions = accept.split(',').map(e => e.trim().toLowerCase())
        const fileExt = '.' + file.name.split('.').pop()?.toLowerCase()
        if (acceptedExtensions.includes('*') || acceptedExtensions.includes(fileExt)) {
            return true
        }
        return false
    }

    const handleDrop = useCallback(async (e: React.DragEvent) => {
        e.preventDefault()
        setIsDragging(false)
        setError(null)

        const files = e.dataTransfer.files
        if (files.length === 0) return

        const file = files[0]

        if (!validateFile(file)) {
            setError(`不支持的文件格式。请上传 ${accept}`)
            return
        }

        setIsUploading(true)
        try {
            await onUpload(file)
        } catch (e) {
            console.error(e)
            setError('上传失败，请重试')
        } finally {
            setIsUploading(false)
        }
    }, [onUpload, accept])

    const handleFileSelect = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files
        if (!files || files.length === 0) return

        const file = files[0]

        if (!validateFile(file)) {
            setError(`不支持的文件格式。请上传 ${accept}`)
            return
        }

        setIsUploading(true)
        setError(null)
        try {
            await onUpload(file)
        } catch (e) {
            console.error(e)
            setError('上传失败，请重试')
        } finally {
            setIsUploading(false)
        }
    }, [onUpload, accept])

    if (uploadedFile) {
        return (
            <div className="border-2 border-green-200 bg-green-50 rounded-xl p-6">
                <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-green-100 rounded-xl flex items-center justify-center flex-shrink-0">
                        <Check className="w-6 h-6 text-green-600" />
                    </div>
                    <div className="flex-1">
                        <h4 className="font-medium text-gray-900">{uploadedFile.name}</h4>
                        {uploadedFile.info && (
                            <p className="text-sm text-gray-600 mt-1">
                                {uploadedFile.info}
                            </p>
                        )}
                    </div>
                    {onReset && (
                        <button
                            onClick={onReset}
                            className="text-sm text-gray-500 hover:text-gray-700 underline"
                        >
                            重新上传
                        </button>
                    )}
                </div>
            </div>
        )
    }

    return (
        <div
            onDrop={handleDrop}
            onDragOver={e => { e.preventDefault(); setIsDragging(true) }}
            onDragLeave={() => setIsDragging(false)}
            className={`
        border-2 border-dashed rounded-xl p-8 text-center transition-all cursor-pointer group
        ${isDragging ? 'border-primary-500 bg-primary-50' : 'border-gray-300 hover:border-gray-400 hover:bg-gray-50'}
        ${isUploading ? 'opacity-50 pointer-events-none' : ''}
      `}
        >
            <input
                type="file"
                accept={accept}
                onChange={handleFileSelect}
                className="hidden"
                id={`uploader-${accept}`}
            />
            <label htmlFor={`uploader-${accept}`} className="cursor-pointer block">
                <div className="flex flex-col items-center gap-4">
                    <div className={`w-16 h-16 rounded-2xl flex items-center justify-center transition-colors ${isDragging ? 'bg-primary-100' : 'bg-gray-100 group-hover:bg-white'}`}>
                        <Icon className={`w-8 h-8 ${isDragging ? 'text-primary-600' : 'text-gray-400'}`} />
                    </div>

                    <div>
                        <p className="text-gray-900 font-medium">
                            {isUploading ? '上传中...' : title}
                        </p>
                        <p className="text-sm text-gray-500 mt-1">
                            {description}
                        </p>
                    </div>
                </div>
            </label>

            {error && (
                <div className="mt-4 flex items-center gap-2 justify-center text-red-600 text-sm">
                    <AlertCircle className="w-4 h-4" />
                    <span>{error}</span>
                </div>
            )}
        </div>
    )
}
