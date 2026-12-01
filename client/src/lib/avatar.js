// Soft avatar fills used wherever a person is shown by initials. The colour
// is picked from the name, so a person keeps the same one everywhere.
export const AVATARS = ["#D6E2FA", "#E6DDF5", "#D3EDE3", "#F5E6C8", "#D4E6F5", "#F5D9E2"];

export function avatarColor(name) {
  return AVATARS[[...(name || "?")].reduce((n, c) => n + c.charCodeAt(0), 0) % AVATARS.length];
}

export function initialsOf(name) {
  return (name || "?").split(" ").filter(Boolean).map(w => w[0]).join("").slice(0, 2).toUpperCase() || "?";
}
