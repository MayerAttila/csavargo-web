import { AuthForm } from "@/components/auth/auth-form";
import { getServerMe, loadOAuthProviders } from "@/lib/server-session";
import { redirect } from "next/navigation";

export default async function Login({ searchParams }: { searchParams: Promise<{ folytatas?: string; oauth?: string; error?: string }> }) {
  const { folytatas, oauth, error } = await searchParams;
  const destination = folytatas === "utitarsak" ? "/utitarsak" : folytatas === "utazasok" ? "/utazasok" : undefined;
  if (destination && await getServerMe().catch(() => null)) redirect(destination);
  const providers = await loadOAuthProviders();
  return <AuthForm mode="login" destination={destination} providers={providers} oauthError={oauth === "hiba" ? error || "oauth" : undefined} />;
}
