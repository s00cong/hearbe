# WebRTC 연결 안정성 개선

## 배경

단일 노트북의 브라우저 창 두 개에서는 화면 공유가 연결됐지만, 동일한 발표장 Wi-Fi에 연결한 노트북 두 대에서는 보호자 입장 단계가 완료되지 않았다. 당시에는 PeerJS 오류와 ICE 상태를 구분해 보존하는 로그가 없어 원인을 확정하지 못했다.

증상을 기준으로 다음 가능성을 우선 검토한다.

- 발표장 Wi-Fi의 AP/클라이언트 격리
- UDP 차단 또는 운영체제 방화벽
- NAT 환경에서 직접 ICE candidate pair 수립 실패
- TURN 릴레이가 없어 직접 연결 실패 시 사용할 우회 경로가 없음

## 변경 내용

- 유효한 공유 코드에 한해 ICE 서버 설정을 반환하는 API 추가
- coturn `use-auth-secret` 방식의 단기 HMAC-SHA1 자격증명 생성
- TURN 미설정 환경에서는 기존 Google STUN 구성으로 폴백
- 보호자 Peer ID를 세션마다 고유하게 생성해 ID 충돌 방지
- PeerJS, DataConnection, MediaConnection, ICE 상태 진단 로그 추가
- 보호자 연결에 15초 타임아웃과 재시도 가능한 정리 처리 추가
- 새 보호자 연결 시 이전 DataConnection과 MediaConnection 정리

## TURN 설정

TURN 서버는 coturn의 shared-secret 인증을 사용하도록 별도로 배포해야 한다. 백엔드 환경변수는 다음과 같다.

```dotenv
TURN_STUN_URLS=stun:stun.l.google.com:19302
TURN_URLS=turn:turn.example.com:3478?transport=udp,turn:turn.example.com:3478?transport=tcp
TURN_SHARED_SECRET=replace-with-the-same-secret-as-coturn
TURN_CREDENTIAL_TTL_SECONDS=300
```

`TURN_SHARED_SECRET`은 저장소에 커밋하지 않는다. 프론트엔드 번들에도 정적 TURN 비밀번호를 넣지 않는다. 백엔드가 유효한 공유 코드에 대해 짧은 수명의 사용자명과 자격증명을 생성한다.

coturn에는 같은 shared secret과 `use-auth-secret` 설정이 필요하다. NAT 뒤에 배포한다면 공인 IP와 relay port 범위, 방화벽 규칙도 함께 설정한다.

## 검증 순서

아래 항목은 실제 장치와 배포 TURN 서버에서 확인해야 한다.

- [ ] 한 노트북의 브라우저 창 두 개
- [ ] 같은 Wi-Fi의 노트북 두 대
- [ ] 노트북과 모바일 핫스팟
- [ ] 서로 다른 외부 네트워크
- [ ] TURN relay 경로를 강제한 연결
- [ ] 화면 권한 허용·거부
- [ ] 마이크 권한 허용·거부
- [ ] 잘못되거나 만료된 공유 코드
- [ ] 연결 타임아웃 후 재접속
- [ ] 보호자 종료 후 새 보호자 접속

브라우저 콘솔의 `[WebRTC:*]` 로그와 `chrome://webrtc-internals`를 함께 확인한다. PeerServer 접속, DataConnection, MediaConnection, ICE 상태 중 어느 단계에서 실패했는지 구분해 기록한다.

## 현재 한계

코드 수준의 TURN 자격증명 발급과 진단 기능은 추가했지만, 공인 TURN 서버를 배포한 실제 다중 기기 검증은 별도로 수행해야 한다. 검증을 완료하기 전에는 과거 연결 실패가 해결됐다고 주장하지 않는다.
