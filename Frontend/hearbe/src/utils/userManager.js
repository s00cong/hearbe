// In-memory user info storage (XSS safe, but lost on refresh)
let userInfo = {
    user_id: null,
    username: null,
    user_name: null,
    userType: null
};

export const userManager = {
    setUserInfo: (info) => {
        userInfo = {
            user_id: info.user_id || null,
            username: info.username || null,
            user_name: info.user_name || null,
            userType: info.userType || null
        };
    },

    getUserInfo: () => {
        return { ...userInfo };
    },

    getUserId: () => {
        return userInfo.user_id;
    },

    getUsername: () => {
        return userInfo.username;
    },

    getUserName: () => {
        return userInfo.user_name;
    },

    getUserType: () => {
        return userInfo.userType;
    },

    clearUserInfo: () => {
        userInfo = {
            user_id: null,
            username: null,
            user_name: null,
            userType: null
        };
    },

    hasUserInfo: () => {
        return !!userInfo.user_id;
    }
};

// Expose to window in development mode for debugging
if (import.meta.env.DEV) {
    window.userManager = userManager;
}
