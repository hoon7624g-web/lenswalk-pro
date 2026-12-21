# Lenswalk Pro · AI 웹 판독성 & 에이전트 A/B 실증 랩 (WebforAI)

기존 웹(A)과 **WebforAI 최적화 웹(B)**의 AI 판독 속도, 입력 토큰 비용, 핵심 사실 매몰 깊이(Burial Depth), Schema.org JSON-LD 완결성, 시각 인식(Computer-Use) 부하를 한 화면에서 실시간 A/B로 비교·증명하는 인터랙티브 웹 애플리케이션입니다.

## 주요 고도화 기능
1. **5대 통합 분석 렌즈 (`?mode=cockpit|agent|llm|read|vision`)**
   - **⚡ 통합 비교 (Cockpit)**: 시각 스캔(A) + WebforAI 4탭 구조화 아키텍처(B) + AI 근거 답변 + 매몰 위치 맵 + 토큰/감사 요약 통합 뷰
   - **🤖 AI 에이전트**: 동일 검색 필터·마감 시각 계산 검증·오안내 위험 진단 + **고객 질문 4종 일괄 벤치마크**
   - **🧮 LLM 토큰·비용**: GPT-5/4o(`o200k_base`), GPT-4(`cl100k_base`), Claude Sonnet 5.5, Gemini, Vision 타일 토큰 비교 + **월간 AI 방문 규모별 비용 절감 시뮬레이터 (USD/KRW)**
   - **🔍 기계 판독성**: 10대 핵심 사실 추출 위치(`§ID`) 대조 + **8축 AI 기술 준비도 감사** + **WebforAI 코드(JSON-LD · Semantic Markdown · `llms.txt`) 자동 생성 & 1-Click 복사/저장**
   - **👁️ 시각 인식**: 뷰포트별 Computer-Use 시각 스캔, 인식 박스 오버레이, Vision 토큰 누적 카운터, 실시간 페이지 캡처(Jina Pageshot / Microlink) 및 CSV 내보내기
2. **🎬 발표·녹화용 자동 시연 모드**: 클릭 1회로 A(기존 웹) vs B(WebforAI)의 실시간 레이스를 동기화 시연 + 전체 화면(`F`) + 경영진 PDF 리포트 인쇄
3. **업종별 즉시 시연 프리셋 + 임의 공개 URL 실시간 분석**: 더 그레이트 홍연(조선 팰리스 실측 캡처), 여행사 패키지, 병의원, 지자체 관광 프리셋 및 실시간 URL 입력(`+ B 주소 지정` 지원)

## 로컬 실행 & 배포
- 정적 ESM 구조로 별도 빌드 없이 즉시 동작합니다:
  ```bash
  npx serve .
  ```
- **GitHub Pages**: 루트 정적 배포 지원 (`.nojekyll` 포함)
- **Vercel**: `vercel.json` 및 CORS-free 서버리스 프록시(`api/fetch.js`) 포함 — Vercel에서 Import 시 자동 활성화됩니다.
