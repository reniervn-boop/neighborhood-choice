'use client';

/**
 * Feed state.
 *
 * Deliberately not an `onSnapshot` listener. Two hooks in this codebase open
 * unbounded real-time listeners that re-read an entire collection on every
 * navigation; the feed will be the biggest collection in the app and is read
 * on a cracked phone over Joburg mobile data, so it pages with real cursors
 * and loads the next page only when a resident asks for it.
 *
 * Every read is bounded by `withTimeout` inside the service, so a degraded
 * connection renders an empty feed with a retry rather than a spinner that
 * never resolves.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchFeedPage,
  fetchPinnedPosts,
  fetchPost,
  fetchComments,
  fetchMyPosts,
  fetchMyReactions,
  toggleReaction,
} from '@/lib/services/postService';
import { Post, PostComment, PostKind, FEED_PAGE_SIZE } from '@/lib/types/community';

export interface FeedState {
  /** Pinned and urgent posts, shown above the chronological list. */
  pinned: Post[];
  posts: Post[];
  loading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  error: string | null;
  /** Post ids this resident has reacted to. */
  reacted: Set<string>;
  /** When this data was read, for anything that needs "now" while rendering. */
  loadedAt: number;
  loadMore: () => Promise<void>;
  refresh: () => Promise<void>;
  react: (post: Post) => Promise<void>;
}

export function useFeed(kind: PostKind | undefined, uid: string | undefined): FeedState {
  const [pinned, setPinned] = useState<Post[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reacted, setReacted] = useState<Set<string>>(new Set());
  const [loadedAt, setLoadedAt] = useState(0);

  /** The opaque Firestore cursor for the next page. */
  const cursor = useRef<unknown>(null);
  /** Guards against two in-flight page loads appending the same page twice. */
  const inFlight = useRef(false);

  const loadReactions = useCallback(
    async (list: Post[]) => {
      if (!uid || list.length === 0) return;
      const mine = await fetchMyReactions(
        list.map((p) => p.id),
        uid,
      );
      setReacted((previous) => new Set([...previous, ...mine]));
    },
    [uid],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    cursor.current = null;

    try {
      // Pinned posts are a separate, tiny query; a failure there must not
      // cost the resident the feed itself.
      const [page, pinnedPosts] = await Promise.all([
        fetchFeedPage({ kind }),
        fetchPinnedPosts().catch(() => [] as Post[]),
      ]);

      cursor.current = page.cursor;
      setPosts(page.items);
      setHasMore(page.hasMore);
      setPinned(kind ? [] : pinnedPosts);
      setLoadedAt(Date.now());
      await loadReactions([...page.items, ...pinnedPosts]);
    } catch (err) {
      setError(
        err instanceof Error && err.message === 'timeout'
          ? 'The feed is taking too long to load. Check your signal and try again.'
          : 'Could not load the feed.',
      );
    } finally {
      setLoading(false);
    }
  }, [kind, loadReactions]);

  useEffect(() => {
    load();
  }, [load]);

  const loadMore = useCallback(async () => {
    if (inFlight.current || !hasMore) return;
    inFlight.current = true;
    setLoadingMore(true);
    try {
      const page = await fetchFeedPage({ kind, cursor: cursor.current });
      cursor.current = page.cursor;
      setPosts((previous) => {
        // Belt and braces against a duplicated page if a cursor is reused.
        const seen = new Set(previous.map((p) => p.id));
        return [...previous, ...page.items.filter((p) => !seen.has(p.id))];
      });
      setHasMore(page.hasMore);
      await loadReactions(page.items);
    } catch {
      setError('Could not load more posts.');
    } finally {
      setLoadingMore(false);
      inFlight.current = false;
    }
  }, [hasMore, kind, loadReactions]);

  /**
   * Toggles the reaction and moves the count locally, so the tap feels
   * instant. The count is cosmetic — if the write fails the next load corrects
   * it, and nothing depends on it being exact.
   */
  const react = useCallback(
    async (post: Post) => {
      if (!uid) return;
      const had = reacted.has(post.id);

      setReacted((previous) => {
        const next = new Set(previous);
        if (had) next.delete(post.id);
        else next.add(post.id);
        return next;
      });
      const shift = (list: Post[]) =>
        list.map((p) =>
          p.id === post.id
            ? { ...p, reactionCount: Math.max(0, p.reactionCount + (had ? -1 : 1)) }
            : p,
        );
      setPosts(shift);
      setPinned(shift);

      try {
        await toggleReaction(post.id, uid, had);
      } catch {
        /* the next load corrects it */
      }
    },
    [reacted, uid],
  );

  return {
    pinned,
    posts,
    loading,
    loadingMore,
    hasMore,
    error,
    reacted,
    loadedAt,
    loadMore,
    refresh: load,
    react,
  };
}

export { FEED_PAGE_SIZE };

// ─── one post and its thread ─────────────────────────────────────────────────

export interface PostThreadState {
  post: Post | null;
  comments: PostComment[];
  loading: boolean;
  error: string | null;
  notFound: boolean;
  loadedAt: number;
  refresh: () => Promise<void>;
}

export function usePostThread(postId: string): PostThreadState {
  const [post, setPost] = useState<Post | null>(null);
  const [comments, setComments] = useState<PostComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [loadedAt, setLoadedAt] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const found = await fetchPost(postId);
      if (!found) {
        setNotFound(true);
        return;
      }
      setPost(found);
      setLoadedAt(Date.now());
      setComments(await fetchComments(postId).catch(() => []));
    } catch {
      setError('Could not open that post.');
    } finally {
      setLoading(false);
    }
  }, [postId]);

  useEffect(() => {
    load();
  }, [load]);

  return { post, comments, loading, error, notFound, loadedAt, refresh: load };
}

// ─── a resident's own posts ──────────────────────────────────────────────────

export interface MyPostsState {
  posts: Post[];
  loading: boolean;
  refresh: () => Promise<void>;
}

/**
 * A resident's own posts, removed ones included.
 *
 * They are entitled to see what was taken down, who took it down and why —
 * that page is where the appeal starts.
 */
export function useMyPosts(uid: string | undefined): MyPostsState {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!uid) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      setPosts(await fetchMyPosts(uid));
    } catch {
      setPosts([]);
    } finally {
      setLoading(false);
    }
  }, [uid]);

  useEffect(() => {
    load();
  }, [load]);

  return { posts, loading, refresh: load };
}
