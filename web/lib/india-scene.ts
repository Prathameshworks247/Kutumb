import { hometownAt } from "./india";
import { toScene } from "./terrain";

/** Where a hometown is in the 3D map. */
export function hometownInScene(town: string | null | undefined) {
  const at = hometownAt(town);
  return at && toScene(...at);
}
