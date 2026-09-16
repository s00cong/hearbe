import { useState, useEffect, useRef } from 'react';
import Peer from 'peerjs';
import { getPeerConfig } from '../../config/peerConfig';
import { attachPeerConnectionDiagnostics, createGuardianPeerId } from './peerDiagnostics';

const CONNECTION_TIMEOUT_MS = 15000;

/**
 * S형 사용자용 PeerJS Hook - 화면 보기
 */
export const usePeerView = () => {
    const [remoteStream, setRemoteStream] = useState(null);
    const [isConnected, setIsConnected] = useState(false);
    const [error, setError] = useState(null);

    const peerRef = useRef(null);
    const myAudioStreamRef = useRef(null);
    const currentCallRef = useRef(null);
    const connRef = useRef(null);
    const isConnectingRef = useRef(false); // 중복 연결 방지 플래그
    const connectionTimerRef = useRef(null);
    const diagnosticCleanupRef = useRef([]);

    const clearConnectionTimer = () => {
        if (connectionTimerRef.current) {
            window.clearTimeout(connectionTimerRef.current);
            connectionTimerRef.current = null;
        }
    };

    const clearDiagnostics = () => {
        diagnosticCleanupRef.current.forEach((cleanup) => cleanup());
        diagnosticCleanupRef.current = [];
    };

    /**
     * 세션 입장
     * @param {string} code - 사용자가 입력한 4자리 코드
     */
    const joinSession = async (code) => {
        if (isConnectingRef.current || isConnected || peerRef.current) {
            return;
        }

        isConnectingRef.current = true;

        try {
            setError(null);

            // 1. 마이크 권한 요청
            try {
                const audioStream = await navigator.mediaDevices.getUserMedia({
                    video: false,
                    audio: true
                });
                myAudioStreamRef.current = audioStream;
            } catch {
                console.warn('[WebRTC:guardian] microphone-unavailable; continuing in listen-only mode');
            }

            // 2. PeerJS Peer 생성
            const peerId = createGuardianPeerId(code);
            const peerConfig = await getPeerConfig(code);

            const newPeer = new Peer(peerId, peerConfig);
            peerRef.current = newPeer;

            newPeer.on("open", (id) => {
                console.info('[WebRTC:guardian] peer-open', { id, targetCode: code });

                // 3. User에게 데이터 연결 (신호)
                const userId = `share-${code}-user`;

                const conn = newPeer.connect(userId, { reliable: true });
                connRef.current = conn;
                diagnosticCleanupRef.current.push(
                    attachPeerConnectionDiagnostics(conn, 'guardian-data')
                );

                conn.on('open', () => {
                    console.info('[WebRTC:guardian] data-connection-open', { targetPeer: userId });
                });

                conn.on('error', (e) => {
                    console.error('[WebRTC:guardian] data-connection-error', e);
                    clearConnectionTimer();
                    setError('보호자 연결에 실패했습니다. 네트워크를 확인한 뒤 다시 시도해주세요.');
                    leave();
                });

                conn.on('close', () => {
                    console.info('[WebRTC:guardian] data-connection-close');
                });

                connectionTimerRef.current = window.setTimeout(() => {
                    if (isConnectingRef.current) {
                        console.error('[WebRTC:guardian] connection-timeout', {
                            timeoutMs: CONNECTION_TIMEOUT_MS,
                            targetPeer: userId
                        });
                        setError('연결 시간이 초과되었습니다. 네트워크를 변경하거나 다시 시도해주세요.');
                        leave();
                    }
                }, CONNECTION_TIMEOUT_MS);
            });

            // 4. User로부터 전화 받기
            newPeer.on("call", (call) => {

                call.answer(myAudioStreamRef.current);
                currentCallRef.current = call;
                diagnosticCleanupRef.current.push(
                    attachPeerConnectionDiagnostics(call, 'guardian-media')
                );

                call.on("stream", (stream) => {
                    clearConnectionTimer();
                    console.info('[WebRTC:guardian] remote-stream-received', {
                        audioTracks: stream.getAudioTracks().length,
                        videoTracks: stream.getVideoTracks().length
                    });
                    setRemoteStream(stream);
                    setIsConnected(true);
                    isConnectingRef.current = false;
                });

                call.on("close", () => {
                    leave();
                });

                call.on("error", (e) => {
                    clearConnectionTimer();
                    console.error('[WebRTC:guardian] media-connection-error', e);
                    setError(`통화 에러: ${e.message}`);
                });
            });

            newPeer.on("error", (err) => {
                clearConnectionTimer();
                console.error('[WebRTC:guardian] peer-error', {
                    type: err.type,
                    message: err.message
                });
                setError(err.message);
                if (err.type === 'peer-unavailable') {
                    setError('사용자가 접속하지 않았거나 코드가 잘못되었습니다.');
                    leave();
                }
                isConnectingRef.current = false;
            });

            newPeer.on('disconnected', () => {
                console.warn('[WebRTC:guardian] signaling-disconnected');
            });

        } catch (err) {
            clearConnectionTimer();
            setError(err.message);
            isConnectingRef.current = false;
            leave(); // 정리
            throw err;
        }
    };

    /**
     * 세션 나가기
     */
    const leave = () => {
        clearConnectionTimer();
        clearDiagnostics();
        isConnectingRef.current = false;

        if (myAudioStreamRef.current) {
            myAudioStreamRef.current.getTracks().forEach(t => t.stop());
            myAudioStreamRef.current = null;
        }
        if (currentCallRef.current) {
            currentCallRef.current.close();
            currentCallRef.current = null;
        }
        if (connRef.current) {
            connRef.current.close();
            connRef.current = null;
        }
        if (peerRef.current) {
            peerRef.current.destroy();
            peerRef.current = null;
        }
        setRemoteStream(null);
        setIsConnected(false);
    };

    // Cleanup on unmount
    useEffect(() => {
        return () => {
            leave();
        };
        // Resource handles are kept in refs; register unmount cleanup only once.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return {
        remoteStream,
        isConnected,
        error,
        joinSession,
        leave
    };
};
