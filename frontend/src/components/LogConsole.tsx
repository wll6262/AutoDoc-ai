import { useEffect, useRef } from 'react'
import { Terminal, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react'

interface LogConsoleProps {
    logs: Array<{ timestamp: number; message: string }>
    status: string
    progress: number
    taskName?: string
}

export default function LogConsole({ logs, status, progress, taskName }: LogConsoleProps) {
    const scrollRef = useRef<HTMLDivElement>(null)

    // Auto scroll to bottom
    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight
        }
    }, [logs])

    return (
        <div className="bg-gray-900 rounded-lg overflow-hidden border border-gray-800 shadow-xl font-mono text-sm max-w-3xl mx-auto">
            {/* Header */}
            <div className="bg-gray-800 px-4 py-2 flex items-center justify-between border-b border-gray-700">
                <div className="flex items-center gap-2 text-gray-300">
                    <Terminal className="w-4 h-4" />
                    <span>AI Execution Log {taskName ? `- ${taskName}` : ''}</span>
                </div>
                <div className="flex items-center gap-2">
                    {status === 'processing' && <Loader2 className="w-4 h-4 text-blue-400 animate-spin" />}
                    {status === 'completed' && <CheckCircle2 className="w-4 h-4 text-green-400" />}
                    {status === 'failed' && <AlertCircle className="w-4 h-4 text-red-400" />}

                    <span className={`
                        text-xs px-2 py-0.5 rounded-full
                        ${status === 'processing' ? 'bg-blue-900 text-blue-200' : ''}
                        ${status === 'completed' ? 'bg-green-900 text-green-200' : ''}
                        ${status === 'failed' ? 'bg-red-900 text-red-200' : ''}
                    `}>
                        {status.toUpperCase()}
                    </span>
                </div>
            </div>

            {/* Progress Bar */}
            <div className="px-4 py-3 border-b border-gray-800 bg-gray-900/50">
                <div className="flex justify-between text-xs text-gray-400 mb-1">
                    <span>Overall Progress</span>
                    <span>{progress}%</span>
                </div>
                <div className="h-1.5 bg-gray-700 rounded-full overflow-hidden">
                    <div
                        className="h-full bg-blue-500 transition-all duration-300 ease-out"
                        style={{ width: `${progress}%` }}
                    />
                </div>
            </div>

            {/* Logs Area */}
            <div
                ref={scrollRef}
                className="h-64 overflow-y-auto p-4 space-y-1.5 scrollbar-thin scrollbar-thumb-gray-700 scrollbar-track-transparent"
            >
                {logs.length === 0 ? (
                    <div className="text-gray-600 italic">Waiting for logs...</div>
                ) : (
                    logs.map((log, i) => (
                        <div key={i} className="flex gap-3 text-gray-300">
                            <span className="text-gray-600 shrink-0 select-none">
                                {new Date(log.timestamp * 1000).toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                            </span>
                            <span className="break-all">
                                {log.message.startsWith('[') ? (
                                    // Highlight [Section] 
                                    <span>
                                        <span className="text-yellow-500 font-semibold">{log.message.split(']')[0]}]</span>
                                        {log.message.split(']').slice(1).join(']')}
                                    </span>
                                ) : (
                                    log.message
                                )}
                            </span>
                        </div>
                    ))
                )}

                {status === 'processing' && (
                    <div className="flex gap-2 items-center text-gray-500 animate-pulse mt-2">
                        <span className="w-2 h-4 bg-gray-500 block"></span>
                    </div>
                )}
            </div>
        </div>
    )
}
