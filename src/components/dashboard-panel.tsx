export function DashboardPanel({snapshot}:any){
 const labels=["Dólar PTAX","Ibovespa","Porto Alegre","Índice UV"];
 const values=[snapshot?.currency,snapshot?.ibovespa,snapshot?.weather,snapshot?.uv];
 return <section className="dashboard" aria-label="Indicadores do dia">
  <div className="dashboard-heading"><span className="kicker">Painel do dia</span><span className="dashboard-updated">Consultado {snapshot?.fetchedAt?new Date(snapshot.fetchedAt).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"}):"agora"}</span></div>
  <div className="dashboard-grid">{values.map((metric:any,index:number)=><article className="metric-card" key={labels[index]}><div className="metric-label">{metric?.label??labels[index]}</div><div className="metric-value">{metric?.value??"Indisponível"}</div><div className="metric-detail">{metric?.detail??"Fonte indisponível, sem estimativa inventada."}</div>{metric?<a href={metric.sourceUrl} target="_blank" rel="noreferrer">{metric.source} · {new Date(metric.asOf).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"})}</a>:null}</article>)}</div>
 </section>;
}
