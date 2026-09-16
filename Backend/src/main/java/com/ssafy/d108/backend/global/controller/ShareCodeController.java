package com.ssafy.d108.backend.global.controller;

import com.ssafy.d108.backend.global.dto.IceConfigResponse;
import com.ssafy.d108.backend.global.service.ShareCodeService;
import com.ssafy.d108.backend.global.service.TurnCredentialService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.http.CacheControl;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@Slf4j
@RestController
@RequestMapping("/share")
@RequiredArgsConstructor
@CrossOrigin(origins = "*", allowedHeaders = "*")
public class ShareCodeController {

    private final ShareCodeService shareCodeService;
    private final TurnCredentialService turnCredentialService;

    /**
     * 공유 코드 생성 (A형 User용)
     */
    @PostMapping("/code")
    public ResponseEntity<Map<String, String>> createShareCode() {
        // Session ID is strictly not needed for PeerJS flow, but we can store "valid"
        // or user IP/ID
        String code = shareCodeService.generateShareCode("valid");
        return ResponseEntity.ok(Map.of("code", code));
    }

    /**
     * 공유 코드 검증 (S형 Guardian용)
     */
    @GetMapping("/code/{code}")
    public ResponseEntity<Map<String, Object>> validateShareCode(@PathVariable String code) {
        String value = shareCodeService.getSessionId(code);

        if (value != null) {
            return ResponseEntity.ok(Map.of("valid", true, "message", "Valid code"));
        } else {
            return ResponseEntity.status(404).body(Map.of("valid", false, "message", "Invalid or expired code"));
        }
    }

    /**
     * 유효한 공유 코드에 대해 WebRTC ICE 서버 구성을 발급합니다.
     * TURN이 설정된 환경에서는 coturn REST API 방식의 단기 자격증명을 반환합니다.
     */
    @GetMapping("/ice-config/{code}")
    public ResponseEntity<?> getIceConfig(@PathVariable String code) {
        if (shareCodeService.getSessionId(code) == null) {
            return ResponseEntity.status(404)
                    .body(Map.of("message", "Invalid or expired code"));
        }

        IceConfigResponse response = turnCredentialService.createIceConfig();
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(response);
    }
}
