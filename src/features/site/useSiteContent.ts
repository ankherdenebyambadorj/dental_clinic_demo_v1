import { useEffect, useState } from 'react';
import { api, ApiError } from '../../lib/api';

export interface Faq {
  id: string;
  question: string;
  answer: string;
  questionEn: string;
  answerEn: string;
}

export interface Promotion {
  id: string;
  title: string;
  body: string;
  titleEn: string;
  bodyEn: string;
  endsOn: string;
}

export interface PostSummary {
  slug: string;
  title: string;
  excerpt: string;
  titleEn: string;
  excerptEn: string;
  publishedAt: string;
}

export interface Post extends PostSummary {
  body: string;
  bodyEn: string;
}

export interface Reviews {
  reviews: { stars: number; comment: string; month: string }[];
  google: {
    rating: number;
    total: number;
    reviews: { author: string; stars: number; text: string; time: string }[];
  } | null;
}

export interface Loaded<T> {
  data: T | null;
  error: string | null;
  /** The server answered 404 (an article that does not exist or is not published). */
  missing: boolean;
}

/** Public website content from the server. A failure only hides the block; pages still work. */
export function usePublic<T>(path: string | null): Loaded<T> {
  const [state, setState] = useState<Loaded<T>>({ data: null, error: null, missing: false });
  useEffect(() => {
    if (!path) return;
    let alive = true;
    api<T>(path)
      .then((data) => alive && setState({ data, error: null, missing: false }))
      .catch((e: unknown) => {
        if (!alive) return;
        const missing = e instanceof ApiError && e.status === 404;
        setState({ data: null, error: e instanceof Error ? e.message : 'Сүлжээний алдаа гарлаа.', missing });
      });
    return () => {
      alive = false;
    };
  }, [path]);
  return state;
}
