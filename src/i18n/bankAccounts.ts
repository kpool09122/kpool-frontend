const ja = {
  title: "送金用銀行口座",
  tab: "銀行口座",
  description:
    "銀行口座の入力・変更・削除は Stripe Express で行います。操作できる内容は Stripe の条件に従います。戻っただけでは登録完了になりません。期限切れの場合は、ここから登録を再開してください。",
  empty:
    "登録済みの銀行口座はありません。登録直後の場合は、同期後に状態を再取得してください。",
  register: "銀行口座を登録・再開",
  manage: "銀行口座を管理",
  refresh: "状態を再取得",
  email: "Stripe 連絡先メールアドレス",
  country: "Stripe アカウントの国",
  chooseCountry: "国を選択",
  JP: "日本",
  KR: "韓国",
  US: "米国",
  countryHint: "初回登録に使用します。作成後の国はここでは変更できません。",
  loading: "銀行口座を取得しています…",
  failed: "銀行口座の操作に失敗しました。再度お試しください。",
  forbidden: "銀行口座を操作する権限がないか、セッションが失効しました。",
  stepUp: "銀行口座の確認・登録・管理には再認証が必要です。",
  resume:
    "再認証から戻りました。登録または管理を選び、操作を再開してください。",
  payoutAvailable: "出金可否: 出金可能",
  payoutUnavailable: "出金可否: 現在出金できません",
  unknownBank: "銀行名不明",
  invalidForm: "有効なメールアドレスと国を指定してください。",
  managementUnavailable:
    "管理リンクを発行できませんでした。状態を再取得し、必要に応じて登録を再開してください。",
};
export type BankAccountsLabels = { [K in keyof typeof ja]: string };
const en: BankAccountsLabels = {
  title: "Payout bank accounts",
  tab: "Bank accounts",
  description:
    "Enter, change or remove bank accounts in Stripe Express, subject to Stripe’s conditions. Returning does not confirm registration. If a link expires, resume registration here.",
  empty:
    "No registered bank accounts. If you just registered, refresh after synchronization.",
  register: "Register / resume bank account",
  manage: "Manage bank accounts",
  refresh: "Refresh status",
  email: "Stripe contact email",
  country: "Stripe account country",
  chooseCountry: "Select a country",
  JP: "Japan",
  KR: "South Korea",
  US: "United States",
  countryHint:
    "Used for initial registration. The account country cannot be changed here after creation.",
  loading: "Loading bank accounts…",
  failed: "The bank account operation failed. Please try again.",
  forbidden: "Bank account access is denied or your session has expired.",
  stepUp: "Verify your identity to view, register or manage bank accounts.",
  resume:
    "You returned from verification. Select registration or management to resume.",
  payoutAvailable: "Payout status: Enabled",
  payoutUnavailable: "Payout status: Currently disabled",
  unknownBank: "Unknown bank",
  invalidForm: "Enter a valid email address and select a country.",
  managementUnavailable:
    "Could not issue a management link. Refresh status and resume registration if needed.",
};
const ko: BankAccountsLabels = {
  title: "송금용 은행 계좌",
  tab: "은행 계좌",
  description:
    "은행 계좌의 입력·변경·삭제는 Stripe Express에서 진행하며 Stripe 조건이 적용됩니다. 돌아온 것만으로 등록이 완료되지 않습니다. 링크가 만료되면 여기에서 다시 시작하세요.",
  empty:
    "등록된 은행 계좌가 없습니다. 방금 등록했다면 동기화 후 상태를 새로고침하세요.",
  register: "은행 계좌 등록·재개",
  manage: "은행 계좌 관리",
  refresh: "상태 새로고침",
  email: "Stripe 연락처 이메일",
  country: "Stripe 계정 국가",
  chooseCountry: "국가 선택",
  JP: "일본",
  KR: "대한민국",
  US: "미국",
  countryHint:
    "최초 등록에 사용됩니다. 생성 후에는 여기에서 국가를 변경할 수 없습니다.",
  loading: "은행 계좌를 불러오는 중…",
  failed: "은행 계좌 작업에 실패했습니다. 다시 시도하세요.",
  forbidden: "은행 계좌 접근 권한이 없거나 세션이 만료되었습니다.",
  stepUp: "은행 계좌 확인·등록·관리를 위해 재인증이 필요합니다.",
  resume: "재인증에서 돌아왔습니다. 등록 또는 관리를 선택하여 재개하세요.",
  payoutAvailable: "출금 상태: 출금 가능",
  payoutUnavailable: "출금 상태: 현재 출금 불가",
  unknownBank: "은행명 알 수 없음",
  invalidForm: "유효한 이메일과 국가를 지정하세요.",
  managementUnavailable:
    "관리 링크를 발급하지 못했습니다. 상태를 새로고침하고 필요한 경우 등록을 재개하세요.",
};
export const bankAccountsDictionaries = { ja, en, ko };
