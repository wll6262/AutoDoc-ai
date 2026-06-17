export interface Role {
    id: number;
    name: string;
    description?: string;
    system_prompt: string;
    user_id?: number | null;
    created_at?: string;
    updated_at?: string;
}

export interface RoleCreate {
    name: string;
    description?: string;
    system_prompt: string;
}

export interface RoleUpdate {
    name?: string;
    description?: string;
    system_prompt?: string;
}

const getHeaders = () => {
    const token = localStorage.getItem('token');
    return {
        'Content-Type': 'application/json',
        'Authorization': token ? `Bearer ${token}` : ''
    };
};

const handleResponse = async (response: Response) => {
    if (response.status === 401) {
        console.error('Authentication failed: 401');
        localStorage.removeItem('token');
        window.location.href = '/login';
        throw new Error('会话已过期，请重新登录');
    }
    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`API Error: ${response.status} ${errorText}`);
    }
    return response.json();
};

export const RoleAPI = {
    getAll: async (): Promise<Role[]> => {
        const response = await fetch('/api/roles/', {
            headers: getHeaders()
        });
        return handleResponse(response);
    },

    create: async (role: RoleCreate): Promise<Role> => {
        const response = await fetch('/api/roles/', {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(role)
        });
        return handleResponse(response);
    },

    update: async (id: number, role: RoleUpdate): Promise<Role> => {
        const response = await fetch(`/api/roles/${id}`, {
            method: 'PUT',
            headers: getHeaders(),
            body: JSON.stringify(role)
        });
        return handleResponse(response);
    },

    delete: async (id: number): Promise<void> => {
        const response = await fetch(`/api/roles/${id}`, {
            method: 'DELETE',
            headers: getHeaders()
        });
        if (response.status === 401) {
            localStorage.removeItem('token');
            window.location.href = '/login';
            throw new Error('会话已过期');
        }
        if (!response.ok) throw new Error('Failed to delete role');
    }
};

export const AuthAPI = {
    updatePassword: async (data: any) => {
        const response = await fetch('/api/auth/update-password', {
            method: 'PUT',
            headers: getHeaders(),
            body: JSON.stringify(data)
        });
        return handleResponse(response);
    },

    updateUsername: async (data: any) => {
        const response = await fetch('/api/auth/update-username', {
            method: 'PUT',
            headers: getHeaders(),
            body: JSON.stringify(data)
        });
        return handleResponse(response);
    }
};
