# 우리둘 ♡
부부 두 명만 사용하는 모바일 중심 PWA. 따뜻한 크림·로즈 디자인, 공유 가계부, 공동/개인 스케줄러와 Google Calendar 연동, 체크리스트/일반 메모.

## 1. 먼저 디자인 테스트하기 (계정 없이)
이 ZIP을 풀고 index.html을 열면 미리보기로 시작합니다. 입력한 테스트 자료는 해당 브라우저의 로컬 저장소에만 남습니다. 실제 데이터를 넣지 마세요. 정식 모드에 미리보기 기록이 이관되지 않습니다.
PC의 로컬 서버로 볼 수도 있습니다:
`python -m http.server 8000` 실행 → http://localhost:8000/

## 2. Supabase: 두 명만 접근할 수 있게 설정
1. https://supabase.com/dashboard → 새 프로젝트 생성.
2. SQL Editor → New query → schema.sql 전체 복사 → Run.
3. Authentication → Users → Add user에서 아내/남편 각자의 이메일과 비밀번호로 2개 계정을 생성하고 이메일 확인(대시보드의 자동 확인 기능 또는 이메일 확인)을 완료합니다.
4. 두 계정 각각의 ID(UUID)를 복사합니다. SQL Editor에서 아래 예시의 두 UUID를 실제 값으로 교체하고 실행합니다. 이 명령은 GitHub에 올리지 않습니다.
   ```sql
   insert into public.duet_members (user_id,slot) values
     ('아내의 실제 UUID','wife'),
     ('남편의 실제 UUID','husband');
   ```
5. Authentication 설정에서 새 사용자 가입 허용(Allow new users to sign up)을 끕니다. RLS 허용 목록에 등록된 두 계정만 데이터를 볼 수 있습니다.
6. 프로젝트의 Connect 또는 Settings → API Keys에서 Project URL 및 **publishable key**(sb_publishable_...; 기존 anon key도 사용 가능)를 확인합니다.
7. config.js의 supabaseUrl과 supabasePublishableKey에 입력합니다. names는 필요하면 별칭으로 변경하세요. **비밀번호, secret key, service_role key는 절대 입력하지 마세요.**

## 3. GitHub Pages
1. https://github.com/new 에서 새 저장소(예: our-duet)를 만듭니다. GitHub Free라면 public 저장소로 Pages를 사용할 수 있습니다. 저장소와 웹 주소가 공개되어도 실제 데이터는 Supabase RLS로 보호됩니다.
2. ZIP 내부의 파일들(index.html, app.js, style.css, config.js, manifest.webmanifest, sw.js, icons 폴더, .nojekyll)을 업로드합니다. ZIP 그 자체나 our-duet 폴더를 통째로 한 단계 아래에 올리지 말고, index.html이 저장소 최상단에 있도록 합니다.
3. Settings → Pages → Build and deployment → Deploy from a branch → main → /(root) → Save.
4. 생성된 URL을 두 사람의 iPhone Safari에서 열어 각자 계정으로 로그인합니다. Safari 공유 버튼 → 홈 화면에 추가.
5. 데이터 보안 검사: 두 계정에서 공동 일정, 가계부 및 메모가 공유되는지 확인합니다. 비공개 일정은 만든 계정에서만 보이는지 확인합니다. 가입되지 않은 다른 계정이나 로그아웃 상태에서 데이터가 나오지 않아야 합니다. 설정 파일/저장소에는 운영 자료나 관리자 비밀 키를 올리지 않습니다.

## 4. Google Calendar (각자의 개인 Google 기본 캘린더)
Google 계정 연결은 Supabase 로그인과 별도입니다. Google OAuth 웹 앱 자격증명을 만들어야 작동합니다.
1. https://console.cloud.google.com/ → 프로젝트 생성 → APIs & Services에서 Google Calendar API 활성화.
2. Google Auth platform → Branding에서 앱 이름과 지원 이메일을 설정합니다.
3. Audience → External, Testing → Test users에 아내와 남편의 실제 Google 이메일을 추가합니다.
4. Data Access에서 `https://www.googleapis.com/auth/calendar.events.owned` scope를 추가합니다. 본인 소유 캘린더 일정의 조회·쓰기 권한이며 이 앱은 기본(primary) 캘린더만 사용합니다.
5. Clients → Create Client → Web application. Authorized JavaScript origins에는 GitHub Pages 주소의 **origin만** 등록합니다. 예: `https://username.github.io` (경로 /our-duet/는 넣지 않음). Redirect URI는 이 토큰 방식에서 필요하지 않습니다. 개발용이면 `http://localhost:8000`도 등록할 수 있습니다.
6. 발급된 **Client ID**를 config.js의 googleClientId에 입력 후 GitHub에 커밋합니다. Client Secret은 절대 넣지 않습니다.
7. 앱 일정 → Google 연결하기 → 각자의 Google 계정을 선택하고 권한에 동의합니다. 캘린더에 Google 일정이 표시됩니다. 일정 추가에서 "Google 캘린더 (내 계정)"을 선택하면 Google 기본 캘린더에 직접 생성됩니다. Google 일정을 눌러 편집하거나 삭제할 수 있습니다. 읽기 전용인 일정은 열람만 가능하며 반복 일정의 수정은 선택한 회차에 한정됩니다.
8. Google 토큰은 브라우저 메모리에서만 사용합니다. 페이지 새로고침/토큰 만료 후 다시 연결해야 할 수 있습니다. 두 Google 계정의 일정은 서로에게 공유하거나 Supabase로 복제하지 않습니다. Google 권한 설정 및 계정 선택은 사용자가 직접 수행합니다.

Google OAuth 앱 테스트 모드에서는 경고 화면이나 재동의가 필요할 수 있습니다. iOS 홈 화면 앱에서 Google 로그인 팝업이 제대로 작동하지 않으면 같은 앱의 Safari 주소로 접속하여 연결하세요(브라우저 세션은 별개일 수 있습니다).

## 기능
- 달력: 월간 보기, 날짜 선택, 공동/내 개인/Google 필터, 기간 일정, 반복 일정, 내 일정(공유)과 개인 일정(비공개).
- 가계부: 공동 수입·지출, 분류, 결제수단, 예산·카테고리 통계, 월별 조회, 고정지출/수입의 월 반복. 매월 말일을 넘는 반복 거래는 해당 월의 말일에 표시. 반복 원본 수정·삭제는 모든 발생분에 반영되므로 개별 월별 예외 처리는 지원하지 않습니다.
- 메모: 일반 메모, 공유 체크리스트, 고정, 수정/삭제.
- 동기화: Supabase 실시간 변경 및 20초 간격 재조회(포커스 시 재조회). 동시 편집은 마지막 저장이 반영되는 방식입니다. 인터넷 연결이 필요하며 오프라인에서 공유 데이터의 조회·편집은 지원하지 않습니다. 서비스 워커는 공개 앱 파일만 캐싱합니다.
- 일정에는 별도 푸시알림이 없습니다. 앱 반복 일정은 하루짜리 반복만 지원합니다. Google은 기본 캘린더만 지원하며 Google에서 만든 일정을 상대방에게 공개하려면 공동 일정으로 별도 작성하세요.
- 새 앱 버전 설치 후 이전 파일이 남아 보이면 화면을 새로고침하거나 홈 화면 앱을 다시 열어 보세요.

## 공식 문서
- GitHub Pages: https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site
- Supabase API keys: https://supabase.com/docs/guides/getting-started/api-keys
- Supabase Realtime: https://supabase.com/docs/guides/realtime/postgres-changes
- Google OAuth 토큰 방식: https://developers.google.com/identity/oauth2/web/guides/use-token-model
- Google 권한: https://developers.google.com/workspace/calendar/api/auth
- Google 동의 화면: https://developers.google.com/workspace/guides/configure-oauth-consent
