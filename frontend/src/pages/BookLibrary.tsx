import React, { useState, useEffect, useRef } from 'react'

import { Book, Upload, Search, X, Trash2, FolderOpen } from 'lucide-react'

// Types
interface BookItem {
    id: string
    name: string
    format: string
    size: number
    data?: ArrayBuffer
    url?: string
    localPath?: string
    isMapped?: boolean
    addedAt: number
}

interface ReadingProgress {
    bookId: string
    position: number
    epubCfi?: string
    lastRead: number
}

// Format icons and colors - book spine colors for bookshelf effect
const FORMAT_CONFIG: Record<string, { icon: string; color: string; spineColor: string }> = {
    pdf: { icon: '📕', color: 'bg-red-100 text-red-600', spineColor: 'from-red-700 to-red-900' },
    epub: { icon: '📗', color: 'bg-green-100 text-green-600', spineColor: 'from-emerald-600 to-emerald-800' },
    txt: { icon: '📄', color: 'bg-gray-100 text-gray-600', spineColor: 'from-slate-400 to-slate-600' },
    md: { icon: '📝', color: 'bg-blue-100 text-blue-600', spineColor: 'from-sky-500 to-sky-700' },
    docx: { icon: '📘', color: 'bg-blue-100 text-blue-600', spineColor: 'from-blue-600 to-blue-800' },
}

// IndexedDB helper
const DB_NAME = 'BookLibrary'
const DB_VERSION = 3 // Bump version for new store
const STORE_NAME = 'books'
const PROGRESS_STORE = 'progress'
const DOCX_CACHE_STORE = 'docx_cache'

const openDB = (): Promise<IDBDatabase> => {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION)
        request.onerror = () => reject(request.error)
        request.onsuccess = () => resolve(request.result)
        request.onupgradeneeded = (e) => {
            const db = (e.target as IDBOpenDBRequest).result
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                db.createObjectStore(STORE_NAME, { keyPath: 'id' })
            }
            if (!db.objectStoreNames.contains(PROGRESS_STORE)) {
                db.createObjectStore(PROGRESS_STORE, { keyPath: 'bookId' })
            }
            if (!db.objectStoreNames.contains(DOCX_CACHE_STORE)) {
                db.createObjectStore(DOCX_CACHE_STORE, { keyPath: 'bookId' })
            }
        }
    })
}

const saveBook = async (book: BookItem): Promise<void> => {
    const db = await openDB()
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite')
        tx.objectStore(STORE_NAME).put(book)
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
    })
}

const getAllBooks = async (): Promise<BookItem[]> => {
    const db = await openDB()
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly')
        const request = tx.objectStore(STORE_NAME).getAll()
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
    })
}

const deleteBook = async (id: string): Promise<void> => {
    const db = await openDB()
    return new Promise((resolve, reject) => {
        const tx = db.transaction([STORE_NAME, PROGRESS_STORE], 'readwrite')
        tx.objectStore(STORE_NAME).delete(id)
        tx.objectStore(PROGRESS_STORE).delete(id)
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
    })
}

const getBook = async (id: string): Promise<BookItem | undefined> => {
    const db = await openDB()
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly')
        const request = tx.objectStore(STORE_NAME).get(id)
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
    })
}

const saveProgress = async (progress: ReadingProgress): Promise<void> => {
    const db = await openDB()
    return new Promise((resolve, reject) => {
        const tx = db.transaction(PROGRESS_STORE, 'readwrite')
        tx.objectStore(PROGRESS_STORE).put(progress)
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
    })
}

const getProgress = async (bookId: string): Promise<ReadingProgress | undefined> => {
    const db = await openDB()
    return new Promise((resolve, reject) => {
        const tx = db.transaction(PROGRESS_STORE, 'readonly')
        const request = tx.objectStore(PROGRESS_STORE).get(bookId)
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
    })
}

// Inline Book Reader Component
function BookReader({ book, onClose }: { book: BookItem; onClose: () => void }) {
    const [content, setContent] = useState<string>('')
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string>('')
    const [currentPage, setCurrentPage] = useState(1)
    const [totalPages, setTotalPages] = useState(1)
    const [pdfUrl, setPdfUrl] = useState<string>('')
    const epubContainerRef = useRef<HTMLDivElement>(null)
    const textContainerRef = useRef<HTMLDivElement>(null)
    const renditionRef = useRef<any>(null)
    const saveTimeoutRef = useRef<any>(null)

    // Helper to get correct URL (fix old incorrect URLs)
    const getBookUrl = () => {
        if (!book.url) return null
        // Fix old incorrect URLs
        if (book.url.startsWith('/api/books/local')) {
            return book.url.replace('/api/books/local', '/api/projects/books/local')
        }
        return book.url
    }

    const debounceSave = (cfi?: string) => {
        if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current)
        saveTimeoutRef.current = setTimeout(() => {
            saveCurrentProgress(cfi)
        }, 1000)
    }

    useEffect(() => {
        loadContent()
        return () => {
            // Clean up blob URLs
            if (pdfUrl && pdfUrl.startsWith('blob:')) {
                URL.revokeObjectURL(pdfUrl)
            }
            if (renditionRef.current) {
                console.log('Unmounting: destroying EPUB rendition')
                renditionRef.current.destroy()
                renditionRef.current = null
            }
        }
    }, [book.id])

    const saveCurrentProgress = async (cfi?: string) => {
        try {
            let position = 0
            let epubCfi = cfi

            if (textContainerRef.current) {
                position = textContainerRef.current.scrollTop
            }
            if (!epubCfi && renditionRef.current?.location?.start?.cfi) {
                epubCfi = renditionRef.current.location.start.cfi
            }

            await saveProgress({
                bookId: book.id,
                position,
                epubCfi,
                lastRead: Date.now()
            })
        } catch (err) {
            console.error('Failed to save progress:', err)
        }
    }

    const loadContent = async () => {
        setLoading(true)
        setError('')

        try {
            const progress = await getProgress(book.id)

            if (book.format === 'txt' || book.format === 'md') {
                await loadTextFile(progress)
            } else if (book.format === 'epub') {
                await loadEpub(progress?.epubCfi)
            } else if (book.format === 'pdf') {
                await loadPdf()
            } else if (book.format === 'docx') {
                await loadDocx()
            } else {
                setError('暂不支持此格式')
            }
        } catch (err) {
            console.error('Failed to load content:', err)
            setError('加载失败: ' + (err as Error).message)
        }
        setLoading(false)
    }

    const loadTextFile = async (progress?: ReadingProgress) => {
        let text = ''
        if (book.data) {
            text = new TextDecoder().decode(book.data)
        } else {
            const bookUrl = getBookUrl()
            if (bookUrl) {
                const res = await fetch(bookUrl)
                if (!res.ok) throw new Error('无法获取文件')
                text = await res.text()
            }
        }
        setContent(text)

        setTimeout(() => {
            if (textContainerRef.current && progress?.position) {
                console.log('Restoring text position:', progress.position)
                textContainerRef.current.scrollTop = progress.position
            }
        }, 500)
    }

    const saveDocxCache = async (bookId: string, html: string): Promise<void> => {
        try {
            const db = await openDB()
            const tx = db.transaction(DOCX_CACHE_STORE, 'readwrite')
            tx.objectStore(DOCX_CACHE_STORE).put({ bookId, html, timestamp: Date.now() })
        } catch (e) {
            console.error('Failed to cache DOCX:', e)
        }
    }

    const getDocxCache = async (bookId: string): Promise<string | null> => {
        try {
            const db = await openDB()
            return new Promise((resolve) => {
                const tx = db.transaction(DOCX_CACHE_STORE, 'readonly')
                const request = tx.objectStore(DOCX_CACHE_STORE).get(bookId)
                request.onsuccess = () => resolve(request.result?.html || null)
                request.onerror = () => resolve(null)
            })
        } catch (e) {
            return null
        }
    }

    const loadPdf = async () => {
        try {
            let url = ''
            if (book.data) {
                const blob = new Blob([book.data], { type: 'application/pdf' })
                url = URL.createObjectURL(blob)
            } else {
                const bookUrl = getBookUrl()
                if (bookUrl) {
                    // For mapped local files, fetch the content first
                    console.log('Fetching PDF from:', bookUrl)
                    const res = await fetch(bookUrl)
                    if (!res.ok) {
                        throw new Error(`获取文件失败 (${res.status})`)
                    }
                    const blob = await res.blob()
                    url = URL.createObjectURL(blob)
                }
            }

            if (!url) {
                setError('无法加载 PDF 文件')
                return
            }
            setPdfUrl(url)
        } catch (err) {
            console.error('Failed to load PDF:', err)
            setError('PDF: ' + (err as Error).message)
        }
    }

    const loadDocx = async () => {
        try {
            // Check cache first
            const cachedHtml = await getDocxCache(book.id)
            if (cachedHtml) {
                console.log('Using cached DOCX HTML')
                setContent(cachedHtml)
                // Restore progress after content set
                const progress = await getProgress(book.id)
                setTimeout(() => {
                    if (textContainerRef.current && progress?.position) {
                        console.log('Restoring DOCX position:', progress.position)
                        textContainerRef.current.scrollTop = progress.position
                    }
                }, 100)
                return
            }

            // Dynamically load mammoth.js
            if (!window.mammoth) {
                const script = document.createElement('script')
                script.src = `/libs/mammoth.browser.min.js?v=${Date.now()}`
                document.head.appendChild(script)
                await new Promise((resolve, reject) => {
                    script.onload = () => resolve(undefined)
                    script.onerror = () => reject(new Error('Failed to load mammoth.js'))
                })

                if (!window.mammoth) {
                    throw new Error('mammoth.js loaded but object not found (possible 404 HTML fallback)')
                }
            }

            let arrayBuffer: ArrayBuffer
            if (book.data) {
                arrayBuffer = book.data
            } else {
                const bookUrl = getBookUrl()
                if (!bookUrl) {
                    throw new Error('没有可用的文件数据')
                }
                console.log('Fetching DOCX from:', bookUrl)
                const res = await fetch(bookUrl)
                if (!res.ok) {
                    const errorText = await res.text().catch(() => '')
                    console.error('Fetch failed:', res.status, res.statusText, errorText)
                    throw new Error(`获取文件失败 (${res.status})`)
                }
                arrayBuffer = await res.arrayBuffer()
            }

            const result = await window.mammoth.convertToHtml({ arrayBuffer })
            const html = result.value
            setContent(html)

            // Cache the result
            await saveDocxCache(book.id, html)

            // Restore progress
            const progress = await getProgress(book.id)
            setTimeout(() => {
                if (textContainerRef.current && progress?.position) {
                    console.log('Restoring DOCX position:', progress.position)
                    textContainerRef.current.scrollTop = progress.position
                }
            }, 500)

        } catch (err) {
            console.error('Failed to load DOCX:', err)
            setError('DOCX: ' + (err as Error).message)
        }
    }

    const loadEpub = async (savedCfi?: string) => {
        try {
            // Dynamically load JSZip and epub.js
            if (!window.JSZip || !window.ePub) {
                console.log('Loading EPUB libraries...')

                const loadScript = (src: string) => new Promise<void>((resolve, reject) => {
                    const script = document.createElement('script')
                    script.src = `${src}?v=${Date.now()}` // Cache busting
                    script.onload = () => resolve()
                    script.onerror = () => reject(new Error(`Failed to load script: ${src}`))
                    document.head.appendChild(script)
                })

                if (!window.JSZip) await loadScript('/libs/jszip.min.js')
                if (!window.ePub) await loadScript('/libs/epub.min.js')

                // Validate they actually loaded
                if (!window.JSZip) throw new Error('JSZip failed to initialize')
                if (!window.ePub) throw new Error('ePub failed to initialize')

                console.log('EPUB libraries loaded successfully')
            }

            // Wait for container to be ready with retries
            for (let i = 0; i < 10; i++) {
                if (epubContainerRef.current) break
                await new Promise(resolve => setTimeout(resolve, 100))
            }

            if (!epubContainerRef.current) {
                // If still not ready, try one last force update and retry in next tick
                await new Promise(resolve => setTimeout(resolve, 500))
                if (!epubContainerRef.current) {
                    throw new Error('EPUB 容器未就绪，请重试')
                }
            }

            epubContainerRef.current.innerHTML = ''

            let epubBook
            if (book.data) {
                console.log('Loading EPUB from ArrayBuffer, size:', book.data.byteLength)
                epubBook = window.ePub(book.data)
            } else {
                const bookUrl = getBookUrl()
                if (!bookUrl) {
                    throw new Error('没有可用的文件数据')
                }
                console.log('Fetching EPUB from:', bookUrl)
                const res = await fetch(bookUrl)
                if (!res.ok) throw new Error(`获取文件失败 (${res.status})`)
                const arrayBuffer = await res.arrayBuffer()
                console.log('EPUB fetched, size:', arrayBuffer.byteLength)
                epubBook = window.ePub(arrayBuffer)
            }

            console.log('Rendering EPUB...')

            // Wait for book to be ready
            await epubBook.ready
            console.log('EPUB book parsed successfully')

            // Cleanup previous instance if any
            if (renditionRef.current) {
                console.log('Destroying previous rendition')
                renditionRef.current.destroy()
                renditionRef.current = null
            }

            // Setup MutationObserver to un-sandbox the iframe created by epub.js
            const observer = new MutationObserver((mutations) => {
                mutations.forEach((mutation) => {
                    mutation.addedNodes.forEach((node) => {
                        if (node.nodeName === 'IFRAME') {
                            const iframe = node as HTMLIFrameElement
                            // Force allow scripts in sandbox
                            const sandbox = iframe.getAttribute('sandbox') || ''
                            if (!sandbox.includes('allow-scripts')) {
                                console.log('Patching iframe sandbox to allow scripts')
                                iframe.setAttribute('sandbox', (sandbox + ' allow-scripts allow-same-origin allow-popups').trim())
                            }
                        }
                    })
                })
            })

            if (epubContainerRef.current) {
                observer.observe(epubContainerRef.current, { childList: true, subtree: true })
            }

            const rendition = epubBook.renderTo(epubContainerRef.current, {
                width: '100%',
                height: '100%',
                spread: 'none',
                manager: 'continuous',
                flow: 'scrolled',
                allowScriptedContent: true
            })
            renditionRef.current = rendition

            // Cleanup observer on destroy
            const originalDestroy = rendition.destroy
            rendition.destroy = () => {
                observer.disconnect()
                originalDestroy.call(rendition)
            }

            // Add theme for better readability
            // Add theme for better readability and force visibility
            rendition.themes.default({
                body: {
                    'font-family': 'system-ui, -apple-system, sans-serif',
                    'line-height': '1.6',
                    'padding': '20px',
                    'color': '#333 !important',
                    'background': '#fff !important'
                },
                'p': {
                    'color': '#333 !important'
                },
                'span': {
                    'color': '#333 !important'
                },
                'div': {
                    'color': '#333 !important'
                },
                'h1, h2, h3, h4, h5, h6': {
                    'color': '#111 !important'
                }
            })

            if (savedCfi) {
                await rendition.display(savedCfi)
            } else {
                await rendition.display()
            }
            console.log('EPUB rendered successfully')

            rendition.on('relocated', (location: any) => {
                if (location.start) {
                    setCurrentPage(location.start.displayed?.page || 1)
                    setTotalPages(location.start.displayed?.total || 1)
                    debounceSave(location.start.cfi)
                }
            })

        } catch (err) {
            console.error('Failed to load EPUB:', err)
            setError('EPUB: ' + (err as Error).message)
        }
    }

    const renderContent = () => {
        const renderInner = () => {
            if (error) {
                return (
                    <div className="flex items-center justify-center h-full">
                        <div className="text-red-500">{error}</div>
                    </div>
                )
            }

            switch (book.format) {
                case 'pdf':
                    return (
                        <object
                            data={pdfUrl}
                            type="application/pdf"
                            className="w-full h-full"
                        >
                            <div className="flex flex-col items-center justify-center h-full text-gray-500">
                                <p>无法在浏览器中显示 PDF</p>
                                <a
                                    href={pdfUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="mt-2 text-primary-600 hover:underline"
                                >
                                    点击在新窗口打开
                                </a>
                            </div>
                        </object>
                    )

                case 'epub':
                    return (
                        <div className="h-full flex flex-col bg-white min-h-[400px] relative group/reader">
                            {/* Scrolled view container - MUST be overflow-hidden for epub.js continuous manager */}
                            <div ref={epubContainerRef} className="flex-1 overflow-hidden min-h-[350px]" />

                            <div className="shrink-0 py-2 px-4 bg-gray-50 border-t text-center text-sm text-gray-500 flex items-center justify-between">
                                <span className="text-xs text-gray-400">垂直滚动阅读</span>
                                <span>第 {currentPage} 章</span>
                                <span className="text-xs text-gray-400">Total: {totalPages}</span>
                            </div>
                        </div>
                    )

                case 'docx':
                    return (
                        <div
                            ref={textContainerRef}
                            className="p-6 overflow-auto h-full bg-white"
                            onScroll={() => debounceSave()}
                        >
                            <div
                                className="prose prose-sm max-w-none"
                                dangerouslySetInnerHTML={{ __html: content }}
                            />
                        </div>
                    )

                case 'txt':
                case 'md':
                    return (
                        <div
                            ref={textContainerRef}
                            className="p-6 overflow-auto h-full bg-white"
                            onScroll={() => debounceSave()}
                        >
                            <pre className="whitespace-pre-wrap font-sans text-gray-800 leading-relaxed text-base">
                                {content}
                            </pre>
                        </div>
                    )

                default:
                    return <div className="flex items-center justify-center h-full text-gray-400">不支持的格式</div>
            }
        }

        return (
            <div className="h-full relative">
                {renderInner()}
                {loading && (
                    <div className="absolute inset-0 bg-white/80 backdrop-blur-sm flex items-center justify-center z-10">
                        <div className="text-gray-400">加载中...</div>
                    </div>
                )}
            </div>
        )
    }

    return (
        <div className="h-full flex flex-col bg-white rounded-xl border border-gray-200 shadow-lg overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 bg-gray-50 border-b border-gray-200 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                    <span className="text-2xl">{FORMAT_CONFIG[book.format]?.icon || '📄'}</span>
                    <div className="min-w-0">
                        <h3 className="font-medium text-gray-900 truncate text-sm">{book.name}</h3>
                        <div className="flex items-center gap-2 text-xs text-gray-500">
                            <span className="uppercase">{book.format}</span>
                            {book.isMapped && <span className="text-blue-600">本地文件</span>}
                        </div>
                    </div>
                </div>
                <button
                    onClick={onClose}
                    className="p-2 hover:bg-gray-200 rounded-lg transition-colors shrink-0"
                >
                    <X className="w-4 h-4 text-gray-500" />
                </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-hidden bg-slate-50">
                {renderContent()}
            </div>
        </div>
    )
}

// Main BookLibrary Component
export default function BookLibrary() {
    const [books, setBooks] = useState<BookItem[]>([])
    const [searchQuery, setSearchQuery] = useState('')
    const [formatFilter, setFormatFilter] = useState<string>('')
    const [selectedBook, setSelectedBook] = useState<BookItem | null>(null)
    const [loading, setLoading] = useState(true)
    const [progressMap, setProgressMap] = useState<Record<string, ReadingProgress>>({})
    const fileInputRef = useRef<HTMLInputElement>(null)
    const isRestoredRef = useRef(false)

    useEffect(() => {
        loadBooks()
    }, [])

    const loadBooks = async () => {
        setLoading(true)
        try {
            const [allBooks, db] = await Promise.all([getAllBooks(), openDB()])

            const tx = db.transaction(PROGRESS_STORE, 'readonly')
            const request = tx.objectStore(PROGRESS_STORE).getAll()

            request.onsuccess = () => {
                const progressList: ReadingProgress[] = request.result
                const map: Record<string, ReadingProgress> = {}
                progressList.forEach(p => map[p.bookId] = p)
                setProgressMap(map)

                // Sort by lastRead (most recent first), fallback to addedAt
                const sortedBooks = allBooks.sort((a, b) => {
                    const timeA = map[a.id]?.lastRead || 0
                    const timeB = map[b.id]?.lastRead || 0
                    if (timeA !== timeB) return timeB - timeA
                    return b.addedAt - a.addedAt
                })
                setBooks(sortedBooks)

                // Restore last opened book from localStorage
                if (!isRestoredRef.current) {
                    const lastOpenedId = localStorage.getItem('last_opened_book_id')
                    if (lastOpenedId) {
                        const bookToOpen = sortedBooks.find(b => b.id === lastOpenedId)
                        if (bookToOpen) {
                            setSelectedBook(bookToOpen)
                        }
                    }
                    isRestoredRef.current = true
                }
            }
        } catch (error) {
            console.error('Failed to load books:', error)
            // Fallback load if DB fails
            try {
                const allBooks = await getAllBooks()
                setBooks(allBooks.sort((a, b) => b.addedAt - a.addedAt))
                isRestoredRef.current = true
            } catch (e) {
                console.error('Fallback failed:', e)
            }
        }
        setLoading(false)
    }

    // Persist selected book to localStorage
    useEffect(() => {
        // Only verify persistence after initial restore attempt
        if (!isRestoredRef.current) return

        if (selectedBook) {
            localStorage.setItem('last_opened_book_id', selectedBook.id)
        } else {
            localStorage.removeItem('last_opened_book_id')
        }
    }, [selectedBook])

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files
        if (!files) return

        for (const file of Array.from(files)) {
            const format = file.name.split('.').pop()?.toLowerCase() || ''
            if (!['pdf', 'epub', 'txt', 'md', 'docx'].includes(format)) {
                alert(`不支持的格式: ${format}`)
                continue
            }

            const data = await file.arrayBuffer()
            const book: BookItem = {
                id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
                name: file.name,
                format,
                size: file.size,
                data,
                addedAt: Date.now()
            }

            await saveBook(book)
        }

        await loadBooks()
        if (fileInputRef.current) {
            fileInputRef.current.value = ''
        }
    }

    const handleMapLocal = async () => {
        try {
            const token = localStorage.getItem('token')
            const res = await fetch('/api/projects/books/pick-files', {
                method: 'POST',
                headers: {
                    'Authorization': token ? `Bearer ${token}` : ''
                }
            })
            const data = await res.json()

            if (data.paths && Array.isArray(data.paths)) {
                for (const filePath of data.paths) {
                    const fileName = filePath.split(/[/\\]/).pop() || 'Unknown'
                    const format = fileName.split('.').pop()?.toLowerCase() || ''

                    if (!['pdf', 'epub', 'txt', 'md', 'docx'].includes(format)) {
                        continue
                    }

                    const book: BookItem = {
                        id: `mapped-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
                        name: fileName,
                        format,
                        size: 0,
                        url: `/api/projects/books/local?path=${encodeURIComponent(filePath)}`,
                        localPath: filePath,
                        isMapped: true,
                        addedAt: Date.now()
                    }

                    await saveBook(book)
                }
                await loadBooks()
            }
        } catch (error) {
            console.error('Failed to map local files:', error)
        }
    }

    const handleDelete = async (id: string, e: React.MouseEvent) => {
        e.stopPropagation()
        if (confirm('确定要删除这本书吗？')) {
            await deleteBook(id)
            if (selectedBook?.id === id) {
                setSelectedBook(null)
            }
            await loadBooks()
        }
    }

    const handleOpenBook = async (book: BookItem) => {
        if (!book.data && !book.url) {
            const fullBook = await getBook(book.id)
            if (fullBook) {
                setSelectedBook(fullBook)
                return
            }
        }
        setSelectedBook(book)
    }

    const filteredBooks = books.filter(book => {
        const matchesSearch = book.name.toLowerCase().includes(searchQuery.toLowerCase())
        const matchesFormat = !formatFilter || book.format === formatFilter
        return matchesSearch && matchesFormat
    })

    const formatLastRead = (timestamp?: number) => {
        if (!timestamp) return null
        const diff = Date.now() - timestamp
        const minutes = Math.floor(diff / 60000)
        if (minutes < 1) return '刚刚'
        if (minutes < 60) return `${minutes}分钟前`
        const hours = Math.floor(minutes / 60)
        if (hours < 24) return `${hours}小时前`
        const days = Math.floor(hours / 24)
        return `${days}天前`
    }

    return (
        <div className="h-[calc(100vh-64px)] flex gap-6 p-6">
            {/* Left: Book List */}
            <div className={`flex flex-col ${selectedBook ? 'w-80 shrink-0' : 'flex-1'} transition-all duration-300`}>
                {/* Header */}
                <div className="flex items-center justify-between mb-4 shrink-0">
                    <div>
                        <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                            <Book className="w-5 h-5 text-primary-600" />
                            我的知识书库
                        </h2>
                    </div>
                    <div className="flex gap-2">
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept=".pdf,.epub,.txt,.md,.docx"
                            multiple
                            className="hidden"
                            onChange={handleFileUpload}
                        />
                        <button
                            onClick={handleMapLocal}
                            className="btn-secondary text-xs px-3 py-1.5"
                            title="映射本地文件"
                        >
                            <FolderOpen className="w-4 h-4" />
                        </button>
                        <button
                            onClick={() => fileInputRef.current?.click()}
                            className="btn-primary text-xs px-3 py-1.5"
                            title="上传书籍"
                        >
                            <Upload className="w-4 h-4" />
                        </button>
                    </div>
                </div>

                {/* Search & Filter */}
                <div className="flex items-center gap-2 mb-4 shrink-0">
                    <div className="flex-1 relative">
                        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                        <input
                            type="text"
                            placeholder="搜索..."
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            className="input pl-9 py-2 text-sm"
                        />
                    </div>
                </div>

                {/* Format Filter */}
                <div className="flex gap-1 mb-4 shrink-0 flex-wrap">
                    {['', 'pdf', 'epub', 'txt', 'md', 'docx'].map(fmt => (
                        <button
                            key={fmt}
                            onClick={() => setFormatFilter(fmt)}
                            className={`px-2 py-1 rounded text-xs font-medium transition-colors ${formatFilter === fmt
                                ? 'bg-primary-600 text-white'
                                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                                }`}
                        >
                            {fmt ? fmt.toUpperCase() : '全部'}
                        </button>
                    ))}
                </div>

                {/* Books List / Bookshelf */}
                <div className="flex-1 overflow-y-auto">
                    {loading ? (
                        <div className="flex items-center justify-center h-32 text-gray-400">加载中...</div>
                    ) : filteredBooks.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-32 text-gray-400">
                            <Book className="w-10 h-10 mb-2 opacity-30" />
                            <p className="text-sm">{searchQuery || formatFilter ? '无匹配' : '书库为空'}</p>
                        </div>
                    ) : selectedBook ? (
                        // Compact list view when reader is open
                        <div className="space-y-2">
                            {filteredBooks.map(book => {
                                const config = FORMAT_CONFIG[book.format] || FORMAT_CONFIG.txt
                                const progress = progressMap[book.id]
                                const lastRead = formatLastRead(progress?.lastRead)
                                const isSelected = selectedBook?.id === book.id

                                return (
                                    <div
                                        key={book.id}
                                        onClick={() => handleOpenBook(book)}
                                        className={`group flex items-center gap-3 p-3 rounded-lg cursor-pointer transition-all ${isSelected
                                            ? 'bg-primary-50 border border-primary-200'
                                            : 'bg-white border border-gray-200 hover:border-primary-300'
                                            }`}
                                    >
                                        <span className="text-2xl shrink-0">{config.icon}</span>
                                        <div className="min-w-0 flex-1">
                                            <h3 className="font-medium text-gray-900 truncate text-sm">{book.name}</h3>
                                            <div className="flex items-center gap-2 text-xs text-gray-400">
                                                <span className="uppercase">{book.format}</span>
                                                {lastRead && <span>· {lastRead}</span>}
                                            </div>
                                        </div>
                                        <button
                                            onClick={(e) => handleDelete(book.id, e)}
                                            className="p-1 hover:bg-red-100 rounded opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                                        >
                                            <Trash2 className="w-3 h-3 text-red-500" />
                                        </button>
                                    </div>
                                )
                            })}
                        </div>
                    ) : (                            // Bookshelf view - Apple Books Style (3D Slanted)
                        <div className="space-y-12 px-8 py-8 h-full overflow-y-auto">
                            {Array.from({ length: Math.ceil(filteredBooks.length / 6) }).map((_, shelfIndex) => {
                                const shelfBooks = filteredBooks.slice(shelfIndex * 6, (shelfIndex + 1) * 6)

                                return (
                                    <div key={shelfIndex} className="relative">
                                        {/* Wood Shelf Base */}
                                        <div className="absolute left-[-20px] right-[-20px] bottom-[-20px] h-6 bg-[#8d6e63] shadow-[0_15px_30px_rgba(0,0,0,0.3)] rounded-sm z-0">
                                            <div className="absolute top-0 left-0 right-0 h-2 bg-[#5d4037] opacity-40 shadow-inner" />
                                        </div>

                                        {/* Books Container */}
                                        <div
                                            className="relative z-10 flex items-end gap-8 px-4 pb-2 min-h-[200px]"
                                            style={{ perspective: '1200px' }}
                                        >
                                            {shelfBooks.map(book => {
                                                const config = FORMAT_CONFIG[book.format] || FORMAT_CONFIG.txt
                                                const progress = progressMap[book.id]

                                                // Generate consistent gradient for cover based on book ID
                                                const themes = [
                                                    ['from-slate-700 to-slate-900', 'bg-slate-950'],
                                                    ['from-blue-600 to-blue-800', 'bg-blue-900'],
                                                    ['from-emerald-600 to-emerald-800', 'bg-emerald-900'],
                                                    ['from-rose-600 to-rose-800', 'bg-rose-900'],
                                                    ['from-amber-600 to-amber-800', 'bg-amber-900'],
                                                    ['from-indigo-600 to-indigo-800', 'bg-indigo-900'],
                                                    ['from-cyan-600 to-cyan-800', 'bg-cyan-900'],
                                                    ['from-violet-600 to-violet-800', 'bg-violet-900'],
                                                ]
                                                const themeIdx = Math.abs(book.id.charCodeAt(0) + (book.name.length)) % themes.length
                                                const [gradient, spineColor] = themes[themeIdx]
                                                const lastRead = formatLastRead(progress?.lastRead)

                                                return (
                                                    <div
                                                        key={book.id}
                                                        onClick={() => handleOpenBook(book)}
                                                        className="group relative cursor-pointer transition-all duration-500 ease-out w-32 h-48 hover:-translate-y-4 hover:z-20"
                                                        style={{
                                                            transformStyle: 'preserve-3d',
                                                            transform: 'rotateY(-25deg) translateZ(0)' // Slant effect
                                                        }}
                                                        title={`${book.name} ${lastRead ? `\n上次阅读: ${lastRead}` : ''}`}
                                                    >
                                                        {/* Book Cover (Front) */}
                                                        <div className={`absolute inset-0 bg-gradient-to-br ${gradient} rounded-r-[3px] rounded-l-[1px] shadow-2xl flex flex-col p-4 border-l border-white/10 overflow-hidden`}>
                                                            {/* Cover Gloss */}
                                                            <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/5 to-white/10 pointer-events-none" />

                                                            {/* Title Box */}
                                                            <div className="relative z-10 font-serif">
                                                                <div className="w-8 h-[2px] bg-white/50 mb-3" />
                                                                <h3 className="text-white text-[13px] font-bold leading-snug line-clamp-4 tracking-wide shadow-black drop-shadow-md">
                                                                    {book.name.replace(/\.(pdf|epub|txt|md|docx)$/i, '')}
                                                                </h3>
                                                            </div>

                                                            {/* Bottom Info */}
                                                            <div className="mt-auto flex justify-between items-end relative z-10">
                                                                <span className="text-[9px] text-white/80 font-mono tracking-wider uppercase border border-white/20 px-1 py-0.5 rounded">
                                                                    {book.format}
                                                                </span>
                                                                <span className="text-white text-opacity-90">{config.icon}</span>
                                                            </div>

                                                            {/* Read badge (if recenly read) */}
                                                            {lastRead && (
                                                                <div className="absolute top-2 right-2 w-2 h-2 bg-green-400 rounded-full shadow-[0_0_5px_rgba(74,222,128,0.8)]" />
                                                            )}
                                                        </div>

                                                        {/* Book Spine (Left Side - thickness) */}
                                                        <div
                                                            className={`absolute top-[1px] bottom-[1px] left-0 w-[12px] ${spineColor} origin-left`}
                                                            style={{ transform: 'rotateY(90deg) translateX(-12px)' }}
                                                        >
                                                            <div className="absolute inset-0 bg-black/20" /> {/* Spine shadow */}
                                                        </div>

                                                        {/* Pages (Right Side - thickness) */}
                                                        <div
                                                            className="absolute top-[2px] bottom-[2px] right-0 w-[11px] bg-[#f8f5e6] origin-right"
                                                            style={{ transform: 'rotateY(90deg) translateX(0px)' }}
                                                        >
                                                            <div className="absolute inset-0 bg-gradient-to-r from-black/5 to-transparent" /> {/* Page shadow */}
                                                        </div>

                                                        {/* Shadow on Shelf */}
                                                        <div
                                                            className="absolute bottom-[-10px] left-2 right-[-10px] h-4 bg-black/40 blur-md rounded-full"
                                                            style={{ transform: 'rotateY(0deg) translateZ(-20px)' }}
                                                        />

                                                        {/* Delete Button (visible on hover) */}
                                                        <button
                                                            onClick={(e) => handleDelete(book.id, e)}
                                                            className="absolute -top-3 -right-3 p-1.5 bg-red-500 rounded-full text-white shadow-lg opacity-0 group-hover:opacity-100 transition-all duration-200 transform hover:scale-110 z-30"
                                                            style={{ transform: 'translateZ(20px)' }}
                                                        >
                                                            <Trash2 className="w-3 h-3" />
                                                        </button>
                                                    </div>
                                                )
                                            })}
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                    )}
                </div>
            </div>

            {/* Right: Reader Panel */}
            {selectedBook && (
                <div className="flex-1 min-w-0">
                    <BookReader
                        key={selectedBook.id}
                        book={selectedBook}
                        onClose={() => setSelectedBook(null)}
                    />
                </div>
            )}
        </div>
    )
}

// Type declarations
declare global {
    interface Window {
        ePub: any
        mammoth: any
        JSZip: any
    }
}
