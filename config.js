// Public settings for the web room. The publishable key is meant to be public (it only allows what the project's rules
// allow); photos people add in the room are stored privately per room code (room-media function).
window.ROOM_CONFIG = {
  supabaseUrl: "https://qyhaxpfznrrozymssieo.supabase.co",
  supabaseKey: "sb_publishable_Z5EwT8R9xYD52ovL7xr_5g_byZTrdwO",
  mediaFunction: "https://qyhaxpfznrrozymssieo.supabase.co/functions/v1/room-media",
}
