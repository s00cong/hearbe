// In-memory token storage (XSS safe, but lost on refresh)
let accessToken = null;

export const tokenManager = {
  setAccessToken: (token) => {
    accessToken = token;
  },
  
  getAccessToken: () => {
    return accessToken;
  },
  
  clearAccessToken: () => {
    accessToken = null;
  },
  
  hasAccessToken: () => {
    return !!accessToken;
  }
};

// Expose to window in development mode for debugging
if (import.meta.env.DEV) {
  window.tokenManager = tokenManager;
}
