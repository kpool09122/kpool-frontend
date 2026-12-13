import Image from "next/image";
import { Landmark } from "lucide-react";
import { useState } from "react";

const bankNamesByLogo = {
  "mufg.svg": [
    "三菱UFJ銀行",
    "三菱UFJ",
    "三菱東京UFJ銀行",
    "MUFG Bank",
    "MUFG Bank Ltd",
    "Mitsubishi UFJ Bank",
    "Bank of Tokyo-Mitsubishi UFJ",
  ],
  "smbc.svg": [
    "三井住友銀行",
    "SMBC",
    "Sumitomo Mitsui Banking Corporation",
    "Sumitomo Mitsui Banking Corp",
  ],
  "mizuho.svg": ["みずほ銀行", "Mizuho", "Mizuho Bank", "Mizuho Bank Ltd"],
  "japan-post-bank.svg": ["ゆうちょ銀行", "ゆうちょ", "Japan Post Bank", "Japan Post Bank Co Ltd"],
  "chase.svg": [
    "Chase",
    "Chase Bank",
    "JPMorgan Chase",
    "JPMorgan Chase Bank",
    "JPMorgan Chase Bank NA",
  ],
  "bank-of-america.svg": ["Bank of America", "Bank of America NA"],
  "wells-fargo.svg": ["Wells Fargo", "Wells Fargo Bank", "Wells Fargo Bank NA"],
  "citibank.svg": ["Citi", "Citibank", "Citibank NA"],
  "kb-kookmin.svg": ["KB국민은행", "국민은행", "KB Kookmin Bank", "Kookmin Bank"],
  "shinhan.svg": ["신한은행", "Shinhan", "Shinhan Bank"],
  "hana.svg": ["하나은행", "KEB하나은행", "Hana Bank", "KEB Hana Bank"],
  "woori.svg": ["우리은행", "Woori Bank"],
  "kakaobank.png": ["카카오뱅크", "KakaoBank"],
};

const normalizeBankName = (name: string) =>
  name.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

const logoByBankName = new Map(
  Object.entries(bankNamesByLogo).flatMap(([logo, names]) =>
    names.map((name) => [normalizeBankName(name), logo] as const),
  ),
);

const lightLogoInDarkTheme = new Set([
  "mufg.svg",
  "smbc.svg",
  "japan-post-bank.svg",
  "chase.svg",
  "bank-of-america.svg",
  "citibank.svg",
  "kb-kookmin.svg",
  "shinhan.svg",
  "hana.svg",
  "woori.svg",
  "kakaobank.png",
]);

export function BankAccountLogo({ bankName }: { bankName: string | null }) {
  const logo = bankName ? logoByBankName.get(normalizeBankName(bankName)) : undefined;
  const [failedLogo, setFailedLogo] = useState<string>();

  if (logo && logo !== failedLogo) {
    return (
      <span className="flex h-10 w-24 shrink-0 items-center justify-center">
        <Image
          src={`/bank-logos/${logo}`}
          alt=""
          width={80}
          height={28}
          className={
            lightLogoInDarkTheme.has(logo)
              ? "h-7 w-20 object-contain dark:[filter:contrast(.6)_brightness(1.6)]"
              : "h-7 w-20 object-contain"
          }
          unoptimized
          onError={() => setFailedLogo(logo)}
        />
      </span>
    );
  }

  return (
    <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-primary/10 text-brand-primary">
      <Landmark aria-hidden="true" className="size-5" />
    </span>
  );
}
