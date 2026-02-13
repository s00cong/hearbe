// 간단한 암호화/복호화 유틸리티
// 실제 프로덕션 환경에서는 더 강력한 암호화 라이브러리 사용 권장

const ENCRYPTION_KEY = 'HearBe2026SecKey'; // 16자리 키

/**
 * 문자열을 암호화합니다
 * @param {string} text - 암호화할 텍스트
 * @returns {string} 암호화된 base64 문자열
 */
export const encrypt = (text) => {
    if (!text) return '';

    try {
        // 간단한 XOR 암호화 + Base64 인코딩
        let encrypted = '';
        for (let i = 0; i < text.length; i++) {
            const charCode = text.charCodeAt(i) ^ ENCRYPTION_KEY.charCodeAt(i % ENCRYPTION_KEY.length);
            encrypted += String.fromCharCode(charCode);
        }

        // Base64 인코딩 (쿠키에 안전하게 저장하기 위해)
        return btoa(encodeURIComponent(encrypted));
    } catch (error) {
        console.error('Encryption error:', error);
        return '';
    }
};

/**
 * 암호화된 문자열을 복호화합니다
 * @param {string} encryptedText - 암호화된 base64 문자열
 * @returns {string} 복호화된 원본 텍스트
 */
export const decrypt = (encryptedText) => {
    if (!encryptedText) return '';

    try {
        // Base64 디코딩
        const decoded = decodeURIComponent(atob(encryptedText));

        // XOR 복호화
        let decrypted = '';
        for (let i = 0; i < decoded.length; i++) {
            const charCode = decoded.charCodeAt(i) ^ ENCRYPTION_KEY.charCodeAt(i % ENCRYPTION_KEY.length);
            decrypted += String.fromCharCode(charCode);
        }

        return decrypted;
    } catch (error) {
        console.error('Decryption error:', error);
        return '';
    }
};

/**
 * 랜덤 문자열 생성 (추가 보안을 위한 솔트로 사용 가능)
 * @param {number} length - 생성할 문자열 길이
 * @returns {string} 랜덤 문자열
 */
export const generateRandomString = (length = 16) => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    for (let i = 0; i < length; i++) {
        result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
};
