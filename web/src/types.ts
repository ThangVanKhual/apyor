export type ReadingSession = {
  id: string;
  created_by: string;
  book_title: string;
  book_author: string;
  chapters_total: number;
  created_at: string;
};

export type Profile = {
  display_name: string | null;
};

export type SessionMember = {
  id: string;
  session_id: string;
  user_id: string;
  joined_at: string;
  profiles?: Profile | null;
};

export type ProgressUpdate = {
  id: string;
  session_id: string;
  user_id: string;
  chapter_reached: number;
  created_at: string;
};

export type CommentReaction = {
  id: string;
  comment_id: string;
  user_id: string;
  emoji: string;
};

export type SessionComment = {
  id: string;
  session_id: string;
  user_id: string;
  content: string;
  created_at: string;
  profiles?: Profile[] | Profile | null;
  comment_reactions?: CommentReaction[];
};
