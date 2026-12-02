"use client";
import { useEffect, useState, type FormEvent } from "react";

const toLines = (items: string[]) => items.join("\\n");
const fromLines = (value: string) => value.split("\\n").map(x => x.trim()).filter(Boolean);
const sourceLines = (value: string) => value.split("\\n").map(line => line.split("|").map(part => part.trim()))
  .filter(parts => parts.length === 4 && parts.every(Boolean))
  .map(([name, url, region, kind]) => ({ name, url, region, kind }));

export function SettingsForm() {
  const [profile, setProfile] = useState("");
  const [creators, setCreators] = useState("");
  const [disabled, setDisabled] = useState("");
  const [excluded, setExcluded] = useState("");
  const [customSources, setCustomSources] = useState("");
  const [culturalSpaces, setCulturalSpaces] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/preferences")
      .then(async response => {
        if (!response.ok) throw new Error("Não foi possível carregar as preferências.");
        return response.json();
      })
      .then(data => {
        if (!active) return;
        setProfile(data.preferences.interest_profile);
        setCreators(toLines(data.preferences.creators ?? []));
        setDisabled(toLines(data.preferences.disabled_sources ?? []));
        setExcluded(toLines(data.preferences.excluded_topics ?? []));
        setCustomSources((data.preferences.custom_sources ?? []).map((source: any) =>
          [source.name, source.url, source.region, source.kind].join(" | ")).join("\\n"));
        setCulturalSpaces(toLines(data.preferences.cultural_spaces ?? []));
      })
      .catch(error => { if (active) setMessage(error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/preferences", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          preferences: {
            interest_profile: profile,
            creators: fromLines(creators),
            disabled_sources: fromLines(disabled),
            excluded_topics: fromLines(excluded),
            custom_sources: sourceLines(customSources),
            cultural_spaces: fromLines(culturalSpaces)
          }
        })
      });
      if (!response.ok) throw new Error("As preferências não foram salvas.");
      const result = await response.json();
      setMessage("Preferências salvas, versão " + result.version + ". Serão usadas na próxima edição.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Falha ao salvar.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="empty">Carregando preferências…</p>;
  return (
    <form className="settings-form" onSubmit={save}>
      <label htmlFor="interest-profile">Mapa de interesses</label>
      <textarea id="interest-profile" value={profile} onChange={event => setProfile(event.target.value)} rows={9} maxLength={12000}/>
      <p className="form-hint">Descreva assuntos, profundidade, autores e tipos de descoberta que merecem prioridade.</p>

      <label htmlFor="creators">Criadores e canais acompanhados, um por linha</label>
      <textarea id="creators" value={creators} onChange={event => setCreators(event.target.value)} rows={7}/>

      <label htmlFor="disabled">Fontes que não deseja acompanhar, um nome por linha</label>
      <textarea id="disabled" value={disabled} onChange={event => setDisabled(event.target.value)} rows={4}/>

      <label htmlFor="excluded">Assuntos que deseja evitar, um por linha</label>
      <textarea id="excluded" value={excluded} onChange={event => setExcluded(event.target.value)} rows={4}/>

      <label htmlFor="custom-sources">Fontes RSS adicionais, uma por linha, nome | URL HTTPS | região | tipo</label>
      <textarea id="custom-sources" value={customSources} onChange={event => setCustomSources(event.target.value)} rows={5} placeholder="Nome do veículo | https://exemplo.com/feed.xml | world | article"/>

      <label htmlFor="cultural-spaces">Espaços culturais para acompanhar, um por linha</label>
      <textarea id="cultural-spaces" value={culturalSpaces} onChange={event => setCulturalSpaces(event.target.value)} rows={5}/>

      <div className="settings-actions">
        <button className="primary" disabled={saving}>{saving ? "Salvando…" : "Salvar preferências"}</button>
        <a href="/">Voltar à edição</a>
      </div>
      {message ? <p className="notice" role="status">{message}</p> : null}
    </form>
  );
}
