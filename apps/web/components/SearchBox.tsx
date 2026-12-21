"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function SearchBox({ initial = "" }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  const router = useRouter();

  return (
    <form
      className="row"
      aria-label="Search Lume"
      onSubmit={(event) => {
        event.preventDefault();
        router.push(`/explore?q=${encodeURIComponent(value.trim())}`);
      }}
    >
      <input
        className="input"
        type="search"
        name="q"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="Search people, captions, #tags"
        aria-label="Search Lume"
        style={{ flex: 1, minWidth: 200 }}
      />
      <button className="btn" type="submit">
        Search
      </button>
    </form>
  );
}
