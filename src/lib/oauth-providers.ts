export const oauthProviderNames = { google: "Google", apple: "Apple", github: "GitHub" } as const;
export type OAuthProvider = keyof typeof oauthProviderNames;

export function isOAuthProvider(value: unknown): value is OAuthProvider {
  return typeof value === "string" && Object.hasOwn(oauthProviderNames, value);
}

export function oauthErrorMessage(error?: string) {
  if (error === "account_not_linked") {
    return "Ehhez az e-mail-címhez már tartozik fiók. Lépj be a meglévő módszereddel, majd a profilodban kapcsold össze a fiókokat.";
  }
  if (error === "email_does_not_match") return "A két fiók e-mail-címének egyeznie kell az összekapcsoláshoz.";
  if (error === "access_denied") return "A bejelentkezést megszakítottad. Bármikor újrapróbálhatod.";
  if (error === "email_not_found") return "A szolgáltató nem adott meg e-mail-címet. Próbálkozz másik belépési móddal.";
  return "A művelet nem sikerült. Próbáld újra, vagy válassz másik belépési módot.";
}
