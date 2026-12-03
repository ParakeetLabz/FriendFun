// u175: DashBlox games REMOVED from FunTopia at Zayd's ask (Dec 3, 2026).
// On boot this deletes every g_dbx_* row the old seeder (u171) created.
// The /dashblox/ files are no longer served (server.js returns 404).
export const DASHBLOX_GAMES = [];
export async function seedDashblox(supabase) {
  const { data, error } = await supabase.from('games').delete().like('id', 'g_dbx_%').select('id');
  if (error) throw new Error(error.message);
  console.log(`[dashblox] removed ${(data || []).length} DashBlox games`);
}
