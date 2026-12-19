"use client";
import { useState, useSyncExternalStore, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { notify } from "@/lib/notifications";
import { authClient } from "@/lib/auth-client";
import { navigateAfterAuth } from "@/lib/auth-navigation";
import { registrationSchema, loginSchema, emailSchema, passwordSchema, authError } from "@/lib/auth-validation";
import { Input } from "@/components/ui/input";
import { buttonClass } from "./field";
import { OAuthButtons } from "./oauth-buttons";
import { oauthErrorMessage, type OAuthProvider } from "@/lib/oauth-providers";

type Mode = "login" | "register" | "forgot" | "reset";
const titles: Record<Mode, string> = {
  login: "Üdv újra!", register: "Fiók létrehozása", forgot: "Elfelejtetted a jelszavad?", reset: "Új jelszó beállítása",
};
const accountLink = "rounded-sm font-medium text-foreground underline decoration-brand underline-offset-4 hover:decoration-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand";
const subscribeToHydration = () => () => {};
const clientReady = () => true;
const serverReady = () => false;
export function AuthForm({ mode, token, invalidLink = false, destination = "/attekintes", providers = [], oauthError }: {
  mode: Mode; token?: string; invalidLink?: boolean; destination?: "/attekintes" | "/utitarsak" | "/utazasok";
  providers?: OAuthProvider[]; oauthError?: string;
}) {
  const router = useRouter();
  const isLogin = mode === "login";
  const account = isLogin || mode === "register";
  const registerLink = <>Még nincs fiókod? <Link className={accountLink} href="/regisztracio">Regisztráció</Link></>;
  const inputVariant = account ? "account" : undefined;
  const hydrated = useSyncExternalStore(subscribeToHydration, clientReady, serverReady);
  const [pending, setPending] = useState(false);
  const [oauthPending, setOAuthPending] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  function showError(text: string) {
    notify.error(text, { id: "auth-form" });
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hydrated || pending || oauthPending) return;
    const data = new FormData(event.currentTarget);
    const values = { name: String(data.get("name") ?? ""), email: String(data.get("email") ?? "").trim(), password: String(data.get("password") ?? "") };
    const parsed = mode === "register" ? registrationSchema.safeParse(values) : mode === "login" ? loginSchema.safeParse(values)
      : mode === "forgot" ? emailSchema.safeParse(values.email) : passwordSchema.safeParse(values.password);
    setErrors({});
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((issue) => [String(issue.path[0] ?? (mode === "forgot" ? "email" : "password")), issue.message])));
      showError(parsed.error.issues[0].message);
      return;
    }
    if (mode === "register" || mode === "reset") {
      if (values.password !== data.get("confirmPassword")) {
        setErrors({ confirmPassword: "A két jelszó nem egyezik." });
        showError("A két jelszó nem egyezik.");
        return;
      }
    }
    setPending(true);
    try {
      const result = mode === "register" ? await authClient.signUp.email({ ...values, name: values.name.trim(), callbackURL: "/attekintes" })
        : mode === "login" ? await authClient.signIn.email({ email: values.email, password: values.password })
        : mode === "forgot" ? await authClient.requestPasswordReset({ email: values.email, redirectTo: `${window.location.origin}/uj-jelszo` })
        : await authClient.resetPassword({ newPassword: values.password, token: token ?? "" });
      if (result.error) { showError(authError(result.error, mode)); return; }
      if (mode === "forgot") {
        const confirmation = "Ha ehhez az e-mail-címhez tartozik fiók, elküldtük a jelszó-visszaállító hivatkozást.";
        notify.success(confirmation, { id: "auth-form" });
      }
      else if (mode === "reset") {
        notify.success("Sikeresen megváltoztattad a jelszavadat. Jelentkezz be az új jelszóval.", { id: "auth-form" });
        router.replace("/belepes?jelszo=frissitve"); router.refresh();
      }
      else {
        const session = await authClient.getSession({ fetchOptions: { cache: "no-store" } });
        if (session.error) { showError(authError(session.error, "session")); return; }
        if (!session.data?.session) {
          showError(mode === "register"
            ? "A fiókod létrejött, de az automatikus bejelentkezés nem sikerült. Lépj be az e-mail-címeddel és jelszavaddal."
            : "Nem sikerült ellenőrizni a bejelentkezést. Próbálj belépni a fiókodba.");
          return;
        }
        navigateAfterAuth(destination, mode === "register" ? "registered" : "signed-in");
      }
    } catch { showError("Nem sikerült kapcsolódni. Ellenőrizd az internetkapcsolatodat, majd próbáld újra."); }
    finally { setPending(false); }
  }
  return <div className={`w-full ${account ? "max-w-sm max-md:my-auto" : "max-w-md"}`}>
    <h1 className={account ? `text-3xl leading-tight font-semibold tracking-tight max-md:text-center sm:text-4xl lg:text-[2.65rem]${isLogin ? " max-md:mb-6" : ""}` : "text-3xl font-bold tracking-tight sm:text-4xl"}>{titles[mode]}</h1>
    {account ? (
      <p className={`mb-8 mt-3 text-sm text-muted-foreground max-md:text-center sm:mb-10${isLogin ? " hidden md:block" : ""}`}>
        {isLogin ? registerLink
          : <>Már van fiókod? <Link className={accountLink} href="/belepes">Belépés</Link></>}
      </p>
    ) : <p className="mb-6 mt-2 text-sm text-muted-foreground">A következő közös élmény itt kezdődik.</p>}
    {invalidLink || (mode === "reset" && !token) ? <div role="alert" className="space-y-4"><p>A hivatkozás érvénytelen vagy lejárt.</p><Link className="text-brand underline" href="/elfelejtett-jelszo">Új hivatkozás kérése</Link></div> : <form method="post" onSubmit={submit} noValidate className="space-y-4" aria-busy={!hydrated || pending}>
      <fieldset disabled={!hydrated || pending || oauthPending} className="space-y-4">
      {mode === "register" && <Input type="name" variant={inputVariant} id="name" required maxLength={100} error={errors.name} />}
      {mode !== "reset" && <Input type="email" variant={inputVariant} id="email" required error={errors.email} />}
      {mode !== "forgot" && <Input type="password" variant={inputVariant} id="password" autoComplete={mode === "login" ? "current-password" : "new-password"} required maxLength={128} error={errors.password} />}
      {(mode === "register" || mode === "reset") && <Input type="password" variant={inputVariant} id="confirmPassword" name="confirmPassword" label="Jelszó megerősítése" autoComplete="new-password" required maxLength={128} error={errors.confirmPassword} />}
      {mode === "login" && <div className="text-right text-sm"><Link className={accountLink} href="/elfelejtett-jelszo">Elfelejtettem a jelszavam</Link></div>}
      <button className={`${buttonClass} w-full${account ? " mt-2" : ""}`} type="submit" disabled={!hydrated || pending || oauthPending}>{!hydrated ? "Űrlap betöltése…" : pending ? "Folyamatban…" : mode === "login" ? "Belépés" : mode === "register" ? "Regisztráció" : mode === "forgot" ? "Hivatkozás küldése" : "Jelszó mentése"}</button>
      </fieldset>
      <noscript><p role="alert" className="text-sm text-muted-foreground">Az űrlap használatához engedélyezd a JavaScriptet a böngésződben.</p></noscript>
    </form>}
    {oauthError && <p role="alert" className="mt-4 text-sm text-red-700 dark:text-red-300">{oauthErrorMessage(oauthError)}</p>}
    {account && providers.length > 0 && <div className="mt-5 border-t border-border pt-5">
      <OAuthButtons providers={providers} callbackURL={destination}
        errorCallbackURL={`/${isLogin ? "belepes" : "regisztracio"}?oauth=hiba${destination === "/attekintes" ? "" : `&folytatas=${destination.slice(1)}`}`}
        disabled={!hydrated || pending} onPendingChange={setOAuthPending} />
    </div>}
    {isLogin && <p className="mt-6 text-center text-sm text-muted-foreground md:hidden">{registerLink}</p>}
    {!account && <nav aria-label="Fiókműveletek" className="mt-6 flex flex-col gap-3 text-sm">
      <Link className="text-brand hover:underline" href="/belepes">Vissza a belépéshez</Link>
    </nav>}
  </div>;
}
