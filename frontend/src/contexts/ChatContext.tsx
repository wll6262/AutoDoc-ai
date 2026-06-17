import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { Role } from '../services/api';
import { ChatStorage, ChatSession, Message } from '../utils/chatStorage';

interface ChatContextType {
    messages: Message[];
    isThinking: boolean;
    selectedRole: Role | null;
    setSelectedRole: (role: Role | null) => void;
    sendMessage: (content: string) => Promise<void>;

    // History
    history: ChatSession[];
    showHistory: boolean;
    setShowHistory: (show: boolean) => void;
    loadHistorySession: (sessionId: string) => void;
    handleNewChat: () => void;
    clearCurrentView: () => void;
}

const ChatContext = createContext<ChatContextType | null>(null);

export const ChatProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    // State
    const [messages, setMessages] = useState<Message[]>([]);
    const [isThinking, setIsThinking] = useState(false);
    const [selectedRole, setSelectedRole] = useState<Role | null>(null);

    const [history, setHistory] = useState<ChatSession[]>([]);
    const [showHistory, setShowHistory] = useState(false);

    // Initial Load
    useEffect(() => {
        const active = ChatStorage.loadActiveSession();
        if (active) {
            setMessages(active.messages);
            setSelectedRole(active.selectedRole);
        }
        setHistory(ChatStorage.getHistory());
    }, []);

    // Auto-save
    useEffect(() => {
        if (messages.length > 0) {
            ChatStorage.saveActiveSession(messages, selectedRole);
        }
    }, [messages, selectedRole]);

    // Actions
    const sendMessage = async (content: string) => {
        if (!content.trim() || isThinking) return;

        const newMessages: Message[] = [...messages, { role: 'user', content }];
        setMessages(newMessages);
        setIsThinking(true);

        try {
            const token = localStorage.getItem('token')
            const res = await fetch('/api/chat/message', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': token ? `Bearer ${token}` : ''
                },
                body: JSON.stringify({
                    messages: newMessages.map(m => ({ role: m.role, content: m.content })),
                    role_id: selectedRole?.id
                })
            });

            if (!res.ok) throw new Error('Failed to send message');

            const data = await res.json();
            setMessages(prev => [...prev, { role: 'assistant', content: data.response }]);
        } catch (error) {
            console.error(error);
            setMessages(prev => [...prev, { role: 'assistant', content: '抱歉，刚才遇到了一些问题，请重试。' }]);
        } finally {
            setIsThinking(false);
        }
    };

    const handleNewChat = () => {
        if (messages.length > 0) {
            ChatStorage.archiveActiveSession(messages, selectedRole);
            setHistory(ChatStorage.getHistory());
        }

        setMessages([]);
        setSelectedRole(null);
        ChatStorage.clearActiveSession();
    };

    const loadHistorySession = (sessionId: string) => {
        // Archive current if valuable? 
        // Logic: if current is not empty AND not already saved as the one we are loading (which is impossible as we load from history)
        // Simplest: just load. If user wanted to save current, they should hit New Chat.
        // Or we could auto-archive current if it has content.
        if (messages.length > 1) {
            // Optional: Auto-archive current?
            // ChatStorage.archiveActiveSession(messages, selectedRole);
            // setHistory(ChatStorage.getHistory());
        }

        const session = ChatStorage.loadFromHistory(sessionId);
        if (session) {
            setMessages(session.messages);
            setSelectedRole(session.selectedRole);
            setShowHistory(false);
        }
    };

    const clearCurrentView = () => {
        setMessages([]);
    };

    return (
        <ChatContext.Provider value={{
            messages,
            isThinking,
            selectedRole,
            setSelectedRole,
            sendMessage,
            history,
            showHistory,
            setShowHistory,
            loadHistorySession,
            handleNewChat,
            clearCurrentView
        }}>
            {children}
        </ChatContext.Provider>
    );
};

export const useChat = () => {
    const context = useContext(ChatContext);
    if (!context) {
        throw new Error('useChat must be used within a ChatProvider');
    }
    return context;
};
