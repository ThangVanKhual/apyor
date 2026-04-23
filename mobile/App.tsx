import { useEffect, useMemo, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { StatusBar } from 'expo-status-bar';
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { supabase } from './src/lib/supabase';
import type { ProgressUpdate, ReadingSession, SessionComment, SessionMember } from './src/types';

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

function formatProfileName(comment: SessionComment) {
  const profile = Array.isArray(comment.profiles) ? comment.profiles[0] : comment.profiles;
  return profile?.display_name ?? comment.user_id.slice(0, 8);
}

function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);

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

  if (loadingSession) {
    return (
      <SafeAreaView style={styles.centered}>
        <ActivityIndicator />
        <Text style={styles.muted}>Loading...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.app}>
      <StatusBar style="dark" />
      {session ? <AppShell user={session.user} /> : <AuthScreen />}
    </SafeAreaView>
  );
}

function AuthScreen() {
  const [isSignup, setIsSignup] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async () => {
    if (!email || !password || (isSignup && !displayName)) {
      setMessage('Please fill all required fields.');
      return;
    }

    setSubmitting(true);
    setMessage('');

    if (isSignup) {
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) {
        setMessage(error.message);
      } else {
        if (data.user) {
          await supabase.from('profiles').upsert({
            id: data.user.id,
            display_name: displayName || email.split('@')[0],
          });
        }
        setMessage('Account created. Check your email if confirmation is enabled.');
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        setMessage(error.message);
      }
    }

    setSubmitting(false);
  };

  return (
    <ScrollView contentContainerStyle={styles.authWrap}>
      <Text style={styles.eyebrow}>Books & Friends</Text>
      <Text style={styles.title}>Read together, chapter by chapter.</Text>
      <Text style={styles.muted}>Simple social reading groups with progress and discussion.</Text>
      <View style={styles.card}>
        {isSignup ? (
          <TextInput
            value={displayName}
            onChangeText={setDisplayName}
            placeholder="Display name"
            style={styles.input}
            autoCapitalize="words"
          />
        ) : null}
        <TextInput
          value={email}
          onChangeText={setEmail}
          placeholder="Email"
          style={styles.input}
          autoCapitalize="none"
          keyboardType="email-address"
        />
        <TextInput
          value={password}
          onChangeText={setPassword}
          placeholder="Password"
          secureTextEntry
          style={styles.input}
        />
        <Pressable style={[styles.button, submitting && styles.buttonDisabled]} disabled={submitting} onPress={onSubmit}>
          <Text style={styles.buttonText}>{submitting ? 'Please wait...' : isSignup ? 'Create account' : 'Sign in'}</Text>
        </Pressable>
        <Pressable onPress={() => setIsSignup((prev) => !prev)}>
          <Text style={styles.linkText}>{isSignup ? 'Already have an account? Sign in' : 'Need an account? Sign up'}</Text>
        </Pressable>
      </View>
      {message ? <Text style={styles.message}>{message}</Text> : null}
    </ScrollView>
  );
}

function AppShell({ user }: { user: User }) {
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);

  if (currentSessionId) {
    return <SessionScreen user={user} sessionId={currentSessionId} onBack={() => setCurrentSessionId(null)} />;
  }

  return <DashboardScreen user={user} onOpenSession={setCurrentSessionId} />;
}

function DashboardScreen({ user, onOpenSession }: { user: User; onOpenSession: (sessionId: string) => void }) {
  const [sessions, setSessions] = useState<ReadingSession[]>([]);
  const [memberships, setMemberships] = useState<Set<string>>(new Set());
  const [bookTitle, setBookTitle] = useState('');
  const [bookAuthor, setBookAuthor] = useState('');
  const [chaptersTotal, setChaptersTotal] = useState('12');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const loadData = async () => {
    const [{ data: sessionRows, error: sessionErr }, { data: memberRows, error: memberErr }] = await Promise.all([
      supabase.from('reading_sessions').select('*').order('created_at', { ascending: false }),
      supabase.from('session_members').select('session_id').eq('user_id', user.id),
    ]);

    if (sessionErr || memberErr) {
      setError(sessionErr?.message ?? memberErr?.message ?? 'Could not load sessions.');
      return;
    }

    setSessions((sessionRows ?? []) as ReadingSession[]);
    setMemberships(new Set((memberRows ?? []).map((row) => row.session_id as string)));
  };

  useEffect(() => {
    ensureProfile(user);
    loadData();
  }, [user.id]);

  const createSession = async () => {
    if (!bookTitle.trim() || !bookAuthor.trim()) {
      setError('Book title and author are required.');
      return;
    }

    const chapterCount = Number(chaptersTotal);
    if (!Number.isFinite(chapterCount) || chapterCount <= 0) {
      setError('Total chapters must be greater than 0.');
      return;
    }

    setBusy(true);
    setError('');

    const profileError = await ensureProfile(user);
    if (profileError) {
      setError(profileError.message);
      setBusy(false);
      return;
    }

    const { data, error: createError } = await supabase
      .from('reading_sessions')
      .insert({
        created_by: user.id,
        book_title: bookTitle.trim(),
        book_author: bookAuthor.trim(),
        chapters_total: chapterCount,
      })
      .select('id')
      .single();

    if (createError || !data) {
      setError(createError?.message ?? 'Could not create session.');
      setBusy(false);
      return;
    }

    await supabase.from('session_members').insert({ session_id: data.id, user_id: user.id });
    setBookTitle('');
    setBookAuthor('');
    setChaptersTotal('12');
    await loadData();
    setBusy(false);
  };

  const joinSession = async (sessionId: string) => {
    setBusy(true);
    setError('');
    const { error: joinError } = await supabase.from('session_members').insert({ session_id: sessionId, user_id: user.id });
    if (joinError) {
      setError(joinError.message);
    } else {
      setMemberships((prev) => new Set([...prev, sessionId]));
    }
    setBusy(false);
  };

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.topBar}>
        <View>
          <Text style={styles.eyebrow}>Books & Friends</Text>
          <Text style={styles.sectionTitle}>Reading Sessions</Text>
        </View>
        <Pressable style={styles.outlineButton} onPress={signOut}>
          <Text>Sign out</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Create session</Text>
        <TextInput value={bookTitle} onChangeText={setBookTitle} placeholder="Book title" style={styles.input} />
        <TextInput value={bookAuthor} onChangeText={setBookAuthor} placeholder="Author" style={styles.input} />
        <TextInput
          value={chaptersTotal}
          onChangeText={setChaptersTotal}
          placeholder="Total chapters"
          style={styles.input}
          keyboardType="numeric"
        />
        <Pressable style={[styles.button, busy && styles.buttonDisabled]} onPress={createSession} disabled={busy}>
          <Text style={styles.buttonText}>Create</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>All sessions</Text>
        {sessions.map((item) => (
          <View key={item.id} style={styles.rowBetween}>
            <View style={styles.sessionTextWrap}>
              <Text style={styles.rowTitle}>{item.book_title}</Text>
              <Text style={styles.muted}>
                {item.book_author} - {item.chapters_total} chapters
              </Text>
            </View>
            {memberships.has(item.id) ? (
              <Pressable style={styles.outlineButton} onPress={() => onOpenSession(item.id)}>
                <Text>Open</Text>
              </Pressable>
            ) : (
              <Pressable style={[styles.outlineButton, busy && styles.buttonDisabled]} disabled={busy} onPress={() => joinSession(item.id)}>
                <Text>Join</Text>
              </Pressable>
            )}
          </View>
        ))}
        {sessions.length === 0 ? <Text style={styles.muted}>No sessions yet. Create the first one.</Text> : null}
      </View>

      {error ? <Text style={styles.message}>{error}</Text> : null}
    </ScrollView>
  );
}

function SessionScreen({ user, sessionId, onBack }: { user: User; sessionId: string; onBack: () => void }) {
  const [session, setSession] = useState<ReadingSession | null>(null);
  const [members, setMembers] = useState<SessionMember[]>([]);
  const [progress, setProgress] = useState<Record<string, ProgressUpdate>>({});
  const [comments, setComments] = useState<SessionComment[]>([]);
  const [chapterReached, setChapterReached] = useState('0');
  const [newComment, setNewComment] = useState('');
  const [isMember, setIsMember] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const loadSession = async () => {
    const [{ data: sessionRow, error: sessionError }, { data: membershipRows, error: membershipErr }] = await Promise.all([
      supabase.from('reading_sessions').select('*').eq('id', sessionId).single(),
      supabase.from('session_members').select('*').eq('session_id', sessionId),
    ]);

    if (sessionError || membershipErr || !sessionRow) {
      setError(sessionError?.message ?? membershipErr?.message ?? 'Could not load session.');
      return;
    }

    setSession(sessionRow as ReadingSession);
    const rows = (membershipRows ?? []) as SessionMember[];
    setMembers(rows);
    setIsMember(rows.some((item) => item.user_id === user.id));
  };

  const loadProgress = async () => {
    const { data, error: progressError } = await supabase
      .from('progress_updates')
      .select('*')
      .eq('session_id', sessionId)
      .order('created_at', { ascending: false });

    if (progressError) {
      setError(progressError.message);
      return;
    }

    const latest: Record<string, ProgressUpdate> = {};
    for (const row of (data ?? []) as ProgressUpdate[]) {
      if (!latest[row.user_id]) {
        latest[row.user_id] = row;
      }
    }
    setProgress(latest);
    if (latest[user.id]) {
      setChapterReached(String(latest[user.id].chapter_reached));
    }
  };

  const loadComments = async () => {
    const { data, error: commentsError } = await supabase
      .from('session_comments')
      .select('id,session_id,user_id,content,created_at,profiles(display_name),comment_reactions(id,comment_id,user_id,emoji)')
      .eq('session_id', sessionId)
      .order('created_at', { ascending: true });

    if (commentsError) {
      setError(commentsError.message);
      return;
    }

    setComments((data ?? []) as SessionComment[]);
  };

  useEffect(() => {
    ensureProfile(user);
    loadSession();
    loadProgress();
    loadComments();
  }, [sessionId, user.id]);

  useEffect(() => {
    const channel = supabase
      .channel(`session-${sessionId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'session_comments', filter: `session_id=eq.${sessionId}` }, loadComments)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'comment_reactions' }, loadComments)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'progress_updates', filter: `session_id=eq.${sessionId}` }, loadProgress)
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [sessionId]);

  const joinSession = async () => {
    const profileError = await ensureProfile(user);
    if (profileError) {
      setError(profileError.message);
      return;
    }
    const { error: joinErr } = await supabase.from('session_members').insert({ session_id: sessionId, user_id: user.id });
    if (joinErr) {
      setError(joinErr.message);
      return;
    }
    await loadSession();
  };

  const submitProgress = async () => {
    if (!session) {
      return;
    }
    const chapter = Number(chapterReached);
    if (!Number.isFinite(chapter) || chapter < 0 || chapter > session.chapters_total) {
      setError(`Progress must be between 0 and ${session.chapters_total}`);
      return;
    }

    setBusy(true);
    const profileError = await ensureProfile(user);
    if (profileError) {
      setError(profileError.message);
      setBusy(false);
      return;
    }

    const { error: updateErr } = await supabase
      .from('progress_updates')
      .insert({ session_id: sessionId, user_id: user.id, chapter_reached: chapter });

    if (updateErr) {
      setError(updateErr.message);
    } else {
      await loadProgress();
    }
    setBusy(false);
  };

  const postComment = async () => {
    if (!newComment.trim()) {
      return;
    }

    const profileError = await ensureProfile(user);
    if (profileError) {
      setError(profileError.message);
      return;
    }

    const { error: commentErr } = await supabase
      .from('session_comments')
      .insert({ session_id: sessionId, user_id: user.id, content: newComment.trim() });

    if (commentErr) {
      setError(commentErr.message);
      return;
    }
    setNewComment('');
  };

  const toggleReaction = async (comment: SessionComment, emoji: string) => {
    const profileError = await ensureProfile(user);
    if (profileError) {
      setError(profileError.message);
      return;
    }
    const existing = (comment.comment_reactions ?? []).find((item) => item.user_id === user.id && item.emoji === emoji);
    if (existing) {
      await supabase.from('comment_reactions').delete().eq('id', existing.id);
    } else {
      await supabase.from('comment_reactions').insert({ comment_id: comment.id, user_id: user.id, emoji });
    }
  };

  const progressCards = useMemo(() => {
    if (!session) {
      return [];
    }
    return members.map((member) => {
      const chapter = progress[member.user_id]?.chapter_reached ?? 0;
      return {
        userId: member.user_id,
        label: member.user_id === user.id ? 'You' : member.user_id.slice(0, 8),
        chapter,
        percent: Math.round((chapter / session.chapters_total) * 100),
      };
    });
  }, [members, progress, session, user.id]);

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.topBar}>
        <View style={styles.sessionTextWrap}>
          <Text style={styles.eyebrow}>Session</Text>
          <Text style={styles.sectionTitle}>{session?.book_title ?? 'Loading session...'}</Text>
          {session ? (
            <Text style={styles.muted}>
              {session.book_author} - {session.chapters_total} chapters
            </Text>
          ) : null}
        </View>
        <Pressable style={styles.outlineButton} onPress={onBack}>
          <Text>Back</Text>
        </Pressable>
      </View>

      {!session ? (
        <ActivityIndicator />
      ) : !isMember ? (
        <View style={styles.card}>
          <Text style={styles.muted}>Join this session to track progress and join discussion.</Text>
          <Pressable style={styles.button} onPress={joinSession}>
            <Text style={styles.buttonText}>Join session</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Your progress</Text>
            <TextInput
              value={chapterReached}
              onChangeText={setChapterReached}
              keyboardType="numeric"
              placeholder="Chapter reached"
              style={styles.input}
            />
            <Pressable style={[styles.button, busy && styles.buttonDisabled]} onPress={submitProgress} disabled={busy}>
              <Text style={styles.buttonText}>Save progress</Text>
            </Pressable>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Group progress</Text>
            {progressCards.map((card) => (
              <View key={card.userId} style={styles.stackGap}>
                <Text>
                  {card.label}: Chapter {card.chapter} / {session.chapters_total}
                </Text>
                <View style={styles.progressTrack}>
                  <View style={[styles.progressFill, { width: `${card.percent}%` }]} />
                </View>
              </View>
            ))}
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Discussion</Text>
            <TextInput
              value={newComment}
              onChangeText={setNewComment}
              placeholder="Write a comment..."
              multiline
              style={[styles.input, styles.multilineInput]}
            />
            <Pressable style={styles.button} onPress={postComment}>
              <Text style={styles.buttonText}>Post comment</Text>
            </Pressable>
            {comments.map((comment) => (
              <View key={comment.id} style={styles.commentCard}>
                <Text style={styles.rowTitle}>{formatProfileName(comment)}</Text>
                <Text>{comment.content}</Text>
                <Text style={styles.smallMuted}>{new Date(comment.created_at).toLocaleString()}</Text>
                <View style={styles.reactionRow}>
                  {REACTION_EMOJI.map((emoji) => {
                    const count = (comment.comment_reactions ?? []).filter((item) => item.emoji === emoji).length;
                    const active = (comment.comment_reactions ?? []).some((item) => item.emoji === emoji && item.user_id === user.id);
                    return (
                      <Pressable key={emoji} style={[styles.reactionButton, active && styles.reactionButtonActive]} onPress={() => toggleReaction(comment, emoji)}>
                        <Text>{emoji} {count > 0 ? count : ''}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ))}
            {comments.length === 0 ? <Text style={styles.muted}>No comments yet.</Text> : null}
          </View>
        </>
      )}
      {error ? <Text style={styles.message}>{error}</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  app: {
    flex: 1,
    backgroundColor: '#f4f4f5',
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  authWrap: {
    padding: 16,
    gap: 12,
  },
  page: {
    padding: 16,
    gap: 12,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 12,
    gap: 10,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
  },
  eyebrow: {
    fontSize: 12,
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: '#71717a',
    fontWeight: '600',
  },
  muted: {
    color: '#71717a',
  },
  smallMuted: {
    color: '#71717a',
    fontSize: 12,
  },
  input: {
    borderWidth: 1,
    borderColor: '#d4d4d8',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    backgroundColor: '#fff',
  },
  multilineInput: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  button: {
    backgroundColor: '#18181b',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  buttonText: {
    color: '#fff',
    fontWeight: '600',
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  outlineButton: {
    borderWidth: 1,
    borderColor: '#d4d4d8',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  linkText: {
    color: '#0a66d1',
    fontWeight: '600',
    marginTop: 4,
  },
  message: {
    color: '#dc2626',
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
  },
  rowTitle: {
    fontWeight: '600',
  },
  sessionTextWrap: {
    flex: 1,
    gap: 3,
  },
  progressTrack: {
    height: 8,
    borderRadius: 999,
    backgroundColor: '#e4e4e7',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#2563eb',
  },
  stackGap: {
    gap: 4,
    marginBottom: 8,
  },
  commentCard: {
    borderWidth: 1,
    borderColor: '#e4e4e7',
    borderRadius: 8,
    padding: 10,
    gap: 6,
  },
  reactionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  reactionButton: {
    borderWidth: 1,
    borderColor: '#d4d4d8',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  reactionButtonActive: {
    backgroundColor: '#eff6ff',
    borderColor: '#60a5fa',
  },
});

export default App;
