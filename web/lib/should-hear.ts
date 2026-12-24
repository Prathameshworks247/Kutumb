import { isLanguage } from "./languages";

type Person = { identity: string; bubble: string | undefined };

/** Decides whether `me` should hear a track. The agent names translated tracks `tr:{speaker}:{language}`. */
export function shouldHear(me: Person, publisher: Person & { isAgent: boolean }, trackName: string): boolean {
  if (publisher.isAgent) {
    const translated = /^tr:(.+):([^:]+)$/.exec(trackName);
    return translated !== null && translated[1] !== me.identity && translated[2] === me.bubble;
  }
  // In the waiting area you hear everyone's own voice.
  return !isLanguage(me.bubble) || publisher.bubble === me.bubble;
}
