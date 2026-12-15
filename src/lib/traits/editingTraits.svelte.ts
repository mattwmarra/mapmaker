// The library images whose traits are being set, from the asset browser or an asset group. Shared, so either can open
// the one dialog.
export const editingTraits = $state<{ request: { title: string; paths: string[] } | null }>({ request: null });

export function editTraits(title: string, paths: string[]) {
  editingTraits.request = { title, paths };
}
