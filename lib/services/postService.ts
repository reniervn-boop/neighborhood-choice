/**
 * The feed and the moderation spine.
 *
 * Read the moderation half first. It is not a safety feature bolted onto a
 * posting feature — it is the reason the posting feature is allowed to exist.
 * Every resident-authored thing in this app gets a report button, lands in a
 * queue, is removed by a named committee member with a reason, and can be
 * appealed to a different one.
 */

import { storage } from '@/lib/firebase/config';
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { withTimeout } from '@/lib/utils/async';
import { notifyTopic, notifyUser } from '@/lib/services/notificationService';
import * as repo from '@/lib/repositories/postRepository';
import {
  Post,
  PostComment,
  PostKind,
  PostReport,
  ModerationAppeal,
  ModerationEvent,
  ModerationTargetType,
  ReportReason,
  Page,
  postKindInfo,
} from '@/lib/types/community';

/** Photos get resized by nobody, so cap the upload. */
export const MAX_POST_PHOTO = 8 * 1024 * 1024;

const TITLE_MIN = 3;
const TITLE_MAX = 90;
const BODY_MIN = 10;
const BODY_MAX = 2000;
const COMMENT_MAX = 1000;

/** A resident's own urgent pin lasts this long, then drops off by itself. */
const URGENT_PIN_HOURS = 12;

// ════════════════════════════════════════════════════════════════════════════
// CONTENT RULES — enforced in the posting flow, not only after the fact
// ════════════════════════════════════════════════════════════════════════════

/**
 * Race and colour-group words, English and Afrikaans.
 *
 * Why this list exists: describing people by race in neighbourhood crime posts
 * is the single thing that has done Nextdoor and Ring the most reputational
 * damage, and in South Africa it carries both defamation and Equality Court
 * exposure. A voluntary residents' association cannot survive becoming a
 * racial-profiling channel, so the app refuses to be one.
 *
 * A term on its own is fine — "a white Polo", "the black gate" — so a match
 * only counts when the word is sitting next to a word for a person. See
 * `checkContent`.
 */
const RACE_TERMS: readonly string[] = [
  'black', 'white', 'coloured', 'colored', 'indian', 'asian', 'african',
  'caucasian', 'brown', 'oriental', 'bantu', 'negro', 'mixed',
  // Afrikaans
  'swart', 'wit', 'witte', 'bruin', 'blank', 'blanke', 'kleurling', 'kleurlinge',
];

/**
 * Nationality words, which in an incident post do exactly the same work as a
 * race word and cause exactly the same harm.
 */
const NATIONALITY_TERMS: readonly string[] = [
  'zimbabwean', 'zimbabweans', 'zim', 'mozambican', 'mozambicans', 'nigerian',
  'nigerians', 'somali', 'somalis', 'somalian', 'malawian', 'malawians',
  'ethiopian', 'ethiopians', 'pakistani', 'pakistanis', 'bangladeshi',
  'chinese', 'congolese', 'lesotho', 'basotho', 'foreign', 'foreigner',
  'foreigners', 'illegal', 'illegals', 'buitelander', 'buitelanders',
];

/**
 * Slurs. Blocked wherever they appear, with no adjacency test, because there
 * is no sentence in which they are acceptable on a neighbourhood noticeboard.
 *
 * Deliberately short and specific. The committee can extend it — see the
 * handoff note about moving this list into a Firestore config document so it
 * does not need a deploy.
 */
const SLURS: readonly string[] = [
  'kaffir', 'kaffer', 'kafir', 'kaffirs', 'kaffers',
  'makwerekwere', 'kwerekwere',
  'coolie', 'coolies',
  'hotnot', 'hotnots', 'boesman', 'boesmans',
  'darkie', 'darkies', 'darky',
  'nigger', 'niggers',
  'houtkop', 'houtkoppe',
];

/**
 * Abbreviations residents copy across from WhatsApp crime groups — "2 BM
 * walking down Lark Rd". Blocked on sight; nothing else in a neighbourhood
 * post spells itself this way.
 */
const RACE_ABBREVIATIONS: readonly string[] = ['bm', 'bf', 'wm', 'wf', 'bms', 'wms'];

/** Words for a person. A race word next to one of these is a description of a person. */
const PERSON_NOUNS: readonly string[] = [
  'man', 'mans', 'men', 'male', 'males', 'woman', 'women', 'female', 'females',
  'guy', 'guys', 'boy', 'boys', 'girl', 'girls', 'lady', 'ladies',
  'person', 'persons', 'people', 'chap', 'chaps', 'bloke', 'blokes',
  'gentleman', 'gentlemen', 'youth', 'youths', 'teenager', 'teenagers', 'teen', 'teens',
  'suspect', 'suspects', 'individual', 'individuals', 'occupant', 'occupants',
  'driver', 'drivers', 'passenger', 'passengers', 'pedestrian', 'pedestrians',
  'hawker', 'hawkers', 'kid', 'kids', 'child', 'children', 'adult', 'adults',
  'family', 'families', 'group', 'guard', 'guards', 'worker', 'workers',
  'labourer', 'labourers', 'laborer', 'laborers',
  // Afrikaans
  'vrou', 'vroue', 'seun', 'seuns', 'meisie', 'meisies', 'ou', 'ouens',
  'mense', 'kerel', 'kerels', 'kinders', 'tiener', 'tieners', 'mans',
];

/** How many words may sit between a race word and a person word and still count. */
const ADJACENCY_WINDOW = 3;

export type ContentBlockKind = 'race_description' | 'slur';

export interface ContentCheck {
  ok: boolean;
  kind?: ContentBlockKind;
  /** The phrase we matched, so the resident is told exactly what to change. */
  matched?: string;
  /** Plain-language explanation and what to write instead. Empty when ok. */
  message: string;
}

const RACE_MESSAGE =
  'You cannot describe a person by race or nationality here — not in a sighting, not ' +
  'anywhere in the app. It tells your neighbours nothing about the person you saw and it ' +
  'puts you and the association on the wrong side of the law. Describe what helps instead: ' +
  'clothing, build, height, what they were carrying, which way they went, and the vehicle ' +
  'with its registration.';

const SLUR_MESSAGE =
  'That word cannot go on the neighbourhood feed. Please write the post again without it.';

function tokenise(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z\s]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function isRaceWord(token: string): boolean {
  return RACE_TERMS.includes(token) || NATIONALITY_TERMS.includes(token);
}

/**
 * Checks a piece of resident-written text against the one rule the product
 * enforces rather than merely publishes.
 *
 * The adjacency test is what makes this usable: "a white Toyota parked outside"
 * passes, "two white males in a Toyota" does not. Without it the check would
 * block half the useful sightings in the suburb and residents would learn to
 * work around it, which is worse than not having it.
 */
export function checkContent(text: string): ContentCheck {
  const tokens = tokenise(text);

  for (const token of tokens) {
    if (SLURS.includes(token)) {
      return { ok: false, kind: 'slur', matched: token, message: SLUR_MESSAGE };
    }
    if (RACE_ABBREVIATIONS.includes(token)) {
      return { ok: false, kind: 'race_description', matched: token, message: RACE_MESSAGE };
    }
  }

  for (let i = 0; i < tokens.length; i += 1) {
    if (!isRaceWord(tokens[i])) continue;

    // Look forward: "black male", "white young guy".
    for (let j = i + 1; j <= Math.min(i + ADJACENCY_WINDOW, tokens.length - 1); j += 1) {
      if (PERSON_NOUNS.includes(tokens[j])) {
        return {
          ok: false,
          kind: 'race_description',
          matched: tokens.slice(i, j + 1).join(' '),
          message: RACE_MESSAGE,
        };
      }
    }

    // Look back: "male, black", "the man was black".
    for (let j = i - 1; j >= Math.max(i - ADJACENCY_WINDOW, 0); j -= 1) {
      if (PERSON_NOUNS.includes(tokens[j])) {
        return {
          ok: false,
          kind: 'race_description',
          matched: tokens.slice(j, i + 1).join(' '),
          message: RACE_MESSAGE,
        };
      }
    }
  }

  return { ok: true, message: '' };
}

// ════════════════════════════════════════════════════════════════════════════
// POSTING
// ════════════════════════════════════════════════════════════════════════════

export interface PublishPostInput {
  authorId: string;
  /** The resident's own name, used only if `publicProfiles/{uid}` has none. */
  fallbackName: string;
  kind: PostKind;
  title: string;
  body: string;
  street?: string;
  photoFile?: File | null;
  onProgress?: (pct: number) => void;
  /**
   * Resident-set urgency, for a sighting that is happening right now. Pins the
   * post above the feed for 12 hours and nothing longer.
   */
  urgent?: boolean;
}

export type ServiceResult<T> = T | { error: string; contentCheck?: ContentCheck };

function failed<T>(result: ServiceResult<T>): result is { error: string; contentCheck?: ContentCheck } {
  return typeof result === 'object' && result !== null && 'error' in result;
}

export async function publishPost(
  input: PublishPostInput,
): Promise<ServiceResult<{ id: string }>> {
  const title = input.title.trim();
  const body = input.body.trim();

  if (title.length < TITLE_MIN) return { error: 'Give your post a short heading.' };
  if (title.length > TITLE_MAX) return { error: `Keep the heading under ${TITLE_MAX} characters.` };
  if (body.length < BODY_MIN) return { error: 'Tell your neighbours a bit more than that.' };
  if (body.length > BODY_MAX) return { error: `Keep the post under ${BODY_MAX} characters.` };

  const check = checkContent(`${title} ${body}`);
  if (!check.ok) return { error: check.message, contentCheck: check };

  let photoUrl: string | undefined;
  if (input.photoFile) {
    if (input.photoFile.size > MAX_POST_PHOTO) return { error: 'That photo is over 8 MB.' };
    try {
      photoUrl = await uploadPostPhoto(input.photoFile, input.authorId, input.onProgress);
    } catch {
      return { error: 'The photo would not upload. Try again, or post without it.' };
    }
  }

  const authorName = await repo.getPublicName(input.authorId, input.fallbackName);
  const urgent = Boolean(input.urgent) && input.kind === 'sighting';

  const id = await repo.createPost({
    authorId: input.authorId,
    authorName,
    kind: input.kind,
    title,
    body,
    street: input.street?.trim() || undefined,
    photoUrl,
    status: 'live',
    pinned: urgent,
    pinnedUntil: urgent ? Date.now() + URGENT_PIN_HOURS * 3600_000 : undefined,
  });

  await notifyTopic('community', {
    title: `${postKindInfo(input.kind).label}: ${title}`,
    body: input.street ? `${input.street} · ${body.slice(0, 90)}` : body.slice(0, 110),
    url: `/feed/${id}`,
  });

  return { id };
}

export function uploadPostPhoto(
  file: File,
  uid: string,
  onProgress?: (pct: number) => void,
): Promise<string> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storageRef = ref(storage, `posts/${uid}/${Date.now()}_${safeName}`);
  const task = uploadBytesResumable(storageRef, file, { contentType: file.type });
  return new Promise((resolve, reject) => {
    task.on(
      'state_changed',
      (s) => onProgress?.(Math.round((s.bytesTransferred / s.totalBytes) * 100)),
      reject,
      async () => resolve(await getDownloadURL(task.snapshot.ref)),
    );
  });
}

// ─── reading ─────────────────────────────────────────────────────────────────

export async function fetchFeedPage(options: {
  kind?: PostKind;
  cursor?: unknown;
}): Promise<Page<Post>> {
  return withTimeout(repo.getFeedPage(options));
}

export async function fetchPinnedPosts(): Promise<Post[]> {
  return withTimeout(repo.getPinnedPosts());
}

export async function fetchPost(id: string): Promise<Post | null> {
  return withTimeout(repo.getPost(id));
}

export async function fetchComments(postId: string): Promise<PostComment[]> {
  return withTimeout(repo.getComments(postId));
}

export async function fetchMyPosts(authorId: string): Promise<Post[]> {
  return withTimeout(repo.getPostsByAuthor(authorId));
}

export async function fetchMyReactions(postIds: string[], uid: string): Promise<Set<string>> {
  try {
    return await withTimeout(repo.getMyReactions(postIds, uid));
  } catch {
    return new Set();
  }
}

export async function fetchModerationTrail(targetId: string): Promise<ModerationEvent[]> {
  return withTimeout(repo.getModerationTrail(targetId));
}

// ─── comments ────────────────────────────────────────────────────────────────

export interface AddCommentInput {
  postId: string;
  parentId?: string;
  authorId: string;
  fallbackName: string;
  body: string;
}

export async function addComment(
  input: AddCommentInput,
): Promise<ServiceResult<{ id: string }>> {
  const body = input.body.trim();
  if (body.length < 2) return { error: 'Write something first.' };
  if (body.length > COMMENT_MAX) return { error: `Keep it under ${COMMENT_MAX} characters.` };

  const check = checkContent(body);
  if (!check.ok) return { error: check.message, contentCheck: check };

  const authorName = await repo.getPublicName(input.authorId, input.fallbackName);

  const id = await repo.createComment({
    postId: input.postId,
    parentId: input.parentId,
    authorId: input.authorId,
    authorName,
    body,
    status: 'live',
  });

  // Best effort — a failed counter must not lose the comment.
  try {
    await repo.bumpPostCounter(input.postId, 'commentCount', 1);
  } catch {
    /* the thread still renders; the count is cosmetic */
  }

  return { id };
}

// ─── reactions ───────────────────────────────────────────────────────────────

/**
 * One reaction, "this helped me", toggled.
 *
 * Not a score and not a ranking signal — the feed stays chronological. It is
 * there so a neighbour who posts a warning at 23:00 can see in the morning
 * that eleven people were glad they did.
 */
export async function toggleReaction(
  postId: string,
  uid: string,
  reactedNow: boolean,
): Promise<void> {
  if (reactedNow) {
    await repo.removeReaction(postId, uid);
    await repo.bumpPostCounter(postId, 'reactionCount', -1);
  } else {
    await repo.addReaction(postId, uid);
    await repo.bumpPostCounter(postId, 'reactionCount', 1);
  }
}

// ════════════════════════════════════════════════════════════════════════════
// MODERATION
// ════════════════════════════════════════════════════════════════════════════

export interface ReportInput {
  targetType: ModerationTargetType;
  targetId: string;
  /** The post the content sits under. Equals `targetId` for a post or listing. */
  postId: string;
  reporterId: string;
  reporterName: string;
  reason: ReportReason;
  note?: string;
}

export async function reportContent(input: ReportInput): Promise<ServiceResult<{ id: string }>> {
  const already = await repo.hasReported(input.targetId, input.reporterId);
  if (already) {
    return { error: 'You have already reported this. The committee has it.' };
  }

  const id = await repo.createReport({
    targetType: input.targetType,
    targetId: input.targetId,
    postId: input.postId,
    reporterId: input.reporterId,
    reporterName: input.reporterName,
    reason: input.reason,
    note: input.note?.trim() || undefined,
  });

  if (input.targetType === 'post') {
    try {
      await repo.bumpPostCounter(input.targetId, 'reportCount', 1);
    } catch {
      /* cosmetic */
    }
  }

  await repo.logModerationEvent({
    targetType: input.targetType,
    targetId: input.targetId,
    action: 'reported',
    reason: input.reason,
    note: input.note?.trim() || undefined,
    actorId: input.reporterId,
    actorName: input.reporterName,
    actorRole: 'resident',
    reportId: id,
  });

  return { id };
}

export async function fetchOpenReports(): Promise<PostReport[]> {
  return withTimeout(repo.getOpenReports());
}

export async function fetchResolvedReports(): Promise<PostReport[]> {
  return withTimeout(repo.getResolvedReports());
}

export async function fetchModerationLog(): Promise<ModerationEvent[]> {
  return withTimeout(repo.getModerationLog());
}

export interface ModeratorIdentity {
  uid: string;
  name: string;
}

/**
 * Takes a post down.
 *
 * Soft only: the document stays, with who removed it, when and why. The
 * resident is told, and told how to appeal — a removal nobody explains is how
 * a committee loses a suburb's trust.
 */
export async function removePost(args: {
  post: Post;
  moderator: ModeratorIdentity;
  reason: ReportReason;
  note?: string;
}): Promise<void> {
  const { post, moderator, reason, note } = args;

  await repo.updatePost(post.id, {
    status: 'removed',
    pinned: false,
    removedBy: moderator.uid,
    removedByName: moderator.name,
    removedAt: Date.now(),
    removedReason: reason,
    removedNote: note?.trim() || undefined,
  });

  await resolveReportsFor(post.id, moderator, 'removed');

  await repo.logModerationEvent({
    targetType: 'post',
    targetId: post.id,
    action: 'removed',
    reason,
    note: note?.trim() || undefined,
    actorId: moderator.uid,
    actorName: moderator.name,
    actorRole: 'committee',
  });

  await notifyUser(post.authorId, {
    title: 'Your post was taken down',
    body: 'Tap to see why, and to ask a different committee member to look again.',
    url: '/feed/mine',
  });
}

/** Leaves the content up and closes the reports against it, on the record. */
export async function keepPost(args: {
  post: Post;
  moderator: ModeratorIdentity;
  note?: string;
}): Promise<void> {
  const { post, moderator, note } = args;
  await resolveReportsFor(post.id, moderator, 'kept');
  await repo.logModerationEvent({
    targetType: 'post',
    targetId: post.id,
    action: 'kept',
    note: note?.trim() || undefined,
    actorId: moderator.uid,
    actorName: moderator.name,
    actorRole: 'committee',
  });
  try {
    if (post.reportCount > 0) {
      await repo.bumpPostCounter(post.id, 'reportCount', -post.reportCount);
    }
  } catch {
    /* cosmetic */
  }
}

export async function restorePost(args: {
  post: Post;
  moderator: ModeratorIdentity;
  note?: string;
}): Promise<void> {
  const { post, moderator, note } = args;
  await repo.updatePost(post.id, { status: 'live' });
  await repo.logModerationEvent({
    targetType: 'post',
    targetId: post.id,
    action: 'restored',
    note: note?.trim() || undefined,
    actorId: moderator.uid,
    actorName: moderator.name,
    actorRole: 'committee',
  });
  await notifyUser(post.authorId, {
    title: 'Your post is back up',
    body: 'The committee looked again and put it back on the feed.',
    url: `/feed/${post.id}`,
  });
}

export async function removeComment(args: {
  comment: PostComment;
  moderator: ModeratorIdentity;
  reason: ReportReason;
}): Promise<void> {
  const { comment, moderator, reason } = args;
  await repo.updateComment(comment.id, {
    status: 'removed',
    removedBy: moderator.uid,
    removedAt: Date.now(),
    removedReason: reason,
  });
  await resolveReportsFor(comment.id, moderator, 'removed');
  await repo.logModerationEvent({
    targetType: 'comment',
    targetId: comment.id,
    action: 'removed',
    reason,
    actorId: moderator.uid,
    actorName: moderator.name,
    actorRole: 'committee',
  });
  await notifyUser(comment.authorId, {
    title: 'Your comment was taken down',
    body: 'Tap to see why, and to ask a different committee member to look again.',
    url: `/feed/${comment.postId}`,
  });
}

export async function restoreComment(args: {
  comment: PostComment;
  moderator: ModeratorIdentity;
}): Promise<void> {
  const { comment, moderator } = args;
  await repo.updateComment(comment.id, { status: 'live' });
  await repo.logModerationEvent({
    targetType: 'comment',
    targetId: comment.id,
    action: 'restored',
    actorId: moderator.uid,
    actorName: moderator.name,
    actorRole: 'committee',
  });
}

/** Closes every open report against one piece of content with the same outcome. */
async function resolveReportsFor(
  targetId: string,
  moderator: ModeratorIdentity,
  outcome: 'removed' | 'kept',
): Promise<void> {
  const reports = await repo.getReportsForTarget(targetId);
  await Promise.all(
    reports
      .filter((r) => !r.resolved)
      .map((r) =>
        repo.resolveReport(r.id, {
          resolvedBy: moderator.uid,
          resolvedByName: moderator.name,
          outcome,
        }),
      ),
  );
}

// ─── pinning ─────────────────────────────────────────────────────────────────

export async function setPinned(
  post: Post,
  moderator: ModeratorIdentity,
  pinned: boolean,
): Promise<void> {
  await repo.updatePost(post.id, {
    pinned,
    // A committee pin has no expiry; clearing it also clears any resident one.
    pinnedUntil: null,
  });
  await repo.logModerationEvent({
    targetType: 'post',
    targetId: post.id,
    action: pinned ? 'pinned' : 'unpinned',
    note: pinned ? 'Pinned to the top of the feed' : 'Unpinned',
    actorId: moderator.uid,
    actorName: moderator.name,
    actorRole: 'committee',
  });
}

// ─── appeals ─────────────────────────────────────────────────────────────────

export interface OpenAppealInput {
  targetType: ModerationTargetType;
  targetId: string;
  authorId: string;
  authorName: string;
  body: string;
  /** The committee member who removed it, who may not decide the appeal. */
  removedBy: string;
}

export async function openAppeal(
  input: OpenAppealInput,
): Promise<ServiceResult<{ id: string }>> {
  const body = input.body.trim();
  if (body.length < 10) return { error: 'Tell the committee why in a sentence or two.' };

  const existing = await repo.getAppealsForTarget(input.targetId);
  if (existing.some((a) => a.status === 'open')) {
    return { error: 'You already have an appeal open on this. The committee has it.' };
  }

  const id = await repo.createAppeal({
    targetType: input.targetType,
    targetId: input.targetId,
    authorId: input.authorId,
    authorName: input.authorName,
    body,
    removedBy: input.removedBy,
  });

  await repo.logModerationEvent({
    targetType: input.targetType,
    targetId: input.targetId,
    action: 'appeal_opened',
    note: body.slice(0, 200),
    actorId: input.authorId,
    actorName: input.authorName,
    actorRole: 'resident',
  });

  return { id };
}

export async function fetchOpenAppeals(): Promise<ModerationAppeal[]> {
  return withTimeout(repo.getOpenAppeals());
}

export async function fetchAppealsForTarget(targetId: string): Promise<ModerationAppeal[]> {
  return withTimeout(repo.getAppealsForTarget(targetId));
}

/**
 * Decides an appeal — and refuses to let the moderator who removed the content
 * be the one who decides it.
 *
 * This is the whole point of having an appeal path rather than a complaints
 * box. The guard is here in the service as well as in the UI so it holds even
 * if somebody later builds a second screen onto the same function.
 */
export async function decideAppeal(args: {
  appeal: ModerationAppeal;
  moderator: ModeratorIdentity;
  uphold: boolean;
  note?: string;
}): Promise<ServiceResult<{ ok: true }>> {
  const { appeal, moderator, uphold, note } = args;

  if (appeal.removedBy && appeal.removedBy === moderator.uid) {
    return {
      error:
        'You took this down, so you cannot decide the appeal. Another committee member has to look at it.',
    };
  }

  await repo.decideAppeal(appeal.id, {
    status: uphold ? 'upheld' : 'declined',
    decidedBy: moderator.uid,
    decidedByName: moderator.name,
    decisionNote: note?.trim() || undefined,
  });

  await repo.logModerationEvent({
    targetType: appeal.targetType,
    targetId: appeal.targetId,
    action: uphold ? 'appeal_upheld' : 'appeal_declined',
    note: note?.trim() || undefined,
    actorId: moderator.uid,
    actorName: moderator.name,
    actorRole: 'committee',
  });

  if (uphold) {
    if (appeal.targetType === 'post') {
      const post = await repo.getPost(appeal.targetId);
      if (post) await restorePost({ post, moderator });
    } else if (appeal.targetType === 'comment') {
      const comment = await repo.getComment(appeal.targetId);
      if (comment) await restoreComment({ comment, moderator });
    }
  } else {
    await notifyUser(appeal.authorId, {
      title: 'The committee looked again',
      body: 'Your appeal was not upheld. Tap to read the reason.',
      url: '/feed/mine',
    });
  }

  return { ok: true };
}

export { failed as isServiceError };
