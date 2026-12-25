import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Removes every storage object under `<userId>/` in every bucket. ClinicLog MD
 * has no buckets today, so this normally finds nothing; it exists so account
 * deletion stays complete if file storage is ever added. Objects must live
 * under the owner's user id folder (see DATA_INVENTORY.md, section 2).
 * Returns the number of objects removed.
 */
export async function purgeUserStorage(admin: SupabaseClient, userId: string): Promise<number> {
  const { data: buckets, error } = await admin.storage.listBuckets();
  if (error) throw new Error(`list buckets: ${error.message}`);
  let removed = 0;
  for (const bucket of buckets ?? []) {
    const store = admin.storage.from(bucket.id);
    // Walk the user's folder, including subfolders.
    const queue = [userId];
    const paths: string[] = [];
    while (queue.length) {
      const prefix = queue.shift()!;
      const { data: items, error: listError } = await store.list(prefix, { limit: 1000 });
      if (listError) throw new Error(`list ${bucket.id}: ${listError.message}`);
      for (const item of items ?? []) {
        const path = `${prefix}/${item.name}`;
        if (item.id === null) queue.push(path); // a folder
        else paths.push(path);
      }
    }
    for (let i = 0; i < paths.length; i += 100) {
      const { error: rmError } = await store.remove(paths.slice(i, i + 100));
      if (rmError) throw new Error(`remove ${bucket.id}: ${rmError.message}`);
      removed += Math.min(100, paths.length - i);
    }
  }
  return removed;
}
