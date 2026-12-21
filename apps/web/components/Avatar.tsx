import type { UserSummary } from "@lume/shared";

type Props = {
  user: Pick<UserSummary, "displayName" | "handle" | "avatarUrl">;
  size?: "sm" | "lg";
};

export function Avatar({ user, size }: Props) {
  if (user.avatarUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img className="avatar" data-size={size} src={user.avatarUrl} alt="" loading="lazy" />
    );
  }
  const initials = user.displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? "")
    .join("")
    .toUpperCase();
  return (
    <span className="avatar" data-size={size} aria-hidden="true">
      {initials || user.handle.slice(0, 1).toUpperCase()}
    </span>
  );
}
