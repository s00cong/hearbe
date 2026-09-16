const logState = (label, event, details = {}) => {
    console.info(`[WebRTC:${label}] ${event}`, details);
};

export const attachPeerConnectionDiagnostics = (connection, label) => {
    const peerConnection = connection?.peerConnection;
    if (!peerConnection) {
        console.warn(`[WebRTC:${label}] RTCPeerConnection is not available.`);
        return () => {};
    }

    const listeners = {
        connectionstatechange: () => logState(label, "connection-state", {
            state: peerConnection.connectionState
        }),
        iceconnectionstatechange: () => logState(label, "ice-connection-state", {
            state: peerConnection.iceConnectionState
        }),
        icegatheringstatechange: () => logState(label, "ice-gathering-state", {
            state: peerConnection.iceGatheringState
        }),
        signalingstatechange: () => logState(label, "signaling-state", {
            state: peerConnection.signalingState
        }),
        icecandidateerror: (event) => console.error(`[WebRTC:${label}] ICE candidate error`, {
            errorCode: event.errorCode,
            errorText: event.errorText,
            url: event.url
        })
    };

    Object.entries(listeners).forEach(([eventName, listener]) => {
        peerConnection.addEventListener(eventName, listener);
    });

    logState(label, "diagnostics-attached", {
        connectionState: peerConnection.connectionState,
        iceConnectionState: peerConnection.iceConnectionState,
        iceGatheringState: peerConnection.iceGatheringState
    });

    return () => {
        Object.entries(listeners).forEach(([eventName, listener]) => {
            peerConnection.removeEventListener(eventName, listener);
        });
    };
};

export const createGuardianPeerId = (shareCode) => {
    const randomPart = globalThis.crypto?.randomUUID?.()
        ?? `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    return `share-${shareCode}-guardian-${randomPart}`;
};
