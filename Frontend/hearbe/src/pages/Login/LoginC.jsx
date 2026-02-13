import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import Swal from 'sweetalert2';
import { Eye, EyeOff } from 'lucide-react';
import logoC from '../../assets/logoC.png';
import { authAPI } from '../../services/authAPI';
import { tokenManager } from '../../utils/tokenManager';
import { cookieManager } from '../../utils/cookieManager';
import { resolveMallRouteFromAuthResponse, resolveMallRouteFromStorage } from '../../utils/userTypeRoute';
import { encrypt, decrypt } from '../../utils/encryption';
import './LoginC.css';

const LoginC = () => {
    const navigate = useNavigate();
    const [showPassword, setShowPassword] = useState(false);
    const [id, setId] = useState('');
    const [password, setPassword] = useState('');
    const [rememberLogin, setRememberLogin] = useState(true);
    const [isLoading, setIsLoading] = useState(false);



    useEffect(() => {
        const checkAutoLogin = async () => {
            // 레거시 쿠키 제거 (savedLoginId_C -> HBID_C로 변경됨)
            cookieManager.deleteCookie('savedLoginId_C');

            // 메모리에서 accessToken 확인
            const accessToken = tokenManager.getAccessToken();

            // 1. 이미 유효한 액세스 토큰이 있으면 즉시 이동
            if (accessToken) {
                navigate(resolveMallRouteFromStorage('/C/mall'));
                return;
            }

            // 2. refreshToken은 HttpOnly 쿠키로 존재하므로 직접 확인 불가
            // 대신 토큰 갱신 API를 시도해보고 성공하면 로그인 상태
            try {
                setIsLoading(true);
                await authAPI.refreshToken();
                navigate(resolveMallRouteFromStorage('/C/mall'));
                return;
            } catch (error) {
                console.warn("Auto-login failed:", error);
                // 갱신 실패하면 토큰 정리
                tokenManager.clearAccessToken();
            } finally {
                setIsLoading(false);
            }

            // 3. 자동 로그인 실패 시 저장된 아이디와 비밀번호 불러오기 (쿠키에서)
            const encryptedId = cookieManager.getCookie('HBID_C');
            const encryptedPw = cookieManager.getCookie('HBPW_C');

            if (encryptedId) {
                const decryptedId = decrypt(encryptedId);
                setId(decryptedId);
                setRememberLogin(true);
            }
            if (encryptedPw) {
                const decryptedPw = decrypt(encryptedPw);
                // 저장된 비밀번호를 마스킹 처리하여 표시
                setPassword('●'.repeat(decryptedPw.length));
                setRememberLogin(true);
            }
        };

        checkAutoLogin();
    }, [navigate]);

    const handleLogin = async (e, loginId = id, loginPassword = password, isAuto = false) => {
        if (e) e.preventDefault();

        if (!loginId || !loginPassword) {
            Swal.fire({
                icon: 'warning',
                text: '아이디와 비밀번호를 입력해주세요.',
                confirmButtonColor: '#7c3aed',
                confirmButtonText: '확인'
            });
            return;
        }

        // 마스킹된 비밀번호인 경우 실제 비밀번호를 쿠키에서 가져옴
        let actualPassword = loginPassword;
        if (loginPassword.includes('●')) {
            const encryptedPw = cookieManager.getCookie('HBPW_C');
            if (encryptedPw) {
                actualPassword = decrypt(encryptedPw);
            }
        }

        setIsLoading(true);
        try {
            const response = await authAPI.login(loginId, actualPassword);

            // 로그인 유지 체크 여부에 따라 처리
            if (rememberLogin) {
                // 아이디와 비밀번호를 암호화하여 저장
                const encryptedId = encrypt(loginId);
                const encryptedPw = encrypt(actualPassword);
                cookieManager.setCookie('HBID_C', encryptedId, 30); // 30일 동안 저장
                cookieManager.setCookie('HBPW_C', encryptedPw, 30); // 비밀번호도 30일 동안 저장
            } else {
                cookieManager.deleteCookie('HBID_C');
                cookieManager.deleteCookie('HBPW_C');
            }

            // 보안을 위해 기존 저장된 비밀번호 삭제 (있을 경우)
            localStorage.removeItem('savedLoginPassword_C');

            // 사용자 정보는 authAPI.login에서 userManager로 저장됨

            navigate(resolveMallRouteFromAuthResponse(response, '/C/mall'));
        } catch (error) {
            console.error("Login failed:", error);
            if (!isAuto) {
                let errorMessage = error.message || "로그인에 실패했습니다.";

                if (error.status === 404 || errorMessage.includes('존재하지') || errorMessage.includes('아이디')) {
                    errorMessage = "회원이 아닙니다. \n회원가입을 진행해주세요.";
                } else if (error.status === 401 || errorMessage.includes('비밀번호')) {
                    errorMessage = "아이디 또는 비밀번호가 틀립니다.";
                }

                Swal.fire({
                    icon: 'error',
                    title: '로그인 실패',
                    text: errorMessage,
                    confirmButtonColor: '#7c3aed',
                    confirmButtonText: '확인'
                });
            }
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="login-c-page">
            <main className="login-c-content">
                <div className="login-c-card">
                    <div className="logo-area-c">
                        <img
                            src={logoC}
                            alt="HearBe Logo"
                            className="logo-image-c"
                            onClick={() => navigate('/main')}
                            style={{ cursor: 'pointer' }}
                        />
                    </div>

                    <form className="login-c-form" onSubmit={(e) => handleLogin(e)}>
                        <input
                            type="text"
                            placeholder="아이디 입력"
                            className="login-input-c"
                            value={id}
                            onChange={(e) => setId(e.target.value)}
                        />

                        <div className="password-wrapper-c">
                            <input
                                type={showPassword ? "text" : "password"}
                                placeholder="비밀번호 입력"
                                className="login-input-c"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                            />
                            <button type="button" onClick={() => setShowPassword(!showPassword)}>
                                {showPassword ? <EyeOff size={32} /> : <Eye size={32} />}
                            </button>
                        </div>

                        <button type="submit" className="login-submit-btn-c" disabled={isLoading}>
                            {isLoading ? '로그인 중...' : '로그인'}
                        </button>

                        <div className="login-keep-c">
                            <input
                                type="checkbox"
                                id="rememberLogin"
                                checked={rememberLogin}
                                onChange={(e) => setRememberLogin(e.target.checked)}
                            />
                            <label htmlFor="rememberLogin">로그인 유지</label>
                        </div>

                        <div className="login-links-c">
                            <Link to="/C/findId">아이디 찾기</Link> | <Link to="/C/findPassword">비밀번호 재설정</Link> | <Link to="/C/signup">회원가입</Link>
                        </div>
                    </form>
                </div>
            </main>


        </div>
    );
};

export default LoginC;
