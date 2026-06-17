/**
 * Authenticated Fetch Utility
 * Automatically adds Authorization headers to all API requests
 */

export async function authFetch(url: string, options: RequestInit = {}): Promise<Response> {
    const token = localStorage.getItem('token');

    const headers = new Headers(options.headers || {});

    if (token) {
        headers.set('Authorization', `Bearer ${token}`);
    }

    // Ensure Content-Type is set for POST/PUT/PATCH with body
    if (options.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
    }

    const response = await fetch(url, {
        ...options,
        headers
    });

    // Handle 401 by clearing token and redirecting to login
    if (response.status === 401) {
        console.error('Authentication failed, redirecting to login');
        localStorage.removeItem('token');
        window.location.href = '/login';
    }

    return response;
}

// Convenience methods
export const api = {
    get: (url: string) => authFetch(url),
    post: (url: string, data: any) => authFetch(url, {
        method: 'POST',
        body: JSON.stringify(data)
    }),
    put: (url: string, data: any) => authFetch(url, {
        method: 'PUT',
        body: JSON.stringify(data)
    }),
    patch: (url: string, data: any) => authFetch(url, {
        method: 'PATCH',
        body: JSON.stringify(data)
    }),
    delete: (url: string) => authFetch(url, { method: 'DELETE' })
};
