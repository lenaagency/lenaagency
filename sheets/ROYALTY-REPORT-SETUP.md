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

필드 권한을 바꾼 뒤에는 `sheets/apps-script-royalty-report.gs` 전체를 다시 붙여넣고 **웹앱을 새 버전으로 재배포**해야 합니다. `SCRIPT_SECRET` 은 파일 안의 상수이며 저장소에는 빈 값으로 둡니다. 첫 조회 때 스크립트가 없는 열(계약일, 저작권사, 국가, 출간기한, 계약만료일, Sell-off, 출간일, 초판부수, 재계약여부)을 필요한 탭에 추가합니다. 웹에서 저장하면 그 행이 시트에 써지고, 시트에서 고친 값은 페이지를 다시 열면 바로 읽힙니다. 당기 재고부수는 출판사가 쓸 수 없고 전년도 재고 + 당해 인쇄 − 증정/파기 − 당해 판매로만 계산됩니다. `WRITE_MASTER_STATUS` 는 저장소에서 `false`로 유지합니다. 계약목록 AI·AJ 기록은 대표님 승인 후 별도 재배포 때 켭니다.
