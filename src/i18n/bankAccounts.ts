const ja = {
  title: "送金用銀行口座",
  tab: "銀行口座",
  description:
    "銀行口座の入力・変更・削除は Stripe Express で行います。操作できる内容は Stripe の条件に従います。戻っただけでは登録完了になりません。期限切れの場合は、ここから登録を再開してください。",
  empty:
    "登録済みの銀行口座はありません。登録内容が反映されるまで時間がかかる場合があります。",
  register: "銀行口座を登録・再開",
  manage: "銀行口座を管理",
  country: "収益を受け取る国",
  chooseCountry: "国を選択",
  countryOptionsUnavailable: "現在、収益を受け取る国を選択できません。",
  countryHint:
    "個人の場合はお住まいの国、法人の場合は法人を設立した国を選んでください。登録後はこの画面で変更できません。",
  loading: "銀行口座を取得しています…",
  failed: "銀行口座の操作に失敗しました。再度お試しください。",
  forbidden: "銀行口座を操作する権限がないか、セッションが失効しました。",
  stepUp: "銀行口座の確認・登録・管理には再認証が必要です。",
  resume:
    "再認証から戻りました。登録または管理を選び、操作を再開してください。",
  payoutAvailable: "出金可否: 出金可能",
  payoutUnavailable: "出金可否: 現在出金できません",
  unknownBank: "銀行名不明",
  invalidForm: "収益を受け取る国を選んでください。",
  managementUnavailable:
    "管理リンクを発行できませんでした。必要に応じて登録を再開してください。",
};
export type BankAccountsLabels = { [K in keyof typeof ja]: string };
const en: BankAccountsLabels = {
  title: "Payout bank accounts",
  tab: "Bank accounts",
  description:
    "Enter, change or remove bank accounts in Stripe Express, subject to Stripe’s conditions. Returning does not confirm registration. If a link expires, resume registration here.",
  empty:
    "No registered bank accounts. It may take some time for a new account to appear.",
  register: "Register / resume bank account",
  manage: "Manage bank accounts",
  country: "Payout country",
  chooseCountry: "Select a country",
  countryOptionsUnavailable: "No payout countries are available right now.",
  countryHint:
    "If you’re registering as an individual, choose your country of residence. If you’re registering as a company, choose the country where it was legally established. You can’t change this here after registration.",
  loading: "Loading bank accounts…",
  failed: "The bank account operation failed. Please try again.",
  forbidden: "Bank account access is denied or your session has expired.",
  stepUp: "Verify your identity to view, register or manage bank accounts.",
  resume:
    "You returned from verification. Select registration or management to resume.",
  payoutAvailable: "Payout status: Enabled",
  payoutUnavailable: "Payout status: Currently disabled",
  unknownBank: "Unknown bank",
  invalidForm: "Select a payout country.",
  managementUnavailable:
    "Could not issue a management link. Resume registration if needed.",
};
const ko: BankAccountsLabels = {
  title: "송금용 은행 계좌",
  tab: "은행 계좌",
  description:
    "은행 계좌의 입력·변경·삭제는 Stripe Express에서 진행하며 Stripe 조건이 적용됩니다. 돌아온 것만으로 등록이 완료되지 않습니다. 링크가 만료되면 여기에서 다시 시작하세요.",
  empty:
    "등록된 은행 계좌가 없습니다. 등록한 계좌가 표시되기까지 시간이 걸릴 수 있습니다.",
  register: "은행 계좌 등록·재개",
  manage: "은행 계좌 관리",
  country: "수익을 받을 국가",
  chooseCountry: "국가 선택",
  countryOptionsUnavailable: "현재 수익을 받을 국가를 선택할 수 없습니다.",
  countryHint:
    "개인은 거주 국가를, 법인은 설립 국가를 선택하세요. 등록 후에는 이 화면에서 변경할 수 없습니다.",
  loading: "은행 계좌를 불러오는 중…",
  failed: "은행 계좌 작업에 실패했습니다. 다시 시도하세요.",
  forbidden: "은행 계좌 접근 권한이 없거나 세션이 만료되었습니다.",
  stepUp: "은행 계좌 확인·등록·관리를 위해 재인증이 필요합니다.",
  resume: "재인증에서 돌아왔습니다. 등록 또는 관리를 선택하여 재개하세요.",
  payoutAvailable: "출금 상태: 출금 가능",
  payoutUnavailable: "출금 상태: 현재 출금 불가",
  unknownBank: "은행명 알 수 없음",
  invalidForm: "수익을 받을 국가를 선택하세요.",
  managementUnavailable:
    "관리 링크를 발급하지 못했습니다. 필요한 경우 등록을 재개하세요.",
};
export const bankAccountsDictionaries = { ja, en, ko };
