import { getFirestore } from 'firebase-admin/firestore';
import { CallableRequest, HttpsError } from 'firebase-functions/https';
import { onAppCheck } from '../shared/callable-options';
import { BLOG_POSTS_COLLECTION } from '../shared/model/blog-post';
import { logOperatorAction } from '../shared/operator-log';
import { requireAdmin } from '../shared/roles';
import { PostRequest, parsePostId, takeOffline } from './blog-posts';

/**
 * An Operator takes any creator's post offline (issue #2398), for a post that
 * breaks the rules. It is the creator's own unpublish, plus a mark on the
 * draft, `unpublishedByOperatorAtTimestamp`, that the Bite Creator app shows
 * as "Unpublished by BiteTribe". The creator keeps the draft and may publish
 * it again, which clears the mark.
 */
export const unpublishBlogPostAsOperatorHandler = async (
  request: CallableRequest<PostRequest>,
): Promise<{ unpublished: boolean }> => {
  requireAdmin(request);
  const postId = parsePostId(request.data?.postId);
  const db = getFirestore();
  const snap = await db.collection(BLOG_POSTS_COLLECTION).doc(postId).get();
  const draft = snap.exists ? snap.data() : undefined;

  if (!draft) {
    throw new HttpsError('not-found', 'No such blog post.');
  }

  const slug = await takeOffline(db, postId, draft, {
    unpublishedByOperatorAtTimestamp: Date.now(),
  });

  if (!slug) {
    return { unpublished: false };
  }

  logOperatorAction(request, {
    action: 'unpublishBlogPostAsOperator',
    targetType: 'blogPost',
    targetId: postId,
    outcome: 'succeeded',
    details: { slug, ownerId: String(draft['ownerId']) },
  });

  return { unpublished: true };
};

export const unpublishBlogPostAsOperator = onAppCheck<PostRequest>(
  unpublishBlogPostAsOperatorHandler,
);
