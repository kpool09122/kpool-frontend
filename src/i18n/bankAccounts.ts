const ja = {
  title: "送金用銀行口座",
  tab: "銀行口座",
  register: "銀行口座を登録",
  manage: "銀行口座を管理",
  country: "収益を受け取る国",
  chooseCountry: "国を選択",
  countryOptionsUnavailable: "現在、収益を受け取る国を選択できません。",
  countryHint:
    "個人の場合はお住まいの国、法人の場合は法人を設立した国を選んでください。登録後はこの画面で変更できません。",
  registrationDelay:
    "銀行口座を登録後、登録内容が反映されるまで時間がかかる場合があります。",
  loading: "銀行口座を取得しています…",
  failed: "銀行口座の操作に失敗しました。再度お試しください。",
  forbidden: "銀行口座を操作する権限がないか、セッションが失効しました。",
  stepUp: "銀行口座の確認・登録・管理には再認証が必要です。",
  resume:
    "再認証から戻りました。登録または管理を選び、操作を再開してください。",
  unknownBank: "銀行名不明",
  invalidForm: "収益を受け取る国を選んでください。",
  managementUnavailable:
    "管理リンクを発行できませんでした。必要に応じて登録を再開してください。",
};
export type BankAccountsLabels = { [K in keyof typeof ja]: string };
const en: BankAccountsLabels = {
  title: "Payout bank accounts",
  tab: "Bank accounts",
  register: "Register bank account",
  manage: "Manage bank accounts",
  country: "Payout country",
  chooseCountry: "Select a country",
  countryOptionsUnavailable: "No payout countries are available right now.",
  countryHint:
    "If you’re registering as an individual, choose your country of residence. If you’re registering as a company, choose the country where it was legally established. You can’t change this here after registration.",
  registrationDelay:
    "After you register a bank account, it may take some time to appear here.",
  loading: "Loading bank accounts…",
  failed: "The bank account operation failed. Please try again.",
  forbidden: "Bank account access is denied or your session has expired.",
  stepUp: "Verify your identity to view, register or manage bank accounts.",
  resume:
    "You returned from verification. Select registration or management to resume.",
  unknownBank: "Unknown bank",
  invalidForm: "Select a payout country.",
  managementUnavailable:
    "Could not issue a management link. Resume registration if needed.",
};
const ko: BankAccountsLabels = {
  title: "송금용 은행 계좌",
  tab: "은행 계좌",
  register: "은행 계좌 등록",
  manage: "은행 계좌 관리",
  country: "수익을 받을 국가",
  chooseCountry: "국가 선택",
  countryOptionsUnavailable: "현재 수익을 받을 국가를 선택할 수 없습니다.",
  countryHint:
    "개인은 거주 국가를, 법인은 설립 국가를 선택하세요. 등록 후에는 이 화면에서 변경할 수 없습니다.",
  registrationDelay: "은행 계좌를 등록한 후 화면에 표시되기까지 시간이 걸릴 수 있습니다.",
  loading: "은행 계좌를 불러오는 중…",
  failed: "은행 계좌 작업에 실패했습니다. 다시 시도하세요.",
  forbidden: "은행 계좌 접근 권한이 없거나 세션이 만료되었습니다.",
  stepUp: "은행 계좌 확인·등록·관리를 위해 재인증이 필요합니다.",
  resume: "재인증에서 돌아왔습니다. 등록 또는 관리를 선택하여 재개하세요.",
  unknownBank: "은행명 알 수 없음",
  invalidForm: "수익을 받을 국가를 선택하세요.",
  managementUnavailable:
    "관리 링크를 발급하지 못했습니다. 필요한 경우 등록을 재개하세요.",
};
export const bankAccountsDictionaries = { ja, en, ko };
