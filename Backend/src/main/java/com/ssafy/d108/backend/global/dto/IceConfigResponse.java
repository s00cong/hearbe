package com.ssafy.d108.backend.global.dto;

import java.util.List;

public record IceConfigResponse(
        List<IceServer> iceServers,
        String iceTransportPolicy,
        long credentialTtlSeconds) {

    public record IceServer(
            List<String> urls,
            String username,
            String credential) {
    }
}
