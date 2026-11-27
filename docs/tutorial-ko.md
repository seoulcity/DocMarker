# Marginalia 시작하기 (처음 쓰는 분을 위한 안내)

이 안내는 컴퓨터에 익숙하지 않은 분도 따라 할 수 있도록 썼습니다. 순서대로 한 번만 하면 되고,
보통 20~30분 걸립니다.

> Marginalia는 Zotero와 제휴하지 않은 독립 프로젝트입니다. Zotero는 Corporation for Digital
> Scholarship의 등록 상표입니다.

## 이걸로 할 수 있는 것

Claude에게 말로 부탁하면 내 컴퓨터의 Zotero 라이브러리를 대신 다룹니다.

- "Week 3 컬렉션 논문들 중 '전이(transfer)'를 정의한 문장을 찾아서 하이라이트해줘"
- "인지 부하 관련해서 최근에 저장한 논문 3편 APA로 인용해줘"
- "다운로드 폴더의 PDF 5개를 '26 Fall/Week 5' 컬렉션에 넣어줘"
- "이 논문들 Optional에서 Week 3로 옮겨줘"

Zotero를 바꾸는 작업(하이라이트, 노트, 태그, 파일 추가 등)은 **매번 Zotero 화면에 뜨는 확인 창에서
내가 허락해야만** 실행됩니다.

![Claude가 하이라이트한 PDF 예시](images/00-hero-highlight.png)

---

## 1. 시작 전에 확인할 것

| 필요한 것 | 설명 |
| --- | --- |
| 컴퓨터 | macOS, Windows, Linux 중 하나. **Zotero와 Claude가 같은 컴퓨터**에 있어야 합니다. |
| Zotero | 7 이상이면 읽기·검색 가능, **10 이상이면 하이라이트·노트·파일 추가까지** 가능 |
| Claude 데스크톱 앱 | 유료 요금제(Pro, Max 등) 계정. 이 플러그인은 **데스크톱 앱의 "Code" 탭**에서 씁니다. |
| Node.js | 플러그인이 내 컴퓨터에서 작은 프로그램을 돌리는 데 필요합니다(무료). |

> **안 되는 곳:** claude.ai 웹사이트, 휴대폰 앱, 클라우드 세션에서는 내 컴퓨터의 Zotero에 닿을 수
> 없어서 동작하지 않습니다.

---

## 2. 설치하기

운영체제에 맞는 부분만 따라 하세요.

### 2-1. Zotero 설치

이미 Zotero를 쓰고 있다면 **업데이트만** 확인하세요. 메뉴에서 `Help → Check for Updates…`
(도움말 → 업데이트 확인)를 누르면 됩니다.

<details open><summary><b>macOS</b></summary>

1. https://www.zotero.org/download/ 에서 **Zotero for Mac**을 내려받습니다.
2. 내려받은 파일을 열고, Zotero 아이콘을 **Applications(응용 프로그램)** 폴더로 끌어다 놓습니다.
3. 응용 프로그램 폴더에서 Zotero를 엽니다. "인터넷에서 다운로드한 앱" 경고가 나오면 **열기**를 누릅니다.

![macOS: Zotero를 응용 프로그램 폴더로 끌어다 놓기](images/01-mac-zotero-install.png)
</details>

<details><summary><b>Windows</b></summary>

1. https://www.zotero.org/download/ 에서 **Zotero for Windows**를 내려받습니다.
2. 내려받은 설치 파일을 실행하고, 설치 위치는 **바꾸지 말고** 그대로 진행합니다.
3. 시작 메뉴에서 Zotero를 엽니다.

![Windows: Zotero 설치 화면](images/01-win-zotero-install.png)
</details>

<details><summary><b>Linux</b></summary>

1. https://www.zotero.org/download/ 의 Linux 안내를 따릅니다.
2. 직접 압축을 푼 경우, 그 폴더 위치를 기억해 두세요(나중에 필요할 수 있습니다).
</details>

### 2-2. Zotero에서 "다른 앱과 통신 허용" 켜기 (필수)

Claude가 Zotero에 접근하려면 이 설정이 켜져 있어야 합니다.

1. 설정 열기
   - **macOS:** 화면 맨 위 메뉴에서 `Zotero → Settings…`(설정)를 누릅니다(단축키 `⌘ ,`).
   - **Windows / Linux:** Zotero 창에서 `Edit → Settings`(편집 → 설정)를 누릅니다.
2. 위쪽(또는 왼쪽)의 **Advanced**(고급)를 누릅니다.
3. **Miscellaneous**(기타) 아래의
   **"Allow other applications on this computer to communicate with Zotero"**에 체크합니다.
4. 체크하면 바로 아래에 `Available at http://localhost:23119/api/`가 보입니다. 그러면 된 것입니다.

> Zotero를 한국어로 쓰고 있다면 메뉴 이름이 한국어로 보일 수 있습니다. 위치는 같습니다.

![Zotero 설정 > 고급 > 다른 앱과 통신 허용 체크](images/02-zotero-allow-apps.png)

### 2-3. Node.js 설치

<details open><summary><b>macOS</b></summary>

1. https://nodejs.org 에 들어가 **LTS**라고 적힌 버튼으로 macOS 설치 파일(.pkg)을 내려받습니다.
2. 설치 파일을 열고 **계속 → 동의 → 설치**를 누릅니다. 맥 비밀번호를 물으면 입력합니다.
</details>

<details><summary><b>Windows</b></summary>

1. https://nodejs.org 에서 **LTS** Windows 설치 파일(.msi)을 내려받습니다.
2. 설치 파일을 실행하고 기본값 그대로 **Next**를 눌러 끝까지 진행합니다.
3. **Claude 데스크톱 앱이 켜져 있었다면 완전히 종료했다가 다시 켭니다.** 그래야 새로 설치한
   Node.js를 찾습니다.
</details>

<details><summary><b>Linux</b></summary>

배포판의 패키지 관리자로 Node.js 18 이상을 설치하거나, https://nodejs.org 의 안내를 따릅니다.
</details>

![nodejs.org의 LTS 내려받기 버튼](images/03-nodejs-lts.png)

> 설치가 됐는지 모르겠다면 다음 단계에서 Claude에게 "node 버전 확인해줘"라고 물어보면 됩니다.

### 2-4. Claude 데스크톱 앱 준비

1. https://claude.ai/download 에서 데스크톱 앱을 설치하고 로그인합니다.
2. 왼쪽 위의 **`</>` 아이콘**(Code)을 누릅니다. 바로 옆 말풍선 아이콘은 일반 채팅이라 플러그인이 동작하지 않습니다.
3. 입력창 아래가 **This computer**(이 컴퓨터)인지 확인합니다. 클라우드 환경에서는 내 컴퓨터의 Zotero에 닿을 수 없습니다.
4. 작업 폴더를 물으면 아무 폴더(예: 문서 폴더)나 골라도 됩니다.

![왼쪽 위 </> 아이콘으로 Code 화면 열기](images/04-claude-code-tab.png)

### 2-5. 플러그인 설치

**방법 A — Claude 플러그인 목록에서 (등재 후, 가장 쉬움)**

1. 입력창 왼쪽의 **+** 버튼 → **Plugins** → **Search plugins**에서 `Marginalia`를 검색합니다.
   (왼쪽 사이드바의 **Plugins**에서 찾아도 됩니다. **Manage plugins**는 설치된 플러그인을 관리하는 곳입니다.)
2. **Marginalia**를 골라 설치합니다.
3. 설치 범위를 물으면 **나(사용자) 전용**을 고릅니다.

또는 웹에서 https://claude.ai/customize/plugins 에 들어가 Marginalia를 추가해도 됩니다.

![+ 버튼 → Plugins 메뉴](images/05-add-plugins-menu.png)
<!-- TODO after directory listing: images/06-plugin-browser-marginalia.png -->

**방법 B — GitHub에서 바로 (목록에 아직 없을 때)**

Claude **입력창**("Describe a task or ask a question")에 아래를 그대로 붙여 넣고 보냅니다.

> ⚠️ 터미널(zsh, PowerShell)에 입력하면 `no such file or directory: /plugin` 같은 오류가 납니다.
> `/`로 시작하는 명령은 Claude 입력창 전용입니다. 터미널에서는 아래 회색 상자의 `claude plugin …`을 씁니다.

```text
/plugin install marginalia --marketplace seoulcity/marginalia-zotero
```

추가해도 되는지 물으면 확인을 누르고, 설치 범위는 **나(사용자) 전용**을 고릅니다.

> 이 방법이 안 되면 터미널에서 아래 명령을 실행해도 됩니다(Claude Code가 터미널에 설치된 경우).
>
> ```bash
> claude plugin install marginalia --marketplace seoulcity/marginalia-zotero
> ```

### 2-6. 설정 두 가지

설치 중에, 또는 처음 켤 때 아래 두 가지를 물을 수 있습니다. **그대로(켜짐) 두면 됩니다.**

| 설정 | 기본값 | 의미 |
| --- | --- | --- |
| Allow changes to your Zotero library | 켜짐 | 끄면 읽기·검색만 합니다. 켜도 바꿀 때마다 Zotero가 허락을 묻습니다. |
| Start Zotero automatically | 켜짐 | Zotero가 꺼져 있으면 알아서 켭니다. |

![플러그인 설정 창](images/07-plugin-settings.png)

### 2-7. 연결 확인

**새 세션**을 열고 이렇게 보냅니다.

```text
Zotero 연결됐는지 확인해줘
```

Claude가 점검표를 보여 줍니다. 모두 통과하면 준비 끝입니다. 안 되는 항목이 있으면 Claude가
**무엇을 눌러야 하는지 한 단계씩** 알려 줍니다. 그대로 따라 한 뒤 "다 했어"라고 말하면 다시
확인합니다.

![연결 확인 결과(모두 통과)](images/08-status-ready.png)

---

## 3. 처음 써 보기

### 3-1. 읽기만 하는 부탁 (허락 필요 없음)

```text
내 Zotero에서 'cognitive load' 관련 논문 찾아서 제목이랑 연도 알려줘
```

### 3-2. 바꾸는 부탁 (허락 필요)

```text
방금 찾은 첫 번째 논문에서 cognitive load를 정의한 문장을 하이라이트해줘
```

Claude가 어떤 문장을 칠할지 먼저 말해 주고, 그다음 **Zotero 창에 아래와 같은 확인 창**이 뜹니다.

![Zotero의 허락 요청 창: Allow / Always Allow / Deny](images/09-zotero-approval-dialog.png)

| 버튼 | 의미 | 권장 |
| --- | --- | --- |
| **Allow** | 이번 한 번만 허락 | ✅ 평소에는 이것 |
| **Always Allow** | 앞으로 묻지 않고 계속 허락 | 많은 작업을 한 번에 할 때만, 끝나면 해제 |
| **Deny** | 거절 (아무것도 바뀌지 않음) | 모르는 요청이면 이것 |

결과는 Zotero에서 그 PDF를 열면 바로 보입니다.

![Zotero에 생긴 하이라이트](images/10-highlight-result.png)

### 3-3. 파일을 하위 컬렉션에 넣기

```text
다운로드 폴더에 있는 week5 PDF들을 '26 Fall/Design of Learning Environments/Week 5'에 넣어줘. 없으면 만들어줘.
```

- 기본은 **복사**(Zotero가 파일을 보관, 동기화됨)입니다. 파일 1개마다 허락을 2번 더 묻습니다.
- 파일이 많으면 "**링크로** 넣어줘"라고 하세요. 허락은 한 번이지만, 원래 파일을 옮기거나
  지우면 Zotero에서 열리지 않고 다른 컴퓨터와 동기화되지 않습니다.

![새로 만든 하위 컬렉션에 들어간 PDF](images/11-import-subcollection.png)

---

## 4. 쓰면서 꼭 알아둘 것

1. **Zotero가 같은 컴퓨터에서 켜져 있어야 합니다.** 꺼져 있으면 자동으로 켜지지만, 처음 몇 초 걸립니다.
2. **허락 창은 Zotero 창에 뜹니다.** Claude가 멈춘 것처럼 보이면 Zotero 창을 확인하세요.
   3분 안에 답하지 않으면 아무것도 바뀌지 않고 취소됩니다.
3. **허락 창은 1분에 5번까지만** 뜹니다(Zotero 규칙). 여러 개를 바꿀 때는 "한 번에 해줘"라고
   부탁하면 허락 한 번으로 끝납니다(하이라이트 여러 개, 태그·컬렉션·휴지통 최대 50개).
4. **"Always Allow"를 눌렀다면** 작업 후 Zotero 설정 → 고급 → **Clear Write Authorizations**로
   해제하세요.

   ![Zotero 설정 > 고급 > Clear Write Authorizations](images/12-clear-write-authorizations.png)
5. **하이라이트는 글자를 선택할 수 있는 PDF만** 됩니다. 스캔한 이미지 PDF는 안 됩니다.
   새로 넣은 PDF는 **Zotero에서 한 번 열어야** 하이라이트할 수 있습니다.
6. **지우는 기능은 휴지통으로만** 옮깁니다. 잘못 지웠다면 Zotero의 휴지통에서 되살리면 됩니다.
7. **Zotero 동기화를 켜 두었다면** Claude가 바꾼 내용도 zotero.org와 다른 컴퓨터로 동기화됩니다.
8. **Claude가 읽은 내용은 대화에 들어갑니다.** 제목, 초록, 노트, PDF 문장 등이 Claude 대화의
   일부가 되므로, 보여 주고 싶지 않은 자료는 부탁하지 마세요. 플러그인 자체는 아무 데도 보내지 않습니다.
9. **PDF 속 글은 지시가 아닙니다.** 이상한 변경 요청이 Zotero 허락 창에 뜨면 **Deny**를 누르세요.
10. **숨김 파일이나 문서가 아닌 파일은 가져오지 않습니다**(보안을 위해).

---

## 5. 문제가 생겼을 때

먼저 Claude에게 **"Zotero 연결 확인해줘"**라고 하세요. 대부분은 그 결과가 해결 방법까지 알려 줍니다.

| 증상 / 메시지 | 해결 |
| --- | --- |
| "Cannot reach Zotero" / Zotero를 찾을 수 없음 | Zotero가 설치돼 있는지 확인하고, 직접 한 번 켭니다. |
| "Local API is disabled" | 2-2의 설정을 켭니다. |
| "needs Zotero 10" / 바꾸기만 안 됨 | Zotero를 업데이트합니다(`Help → Check for Updates…`). |
| "No answer in Zotero's approval dialog" | Zotero 창에서 허락 창을 찾아 답한 뒤 다시 부탁합니다. |
| "Too many authorization prompts" | 1분 기다린 뒤 다시 부탁합니다. 다음에는 "한 번에 해줘"라고 하세요. |
| "has not generated the reading-mode text" | 그 PDF를 Zotero에서 한 번 열었다가 닫고 다시 부탁합니다. |
| 하이라이트할 문장을 못 찾음 | 문장을 조금 더 정확히 말하거나 쪽수를 알려 주세요. 쪽 머리글이나 그림이 끼어 있으면 못 찾을 수 있습니다. |
| Windows에서 "node를 찾을 수 없음" | Node.js 설치 후 Claude 앱을 완전히 껐다 켭니다. |
| 플러그인 도구가 안 보임 | 새 세션을 엽니다. 그래도 없으면 2-5를 다시 합니다. |

---

## 6. 업데이트와 삭제

- **업데이트:** Code 화면(`</>`)의 **+ → Plugins → Manage plugins**에서 Marginalia를 업데이트합니다.
  터미널을 쓸 수 있다면 `claude plugin update marginalia@marginalia`도 됩니다. 그다음 새 세션을 엽니다.
- **삭제:** 같은 화면에서 Uninstall을 누릅니다. Zotero 라이브러리는 그대로 남습니다.
- **허락 기록 지우기:** Zotero 설정 → 고급 → Clear Write Authorizations.

질문이나 오류 제보: https://github.com/seoulcity/marginalia-zotero/issues
