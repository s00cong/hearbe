package com.ssafy.d108.backend.global.service;

import com.ssafy.d108.backend.global.dto.IceConfigResponse;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class TurnCredentialServiceTest {

    @Test
    void createsShortLivedTurnCredentialWhenConfigured() {
        TurnCredentialService service = new TurnCredentialService();
        ReflectionTestUtils.setField(service, "stunUrls", "stun:stun.example.com:3478");
        ReflectionTestUtils.setField(service, "turnUrls",
                "turn:turn.example.com:3478?transport=udp,turn:turn.example.com:3478?transport=tcp");
        ReflectionTestUtils.setField(service, "turnSharedSecret", "test-shared-secret");
        ReflectionTestUtils.setField(service, "credentialTtlSeconds", 600L);

        IceConfigResponse response = service.createIceConfig();

        assertEquals(2, response.iceServers().size());
        assertEquals(600L, response.credentialTtlSeconds());
        assertEquals("all", response.iceTransportPolicy());
        assertEquals(2, response.iceServers().get(1).urls().size());
        assertNotNull(response.iceServers().get(1).username());
        assertFalse(response.iceServers().get(1).credential().isBlank());
        assertTrue(response.iceServers().get(1).username().contains(":"));
    }

    @Test
    void fallsBackToStunOnlyWhenTurnIsNotConfigured() {
        TurnCredentialService service = new TurnCredentialService();
        ReflectionTestUtils.setField(service, "stunUrls", "stun:stun.example.com:3478");
        ReflectionTestUtils.setField(service, "turnUrls", "");
        ReflectionTestUtils.setField(service, "turnSharedSecret", "");
        ReflectionTestUtils.setField(service, "credentialTtlSeconds", 600L);

        IceConfigResponse response = service.createIceConfig();

        assertEquals(1, response.iceServers().size());
        assertEquals(0L, response.credentialTtlSeconds());
        assertEquals("all", response.iceTransportPolicy());
    }
}
