import { Role } from '../services/api';

export interface Message {
    role: 'user' | 'assistant';
    content: string;
}

export interface ChatSession {
    id: string; // timestamp as id
    messages: Message[];
    selectedRole: Role | null;
    lastUpdated: number;
    preview: string; // First few chars of last message or first message
}

const STORAGE_KEYS = {
    ACTIVE_SESSION: 'autodoc_active_session',
    HISTORY: 'autodoc_chat_history'
};

const MAX_HISTORY = 3;

export const ChatStorage = {
    // Active Session Management
    saveActiveSession: (messages: Message[], role: Role | null) => {
        const session = {
            messages,
            selectedRole: role,
            lastUpdated: Date.now()
        };
        localStorage.setItem(STORAGE_KEYS.ACTIVE_SESSION, JSON.stringify(session));
    },

    loadActiveSession: (): { messages: Message[], selectedRole: Role | null } | null => {
        const stored = localStorage.getItem(STORAGE_KEYS.ACTIVE_SESSION);
        if (!stored) return null;
        try {
            return JSON.parse(stored);
        } catch (e) {
            return null;
        }
    },

    clearActiveSession: () => {
        localStorage.removeItem(STORAGE_KEYS.ACTIVE_SESSION);
    },

    // History Management
    getHistory: (): ChatSession[] => {
        const stored = localStorage.getItem(STORAGE_KEYS.HISTORY);
        if (!stored) return [];
        try {
            return JSON.parse(stored);
        } catch (e) {
            return [];
        }
    },

    archiveActiveSession: (messages: Message[], role: Role | null) => {
        if (messages.length === 0) return; // Don't archive empty

        const history = ChatStorage.getHistory();

        // Create new session object
        const newSession: ChatSession = {
            id: Date.now().toString(),
            messages,
            selectedRole: role,
            lastUpdated: Date.now(),
            preview: messages[messages.length - 1]?.content.substring(0, 50) || 'Empty chat'
        };

        // Add to front
        history.unshift(newSession);

        // Limit to MAX_HISTORY
        if (history.length > MAX_HISTORY) {
            history.length = MAX_HISTORY; // Truncate
        }

        localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(history));
    },

    loadFromHistory: (sessionId: string): { messages: Message[], selectedRole: Role | null } | null => {
        const history = ChatStorage.getHistory();
        const session = history.find(s => s.id === sessionId);
        if (session) {
            return { messages: session.messages, selectedRole: session.selectedRole };
        }
        return null;
    }
};
