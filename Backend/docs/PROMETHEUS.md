# Prometheus Monitoring Guide

HEARBE 백엔드 애플리케이션에 Prometheus 메트릭 모니터링을 적용하는 가이드입니다.

---

## 📋 목차

1. [Prometheus란?](#prometheus란)
2. [왜 Prometheus를 적용하는가?](#왜-prometheus를-적용하는가)
3. [적용 전후 비교](#적용-전후-비교)
4. [적용 방법](#적용-방법)
5. [활용 예시](#활용-예시)
6. [주의사항](#주의사항)

---

## Prometheus란?

**Prometheus**는 시스템의 성능 지표(메트릭)를 수집하고 모니터링하는 오픈소스 도구입니다.

### 핵심 개념

| 개념 | 설명 | 예시 |
|------|------|------|
| **메트릭** | 숫자로 표현되는 성능 지표 | CPU 사용률, 메모리 사용량, API 응답시간 |
| **수집(Scrape)** | 주기적으로 메트릭 데이터를 가져오는 행위 | 15초마다 `/actuator/prometheus` 호출 |
| **시계열 데이터** | 시간에 따른 데이터 변화 | 14:00=50%, 14:01=55%, 14:02=60% |
| **라벨** | 메트릭을 분류하는 태그 | `method="POST"`, `endpoint="/api/login"` |

### Loki vs Prometheus

현재 프로젝트에는 **Loki**(로그 수집)만 있고, **Prometheus**(메트릭 수집)는 없습니다.

| | **Loki** | **Prometheus** |
|---|---|---|
| **수집 대상** | 📝 로그 (텍스트) | 📊 메트릭 (숫자) |
| **예시** | `ERROR: DB 연결 실패` | `cpu_usage=75%` |
| **질문** | "왜 에러가 났지?" | "시스템이 정상인가?" |
| **용도** | 디버깅, 에러 추적 | 성능 모니터링, 알림 |
| **검색** | 키워드 검색 | 수치 기반 필터링 |

**결론:** 둘 다 필요! Loki는 "원인 분석", Prometheus는 "상태 감시"

---

## 왜 Prometheus를 적용하는가?

### 1. 실시간 성능 모니터링

**문제 상황:**
- 사용자가 "서버가 느려요"라고 할 때 원인 파악이 어려움
- 로그만으로는 CPU/메모리 사용량을 알 수 없음

**Prometheus 적용 후:**
```
→ Grafana 대시보드에서 실시간 확인
  - CPU: 85% (높음!)
  - 메모리: 90% (위험!)
  - DB 커넥션: 20/20 (풀 점유!)
→ 즉시 스케일업 또는 최적화 필요 판단
```

### 2. 프로액티브(사전 예방) 알림

**문제 상황:**
- 서버가 다운된 후에야 알게 됨
- 새벽에 장애 발생 시 대응 지연

**Prometheus 적용 후:**
```yaml
# 알림 규칙 예시
- alert: HighMemoryUsage
  expr: jvm_memory_used_bytes / jvm_memory_max_bytes > 0.8
  for: 5m
  annotations:
    summary: "메모리 사용률 80% 초과!"
    
→ Slack/이메일로 즉시 알림
→ 서버 다운 전에 미리 조치
```

### 3. 병목 구간 식별

**문제 상황:**
- API 응답이 느린데 어디가 문제인지 모름

**Prometheus 적용 후:**
```
http_request_duration_seconds{endpoint="/api/orders"}
→ 평균 응답시간: 2.5초 (너무 느림!)
→ 해당 API의 DB 쿼리 최적화 필요
```

### 4. 비즈니스 메트릭 추적

**예시:**
```java
@Service
public class OrderService {
    private final Counter orderCounter = Counter.builder("orders_total")
        .description("총 주문 건수")
        .tag("status", "success")
        .register(registry);
    
    public void createOrder(Order order) {
        // 주문 처리 로직
        orderCounter.increment();  // 카운터 증가
    }
}
```

**활용:**
- 실시간 주문 건수 모니터링
- 시간대별 트래픽 분석
- A/B 테스트 결과 측정

### 5. SLA(서비스 수준 협약) 준수

**예시:**
- "API 응답시간 99%가 300ms 이하여야 함"
- Prometheus로 실제 달성률 측정 가능

---

## 적용 전후 비교

### Before (현재 상태)

**모니터링 방식:**
```bash
# 서버 상태 확인
docker stats hearbe-backend

# 로그 확인
docker logs -f hearbe-backend

# Grafana로 로그 검색
{job="hearbe-backend"} |= "ERROR"
```

**한계점:**
- ❌ 히스토리 추적 어려움 (docker stats는 현재만)
- ❌ 알림 불가능
- ❌ API별 성능 측정 불가
- ❌ 비즈니스 지표 추적 불가
- ❌ 대시보드 시각화 제한적

### After (Prometheus 적용 후)

**모니터링 방식:**
```
Grafana 대시보드 (http://localhost:3000)
┌─────────────────────────────────────┐
│ CPU Usage         Memory Usage       │
│   75% ████████░░      512MB/1GB      │
├─────────────────────────────────────┤
│ API Response Time (Last 1 hour)     │
│ [그래프: /api/login → 평균 150ms]   │
├─────────────────────────────────────┤
│ Database Connections                │
│ Active: 5/20                        │
└─────────────────────────────────────┘
```

**개선점:**
- ✅ 시간별 트렌드 추적
- ✅ 임계값 초과 시 자동 알림
- ✅ 엔드포인트별 성능 측정
- ✅ 커스텀 비즈니스 메트릭
- ✅ 한눈에 보는 대시보드

---

## 적용 방법

### 1단계: 의존성 추가

**파일:** `Backend/build.gradle`

```gradle
dependencies {
    // 기존 (이미 있음)
    implementation 'org.springframework.boot:spring-boot-starter-actuator'
    
    // 추가 필요 ⭐
    implementation 'io.micrometer:micrometer-registry-prometheus'
}
```

### 2단계: Actuator 설정

**파일:** `Backend/src/main/resources/application.properties`

```properties
# Prometheus 메트릭 엔드포인트 노출
management.endpoints.web.exposure.include=health,info,prometheus
management.metrics.export.prometheus.enabled=true
management.endpoint.prometheus.enabled=true

# (선택) 상세 메트릭 활성화
management.metrics.distribution.percentiles-histogram.http.server.requests=true
```

**확인:**
```bash
# 서버 재시작 후
curl http://localhost:8080/actuator/prometheus

# 출력 예시:
# HELP jvm_memory_used_bytes The amount of used memory
# TYPE jvm_memory_used_bytes gauge
jvm_memory_used_bytes{area="heap",id="PS Eden Space",} 1.23456789E8
```

### 3단계: Prometheus 설정 파일 생성

**파일:** `Backend/prometheus.yml` (새로 생성)

```yaml
global:
  scrape_interval: 15s      # 15초마다 메트릭 수집
  evaluation_interval: 15s  # 15초마다 알림 규칙 평가

scrape_configs:
  - job_name: 'hearbe-backend'
    metrics_path: '/actuator/prometheus'
    static_configs:
      - targets: ['hearbe-backend:8080']  # Docker 내부 네트워크
```

### 4단계: Docker Compose 수정

**파일:** `Backend/docker-compose.yml`

**추가할 서비스:**
```yaml
services:
  # ... 기존 서비스들 ...

  prometheus:
    image: prom/prometheus:latest
    container_name: hearbe-prometheus
    ports:
      - "9090:9090"  # Prometheus UI
    volumes:
      - ./prometheus.yml:/etc/prometheus/prometheus.yml
      - prometheus_data:/prometheus
    command:
      - '--config.file=/etc/prometheus/prometheus.yml'
      - '--storage.tsdb.path=/prometheus'
    depends_on:
      - hearbe-backend
    restart: unless-stopped

volumes:
  # ... 기존 volumes ...
  prometheus_data:  # 추가
```

### 5단계: 배포

```bash
# 1. Gradle 빌드 (의존성 다운로드)
cd Backend
./gradlew build

# 2. Docker Compose 재시작
docker-compose down
docker-compose up -d --build

# 3. 메트릭 엔드포인트 확인
curl http://localhost:8080/actuator/prometheus

# 4. Prometheus UI 확인
# 브라우저: http://localhost:9090
# Status → Targets → hearbe-backend 상태가 UP인지 확인
```

### 6단계: Grafana 데이터 소스 추가

```
1. Grafana 접속: http://localhost:3000
2. 로그인: admin / admin
3. Configuration → Data Sources → Add data source
4. Prometheus 선택
5. URL: http://prometheus:9090  (Docker 네트워크 내부)
6. Save & Test → "Data source is working" 확인
```

### 7단계: 대시보드 추가 (선택)

**방법 1: 사전 제작 대시보드 Import**
```
1. Grafana → Dashboards → Import
2. Dashboard ID 입력: 4701  (JVM Micrometer)
3. Prometheus 데이터 소스 선택
4. Import
```

**방법 2: 직접 패널 제작**
```
1. Create → Dashboard → Add Panel
2. Query:
   rate(http_server_requests_seconds_count[1m])
3. Title: "API 요청 수 (분당)"
```

---

## 활용 예시

### 1. 기본 시스템 메트릭

**JVM 메모리 사용량:**
```promql
jvm_memory_used_bytes{area="heap"}
```

**CPU 사용률 (프로세스):**
```promql
process_cpu_usage
```

**HTTP 요청 수 (분당):**
```promql
rate(http_server_requests_seconds_count[1m])
```

**HTTP 응답시간 (95th percentile):**
```promql
histogram_quantile(0.95, 
  sum(rate(http_server_requests_seconds_bucket[5m])) by (le, uri)
)
```

### 2. 데이터베이스 메트릭

**활성 DB 커넥션:**
```promql
hikaricp_connections_active{pool="HikariPool-1"}
```

**커넥션 풀 사용률:**
```promql
hikaricp_connections_active / hikaricp_connections_max * 100
```

### 3. 커스텀 비즈니스 메트릭 추가

**예시: 회원가입 수 측정**

```java
import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import org.springframework.stereotype.Service;

@Service
public class UserService {
    
    private final Counter signupCounter;
    
    public UserService(MeterRegistry registry) {
        this.signupCounter = Counter.builder("user_signup_total")
            .description("총 회원가입 수")
            .tag("status", "success")
            .register(registry);
    }
    
    public void registerUser(UserRequest request) {
        // 회원가입 로직
        userRepository.save(user);
        
        // 메트릭 증가
        signupCounter.increment();
    }
}
```

**Grafana 쿼리:**
```promql
# 시간당 회원가입 수
rate(user_signup_total[1h])

# 누적 회원가입 수
user_signup_total
```

### 4. 알림 규칙 (선택)

**파일:** `Backend/prometheus-alerts.yml` (새로 생성)

```yaml
groups:
  - name: hearbe-alerts
    interval: 30s
    rules:
      # 메모리 사용률 80% 초과
      - alert: HighMemoryUsage
        expr: jvm_memory_used_bytes / jvm_memory_max_bytes > 0.8
        for: 5m
        labels:
          severity: warning
        annotations:
          summary: "메모리 사용률 80% 초과"
          description: "현재 메모리 사용률: {{ $value }}%"
      
      # API 응답시간 1초 초과
      - alert: SlowAPIResponse
        expr: histogram_quantile(0.95, sum(rate(http_server_requests_seconds_bucket[5m])) by (le, uri)) > 1
        for: 5m
        labels:
          severity: critical
        annotations:
          summary: "API 응답시간 1초 초과"
          description: "{{ $labels.uri }} 95th percentile: {{ $value }}s"
      
      # DB 커넥션 풀 90% 사용
      - alert: DatabaseConnectionPoolNearFull
        expr: hikaricp_connections_active / hikaricp_connections_max > 0.9
        for: 3m
        labels:
          severity: warning
        annotations:
          summary: "DB 커넥션 풀 90% 사용 중"
```

**prometheus.yml에 알림 규칙 추가:**
```yaml
rule_files:
  - '/etc/prometheus/prometheus-alerts.yml'
```

---

## 주요 메트릭 설명

### Spring Boot Actuator가 자동으로 제공하는 메트릭

| 메트릭 | 설명 | 예시 쿼리 |
|--------|------|-----------|
| `jvm_memory_used_bytes` | JVM 메모리 사용량 | `jvm_memory_used_bytes{area="heap"}` |
| `jvm_threads_live` | 활성 스레드 수 | `jvm_threads_live` |
| `process_cpu_usage` | CPU 사용률 | `process_cpu_usage * 100` |
| `http_server_requests_seconds` | HTTP 요청 응답시간 | `rate(http_server_requests_seconds_count[1m])` |
| `hikaricp_connections_active` | DB 커넥션 (HikariCP) | `hikaricp_connections_active` |
| `logback_events_total` | 로그 레벨별 이벤트 수 | `logback_events_total{level="error"}` |

---

## 주의사항

### 1. 성능 영향

> [!WARNING]
> **메트릭 수집의 오버헤드**
> - Prometheus 메트릭 수집은 CPU와 메모리를 약간 사용합니다
> - 일반적으로 **전체 성능의 1-3% 미만** 영향
> - 운영 환경에서도 안전하게 사용 가능

### 2. 보안

> [!CAUTION]
> **Actuator 엔드포인트 보안**
> - `/actuator/prometheus`는 민감한 정보 포함 가능
> - **운영 환경에서는 반드시 인증/방화벽 설정 필요**

**보안 설정 예시:**
```properties
# 운영 환경 (application-prod.properties)
management.endpoints.web.exposure.include=health,prometheus
management.server.port=9091  # 다른 포트 사용
management.server.address=127.0.0.1  # 로컬호스트만 허용
```

또는 Spring Security로 보호:
```java
@Configuration
public class ActuatorSecurityConfig {
    @Bean
    public SecurityFilterChain actuatorSecurity(HttpSecurity http) {
        http.requestMatcher(EndpointRequest.toAnyEndpoint())
            .authorizeRequests().anyRequest().hasRole("ACTUATOR");
        return http.build();
    }
}
```

### 3. 스토리지 관리

> [!TIP]
> **메트릭 데이터 보관 기간**
> - Prometheus는 기본적으로 **15일**치 데이터 보관
> - 디스크 공간 부족 시 자동으로 오래된 데이터 삭제

**보존 기간 변경:**
```yaml
# prometheus.yml
command:
  - '--storage.tsdb.retention.time=30d'  # 30일
  - '--storage.tsdb.retention.size=10GB' # 또는 크기 제한
```

### 4. 카디널리티 폭발 주의

> [!WARNING]
> **너무 많은 라벨 사용 금지**
> - 라벨 값이 무한히 증가하는 메트릭은 메모리 초과 유발
> - 예: 사용자 ID, 이메일을 라벨로 사용 ❌

**잘못된 예시:**
```java
// ❌ 사용자마다 다른 메트릭 생성 (카디널리티 폭발)
Counter.builder("login_total")
    .tag("user_email", user.getEmail())  // 수백만 개 메트릭 생성!
    .register(registry);
```

**올바른 예시:**
```java
// ✅ 제한된 라벨 값 사용
Counter.builder("login_total")
    .tag("status", "success")  // success/failure 2가지만
    .register(registry);
```

---

## 트러블슈팅

### Prometheus가 메트릭 수집 못함 (Targets DOWN)

**증상:**
- Prometheus UI → Status → Targets → `hearbe-backend` 상태가 **DOWN**

**원인 1:** 백엔드 서버가 실행 안 됨
```bash
docker ps | grep hearbe-backend
# 없으면 → docker-compose up -d --build
```

**원인 2:** 엔드포인트 설정 안 됨
```bash
curl http://localhost:8080/actuator/prometheus
# 404 에러 → application.properties 설정 확인
```

**원인 3:** 네트워크 문제
```bash
# Prometheus 컨테이너에서 백엔드 접속 테스트
docker exec hearbe-prometheus wget -qO- http://hearbe-backend:8080/actuator/prometheus
```

### Grafana에서 데이터 안 보임

**원인 1:** 데이터 소스 URL 잘못됨
- `http://localhost:9090` ❌ (Grafana 컨테이너 내부에서 localhost는 자신)
- `http://prometheus:9090` ✅ (Docker 네트워크 이름 사용)

**원인 2:** 쿼리 문법 오류
```promql
# 잘못된 쿼리
jvm_memory_used  # 메트릭 이름 오타

# 올바른 쿼리
jvm_memory_used_bytes{area="heap"}
```

---

## 다음 단계

### 1. 기본 대시보드 구축
- JVM 메트릭 패널
- HTTP 요청/응답 패널
- DB 커넥션 패널

### 2. 알림 설정
- Alertmanager 설정
- Slack/이메일 연동

### 3. 비즈니스 메트릭 추가
- 회원가입/로그인 추적
- 주문/결제 성공률
- API 사용 통계

### 4. 장기 스토리지 (선택)
- Thanos/Cortex로 장기 보관
- S3/GCS에 메트릭 백업

---

## 참고 자료

- [Prometheus 공식 문서](https://prometheus.io/docs/)
- [Spring Boot Actuator Metrics](https://docs.spring.io/spring-boot/docs/current/reference/html/actuator.html#actuator.metrics)
- [Micrometer 문서](https://micrometer.io/docs)
- [Grafana Dashboards](https://grafana.com/grafana/dashboards/)
