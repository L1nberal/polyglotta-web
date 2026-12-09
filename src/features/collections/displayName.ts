/**
 * The name a learner sees for a collection: the stored name, or the localized
 * default name while the default collection's stored name is still null (D-02).
 */
export function collectionDisplayName(name: string | null, defaultName: string): string {
  return name ?? defaultName;
}
