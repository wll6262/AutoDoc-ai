import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import Home from './pages/Home'
import Dashboard from './pages/Dashboard'
import Layout from './components/Layout'
import Login from './pages/Login'
import Register from './pages/Register'
import ChatExtractor from './pages/ChatExtractor'
import TemplateResources from './pages/TemplateResources'
import ProjectList from './pages/ProjectList'
import ProjectDetail from './pages/ProjectDetail'
import TodoList from './pages/TodoList'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import { ChatProvider } from './contexts/ChatContext'
import React from 'react'

import HistoryLibrary from './pages/HistoryLibrary'
import BookLibrary from './pages/BookLibrary'
import GanttList from './pages/GanttList'
import GanttDetail from './pages/GanttDetail'
import FlashIdea from './pages/FlashIdea'
import MarkdownEditor from './pages/MarkdownEditor'
import UpdateChecker from './components/UpdateChecker'

function ProtectedRoute({ children }: { children: JSX.Element }) {
    const { isAuthenticated, isLoading } = useAuth();
    const location = useLocation();

    if (isLoading) {
        return <div>Loading...</div>; // Or a nicer spinner
    }

    if (!isAuthenticated) {
        return <Navigate to="/login" state={{ from: location }} replace />;
    }

    return children;
}

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean, error: Error | null }> {
    constructor(props: { children: React.ReactNode }) {
        super(props);
        this.state = { hasError: false, error: null };
    }

    static getDerivedStateFromError(error: Error) {
        return { hasError: true, error };
    }

    componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
        console.error("Uncaught error:", error, errorInfo);
    }

    render() {
        if (this.state.hasError) {
            return (
                <div style={{ padding: 20, color: 'red' }}>
                    <h1>Something went wrong.</h1>
                    <pre>{this.state.error?.toString()}</pre>
                    <pre>{this.state.error?.stack}</pre>
                </div>
            );
        }

        return this.props.children;
    }
}

function App() {
    return (
        <ErrorBoundary>
            <AuthProvider>
                <ChatProvider>
                    <UpdateChecker />
                    <BrowserRouter>
                        <Routes>
                            <Route path="/login" element={<Login />} />
                            <Route path="/register" element={<Register />} />

                            <Route path="/" element={
                                <ProtectedRoute>
                                    <Layout />
                                </ProtectedRoute>
                            }>
                                <Route index element={<Home />} />
                                <Route path="dashboard" element={<Dashboard />} />
                                <Route path="projects" element={<ProjectList />} />
                                <Route path="projects/:id" element={<ProjectDetail />} />
                                <Route path="tasks" element={<TodoList />} />
                                <Route path="history" element={<HistoryLibrary />} />
                                <Route path="books" element={<BookLibrary />} />
                                <Route path="chat" element={<ChatExtractor />} />
                                <Route path="templates" element={<TemplateResources />} />
                                <Route path="gantt" element={<GanttList />} />
                                <Route path="gantt/:id" element={<GanttDetail />} />
                                <Route path="ideas" element={<FlashIdea />} />
                                <Route path="editor" element={<MarkdownEditor />} />
                            </Route>
                        </Routes>
                    </BrowserRouter>
                </ChatProvider>
            </AuthProvider>
        </ErrorBoundary>
    )
}

export default App
