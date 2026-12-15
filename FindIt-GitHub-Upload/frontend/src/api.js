// Shared frontend API client. All online requests use the same-origin /api path.
export const getToken = () => sessionStorage.getItem('findit-token') || localStorage.getItem('findit-token') || '';
export function setToken(token, remember = false) {
    sessionStorage.removeItem('findit-token');
    localStorage.removeItem('findit-token');
    if (token)
        (remember ? localStorage : sessionStorage).setItem('findit-token', token);
}
export async function api(path, method = 'GET', data) {
    const token = getToken();
    let response;
    try {
        response = await fetch('/api/' + path, {
            method, headers: {
                'Content-Type': 'application/json', ...(token ? {
                    Authorization: 'Bearer ' + token
                } : {})
            }, ...(data !== undefined ? {
                body: JSON.stringify(data)
            } : {})
        });
    }
    catch {
        throw new Error('Cannot reach the API. Check that the backend is running.');
    }
    let result;
    try {
        result = await response.json();
    }
    catch {
        throw new Error('Invalid API response. Check the backend configuration.');
    }
    if (!response.ok)
        throw Object.assign(new Error(result.error || 'Request failed'), {
            status: response.status
        });
    return result;
}
