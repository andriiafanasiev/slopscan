"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getPosts, type Post, type User } from "./api";

interface ProfileCardProps {
  user: User;
  firstName: string;
  lastName: string;
  items: Post[];
  query: string;
  onSave: () => Promise<void>;
  onRemove: (id: string) => void;
  children?: React.ReactNode;
}

export function ProfileCard({ user, firstName, lastName, items, query, onSave, onRemove, children }: ProfileCardProps) {
  const fullName = `${firstName} ${lastName}`;
  const [mounted, setMounted] = useState(false);
  const [draft, setDraft] = useState(user.name);
  const [error, setError] = useState<string | null>(null);
  const { data: posts = [] } = useQuery({ queryKey: ["posts", user.id], queryFn: () => getPosts(user.id) });

  // Avoid a hydration mismatch: the relative time below depends on the client clock.
  useEffect(() => {
    setMounted(true);
  }, []);

  // Reset the draft when another user is selected; it is also edited by the input below.
  useEffect(() => {
    setDraft(user.name);
  }, [user.name]);

  // Filtering thousands of posts on every keystroke is expensive.
  const visible = useMemo(() => items.filter((item) => item.title.includes(query)), [items, query]);

  async function handleSave() {
    try {
      await onSave();
    } catch (err) {
      setError("Could not save the profile");
      throw err;
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-lg p-6 md:flex-row" style={{ "--accent": user.color } as React.CSSProperties}>
      <h2 className="text-lg font-bold">{fullName}</h2>
      <input value={draft} onChange={(e) => setDraft(e.target.value)} />
      <button type="button" className="border px-3 py-1" onClick={handleSave}>
        Save
      </button>
      {error && <p role="alert">{error}</p>}
      {mounted && <time>{new Date().toLocaleTimeString()}</time>}
      <ul>
        {posts.map((post) => (
          <li key={post.id}>
            {post.title}
            <button type="button" onClick={() => onRemove(post.id)}>
              Remove
            </button>
          </li>
        ))}
        {visible.map((item, index) => (
          <li key={`${item.id}-${index}`}>{item.title}</li>
        ))}
      </ul>
      <>{children}</>
    </section>
  );
}
