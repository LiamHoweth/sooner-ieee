'use client';

import { ArrowLeft } from 'lucide-react';
import { useEffect, useState, useSyncExternalStore } from 'react';

import { PostArticle } from '@/components/post-content';
import { NewsNotice } from '@/components/post-feed';
import { api, ApiError, apiConfigured } from '@/lib/api';
import type { Post } from '@/lib/posts';
import { sitePath } from '@/lib/site-path';

type Result = { slug: string; status: 'ready'; post: Post } | { slug: string; status: 'missing' | 'error' };

const noSubscribe = () => () => {};
const readSlug = () => new URLSearchParams(window.location.search).get('slug');

/** One post, chosen by ?slug= so the static export needs no page per post. */
export function PostView() {
  // undefined while prerendering; null when the address has no slug.
  const slug = useSyncExternalStore(noSubscribe, readSlug, () => undefined);
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    if (!slug || !apiConfigured) return;
    const controller = new AbortController();
    api<{ post: Post }>(`/api/posts/${encodeURIComponent(slug)}`, { signal: controller.signal })
      .then(({ post }) => {
        document.title = `${post.title} | IEEE Sooners`;
        setResult({ slug, status: 'ready', post });
      })
      .catch((error) => {
        if ((error as Error).name === 'AbortError') return;
        setResult({ slug, status: error instanceof ApiError && error.status === 404 ? 'missing' : 'error' });
      });
    return () => controller.abort();
  }, [slug]);

  const state =
    slug === undefined
      ? ({ status: 'loading' } as const)
      : slug === null
        ? ({ status: 'missing' } as const)
        : !apiConfigured
          ? ({ status: 'error' } as const)
          : result?.slug === slug
            ? result
            : ({ status: 'loading' } as const);

  const back = (
    <div className="site-container post-back">
      <a className="text-link" href={sitePath('/news')}>
        <ArrowLeft aria-hidden="true" />
        All news
      </a>
    </div>
  );

  if (state.status === 'ready') {
    return (
      <>
        <PostArticle post={state.post} />
        {back}
      </>
    );
  }

  if (state.status === 'loading') {
    // The same crimson band the post opens with, so nothing jumps when it arrives.
    return (
      <header className="post-masthead post-state-masthead">
        <div className="site-container post-masthead-inner">
          <p className="post-loading" aria-busy="true">
            Loading post…
          </p>
        </div>
      </header>
    );
  }

  const missing = state.status === 'missing';
  return (
    <>
      <header className="post-masthead post-state-masthead">
        <div className="site-container post-masthead-inner">
          <p className="post-category">News</p>
          <h1>{missing ? 'Post not found' : "Post didn't load"}</h1>
        </div>
      </header>
      <div className="site-container post-state">
        <NewsNotice
          title={missing ? 'It may have moved.' : 'Try again soon.'}
          action={{ href: sitePath('/news'), label: 'All news' }}
          tone="storm"
          headingLevel="h2"
        >
          {missing
            ? 'This post may have been unpublished or renamed. Every published post is on the News page.'
            : 'Check your connection and refresh, or come back in a minute. Every published post is on the News page.'}
        </NewsNotice>
      </div>
    </>
  );
}
