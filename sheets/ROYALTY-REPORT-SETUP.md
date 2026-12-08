# 인세보고 시트 연결

데이터: Google Sheet `LENA 인세보고`  
`1a3K2d3omBrCKYiHXPsLYPgNqTXaRHyBBuTcSScB1RYw`  
탭: publishers, contracts, issues, README

사이트는 이 시트를 공개 CSV로 읽지 않습니다. Apps Script 웹앱이 시크릿으로만 읽고 씁니다.  
출판사 화면은 서버가 `publisher_id`로 걸러 내려줍니다.

## 사람이 할 일

1. [LENA 인세보고](https://docs.google.com/spreadsheets/d/1a3K2d3omBrCKYiHXPsLYPgNqTXaRHyBBuTcSScB1RYw/edit) → 확장 프로그램 → Apps Script
2. `sheets/apps-script-royalty-report.gs` 전체를 붙여넣고 저장
3. 스크립트 안의 `SCRIPT_SECRET` 을 긴 임의 문자열로 바꿈 (저장소에 넣지 말 것)
4. 배포 → 새 배포 → 웹 앱  
   - 실행: 나  
   - 액세스: 모든 사용자
5. Vercel 프로젝트 `lenaagency` Production 환경변수  
   - `ROYALTY_REPORT_SCRIPT_URL` = 웹앱 `/exec` URL  
   - `ROYALTY_REPORT_SCRIPT_SECRET` = 3번의 같은 문자열  
   - 관리자 로그인은 기존 `ROYALTY_ADMIN_EMAIL` / `ROYALTY_ADMIN_PASSWORD`
6. 배포 후 관리자로 `/royalties` → 계정 탭에서 출판사 아이디·비밀번호 발급  
   비밀번호는 bcrypt 해시가 publishers 탭 `password_hash` 열에만 저장됩니다.

시트에서 계약·이슈를 고치면 최대 약 60초 안에 웹 목록에 반영됩니다.  
출판사가 입력완료하면 contracts 탭 `웹입력상태=입력완료`, `웹입력일시`가 채워집니다.
