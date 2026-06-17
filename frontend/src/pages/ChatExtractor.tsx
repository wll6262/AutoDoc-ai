import { useState, useRef, useEffect } from 'react'
import { Send, Copy, Users, ChevronDown, MessageSquare, Clock, PlusCircle, Trash2 } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import RoleManager from '../components/RoleManager'
import SettingsModal from '../components/SettingsModal'
// import { Role } from '../services/api'
import { useChat } from '../contexts/ChatContext'

export default function ChatExtractor() {
    // Global Chat State
    const {
        messages,
        isThinking,
        sendMessage,
        selectedRole,
        setSelectedRole,
        history,
        showHistory,
        setShowHistory,
        loadHistorySession,
        handleNewChat
    } = useChat()

    // Local UI State
    const [input, setInput] = useState('')
    const chatEndRef = useRef<HTMLDivElement>(null)
    const [isRoleManagerOpen, setIsRoleManagerOpen] = useState(false)
    const [showSettings, setShowSettings] = useState(false)
    const [isApiConfigured, setIsApiConfigured] = useState(true)

    // Scroll to bottom of chat
    useEffect(() => {
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    }, [messages])

    // Check Config
    const checkConfiguration = () => {
        const token = localStorage.getItem('token')
        fetch('/api/settings/llm', {
            headers: { 'Authorization': token ? `Bearer ${token}` : '' }
        })
            .then(res => res.json())
            .then(data => setIsApiConfigured(!!(data.model && data.api_key_set)))
            .catch(() => setIsApiConfigured(false))
    }

    useEffect(() => {
        checkConfiguration()
    }, [])

    const onSend = () => {
        if (!input.trim() || isThinking) return;
        sendMessage(input);
        setInput('');
    }

    return (
        <div className="flex h-full p-6 gap-6">
            {/* Main Chat Area - Centered and Full Height */}
            <div className="flex-1 flex flex-col bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden max-w-5xl mx-auto w-full">
                {/* Header */}
                <div className="p-4 border-b border-gray-200 bg-gray-50 flex justify-between items-center">
                    <div className="flex items-center gap-3">
                        <h2 className="font-semibold text-gray-800 flex items-center gap-2">
                            <MessageSquare className="w-5 h-5 text-primary-600" />
                            AI 智能助手
                        </h2>

                        {/* Role Selector Trigger */}
                        <button
                            onClick={() => setIsRoleManagerOpen(true)}
                            className="flex items-center gap-2 px-3 py-1.5 bg-white border border-gray-200 rounded-lg text-sm text-gray-600 hover:border-primary-300 hover:text-primary-600 transition-colors shadow-sm"
                        >
                            <Users className="w-4 h-4" />
                            <span>{selectedRole ? selectedRole.name : '选择角色'}</span>
                            <ChevronDown className="w-3 h-3 opacity-50" />
                        </button>
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => setShowHistory(true)}
                            className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg transition-colors relative group"
                            title="历史记录"
                        >
                            <Clock className="w-5 h-5" />
                        </button>
                        <button
                            onClick={handleNewChat}
                            className="p-2 text-primary-600 hover:bg-primary-50 rounded-lg transition-colors relative group"
                            title="新对话"
                        >
                            <PlusCircle className="w-5 h-5" />
                        </button>
                    </div>
                </div>

                {/* Messages Area */}
                <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-gray-50/30">
                    {messages.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center text-gray-400 opacity-60">
                            <MessageSquare className="w-16 h-16 mb-4 text-gray-300" />
                            <p className="text-lg font-medium">开始一个新的对话</p>
                            <p className="text-sm">选择一个角色或直接输入问题</p>
                        </div>
                    ) : (
                        messages.map((msg, idx) => (
                            <div key={idx} className={`flex gap-4 ${msg.role === 'user' ? 'flex-row-reverse' : ''} animate-in fade-in slide-in-from-bottom-2 duration-300`}>
                                <div className={`
                                    w-10 h-10 rounded-full flex items-center justify-center shrink-0 shadow-sm
                                    ${msg.role === 'assistant'
                                        ? 'bg-gradient-to-br from-primary-500 to-indigo-600 text-white'
                                        : 'bg-white border border-gray-200 text-gray-600'}
                                `}>
                                    {msg.role === 'assistant' ? <MessageSquare className="w-5 h-5" /> : <Users className="w-5 h-5" />}
                                </div>
                                <div className={`
                                    max-w-[85%] rounded-2xl p-4 shadow-sm border
                                    ${msg.role === 'user'
                                        ? 'bg-primary-600 text-white border-primary-600 rounded-tr-sm'
                                        : 'bg-white text-gray-800 border-gray-100 rounded-tl-sm'}
                                `}>
                                    <div className={`markdown-body !bg-transparent ${msg.role === 'user' ? '!text-white' : ''}`}>
                                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                            {msg.content}
                                        </ReactMarkdown>
                                    </div>
                                    <div className={`flex items-center gap-2 mt-2 pt-2 border-t ${msg.role === 'user' ? 'border-primary-500/30' : 'border-gray-100'}`}>
                                        <button
                                            onClick={() => navigator.clipboard.writeText(msg.content)}
                                            className={`p-1 rounded hover:bg-black/10 transition-colors ${msg.role === 'user' ? 'text-blue-100' : 'text-gray-400'}`}
                                            title="复制内容"
                                        >
                                            <Copy className="w-3 h-3" />
                                        </button>
                                        <span className={`text-[10px] ml-auto ${msg.role === 'user' ? 'text-primary-200' : 'text-gray-400'}`}>
                                            {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        ))
                    )}
                    {isThinking && (
                        <div className="flex gap-4 animate-pulse">
                            <div className="w-10 h-10 rounded-full bg-primary-100 flex items-center justify-center">
                                <MessageSquare className="w-5 h-5 text-primary-500" />
                            </div>
                            <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm rounded-tl-sm">
                                <div className="flex gap-1.5">
                                    <span className="w-2 h-2 bg-primary-400 rounded-full animate-bounce" />
                                    <span className="w-2 h-2 bg-primary-400 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }} />
                                    <span className="w-2 h-2 bg-primary-400 rounded-full animate-bounce" style={{ animationDelay: '0.4s' }} />
                                </div>
                            </div>
                        </div>
                    )}
                    <div ref={chatEndRef} />
                </div>

                <div className="p-4 bg-white border-t border-gray-200">
                    <div className="relative max-w-4xl mx-auto">
                        <textarea
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                    e.preventDefault()
                                    onSend()
                                }
                            }}
                            placeholder={isApiConfigured ? "输入您的问题..." : "请先配置AI模型"}
                            disabled={isThinking || !isApiConfigured}
                            className="w-full pl-5 pr-14 py-4 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-all resize-none shadow-inner max-h-32 text-sm"
                            rows={1}
                        />
                        <button
                            onClick={onSend}
                            disabled={!input.trim() || isThinking || !isApiConfigured}
                            className="absolute right-3 bottom-2.5 p-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 disabled:hover:bg-primary-600 transition-all shadow-sm"
                        >
                            <Send className="w-4 h-4" />
                        </button>
                    </div>
                    <div className="text-center mt-2 text-xs text-gray-400">
                        Enter 发送，Shift + Enter 换行
                    </div>
                </div>
            </div>

            <RoleManager
                isOpen={isRoleManagerOpen}
                onClose={() => setIsRoleManagerOpen(false)}
                onRoleSelect={setSelectedRole}
                selectedRole={selectedRole}
            />

            <SettingsModal
                isOpen={showSettings}
                onClose={() => {
                    setShowSettings(false)
                    checkConfiguration()
                }}
            />

            {showHistory && (
                <div className="fixed inset-y-0 right-0 w-80 bg-white shadow-2xl z-50 transform transition-transform duration-300 ease-in-out border-l border-gray-200 flex flex-col">
                    <div className="p-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                        <h3 className="font-semibold text-gray-800 flex items-center gap-2">
                            <Clock className="w-4 h-4 text-primary-500" />
                            历史记录
                        </h3>
                        <button onClick={() => setShowHistory(false)} className="text-gray-400 hover:text-gray-600">
                            ✕
                        </button>
                    </div>
                    <div className="flex-1 overflow-y-auto p-4 space-y-3">
                        {history.length === 0 ? (
                            <div className="text-center text-gray-400 py-10 text-sm">暂无历史记录</div>
                        ) : (
                            history.map(session => (
                                <div
                                    key={session.id}
                                    onClick={() => {
                                        loadHistorySession(session.id);
                                        setShowHistory(false);
                                    }}
                                    className="p-3 bg-white border border-gray-100 rounded-xl hover:border-primary-200 hover:shadow-md cursor-pointer transition-all group"
                                >
                                    <div className="flex justify-between items-start mb-1">
                                        <span className="text-xs font-medium text-primary-600 bg-primary-50 px-2 py-0.5 rounded-full">
                                            {session.selectedRole?.name || '通用助手'}
                                        </span>
                                        <button className="opacity-0 group-hover:opacity-100 text-gray-300 hover:text-red-500 transition-opacity">
                                            <Trash2 className="w-3 h-3" />
                                        </button>
                                    </div>
                                    <p className="text-sm text-gray-700 line-clamp-2 mb-2 font-medium">
                                        {session.preview}
                                    </p>
                                    <div className="text-xs text-gray-400 flex items-center gap-1">
                                        <Clock className="w-3 h-3" />
                                        {new Date(session.lastUpdated).toLocaleString()}
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            )}
        </div>
    )
}
