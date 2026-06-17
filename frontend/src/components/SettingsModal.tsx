import { useState, useEffect, useRef } from 'react'
import { X, Key, Server, Zap, Image, Upload, Trash2, Palette, Shield } from 'lucide-react'
import { AuthAPI } from '../services/api'

interface SettingsModalProps {
    isOpen: boolean
    onClose: () => void
    closable?: boolean
}

const LLM_PROVIDERS = [
    { id: 'openai', name: 'OpenAI', defaultModel: 'gpt-4o' },
    { id: 'gemini', name: 'Google Gemini', defaultModel: 'gemini-2.0-flash-exp' },
    { id: 'deepseek', name: 'DeepSeek', defaultModel: 'deepseek-chat' },
    { id: 'grok', name: 'Grok (xAI)', defaultModel: 'grok-beta' },
    { id: 'custom', name: '自定义', defaultModel: '' },
]

// 预设壁纸
const PRESET_WALLPAPERS = [
    { id: 'none', name: '无', url: '' },
    { id: 'gradient1', name: '渐变蓝紫', url: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)' },
    { id: 'gradient2', name: '渐变青绿', url: 'linear-gradient(135deg, #11998e 0%, #38ef7d 100%)' },
    { id: 'gradient3', name: '渐变橙红', url: 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)' },
    { id: 'gradient4', name: '渐变深蓝', url: 'linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)' },
]

export default function SettingsModal({ isOpen, onClose, closable = true }: SettingsModalProps) {
    const [activeTab, setActiveTab] = useState<'ai' | 'appearance' | 'security'>('ai')

    // AI Settings State
    const [provider, setProvider] = useState('openai')
    const [apiKey, setApiKey] = useState('')
    const [baseUrl, setBaseUrl] = useState('')
    const [model, setModel] = useState('')
    const [testing, setTesting] = useState(false)
    const [testResult, setTestResult] = useState<'success' | 'error' | null>(null)
    const [saving, setSaving] = useState(false)
    const [saveSuccess, setSaveSuccess] = useState(false)
    const [saveError, setSaveError] = useState<string | null>(null)
    const [availableModels, setAvailableModels] = useState<string[]>([])
    const [testMessage, setTestMessage] = useState('')
    const [useManualModel, setUseManualModel] = useState(false)

    // Wallpaper State
    const [wallpaper, setWallpaper] = useState<string>('')
    const fileInputRef = useRef<HTMLInputElement>(null)

    // Security Settings State
    const [oldPassword, setOldPassword] = useState('')
    const [newPassword, setNewPassword] = useState('')
    const [confirmPassword, setConfirmPassword] = useState('')
    const [newUsername, setNewUsername] = useState('')
    const [securityMessage, setSecurityMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null)
    const [securityLoading, setSecurityLoading] = useState(false)

    const handleUpdatePassword = async () => {
        if (!oldPassword || !newPassword || !confirmPassword) {
            setSecurityMessage({ type: 'error', text: '请填写所有密码字段' })
            return
        }
        if (newPassword !== confirmPassword) {
            setSecurityMessage({ type: 'error', text: '新密码两次输入不一致' })
            return
        }
        if (newPassword.length < 6) {
            setSecurityMessage({ type: 'error', text: '新密码长度至少需要 6 位' })
            return
        }

        setSecurityLoading(true)
        setSecurityMessage(null)
        try {
            await AuthAPI.updatePassword({ old_password: oldPassword, new_password: newPassword })
            setSecurityMessage({ type: 'success', text: '密码修改成功' })
            setOldPassword('')
            setNewPassword('')
            setConfirmPassword('')
        } catch (err: any) {
            setSecurityMessage({ type: 'error', text: err.message || '密码修改失败' })
        } finally {
            setSecurityLoading(false)
        }
    }

    const handleUpdateUsername = async () => {
        if (!newUsername) {
            setSecurityMessage({ type: 'error', text: '请输入新用户名' })
            return
        }
        if (newUsername.length < 3) {
            setSecurityMessage({ type: 'error', text: '用户名长度至少需要 3 位' })
            return
        }

        setSecurityLoading(true)
        setSecurityMessage(null)
        try {
            await AuthAPI.updateUsername({ new_username: newUsername })
            setSecurityMessage({ type: 'success', text: '用户名修改成功' })
            setNewUsername('')
            // Notify other components if needed, or force reload/logout
            window.dispatchEvent(new Event('userUpdated'))
        } catch (err: any) {
            setSecurityMessage({ type: 'error', text: err.message || '用户名修改失败' })
        } finally {
            setSecurityLoading(false)
        }
    }

    const selectedProvider = LLM_PROVIDERS.find(p => p.id === provider)

    useEffect(() => {
        if (isOpen) {
            // Load LLM config
            const token = localStorage.getItem('token')
            fetch('/api/settings/llm', {
                headers: {
                    'Authorization': token ? `Bearer ${token}` : ''
                }
            })
                .then(res => res.json())
                .then(data => {
                    if (data.provider) setProvider(data.provider)
                    if (data.base_url) setBaseUrl(data.base_url)
                    if (data.model) setModel(data.model)
                })
                .catch(err => console.error('Failed to load config:', err))

            // Load wallpaper from localStorage
            const savedWallpaper = localStorage.getItem('homepage_wallpaper') || ''
            setWallpaper(savedWallpaper)
        }
    }, [isOpen])

    const handleProviderChange = (newProvider: string) => {
        setProvider(newProvider)
        const newSelectedProvider = LLM_PROVIDERS.find(p => p.id === newProvider)
        if (newSelectedProvider?.defaultModel && !model) {
            setModel(newSelectedProvider.defaultModel)
        }
        setAvailableModels([])
        setUseManualModel(false)
    }

    const handleTest = async () => {
        setTesting(true)
        setTestResult(null)
        setTestMessage('')

        try {
            const token = localStorage.getItem('token')
            const res = await fetch('/api/settings/test', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': token ? `Bearer ${token}` : ''
                },
                body: JSON.stringify({
                    provider,
                    api_key: apiKey,
                    base_url: baseUrl || null,
                    model: model || selectedProvider?.defaultModel
                })
            })

            const data = await res.json()

            if (data.success) {
                setTestResult('success')
                setTestMessage(data.message)
                if (data.models && Array.isArray(data.models) && data.models.length > 0) {
                    setAvailableModels(data.models)
                    setUseManualModel(false)
                    if (!model || !data.models.includes(model)) {
                        setModel(data.models[0])
                    }
                } else {
                    setAvailableModels([])
                    setUseManualModel(true)
                }
            } else {
                setTestResult('error')
                setTestMessage(data.message || '连接失败')
            }
        } catch (err) {
            setTestResult('error')
            setTestMessage('网络请求失败，请检查服务状态')
        } finally {
            setTesting(false)
        }
    }

    const handleSave = async () => {
        setSaving(true)
        setSaveError(null)
        try {
            const token = localStorage.getItem('token')
            const res = await fetch('/api/settings/llm', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': token ? `Bearer ${token}` : ''
                },
                body: JSON.stringify({
                    provider,
                    api_key: apiKey,
                    base_url: baseUrl || null,
                    model: model || selectedProvider?.defaultModel
                })
            })

            if (!res.ok) {
                throw new Error('保存失败')
            }

            setSaveSuccess(true)
            setTimeout(() => {
                if (closable) {
                    onClose()
                } else {
                    window.location.reload()
                }
            }, 1000)

        } catch (err) {
            console.error('保存失败:', err)
            setSaveError('保存失败,请检查网络连接')
        } finally {
            setSaving(false)
        }
    }

    const handleWallpaperUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return

        // Check file size (max 5MB)
        if (file.size > 5 * 1024 * 1024) {
            alert('图片大小不能超过 5MB')
            return
        }

        const reader = new FileReader()
        reader.onload = (event) => {
            const dataUrl = event.target?.result as string
            setWallpaper(dataUrl)
            localStorage.setItem('homepage_wallpaper', dataUrl)
            // Dispatch event to notify Home component
            window.dispatchEvent(new CustomEvent('wallpaperChange', { detail: dataUrl }))
        }
        reader.readAsDataURL(file)
    }

    const handlePresetSelect = (preset: typeof PRESET_WALLPAPERS[0]) => {
        setWallpaper(preset.url)
        localStorage.setItem('homepage_wallpaper', preset.url)
        window.dispatchEvent(new CustomEvent('wallpaperChange', { detail: preset.url }))
    }

    const handleClearWallpaper = () => {
        setWallpaper('')
        localStorage.removeItem('homepage_wallpaper')
        window.dispatchEvent(new CustomEvent('wallpaperChange', { detail: '' }))
    }

    if (!isOpen) return null

    return (
        <div
            className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
        >
            <div
                className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl mx-4 overflow-hidden max-h-[90vh] flex flex-col"
                onClick={e => e.stopPropagation()}
            >
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 shrink-0">
                    <h2 className="text-lg font-semibold text-gray-900">
                        {closable ? '系统设置' : '请先配置 AI 模型'}
                    </h2>
                    {closable && (
                        <button onClick={onClose} className="p-1 hover:bg-gray-100 rounded-lg transition-colors">
                            <X className="w-5 h-5 text-gray-500" />
                        </button>
                    )}
                </div>

                {/* Tabs */}
                {closable && (
                    <div className="flex border-b border-gray-100 px-6 shrink-0">
                        <button
                            onClick={() => setActiveTab('ai')}
                            className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${activeTab === 'ai'
                                ? 'border-primary-600 text-primary-600'
                                : 'border-transparent text-gray-500 hover:text-gray-700'
                                }`}
                        >
                            <Zap className="w-4 h-4 inline mr-1.5" />
                            AI 模型设置
                        </button>
                        <button
                            onClick={() => setActiveTab('appearance')}
                            className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${activeTab === 'appearance'
                                ? 'border-primary-600 text-primary-600'
                                : 'border-transparent text-gray-500 hover:text-gray-700'
                                }`}
                        >
                            <Palette className="w-4 h-4 inline mr-1.5" />
                            外观设置
                        </button>
                        <button
                            onClick={() => setActiveTab('security')}
                            className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${activeTab === 'security'
                                ? 'border-primary-600 text-primary-600'
                                : 'border-transparent text-gray-500 hover:text-gray-700'
                                }`}
                        >
                            <Shield className="w-4 h-4 inline mr-1.5" />
                            账号安全
                        </button>
                    </div>
                )}

                {/* Content */}
                <div className="p-6 space-y-5 overflow-y-auto flex-1">
                    {activeTab === 'ai' && (
                        <>
                            {/* Provider Select */}
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                    <Zap className="w-4 h-4 inline mr-1" />
                                    模型供应商
                                </label>
                                <select
                                    value={provider}
                                    onChange={e => handleProviderChange(e.target.value)}
                                    className="input"
                                >
                                    {LLM_PROVIDERS.map(p => (
                                        <option key={p.id} value={p.id}>{p.name}</option>
                                    ))}
                                </select>
                            </div>

                            {/* API Key */}
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                    <Key className="w-4 h-4 inline mr-1" />
                                    API Key
                                </label>
                                <input
                                    type="password"
                                    value={apiKey}
                                    onChange={e => setApiKey(e.target.value)}
                                    placeholder="sk-xxxx..."
                                    className="input"
                                />
                            </div>

                            {/* Base URL (for custom provider) */}
                            {provider === 'custom' && (
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-2">
                                        <Server className="w-4 h-4 inline mr-1" />
                                        API 地址 (Base URL)
                                    </label>
                                    <input
                                        type="text"
                                        value={baseUrl}
                                        onChange={e => setBaseUrl(e.target.value)}
                                        placeholder="https://api.example.com/v1"
                                        className="input"
                                    />
                                </div>
                            )}

                            {/* Model */}
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                    模型名称
                                    {availableModels.length > 0 && (
                                        <span className="text-xs text-green-600 ml-2 font-normal">
                                            (已加载 {availableModels.length} 个可用模型)
                                        </span>
                                    )}
                                </label>

                                {availableModels.length > 0 && !useManualModel ? (
                                    <div className="space-y-1">
                                        <select
                                            value={model}
                                            onChange={e => setModel(e.target.value)}
                                            className="input w-full bg-white"
                                        >
                                            {availableModels.map(m => (
                                                <option key={m} value={m}>{m}</option>
                                            ))}
                                        </select>
                                        <div className="text-right">
                                            <button
                                                type="button"
                                                onClick={() => setUseManualModel(true)}
                                                className="text-xs text-blue-600 hover:text-blue-800 underline"
                                            >
                                                手动输入模型名称
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="space-y-1">
                                        <input
                                            type="text"
                                            value={model}
                                            onChange={e => setModel(e.target.value)}
                                            placeholder={selectedProvider?.defaultModel}
                                            className="input w-full"
                                        />
                                        {availableModels.length > 0 && (
                                            <div className="text-right">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setUseManualModel(false)
                                                        if (!availableModels.includes(model)) {
                                                            setModel(availableModels[0])
                                                        }
                                                    }}
                                                    className="text-xs text-blue-600 hover:text-blue-800 underline"
                                                >
                                                    从列表中选择
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* Test Result */}
                            {testResult && (
                                <div className={`p-3 rounded-lg text-sm ${testResult === 'success'
                                    ? 'bg-green-50 text-green-700 border border-green-200'
                                    : 'bg-red-50 text-red-700 border border-red-200'
                                    }`}>
                                    {testResult === 'success'
                                        ? `✅ ${testMessage || '连接成功'}`
                                        : `❌ ${testMessage || '连接失败，请检查配置'}`}
                                </div>
                            )}

                            {/* Save Success */}
                            {saveSuccess && (
                                <div className="p-3 rounded-lg text-sm bg-green-50 text-green-700 border border-green-200">
                                    ✅ 配置保存成功!
                                </div>
                            )}

                            {/* Save Error */}
                            {saveError && (
                                <div className="p-3 rounded-lg text-sm bg-red-50 text-red-700 border border-red-200">
                                    ❌ {saveError}
                                </div>
                            )}
                        </>
                    )}

                    {activeTab === 'appearance' && (
                        <>
                            {/* Wallpaper Settings */}
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-3">
                                    <Image className="w-4 h-4 inline mr-1" />
                                    首页壁纸
                                </label>

                                {/* Current Wallpaper Preview */}
                                <div className="mb-4">
                                    <div
                                        className="w-full h-32 rounded-xl border-2 border-dashed border-gray-200 flex items-center justify-center overflow-hidden"
                                        style={{
                                            background: wallpaper.startsWith('data:')
                                                ? `url(${wallpaper}) center/cover`
                                                : wallpaper || '#f3f4f6'
                                        }}
                                    >
                                        {!wallpaper && (
                                            <span className="text-gray-400 text-sm">当前无壁纸</span>
                                        )}
                                    </div>
                                </div>

                                {/* Preset Wallpapers */}
                                <div className="mb-4">
                                    <p className="text-xs text-gray-500 mb-2">预设壁纸</p>
                                    <div className="grid grid-cols-5 gap-2">
                                        {PRESET_WALLPAPERS.map(preset => (
                                            <button
                                                key={preset.id}
                                                onClick={() => handlePresetSelect(preset)}
                                                className={`h-12 rounded-lg border-2 transition-all ${wallpaper === preset.url
                                                    ? 'border-primary-500 ring-2 ring-primary-200'
                                                    : 'border-gray-200 hover:border-gray-300'
                                                    }`}
                                                style={{
                                                    background: preset.url || '#f3f4f6'
                                                }}
                                                title={preset.name}
                                            />
                                        ))}
                                    </div>
                                </div>

                                {/* Upload Custom Wallpaper */}
                                <div className="flex gap-2">
                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        accept="image/*"
                                        onChange={handleWallpaperUpload}
                                        className="hidden"
                                    />
                                    <button
                                        onClick={() => fileInputRef.current?.click()}
                                        className="btn-secondary flex-1 flex items-center justify-center gap-2"
                                    >
                                        <Upload className="w-4 h-4" />
                                        上传自定义壁纸
                                    </button>
                                    {wallpaper && (
                                        <button
                                            onClick={handleClearWallpaper}
                                            className="btn-secondary px-4 text-red-600 hover:bg-red-50"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    )}
                                </div>
                                <p className="text-xs text-gray-400 mt-2">
                                    支持 JPG、PNG、WebP 格式，大小不超过 5MB
                                </p>
                            </div>
                        </>
                    )}

                    {activeTab === 'security' && (
                        <div className="space-y-8">
                            {/* Update Password */}
                            <div>
                                <h3 className="text-sm font-medium text-gray-900 mb-4 flex items-center gap-2">
                                    <Key className="w-4 h-4 text-primary-600" />
                                    修改密码
                                </h3>
                                <div className="space-y-4 pl-6">
                                    <div>
                                        <label className="block text-xs text-gray-500 mb-1">当前密码</label>
                                        <input
                                            type="password"
                                            value={oldPassword}
                                            onChange={e => setOldPassword(e.target.value)}
                                            className="input w-full"
                                            placeholder="请输入当前密码"
                                        />
                                    </div>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-xs text-gray-500 mb-1">新密码</label>
                                            <input
                                                type="password"
                                                value={newPassword}
                                                onChange={e => setNewPassword(e.target.value)}
                                                className="input w-full"
                                                placeholder="至少 6 位字符"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs text-gray-500 mb-1">确认新密码</label>
                                            <input
                                                type="password"
                                                value={confirmPassword}
                                                onChange={e => setConfirmPassword(e.target.value)}
                                                className="input w-full"
                                                placeholder="再次输入新密码"
                                            />
                                        </div>
                                    </div>
                                    <div className="flex justify-end">
                                        <button
                                            onClick={handleUpdatePassword}
                                            disabled={securityLoading}
                                            className="btn-secondary text-xs"
                                        >
                                            {securityLoading ? '由于...' : '更新密码'}
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <hr className="border-gray-100" />

                            {/* Update Username */}
                            <div>
                                <h3 className="text-sm font-medium text-gray-900 mb-4 flex items-center gap-2">
                                    <Shield className="w-4 h-4 text-primary-600" />
                                    修改用户名
                                </h3>
                                <div className="space-y-4 pl-6">
                                    <div>
                                        <label className="block text-xs text-gray-500 mb-1">新用户名</label>
                                        <div className="flex gap-2">
                                            <input
                                                type="text"
                                                value={newUsername}
                                                onChange={e => setNewUsername(e.target.value)}
                                                className="input flex-1"
                                                placeholder="请输入新用户名"
                                            />
                                            <button
                                                onClick={handleUpdateUsername}
                                                disabled={securityLoading}
                                                className="btn-secondary text-xs whitespace-nowrap"
                                            >
                                                {securityLoading ? '更新中...' : '更新用户名'}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Security Messages */}
                            {securityMessage && (
                                <div className={`p-3 rounded-lg text-sm ${securityMessage.type === 'success'
                                    ? 'bg-green-50 text-green-700 border border-green-200'
                                    : 'bg-red-50 text-red-700 border border-red-200'
                                    }`}>
                                    {securityMessage.type === 'success' ? '✅' : '❌'} {securityMessage.text}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Footer */}
                {activeTab === 'ai' && (
                    <div className="flex gap-3 px-6 py-4 bg-gray-50 border-t border-gray-100 shrink-0">
                        <button
                            onClick={handleTest}
                            disabled={!apiKey || testing}
                            className="btn-secondary flex-1"
                        >
                            {testing ? '测试中...' : '测试连接'}
                        </button>
                        <button
                            onClick={handleSave}
                            disabled={!apiKey || saving}
                            className="btn-primary flex-1"
                        >
                            {saving ? '保存中...' : '保存设置'}
                        </button>
                    </div>
                )}
            </div>
        </div>
    )
}
