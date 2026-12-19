import type { FeedPost } from "@/types";

/**
 * Produces a freshly randomized discovery feed order on each request/refresh.
 * - Combines subtle engagement weighting with strong random jitter.
 * - Softly demotes the viewer's own posts so refreshing does not pin their latest post at the top.
 * - Applies greedy author-diversity spacing so consecutive posts come from different authors when possible.
 */
export function rankRandomizedFeedPosts(
  posts: FeedPost[],
  viewerHandle?: string | null
): FeedPost[] {
  if (posts.length <= 1) {
    return [...posts];
  }

  const normalizedHandle = viewerHandle?.trim().toLowerCase() ?? null;

  const isOwnPost = (post: FeedPost): boolean => {
    if (post.authoredByMe) return true;
    if (normalizedHandle && !post.isAnonymous) {
      return post.authorHandle.toLowerCase() === normalizedHandle;
    }
    return false;
  };

  const scored = posts.map((post) => {
    const engagement =
      Math.max(0, post.likes) +
      post.replies.length * 2 +
      Math.max(0, post.reposts) * 1.5;
    const engagementBoost = Math.log1p(engagement) * 0.22;
    const selfDemotion = isOwnPost(post) ? -0.75 : 0;
    const jitter = Math.random() * 2.8;
    return {
      post,
      score: engagementBoost + selfDemotion + jitter,
    };
  });

  scored.sort((a, b) => b.score - a.score);

  const remaining = scored.map((entry) => entry.post);
  const result: FeedPost[] = [];

  while (remaining.length > 0) {
    const lastAuthor =
      result.length > 0
        ? result[result.length - 1].authorHandle.toLowerCase()
        : null;

    let pickIndex = 0;
    if (lastAuthor) {
      const differentAuthorIdx = remaining.findIndex(
        (candidate) => candidate.authorHandle.toLowerCase() !== lastAuthor
      );
      if (differentAuthorIdx !== -1) {
        pickIndex = differentAuthorIdx;
      }
    }

    const [picked] = remaining.splice(pickIndex, 1);
    result.push(picked);
  }

  // Ensure the lead post on refresh is from another student when available.
  if (result.length > 1 && isOwnPost(result[0])) {
    const otherIdx = result.findIndex((post) => !isOwnPost(post));
    if (otherIdx !== -1) {
      const [promoted] = result.splice(otherIdx, 1);
      const ownFirst = result.shift()!;
      result.unshift(promoted);

      const minPos = Math.min(2, result.length);
      const maxPos = Math.min(6, result.length);
      const insertAt =
        maxPos > minPos
          ? minPos + Math.floor(Math.random() * (maxPos - minPos + 1))
          : minPos;
      result.splice(insertAt, 0, ownFirst);
    }
  }

  return result;
}
