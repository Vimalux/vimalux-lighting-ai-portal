import React, { useEffect, useState } from 'react';
import { loadProjectComments, addProjectComment } from './projectComments.js';

export default function ProjectComments({ client, projectId, userId, language = 'it', readOnly = false }) {
  const [rows, setRows] = useState([]), [draft, setDraft] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const labels = language === 'da' ? {title:'Projektkommentarer',empty:'Ingen kommentarer endnu.',draft:'Ny kommentar',save:'Tilføj kommentar',loading:'Henter kommentarer…',saved:'Kommentaren er gemt i CRM og Intelligence.'}
    : language === 'en' ? {title:'Project comments',empty:'No comments yet.',draft:'New comment',save:'Add comment',loading:'Loading comments…',saved:'Comment saved in CRM and Intelligence.'}
    : {title:'Commenti del progetto',empty:'Nessun commento ancora.',draft:'Nuovo commento',save:'Aggiungi commento',loading:'Caricamento commenti…',saved:'Commento salvato nel CRM e in Intelligence.'};
  const [loading,setLoading] = useState(true), [saved,setSaved] = useState(false);
  useEffect(() => {
    let active = true;
    setLoading(true);setError('');
    loadProjectComments(client, projectId).then(data => {if(active)setRows(data);}).catch(e => {if(active)setError(e.message);}).finally(()=>{if(active)setLoading(false);});
    return () => {active=false;};
  }, [client, projectId]);
  async function submit(event) {
    event.preventDefault();if(busy || readOnly || !draft.trim())return;
    const text=draft;setBusy(true);setError('');setSaved(false);
    try {
      await addProjectComment(client,projectId,userId,text,language);
      setDraft('');setSaved(true);
      setRows(await loadProjectComments(client,projectId));
    } catch(e) {setError(e.message);} finally {setBusy(false);}
  }
  return <section className="card" data-project-comments={projectId}>
    <h2>{labels.title}</h2>
    {error && <p role="alert">{error}</p>}
    {loading ? <p>{labels.loading}</p> : !error && !rows.length ? <p>{labels.empty}</p> : null}
    <div style={{maxHeight:280,overflowY:'auto'}}>{rows.map(row=><article key={row.id} style={{padding:'10px 0',borderBottom:'1px solid #dde4ed'}}>
      <small>{row.author_id===userId ? (language==='it'?'Tu':language==='da'?'Dig':'You') : 'CRM'} · {new Date(row.created_at).toLocaleString(language==='da'?'da-DK':language==='it'?'it-IT':'en-GB')}</small>
      <p style={{whiteSpace:'pre-wrap'}}>{row.comment_text}</p>
    </article>)}</div>
    {!readOnly && <form onSubmit={submit}><label>{labels.draft}<textarea aria-label={labels.draft} value={draft} disabled={busy} onChange={event=>{setDraft(event.target.value);setSaved(false);}} /></label>
      <button type="submit" disabled={busy || !draft.trim()}>{labels.save}</button>
    </form>}
    {saved && <p role="status">{labels.saved}</p>}
  </section>;
}
