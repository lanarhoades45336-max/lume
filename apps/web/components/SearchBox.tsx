"use client";

import { Button, Input } from "@lume/ui";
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
      <span style={{ flex: 1, minWidth: 200 }}>
        <Input
          type="search"
          name="q"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder="Search people, captions, #tags"
          aria-label="Search Lume"
        />
      </span>
      <Button type="submit">Search</Button>
    </form>
  );
}
