import type { Href } from "expo-router";

/** A link to someone's page. Their id rides along so the page can load everything at once instead of looking them up first. */
export function creatorPath(person: { username: string; id: string }): Href {
  return { pathname: "/profile/[username]", params: { username: person.username, id: person.id } };
}
