const DEFAULT_ICE_SERVERS = [{ urls: ["stun:stun.l.google.com:19302"] }];

// PeerJS 서버 기본 설정. ICE 서버 정보는 유효한 공유 코드로 백엔드에서 조회합니다.
export const PEER_CONFIG = {
    host: import.meta.env.VITE_PEER_HOST || "i14d108.p.ssafy.io",
    port: import.meta.env.VITE_PEER_PORT ? parseInt(import.meta.env.VITE_PEER_PORT) : 443,
    path: "/hearbe-peer",
    secure: import.meta.env.VITE_PEER_SECURE !== "false",
    config: {
        iceServers: DEFAULT_ICE_SERVERS
    }
};

// API 엔드포인트
export const API_BASE_URL = import.meta.env.VITE_API_URL || "https://i14d108.p.ssafy.io/api";

const normalizeIceServers = (iceServers) => {
    if (!Array.isArray(iceServers) || iceServers.length === 0) {
        return DEFAULT_ICE_SERVERS;
    }

    return iceServers
        .filter((server) => Array.isArray(server?.urls) && server.urls.length > 0)
        .map(({ urls, username, credential }) => ({
            urls,
            ...(username ? { username } : {}),
            ...(credential ? { credential } : {})
        }));
};

export const getPeerConfig = async (shareCode) => {
    try {
        const response = await fetch(`${API_BASE_URL}/share/ice-config/${encodeURIComponent(shareCode)}`);
        if (response.status === 404) {
            const invalidCodeError = new Error('유효하지 않거나 만료된 공유 코드입니다.');
            invalidCodeError.code = 'INVALID_SHARE_CODE';
            throw invalidCodeError;
        }
        if (!response.ok) {
            throw new Error(`ICE config request failed (${response.status})`);
        }

        const payload = await response.json();
        const data = payload?.data ?? payload;
        const iceServers = normalizeIceServers(data?.iceServers);
        const iceTransportPolicy = data?.iceTransportPolicy === "relay" ? "relay" : "all";

        return {
            ...PEER_CONFIG,
            config: {
                iceServers,
                iceTransportPolicy
            }
        };
    } catch (error) {
        if (error?.code === 'INVALID_SHARE_CODE') {
            throw error;
        }
        console.warn("[WebRTC] ICE config unavailable; falling back to STUN only.", error);
        return PEER_CONFIG;
    }
};
