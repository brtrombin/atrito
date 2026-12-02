"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
export function LoginForm() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const response = await fetch("/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password }) });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error === "invalid_credentials" ? "Senha incorreta." : "Não foi possível autenticar.");
      }
      router.replace("/"); router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Falha no acesso."); }
    finally { setBusy(false); }
  }
  return <form onSubmit={submit}>
    <label htmlFor="password">Senha de acesso</label>
    <input id="password" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} />
    <button className="primary" disabled={busy}>{busy ? "Entrando…" : "Entrar"}</button>
    {error ? <p className="error" role="alert">{error}</p> : null}
  </form>;
}
