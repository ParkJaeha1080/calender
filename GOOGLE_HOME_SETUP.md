# Google Home / Nest Hub 연동

이 기능은 사이트의 일정과 사용자의 Google 기본 캘린더를 동기화합니다. Google Home 및 Nest Hub는 사이트를 직접 실행하는 대신, Google 계정에 연결된 Google Calendar를 읽습니다.

## 설정 순서

1. Supabase SQL Editor에서 `google-calendar-sync.sql` 전체를 실행합니다.
2. Google Cloud 프로젝트에서 Google Calendar API를 활성화합니다.
3. OAuth 클라이언트 ID(Web application)를 만들고 승인된 JavaScript origin에 `https://calender-ten-iota.vercel.app` 및 `https://parkjaeha1080.github.io`를 추가합니다. 실제 접속에 쓰는 사용자 지정 도메인이 있다면 그 origin도 추가합니다. 경로(`/calender/`)는 origin에 넣지 않습니다.
4. OAuth 동의 화면을 설정하고 Google Calendar API를 활성화합니다. 테스트 모드라면 본인 Google 계정을 테스트 사용자로 추가합니다.
5. 사이트 설정의 Google Home 연동 영역에 OAuth Client ID를 입력하고 저장한 뒤 Google 계정 연결을 누릅니다.
6. 동기화 버튼을 눌러 기존 Google 일정과 사이트 일정을 동기화합니다.

OAuth Client ID는 공개 식별자이며 브라우저에 저장됩니다. 액세스 토큰은 브라우저 메모리에만 보관하고 Supabase나 저장소에 저장하지 않습니다. 사이트에서 Google Calendar에 접근하려면 사용자가 직접 권한을 승인해야 합니다.

## Google Home / Nest Hub

Google Home 앱에서 해당 Google 계정과 기기를 연결하고 개인 결과를 켭니다. Nest Hub는 Google Calendar의 일별/주별 일정을 표시합니다. Google Home의 음성 일정 추가는 Google Calendar에 저장되므로, 사이트에서 동기화 버튼을 누르면 사이트에도 가져옵니다.

## 동기화 범위 및 제한

- 기본 Google Calendar의 일정과 사이트에서 로그인한 사용자가 소유한 일정을 동기화합니다.
- 동기화 범위는 현재 기준 과거 6개월부터 미래 1년까지입니다.
- 일정 제목, 설명, 날짜, 시작 시간 및 종일 일정의 기간을 동기화합니다.
- 사이트 일정은 Google Calendar에 기본 1시간 일정으로 생성됩니다(사이트 데이터에 종료 시간이 없기 때문).
- 반복 일정은 사이트에서 개별 날짜별 일정으로 저장된 경우 각각 동기화됩니다.
- 일정 삭제 동기화는 아직 지원하지 않습니다. 한쪽에서 일정을 삭제해도 반대쪽 일정은 자동 삭제되지 않습니다.
- 브라우저에서 동기화를 수동으로 실행해야 합니다. Google Home에서 추가한 일정이 사이트에 즉시 자동 반영되는 것은 아닙니다.
- Google Home의 일정 조회 및 표시 기능은 Google 계정/언어/지역/기기 설정에 따라 달라질 수 있습니다.
