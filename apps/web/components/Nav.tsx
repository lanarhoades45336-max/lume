"use client";

import type { UserSummary } from "@lume/shared";
import { Button, LinkButton } from "@lume/ui";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Avatar } from "./Avatar";
import { BellIcon, CompassIcon, HeartIcon, HomeIcon, PlusIcon, UserIcon } from "./icons";

const LINKS = [
  { href: "/", label: "Feed", icon: HomeIcon },
  { href: "/explore", label: "Explore", icon: CompassIcon },
  { href: "/upload", label: "Create", icon: PlusIcon },
  { href: "/notifications", label: "Activity", icon: BellIcon },
];

export function Nav({ user }: { user: UserSummary | null }) {
  const pathname = usePathname();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const isActive = (href: string): boolean =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  async function signOut(): Promise<void> {
    setBusy(true);
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    router.push("/login");
    router.refresh();
  }

  return (
    <>
      <aside className="sidebar">
        <Link href="/" className="brand" aria-label="Lume home">
          <span className="brand-mark" />
          Lume
        </Link>
        <nav className="nav" aria-label="Primary">
          {LINKS.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className="nav-link" data-active={isActive(href)}>
              <Icon />
              <span>{label}</span>
            </Link>
          ))}
          {user ? (
            <Link
              href={`/u/${user.handle}`}
              className="nav-link"
              data-active={pathname.startsWith("/u/")}
            >
              <UserIcon />
              <span>Profile</span>
            </Link>
          ) : null}
        </nav>
        <div className="sidebar-foot">
          {user ? (
            <>
              <Link href="/settings" className="me">
                <Avatar user={user} />
                <span style={{ display: "grid", lineHeight: 1.2, minWidth: 0 }}>
                  <strong style={{ fontSize: 14 }}>{user.displayName}</strong>
                  <span className="muted" style={{ fontSize: 12 }}>
                    @{user.handle}
                  </span>
                </span>
              </Link>
              <Button
                variant="ghost"
                type="button"
                onClick={signOut}
                loading={busy}
                className="btn"
              >
                Sign out
              </Button>
            </>
          ) : (
            <>
              <LinkButton href="/login" variant="ghost" className="btn">
                Sign in
              </LinkButton>
              <LinkButton href="/register" className="btn">
                Join Lume
              </LinkButton>
            </>
          )}
        </div>
      </aside>

      <nav className="mobile-bar" aria-label="Primary">
        {LINKS.slice(0, 2).map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className="nav-link"
            data-active={isActive(href)}
            aria-label={label}
          >
            <Icon />
            <span>{label}</span>
          </Link>
        ))}
        <Link href="/upload" className="capture-fab" data-capture="fab" aria-label="Create a post">
          <PlusIcon />
        </Link>
        {LINKS.slice(2).map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className="nav-link"
            data-active={isActive(href)}
            aria-label={label}
          >
            <Icon />
            <span>{label}</span>
          </Link>
        ))}
        {user ? (
          <Link
            href={`/u/${user.handle}`}
            className="nav-link"
            data-active={pathname.startsWith("/u/")}
            aria-label="Profile"
          >
            <HeartIcon />
            <span>Profile</span>
          </Link>
        ) : (
          <Link href="/login" className="nav-link" aria-label="Sign in">
            <UserIcon />
            <span>Sign in</span>
          </Link>
        )}
      </nav>
    </>
  );
}
