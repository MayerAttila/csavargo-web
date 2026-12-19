import { AuthForm } from "@/components/auth/auth-form";
import { loadOAuthProviders } from "@/lib/server-session";

export default async function Register({ searchParams }: { searchParams: Promise<{ oauth?: string; error?: string }> }) {
  const [{ oauth, error }, providers] = await Promise.all([searchParams, loadOAuthProviders()]);
  return <AuthForm mode="register" providers={providers} oauthError={oauth === "hiba" ? error || "oauth" : undefined} />;
}
