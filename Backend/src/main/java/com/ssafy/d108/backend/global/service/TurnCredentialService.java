package com.ssafy.d108.backend.global.service;

import com.ssafy.d108.backend.global.dto.IceConfigResponse;
import com.ssafy.d108.backend.global.dto.IceConfigResponse.IceServer;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.UUID;

@Slf4j
@Service
public class TurnCredentialService {

    private static final String HMAC_SHA1 = "HmacSHA1";

    @Value("${turn.stun-urls:stun:stun.l.google.com:19302}")
    private String stunUrls;

    @Value("${turn.urls:}")
    private String turnUrls;

    @Value("${turn.shared-secret:}")
    private String turnSharedSecret;

    @Value("${turn.credential-ttl-seconds:300}")
    private long credentialTtlSeconds;

    public IceConfigResponse createIceConfig() {
        List<IceServer> iceServers = new ArrayList<>();
        List<String> configuredStunUrls = splitUrls(stunUrls);

        if (!configuredStunUrls.isEmpty()) {
            iceServers.add(new IceServer(configuredStunUrls, null, null));
        }

        List<String> configuredTurnUrls = splitUrls(turnUrls);
        if (configuredTurnUrls.isEmpty() || turnSharedSecret.isBlank()) {
            log.warn("TURN is not configured. WebRTC will use direct/STUN candidates only.");
            return new IceConfigResponse(iceServers, "all", 0);
        }

        long safeTtlSeconds = Math.max(credentialTtlSeconds, 60);
        String username = (Instant.now().getEpochSecond() + safeTtlSeconds) + ":" + UUID.randomUUID();
        String credential = createCredential(username);

        iceServers.add(new IceServer(configuredTurnUrls, username, credential));
        return new IceConfigResponse(iceServers, "all", safeTtlSeconds);
    }

    private String createCredential(String username) {
        try {
            Mac mac = Mac.getInstance(HMAC_SHA1);
            mac.init(new SecretKeySpec(turnSharedSecret.getBytes(StandardCharsets.UTF_8), HMAC_SHA1));
            return Base64.getEncoder().encodeToString(mac.doFinal(username.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException("Failed to create TURN credential", e);
        }
    }

    private List<String> splitUrls(String value) {
        if (value == null || value.isBlank()) {
            return List.of();
        }

        return List.of(value.split(",")).stream()
                .map(String::trim)
                .filter(url -> !url.isBlank())
                .toList();
    }
}
