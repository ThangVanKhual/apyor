import { useEffect, useMemo, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { Link, Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import type { Session, User } from '@supabase/supabase-js';
import { getInitialLanguage, messages } from './i18n';
import type { Language, Messages } from './i18n';
import { supabase } from './lib/supabase';
import type { ProgressUpdate, ReadingSession, SessionComment, SessionMember } from './types';

const REACTION_EMOJI = ['❤️', '👏', '🔥', '😂', '🤔'];

async function ensureProfile(user: User) {
  const fallbackName =
    (user.user_metadata?.display_name as string | undefined) ||
    (user.email ? user.email.split('@')[0] : 'Reader');
  const { error } = await supabase.from('profiles').upsert({
    id: user.id,
    display_name: fallbackName,
  });
  return error;
}

function getAvatarPath(userId: string, file: File) {
  const ext = file.name.includes('.') ? file.name.split('.').pop() : 'png';
  return `${userId}/avatar.${ext}`;
}

function LanguageSwitcher({ language, setLanguage, t }: { language: Language; setLanguage: (language: Language) => void; t: Messages }) {
  return (
    <label>
      {t.language}
      <select value={language} onChange={(event) => setLanguage(event.target.value as Language)}>
        <option value="en">{t.languageEnglish}</option>
        <option value="my">{t.languageBurmese}</option>
      </select>
    </label>
  );
}

function AppMain() {
  const [session, setSession] = useState<Session | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);
  const [language, setLanguage] = useState<Language>(() => getInitialLanguage());
  const t = messages[language];

  useEffect(() => {
    localStorage.setItem('books-friends-language', language);
  }, [language]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoadingSession(false);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setLoadingSession(false);
    });
    return () => subscription.unsubscribe();
  }, []);

  if (loadingSession) return <div className="page-center">{t.loading}</div>;
  if (!session) return <AuthPage language={language} setLanguage={setLanguage} t={t} />;

  return (
    <Routes>
      <Route path="/" element={<DashboardPage user={session.user} language={language} setLanguage={setLanguage} t={t} />} />
      <Route path="/sessions/:sessionId" element={<SessionPage user={session.user} language={language} setLanguage={setLanguage} t={t} />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function AuthPage({
  language,
  setLanguage,
  t,
}: {
  language: Language;
  setLanguage: (language: Language) => void;
  t: Messages;
}) {
  const [isSignup, setIsSignup] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setMessage('');
    if (isSignup) {
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) setMessage(error.message);
      else {
        if (data.user) await supabase.from('profiles').upsert({ id: data.user.id, display_name: displayName || email.split('@')[0] });
        setMessage(t.accountCreated);
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setMessage(error.message);
    }
    setSubmitting(false);
  };

  return (
    <main className="auth-layout">
      <section className="auth-card">
        <p className="eyebrow">{t.brand}</p>
        <h1>{t.appTitle}</h1>
        <p className="muted">{t.appSubtitle}</p>
        <LanguageSwitcher language={language} setLanguage={setLanguage} t={t} />
        <form onSubmit={onSubmit} className="stack">
          {isSignup && (
            <label>
              {t.displayName}
              <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
            </label>
          )}
          <label>
            {t.email}
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <label>
            {t.password}
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={6} required />
          </label>
          <button disabled={submitting}>{submitting ? t.pleaseWait : isSignup ? t.createAccount : t.signIn}</button>
        </form>
        <button className="text-button" onClick={() => setIsSignup((prev) => !prev)}>
          {isSignup ? t.alreadyHaveAccount : t.needAccount}
        </button>
        {message && <p className="message">{message}</p>}
      </section>
    </main>
  );
}

function DashboardPage({ user, language, setLanguage, t }: { user: User; language: Language; setLanguage: (language: Language) => void; t: Messages }) {
  const [sessions, setSessions] = useState<ReadingSession[]>([]);
  const [memberships, setMemberships] = useState<Set<string>>(new Set());
  const [displayName, setDisplayName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [bookTitle, setBookTitle] = useState('');
  const [bookAuthor, setBookAuthor] = useState('');
  const [chaptersTotal, setChaptersTotal] = useState(12);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const loadData = async () => {
    const [{ data: sessionRows, error: sessionErr }, { data: memberRows, error: memberErr }, { data: profileRow, error: profileErr }] = await Promise.all([
      supabase.from('reading_sessions').select('*').order('created_at', { ascending: false }),
      supabase.from('session_members').select('session_id').eq('user_id', user.id),
      supabase.from('profiles').select('display_name,avatar_url').eq('id', user.id).maybeSingle(),
    ]);
    if (sessionErr || memberErr || profileErr) {
      setError(sessionErr?.message ?? memberErr?.message ?? profileErr?.message ?? t.couldNotLoadSessions);
      return;
    }
    setSessions((sessionRows ?? []) as ReadingSession[]);
    setMemberships(new Set((memberRows ?? []).map((row) => row.session_id as string)));
    setDisplayName(profileRow?.display_name ?? '');
    setAvatarUrl(profileRow?.avatar_url ?? '');
  };

  useEffect(() => {
    ensureProfile(user);
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.id]);

  const createSession = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    const profileError = await ensureProfile(user);
    if (profileError) return setError(profileError.message), setBusy(false);
    const { data, error: createError } = await supabase
      .from('reading_sessions')
      .insert({ created_by: user.id, book_title: bookTitle, book_author: bookAuthor, chapters_total: chaptersTotal })
      .select('id')
      .single();
    if (createError || !data) return setError(createError?.message ?? t.couldNotCreateSession), setBusy(false);
    await supabase.from('session_members').insert({ session_id: data.id, user_id: user.id });
    setBookTitle('');
    setBookAuthor('');
    setChaptersTotal(12);
    await loadData();
    setBusy(false);
  };

  const joinSession = async (sessionId: string) => {
    setBusy(true);
    setError('');
    const { error: joinError } = await supabase.from('session_members').insert({ session_id: sessionId, user_id: user.id });
    if (joinError) setError(joinError.message);
    else setMemberships((prev) => new Set([...prev, sessionId]));
    setBusy(false);
  };

  const saveDisplayName = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    const { error: profileErr } = await supabase.from('profiles').update({ display_name: displayName }).eq('id', user.id);
    if (profileErr) setError(profileErr.message);
    setBusy(false);
  };

  const onAvatarChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return setError(t.uploadImageOnly);
    setBusy(true);
    setError('');
    const path = getAvatarPath(user.id, file);
    const { error: uploadError } = await supabase.storage.from('avatars').upload(path, file, { upsert: true });
    if (uploadError) return setError(uploadError.message), setBusy(false);
    const { data } = supabase.storage.from('avatars').getPublicUrl(path);
    const publicUrl = `${data.publicUrl}?t=${Date.now()}`;
    const { error: updateErr } = await supabase.from('profiles').update({ avatar_url: publicUrl }).eq('id', user.id);
    if (updateErr) setError(updateErr.message);
    else setAvatarUrl(publicUrl);
    setBusy(false);
    event.target.value = '';
  };

  return (
    <main className="layout">
      <header className="topbar">
        <div>
          <p className="eyebrow">{t.brand}</p>
          <h1>{t.readingSessions}</h1>
        </div>
        <div className="row-actions">
          <LanguageSwitcher language={language} setLanguage={setLanguage} t={t} />
          <button onClick={() => supabase.auth.signOut()}>{t.signOut}</button>
        </div>
      </header>
      <section className="card">
        <h2>{t.yourProfile}</h2>
        <div className="profile-row">
          <div className="avatar-wrap">{avatarUrl ? <img src={avatarUrl} alt={t.profileAvatarAlt} className="avatar" /> : <div className="avatar placeholder">BF</div>}</div>
          <div className="stack profile-actions">
            <form onSubmit={saveDisplayName} className="profile-form">
              <label>{t.displayName}<input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder={t.yourName} /></label>
              <button disabled={busy}>{t.saveProfile}</button>
            </form>
            <label className="upload-label">{t.uploadAvatar}<input type="file" accept="image/*" onChange={onAvatarChange} disabled={busy} /></label>
          </div>
        </div>
      </section>
      <section className="card">
        <h2>{t.createSession}</h2>
        <form onSubmit={createSession} className="grid-form">
          <label>{t.bookTitle}<input value={bookTitle} onChange={(e) => setBookTitle(e.target.value)} required /></label>
          <label>{t.author}<input value={bookAuthor} onChange={(e) => setBookAuthor(e.target.value)} required /></label>
          <label>{t.totalChapters}<input type="number" min={1} value={chaptersTotal} onChange={(e) => setChaptersTotal(Number(e.target.value))} required /></label>
          <button disabled={busy}>{t.create}</button>
        </form>
      </section>
      <section className="card">
        <h2>{t.allSessions}</h2>
        <div className="session-list">
          {sessions.map((item) => (
            <article key={item.id} className="session-row">
              <div><h3>{item.book_title}</h3><p className="muted">{t.authorAndChapters(item.book_author, item.chapters_total)}</p></div>
              <div className="row-actions">
                {memberships.has(item.id) ? <Link to={`/sessions/${item.id}`} className="link-button">{t.open}</Link> : <button disabled={busy} onClick={() => joinSession(item.id)}>{t.join}</button>}
              </div>
            </article>
          ))}
          {sessions.length === 0 && <p className="muted">{t.noSessionsYet}</p>}
        </div>
      </section>
      {error && <p className="message">{error}</p>}
    </main>
  );
}

function SessionPage({ user, language, setLanguage, t }: { user: User; language: Language; setLanguage: (language: Language) => void; t: Messages }) {
  const { sessionId = '' } = useParams();
  const navigate = useNavigate();
  const [session, setSession] = useState<ReadingSession | null>(null);
  const [members, setMembers] = useState<SessionMember[]>([]);
  const [progress, setProgress] = useState<Record<string, ProgressUpdate>>({});
  const [comments, setComments] = useState<SessionComment[]>([]);
  const [chapterReached, setChapterReached] = useState(0);
  const [newComment, setNewComment] = useState('');
  const [isMember, setIsMember] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadSession = async () => {
    const [{ data: sessionRow, error: sessionError }, { data: membershipRows, error: membershipErr }] = await Promise.all([
      supabase.from('reading_sessions').select('*').eq('id', sessionId).single(),
      supabase.from('session_members').select('*').eq('session_id', sessionId),
    ]);
    if (sessionError || membershipErr || !sessionRow) return setError(sessionError?.message ?? membershipErr?.message ?? t.couldNotLoadSession);
    const rows = (membershipRows ?? []) as SessionMember[];
    setSession(sessionRow as ReadingSession);
    setMembers(rows);
    setIsMember(rows.some((item) => item.user_id === user.id));
  };

  const loadProgress = async () => {
    const { data, error: progressError } = await supabase.from('progress_updates').select('*').eq('session_id', sessionId).order('created_at', { ascending: false });
    if (progressError) return setError(progressError.message);
    const latest: Record<string, ProgressUpdate> = {};
    for (const row of (data ?? []) as ProgressUpdate[]) if (!latest[row.user_id]) latest[row.user_id] = row;
    setProgress(latest);
    if (latest[user.id]) setChapterReached(latest[user.id].chapter_reached);
  };

  const loadComments = async () => {
    const { data, error: commentsError } = await supabase
      .from('session_comments')
      .select('id,session_id,user_id,content,created_at,profiles(display_name),comment_reactions(id,comment_id,user_id,emoji)')
      .eq('session_id', sessionId)
      .order('created_at', { ascending: true });
    if (commentsError) return setError(commentsError.message);
    setComments((data ?? []) as SessionComment[]);
  };

  useEffect(() => {
    ensureProfile(user);
    loadSession();
    loadProgress();
    loadComments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, user.id]);

  useEffect(() => {
    const channel = supabase
      .channel(`session-${sessionId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'session_comments', filter: `session_id=eq.${sessionId}` }, loadComments)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'comment_reactions' }, loadComments)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'progress_updates', filter: `session_id=eq.${sessionId}` }, loadProgress)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [sessionId]);

  const progressCards = useMemo(() => {
    if (!session) return [];
    return members.map((member) => {
      const chapter = progress[member.user_id]?.chapter_reached ?? 0;
      return { userId: member.user_id, label: member.user_id === user.id ? t.you : member.user_id.slice(0, 8), chapter, percent: Math.round((chapter / session.chapters_total) * 100) };
    });
  }, [members, progress, session, t, user.id]);

  if (!session) return <main className="layout"><div className="row-actions"><button onClick={() => navigate('/')}>{t.back}</button><LanguageSwitcher language={language} setLanguage={setLanguage} t={t} /></div><p className="muted">{t.loadingSession}</p>{error && <p className="message">{error}</p>}</main>;

  return (
    <main className="layout">
      <header className="topbar"><div><p className="eyebrow">{t.session}</p><h1>{session.book_title}</h1><p className="muted">{t.authorAndChapters(session.book_author, session.chapters_total)}</p></div><div className="row-actions"><LanguageSwitcher language={language} setLanguage={setLanguage} t={t} /><button onClick={() => navigate('/')}>{t.back}</button></div></header>
      {!isMember ? <section className="card"><p className="muted">{t.joinSessionHint}</p><button onClick={async () => { const pe = await ensureProfile(user); if (pe) return setError(pe.message); const { error: je } = await supabase.from('session_members').insert({ session_id: sessionId, user_id: user.id }); if (je) return setError(je.message); await loadSession(); }}>{t.joinSession}</button></section> : <>
        <section className="card"><h2>{t.yourProgress}</h2><div className="progress-entry"><label>{t.chapterReached}<input type="number" min={0} max={session.chapters_total} value={chapterReached} onChange={(e) => setChapterReached(Number(e.target.value))} /></label><button disabled={busy} onClick={async () => { if (chapterReached < 0 || chapterReached > session.chapters_total) return setError(t.progressMustBeBetween(session.chapters_total)); setBusy(true); const pe = await ensureProfile(user); if (pe) return setError(pe.message), setBusy(false); const { error: ue } = await supabase.from('progress_updates').insert({ session_id: sessionId, user_id: user.id, chapter_reached: chapterReached }); if (ue) setError(ue.message); else await loadProgress(); setBusy(false); }}>{t.saveProgress}</button></div></section>
        <section className="card"><h2>{t.groupProgress}</h2><div className="stack">{progressCards.map((card) => <div key={card.userId}><p>{t.memberChapterProgress(card.label, card.chapter, session.chapters_total)}</p><div className="progress-track"><div className="progress-fill" style={{ width: `${card.percent}%` }} /></div></div>)}</div></section>
        <section className="card"><h2>{t.discussion}</h2><form onSubmit={async (event) => { event.preventDefault(); if (!newComment.trim()) return; const pe = await ensureProfile(user); if (pe) return setError(pe.message); const { error: ce } = await supabase.from('session_comments').insert({ session_id: sessionId, user_id: user.id, content: newComment.trim() }); if (ce) return setError(ce.message); setNewComment(''); }} className="comment-form"><textarea value={newComment} onChange={(e) => setNewComment(e.target.value)} rows={3} placeholder={t.writeComment} /><button>{t.postComment}</button></form><div className="stack">{comments.map((comment) => <article key={comment.id} className="comment"><p>{comment.content}</p><p className="muted small">{new Date(comment.created_at).toLocaleString()}</p><div className="reaction-row">{REACTION_EMOJI.map((emoji) => { const count = (comment.comment_reactions ?? []).filter((item) => item.emoji === emoji).length; const active = (comment.comment_reactions ?? []).some((item) => item.emoji === emoji && item.user_id === user.id); return <button type="button" key={emoji} className={active ? 'reaction active' : 'reaction'} onClick={async () => { const pe = await ensureProfile(user); if (pe) return setError(pe.message); const existing = (comment.comment_reactions ?? []).find((item) => item.user_id === user.id && item.emoji === emoji); if (existing) await supabase.from('comment_reactions').delete().eq('id', existing.id); else await supabase.from('comment_reactions').insert({ comment_id: comment.id, user_id: user.id, emoji }); }}>{emoji} {count > 0 ? count : ''}</button>; })}</div></article>)}{comments.length === 0 && <p className="muted">{t.noCommentsYet}</p>}</div></section>
      </>}
      {error && <p className="message">{error}</p>}
    </main>
  );
}

export default AppMain;
