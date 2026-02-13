import { apiClient } from './apiClient.js';
import { tokenManager } from '../utils/tokenManager.js';
import { userManager } from '../utils/userManager.js';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';
const OCR_WELFARE_CARD_URL = import.meta.env.VITE_OCR_WELFARE_CARD_URL || 'https://jhserver.shop/api/v1/ocr/welfare-card';

// API Service for Authentication
export const authAPI = {
    register: async (userData) => {
        try {
            const response = await fetch(`${API_BASE_URL}/auth/regist`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(userData),
            });


            const text = await response.text();

            let data = {};
            if (text) { // 응답 본문이 있을 경우에만 JSON 파싱 시도
                try { // 백엔드는 201 Created와 함께 ApiResponse 객체를 반환합니다.
                    // data는 { code: 201, message: "회원가입 완료", data: userId } 형태
                    data = text ? JSON.parse(text) : {};
                } catch (e) {
                    throw new Error('서버 응답 형식이 올바르지 않습니다. 응답: ' + text);
                }
            }

            if (response.status === 201) { // 백엔드는 201 Created를 반환합니다.
                return { success: true, message: data.message || '회원가입이 완료되었습니다', data: data.data };
            } else { // 201이 아닌 모든 다른 상태 코드 (4xx, 5xx 또는 예상치 못한 2xx)는 실패로 처리
                throw new Error(data.message || `회원가입에 실패했습니다. (상태: ${response.status})`);
            }
        } catch (error) {
            throw error;
        }
    },

    // ID 중복 확인 API
    checkDuplicate: async (userId) => {
        try {
            const response = await fetch(`${API_BASE_URL}/auth/checkId`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ username: userId }),
            });


            const data = await response.json();


            return data;
        } catch (error) {
            throw new Error(error.message || '아이디 중복 확인 중 네트워크 오류가 발생했습니다.'); // 에러를 다시 던짐
        }
    },

    ocrWelfareCard: async (file) => {
        try {
            const maxFileSize = 20 * 1024 * 1024;
            if (!file) {
                throw new Error('OCR에 사용할 이미지 파일이 없습니다.');
            }
            if (typeof file.size === 'number' && file.size > maxFileSize) {
                throw new Error('이미지 파일은 최대 20MB까지 업로드할 수 있습니다.');
            }

            const formData = new FormData();
            formData.append('file', file, file.name || 'welfare-card.jpg');

            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 45000);

            let response;
            try {
                response = await fetch(OCR_WELFARE_CARD_URL, {
                    method: 'POST',
                    body: formData,
                    signal: controller.signal,
                });
            } finally {
                clearTimeout(timeoutId);
            }

            const text = await response.text();
            let payload = {};

            if (text) {
                try {
                    payload = JSON.parse(text);
                } catch (e) {
                    throw new Error('OCR 서버 응답 형식이 올바르지 않습니다.');
                }
            }

            if (!response.ok) {
                throw new Error(payload.message || payload.error || `OCR 인식에 실패했습니다. (상태: ${response.status})`);
            }

            const data = payload?.data && typeof payload.data === 'object' ? payload.data : payload;

            return {
                card_company: data?.card_company ?? null,
                card_number: data?.card_number ?? null,
                expiration_date: data?.expiration_date ?? null,
                cvc: data?.cvc ?? null,
                confidence: {
                    card_company: data?.confidence?.card_company ?? null,
                    card_number: data?.confidence?.card_number ?? null,
                    expiration_date: data?.confidence?.expiration_date ?? null,
                    cvc: data?.confidence?.cvc ?? null,
                },
                raw_text: Array.isArray(data?.raw_text) ? data.raw_text : [],
            };
        } catch (error) {
            if (error.name === 'AbortError') {
                throw new Error('OCR 요청 시간이 초과되었습니다. (약 45초)');
            }
            console.error('OCR Welfare Card API Error:', error);
            throw error;
        }
    },

    login: async (id, password) => {
        try {
            if (typeof id !== 'string' || typeof password !== 'string') {
                throw new Error('로그인 값이 올바르지 않습니다.');
            }
            const username = id.trim();
            const resolvedPassword = password;

            if (!username || !resolvedPassword) {
                throw new Error('로그인 값이 올바르지 않습니다.');
            }

            const response = await fetch(`${API_BASE_URL}/auth/login`, {
                method: 'POST',
                credentials: 'include', // HttpOnly 쿠키 수신을 위해 필요
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ username, password: resolvedPassword }),
            });

            const text = await response.text();

            let data;
            try {
                data = text ? JSON.parse(text) : {};
            } catch (e) {
                throw new Error('서버 응답 형식이 올바르지 않습니다.');
            }

            if (!response.ok) {
                const error = new Error(data.message || '로그인에 실패했습니다.');
                error.status = response.status;
                throw error;
            }

            if (data.data && data.data.accessToken) {
                tokenManager.setAccessToken(data.data.accessToken);
            }

            // refreshToken을 쿠키에 저장 (백엔드의 Secure 쿠키가 HTTP에서 작동하지 않으므로)
            if (data.data && data.data.refreshToken) {
                // 14일 만료
                const expires = new Date();
                expires.setTime(expires.getTime() + 14 * 24 * 60 * 60 * 1000);
                document.cookie = `refreshToken=${data.data.refreshToken};expires=${expires.toUTCString()};path=/;SameSite=Strict`;
            }

            // 사용자 정보를 메모리에 저장
            if (data.data && data.data.id) {
                const resolvedUserType = data?.data?.userType || data?.data?.user_type || data?.userType || data?.user_type;
                userManager.setUserInfo({
                    user_id: data.data.id,
                    username: username,
                    user_name: data.data.name || null,
                    userType: resolvedUserType ? String(resolvedUserType).trim().toUpperCase() : null
                });
            }

            return data;
        } catch (error) {
            console.error('Login API Error:', error);
            throw error;
        }
    },

    getUserProfile: async () => {
        try {
            const token = tokenManager.getAccessToken();

            if (!token) {
                throw new Error('로그인이 필요합니다');
            }

            const response = await apiClient(`${API_BASE_URL}/auth/mypage`, {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            });

            if (!response.ok) {
                if (response.status === 401) {
                    throw new Error('로그인이 필요합니다');
                }
                if (response.status === 403) {
                    throw new Error('접근 권한이 없습니다.');
                }
                if (response.status === 404) {
                    throw new Error('회원정보를 찾을 수 없습니다.');
                }
                if (response.status >= 500) {
                    throw new Error('서버 오류가 발생했습니다.');
                }
                throw new Error('요청이 실패했습니다.');
            }

            return await response.json();
        } catch (error) {
            if (error.message === 'Failed to fetch') {
                throw new Error('네트워크 연결을 확인해주세요.');
            }
            console.error('getUserProfile API Error:', error);
            throw error;
        }
    },
    sendEmailVerification: async (email, username = null, name = null) => {
        try {
            const body = { email };
            if (username) body.username = username;
            if (name) body.name = name;

            const response = await fetch(`${API_BASE_URL}/auth/email/send`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.message || '인증번호 발송 실패');
            return data;
        } catch (error) {
            console.error('Send Email Verification Error:', error);
            throw error;
        }
    },

    resetPassword: async (email, newPassword) => {
        try {
            const response = await fetch(`${API_BASE_URL}/auth/resetPassword`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, newPassword }),
            });

            const data = await response.json();

            if (!response.ok) throw new Error(data.message || '비밀번호 재설정 실패');
            return data;
        } catch (error) {
            console.error('Reset Password API Error:', error);
            throw error;
        }
    },

    verifyEmailCode: async (email, code) => {
        try {
            const response = await fetch(`${API_BASE_URL}/auth/email/verify`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, code }),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.message || '인증번호 확인 실패');
            return data;
        } catch (error) {
            console.error('Verify Email Code Error:', error);
            throw error;
        }
    },

    findId: async (name, email) => {
        try {
            const response = await fetch(`${API_BASE_URL}/auth/findIdByEmail`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, email }),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.message || '아이디 찾기 실패');
            return data;
        } catch (error) {
            console.error('Find ID API Error:', error);
            throw error;
        }
    },

    refreshToken: async () => {
        try {
            // refreshToken을 쿠키에서 읽기
            const getCookie = (name) => {
                const nameEQ = name + "=";
                const ca = document.cookie.split(';');
                for (let i = 0; i < ca.length; i++) {
                    let c = ca[i];
                    while (c.charAt(0) === ' ') c = c.substring(1, c.length);
                    if (c.indexOf(nameEQ) === 0) {
                        return c.substring(nameEQ.length, c.length);
                    }
                }
                return null;
            };

            const refreshToken = getCookie('refreshToken');

            if (!refreshToken) {
                throw new Error('인증 정보가 없습니다.');
            }

            const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
                method: 'POST',
                credentials: 'include', // 쿠키 포함
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ refreshToken }),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || '토큰 갱신에 실패했습니다.');
            }

            // 새로운 accessToken을 메모리에 저장
            if (data.data && data.data.accessToken) {
                tokenManager.setAccessToken(data.data.accessToken);
            }

            // 새로운 refreshToken을 쿠키에 저장
            if (data.data && data.data.refreshToken) {
                const expires = new Date();
                expires.setTime(expires.getTime() + 14 * 24 * 60 * 60 * 1000);
                document.cookie = `refreshToken=${data.data.refreshToken};expires=${expires.toUTCString()};path=/;SameSite=Strict`;
            }

            // 사용자 정보도 복구 (프로필 API 호출)
            try {
                const profileResponse = await fetch(`${API_BASE_URL}/members/profile`, {
                    method: 'GET',
                    credentials: 'include',
                    headers: {
                        'Authorization': `Bearer ${tokenManager.getAccessToken()}`,
                        'Content-Type': 'application/json'
                    },
                });

                if (profileResponse.ok) {
                    const profileData = await profileResponse.json();
                    if (profileData.data) {
                        userManager.setUserInfo({
                            user_id: profileData.data.id || profileData.data.user_id,
                            username: profileData.data.username || profileData.data.userId,
                            user_name: profileData.data.username || profileData.data.name,
                            userType: profileData.data.userType
                        });
                    }
                }
            } catch (profileError) {
                console.warn('Failed to fetch user profile after token refresh:', profileError);
                // 프로필 가져오기 실패해도 토큰 갱신은 성공으로 처리
            }

            return data;
        } catch (error) {
            console.error('RefreshToken API Error:', error);
            throw error;
        }
    },

    logout: async () => {
        try {
            const token = tokenManager.getAccessToken();

            if (!token) {
                return { success: true };
            }

            const response = await fetch(`${API_BASE_URL}/auth/logout`, {
                method: 'POST',
                credentials: 'include', // 쿠키 포함
                headers: {
                    'Authorization': `Bearer ${token}`,
                }
            });

            if (response.status === 204) {
                return { success: true };
            }

            const text = await response.text();
            let data;
            try {
                data = text ? JSON.parse(text) : {};
            } catch (e) {
                console.error('JSON parse error:', e);
                throw new Error('서버 응답 형식이 올바르지 않습니다.');
            }

            if (!response.ok) {
                throw new Error(data.message || '로그아웃에 실패했습니다.');
            }

            return data;
        } catch (error) {
            console.error('Logout API Error:', error);
            throw error;
        } finally {
            // 메모리에서 토큰과 사용자 정보 제거
            tokenManager.clearAccessToken();
            userManager.clearUserInfo();

            // refreshToken 쿠키 삭제
            document.cookie = 'refreshToken=;expires=Thu, 01 Jan 1970 00:00:00 UTC;path=/;';

            // localStorage 정리 (savedLoginId는 유지 가능)
            localStorage.removeItem('savedLoginPassword');
            localStorage.removeItem('savedLoginPassword_C');
            localStorage.removeItem('userData');
            // 기타 레거시 데이터 제거
            localStorage.removeItem('accessToken');
            localStorage.removeItem('refreshToken');
            localStorage.removeItem('user_id');
            localStorage.removeItem('username');
            localStorage.removeItem('user_name');
            localStorage.removeItem('userType');

            // sessionStorage 정리
            sessionStorage.clear();
        }
    },

    deleteAccount: async (password) => {
        try {
            const token = tokenManager.getAccessToken();
            const response = await fetch(`${API_BASE_URL}/auth/delete-account`, {
                method: 'POST',
                credentials: 'include',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ password }),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || '회원탈퇴에 실패했습니다.');
            }

            return data;
        } catch (error) {
            console.error('Delete Account API Error:', error);
            throw error;
        }
    }
    ,
    findIdByWelfareCard: async (welfareCard) => {
        try {
            const response = await fetch(`${API_BASE_URL}/auth/findId`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ welfare_card: welfareCard }),
            });

            const text = await response.text();
            let data;
            try {
                data = text ? JSON.parse(text) : {};
            } catch (e) {
                console.error('JSON parse error:', e);
                throw new Error('서버 응답 형식이 올바르지 않습니다.');
            }

            if (!response.ok) {
                throw new Error(data.message || '아이디 찾기에 실패했습니다.');
            }

            return data;
        } catch (error) {
            console.error('Find ID By Welfare Card API Error:', error);
            throw error;
        }
    }
    ,
    resetPasswordBlind: async (welfareCard, newPassword) => {
        try {
            const response = await fetch(`${API_BASE_URL}/auth/resetPasswordBlind`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    welfare_card: welfareCard,
                    new_password: newPassword
                }),
            });

            const text = await response.text();
            let data;
            try {
                data = text ? JSON.parse(text) : {};
            } catch (e) {
                console.error('JSON parse error:', e);
                throw new Error('서버 응답 형식이 올바르지 않습니다.');
            }

            if (!response.ok) {
                throw new Error(data.message || '비밀번호 변경에 실패했습니다.');
            }

            return data;
        } catch (error) {
            console.error('Reset Password Blind API Error:', error);
            throw error;
        }
    },
    getWelfareCard: async () => {
        try {
            const token = tokenManager.getAccessToken();
            if (!token) {
                throw new Error('로그인이 필요합니다.');
            }

            const response = await apiClient(`${API_BASE_URL}/welfare`, {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json',
                }
            });

            const text = await response.text();
            let data;
            try {
                data = text ? JSON.parse(text) : {};
            } catch (e) {
                console.error('JSON parse error:', e);
                throw new Error('서버 응답 형식이 올바르지 않습니다.');
            }

            if (!response.ok) {
                throw new Error(data.message || '복지카드 조회에 실패했습니다.');
            }

            return data;
        } catch (error) {
            console.error('Get Welfare Card API Error:', error);
            throw error;
        }
    },
    updateWelfareCard: async (welfareCard) => {
        try {
            const token = tokenManager.getAccessToken();
            if (!token) {
                throw new Error('로그인이 필요합니다.');
            }

            const response = await apiClient(`${API_BASE_URL}/welfare`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(welfareCard),
            });

            const text = await response.text();
            let data;
            try {
                data = text ? JSON.parse(text) : {};
            } catch (e) {
                console.error('JSON parse error:', e);
                throw new Error('서버 응답 형식이 올바르지 않습니다.');
            }

            if (!response.ok) {
                throw new Error(data.message || '복지카드 저장에 실패했습니다.');
            }

            return data;
        } catch (error) {
            console.error('Update Welfare Card API Error:', error);
            throw error;
        }
    },
    verifyWelfareCard: async (welfareCard) => {
        try {
            const response = await fetch(`${API_BASE_URL}/welfare/verify`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(welfareCard),
            });

            const text = await response.text();
            let data;
            try {
                data = text ? JSON.parse(text) : {};
            } catch (e) {
                console.error('JSON parse error:', e);
                throw new Error('서버 응답 형식이 올바르지 않습니다.');
            }

            if (!response.ok) {
                throw new Error(data.message || '복지카드 인증에 실패했습니다.');
            }

            return data;
        } catch (error) {
            console.error('Verify Welfare Card API Error:', error);
            throw error;
        }
    }
};

if (import.meta.env.DEV) {
    window.authAPI = authAPI;

    window.testTokenRefresh = () => {

        // 1. authAPI 로드 확인

        // 2. refreshToken 존재 확인
        const hasRefreshToken = !!localStorage.getItem('refreshToken');

        if (!hasRefreshToken) {
            console.error('❌ RefreshToken이 없습니다. 먼저 로그인해주세요.');
            return;
        }

        // 3. 현재 토큰 저장
        const oldAccessToken = localStorage.getItem('accessToken');
        const oldRefreshToken = localStorage.getItem('refreshToken');

        // 4. 토큰 갱신 실행
        return authAPI.refreshToken()
            .then(result => {

                const newAccessToken = localStorage.getItem('accessToken');
                const newRefreshToken = localStorage.getItem('refreshToken');


                return result;
            })
            .catch(error => {
                console.error('❌ 갱신 실패:', error.message);
                throw error;
            });
    };

}
