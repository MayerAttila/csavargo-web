"use client";

import { useState } from "react";
import { FaApple, FaGithub } from "react-icons/fa";
import { FcGoogle } from "react-icons/fc";
import { authClient } from "@/lib/auth-client";
import { oauthErrorMessage, oauthProviderNames, type OAuthProvider } from "@/lib/oauth-providers";
import { secondaryButtonClass } from "./field";

const icons = { google: FcGoogle, apple: FaApple, github: FaGithub };

type Props = {
  providers: OAuthProvider[];
  callbackURL: string;
  errorCallbackURL: string;
  disabled?: boolean;
  onPendingChange?: (pending: boolean) => void;
  linked?: readonly string[];
};

export function OAuthButtons({ providers, callbackURL, errorCallbackURL, disabled, onPendingChange, linked }: Props) {
  const [pending, setPending] = useState<OAuthProvider | null>(null);
  const [error, setError] = useState<string>();

  async function start(provider: OAuthProvider) {
    setPending(provider);
    onPendingChange?.(true);
    setError(undefined);
    const options = { provider, callbackURL, errorCallbackURL };
    try {
      const { data, error: failure } = linked ? await authClient.linkSocial(options) : await authClient.signIn.social(options);
      if (data?.redirect && data.url) return;
      setError(oauthErrorMessage(failure?.code?.toLowerCase()));
    } catch {
      setError(oauthErrorMessage());
    }
    setPending(null);
    onPendingChange?.(false);
  }

  return <div className="space-y-2" aria-busy={pending !== null}>
    {providers.map((provider) => {
      const Icon = icons[provider];
      const name = oauthProviderNames[provider];
      if (linked?.includes(provider)) return <p key={provider} className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground">
        <Icon className="size-4" aria-hidden="true" /> {name} összekapcsolva
      </p>;
      return <button key={provider} type="button" className={`${secondaryButtonClass} w-full`} disabled={disabled || pending !== null}
        onClick={() => void start(provider)}>
        <Icon className="size-4" aria-hidden="true" />
        {linked ? `${name} összekapcsolása` : `Folytatás ${name}-fiókkal`}
        {pending === provider && <span className="size-3 animate-spin rounded-full border border-current border-r-transparent motion-reduce:animate-none" aria-hidden="true" />}
      </button>;
    })}
    {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
  </div>;
}
