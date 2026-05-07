/**
 * supabase.js
 * Supabase Client Configuration for LinkTalk
 *
 * IMPORTANT: Replace SUPABASE_URL and SUPABASE_ANON_KEY with your own values.
 * Get them from: https://supabase.com/dashboard → Your Project → Settings → API
 */

// ===================================================
// CONFIGURATION — Edit these values
// ===================================================
export const SUPABASE_CONFIG = {
  // Your Supabase project URL (e.g. https://abcdefgh.supabase.co)
  url: import.meta.env.VITE_SUPABASE_URL || "YOUR_SUPABASE_URL",

  // Your Supabase anon/public key
  anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY || "YOUR_SUPABASE_ANON_KEY",
};

// ===================================================
// SUPABASE CLIENT — Uses the CDN build
// ===================================================
let supabaseInstance = null;

/**
 * Initialize and return the Supabase client.
 * Uses lazy initialization so it's only created once.
 */
export async function getSupabase() {
  if (supabaseInstance) return supabaseInstance;

  // Load Supabase from CDN if not already loaded
  if (!window.supabase) {
    await loadSupabaseScript();
  }

  supabaseInstance = window.supabase.createClient(
    SUPABASE_CONFIG.url,
    SUPABASE_CONFIG.anonKey,
    {
      auth: {
        // Persist session in localStorage automatically
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        // Use PKCE for OAuth
        flowType: "pkce",
      },
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    }
  );

  return supabaseInstance;
}

/**
 * Load Supabase JS from CDN dynamically.
 */
function loadSupabaseScript() {
  return new Promise((resolve, reject) => {
    if (document.querySelector('script[data-supabase]')) {
      resolve();
      return;
    }
    const script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js";
    script.setAttribute("data-supabase", "true");
    script.onload = resolve;
    script.onerror = reject;
    document.head.appendChild(script);
  });
}

// ===================================================
// AUTH HELPERS
// ===================================================

/**
 * Sign in with Google via Supabase OAuth.
 * Redirects back to the app after login.
 */
export async function signInWithGoogle() {
  const supabase = await getSupabase();
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: window.location.origin,
      queryParams: {
        access_type: "offline",
        prompt: "consent",
      },
    },
  });
  if (error) throw error;
}

/**
 * Sign out the current user.
 */
export async function signOut() {
  const supabase = await getSupabase();
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

/**
 * Get the current authenticated session.
 */
export async function getSession() {
  const supabase = await getSupabase();
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error) throw error;
  return session;
}

/**
 * Get the current user.
 */
export async function getCurrentUser() {
  const supabase = await getSupabase();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error) throw error;
  return user;
}

/**
 * Listen to auth state changes.
 * @param {Function} callback - (event, session) => void
 */
export async function onAuthStateChange(callback) {
  const supabase = await getSupabase();
  return supabase.auth.onAuthStateChange(callback);
}

// ===================================================
// PROFILE HELPERS
// ===================================================

/**
 * Upsert a user profile in the profiles table.
 * @param {Object} user - Supabase user object
 */
export async function upsertProfile(user) {
  const supabase = await getSupabase();
  const { error } = await supabase.from("profiles").upsert({
    id: user.id,
    full_name: user.user_metadata?.full_name || user.email?.split("@")[0],
    avatar_url: user.user_metadata?.avatar_url || "",
    email: user.email,
    status: "online",
    updated_at: new Date().toISOString(),
  }, {
    onConflict: "id",
  });
  if (error) console.error("Error upserting profile:", error);
}

/**
 * Get a user's profile by ID.
 * @param {string} userId
 */
export async function getProfile(userId) {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .single();
  if (error) return null;
  return data;
}

/**
 * Update the current user's status.
 * @param {string} userId
 * @param {string} status - 'online' | 'away' | 'offline'
 */
export async function updateStatus(userId, status) {
  const supabase = await getSupabase();
  const { error } = await supabase
    .from("profiles")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", userId);
  if (error) console.error("Error updating status:", error);
}

// ===================================================
// ROOM HELPERS
// ===================================================

/**
 * Create a new room.
 * @param {string} name - Room name
 * @param {string} userId - Creator's user ID
 * @returns {Object} The created room
 */
export async function createRoom(name, userId) {
  const supabase = await getSupabase();
  // Generate a unique invite code
  const inviteCode = generateInviteCode();

  const { data, error } = await supabase
    .from("rooms")
    .insert({
      name,
      invite_code: inviteCode,
      created_by: userId,
    })
    .select()
    .single();
  if (error) throw error;

  // Add creator as member
  await joinRoom(data.id, userId);
  return data;
}

/**
 * Join a room by invite code.
 * @param {string} inviteCode
 * @param {string} userId
 */
export async function joinRoomByCode(inviteCode, userId) {
  const supabase = await getSupabase();
  // Find room
  const { data: room, error: roomError } = await supabase
    .from("rooms")
    .select("*")
    .eq("invite_code", inviteCode.toUpperCase())
    .single();

  if (roomError || !room) throw new Error("رمز الدعوة غير صحيح");

  // Join room
  await joinRoom(room.id, userId);
  return room;
}

/**
 * Add user to room_members.
 * @param {string} roomId
 * @param {string} userId
 */
export async function joinRoom(roomId, userId) {
  const supabase = await getSupabase();
  const { error } = await supabase
    .from("room_members")
    .upsert({ room_id: roomId, user_id: userId }, {
      onConflict: "room_id,user_id",
    });
  if (error) console.error("Error joining room:", error);
}

/**
 * Get all rooms for the current user.
 * @param {string} userId
 */
export async function getUserRooms(userId) {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from("room_members")
    .select(`
      room_id,
      rooms:room_id (
        id, name, invite_code, created_by, created_at
      )
    `)
    .eq("user_id", userId);

  if (error) throw error;
  return data?.map(m => m.rooms).filter(Boolean) || [];
}

/**
 * Get members of a room.
 * @param {string} roomId
 */
export async function getRoomMembers(roomId) {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from("room_members")
    .select(`
      user_id,
      profiles:user_id (
        id, full_name, avatar_url, status
      )
    `)
    .eq("room_id", roomId);

  if (error) throw error;
  return data?.map(m => m.profiles).filter(Boolean) || [];
}

// ===================================================
// MESSAGE HELPERS
// ===================================================

/**
 * Send a message to a room.
 * @param {string} roomId
 * @param {string} userId
 * @param {string} content
 */
export async function sendMessage(roomId, userId, content) {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from("messages")
    .insert({
      room_id: roomId,
      user_id: userId,
      content: content.trim(),
    })
    .select()
    .single();
  if (error) throw error;
  return data;
}

/**
 * Get messages for a room.
 * @param {string} roomId
 * @param {number} limit
 */
export async function getRoomMessages(roomId, limit = 50) {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from("messages")
    .select(`
      id, content, created_at, user_id,
      profiles:user_id (
        full_name, avatar_url
      )
    `)
    .eq("room_id", roomId)
    .order("created_at", { ascending: true })
    .limit(limit);

  if (error) throw error;
  return data || [];
}

/**
 * Subscribe to new messages in a room.
 * @param {string} roomId
 * @param {Function} callback - (message) => void
 */
export async function subscribeToMessages(roomId, callback) {
  const supabase = await getSupabase();
  const channel = supabase
    .channel(`messages:${roomId}`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "messages",
        filter: `room_id=eq.${roomId}`,
      },
      async (payload) => {
        // Fetch the full message with profile
        const { data } = await supabase
          .from("messages")
          .select(`
            id, content, created_at, user_id,
            profiles:user_id (full_name, avatar_url)
          `)
          .eq("id", payload.new.id)
          .single();
        if (data) callback(data);
      }
    )
    .subscribe();
  return channel;
}

/**
 * Subscribe to user presence in a room.
 * @param {string} roomId
 * @param {Object} user - { id, name, avatar }
 * @param {Function} callback - (presenceState) => void
 */
export async function subscribeToPresence(roomId, user, callback) {
  const supabase = await getSupabase();
  const channel = supabase.channel(`presence:${roomId}`, {
    config: { presence: { key: user.id } },
  });

  channel
    .on("presence", { event: "sync" }, () => {
      callback(channel.presenceState());
    })
    .on("presence", { event: "join" }, ({ newPresences }) => {
      callback(channel.presenceState(), { type: "join", presences: newPresences });
    })
    .on("presence", { event: "leave" }, ({ leftPresences }) => {
      callback(channel.presenceState(), { type: "leave", presences: leftPresences });
    })
    .subscribe(async (status) => {
      if (status === "SUBSCRIBED") {
        await channel.track({
          user_id: user.id,
          name: user.name,
          avatar: user.avatar,
          online_at: new Date().toISOString(),
        });
      }
    });

  return channel;
}

// ===================================================
// WEBRTC SIGNALING via Supabase Realtime
// ===================================================

/**
 * Subscribe to WebRTC signaling for a room.
 * @param {string} roomId
 * @param {string} userId - Current user ID
 * @param {Function} onSignal - (signal) => void
 */
export async function subscribeToSignaling(roomId, userId, onSignal) {
  const supabase = await getSupabase();
  const channel = supabase.channel(`webrtc:${roomId}`);

  channel
    .on("broadcast", { event: "signal" }, (payload) => {
      // Only process signals targeted at us
      if (payload.payload.to === userId) {
        onSignal(payload.payload);
      }
    })
    .subscribe();

  return channel;
}

/**
 * Send a WebRTC signal.
 * @param {Object} channel - Supabase realtime channel
 * @param {string} from - Sender user ID
 * @param {string} to - Target user ID
 * @param {string} type - 'offer' | 'answer' | 'ice-candidate'
 * @param {Object} data - Signal data
 */
export async function sendSignal(channel, from, to, type, data) {
  await channel.send({
    type: "broadcast",
    event: "signal",
    payload: { from, to, type, data },
  });
}

// ===================================================
// DATABASE SETUP
// ===================================================

/**
 * Run the database setup SQL.
 * This creates tables if they don't exist.
 * Call this once or run the SQL in Supabase dashboard.
 */
export function getDatabaseSetupSQL() {
  return `
-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Profiles table
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  avatar_url TEXT,
  email TEXT,
  status TEXT DEFAULT 'online',
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Rooms table
CREATE TABLE IF NOT EXISTS rooms (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  invite_code TEXT UNIQUE NOT NULL,
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Room members
CREATE TABLE IF NOT EXISTS room_members (
  room_id UUID REFERENCES rooms(id) ON DELETE CASCADE,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (room_id, user_id)
);

-- Messages
CREATE TABLE IF NOT EXISTS messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  room_id UUID REFERENCES rooms(id) ON DELETE CASCADE,
  user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable Row Level Security
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE room_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

-- RLS Policies (allow authenticated users)
CREATE POLICY "Public profiles" ON profiles FOR ALL TO authenticated USING (true);
CREATE POLICY "Public rooms" ON rooms FOR ALL TO authenticated USING (true);
CREATE POLICY "Public room_members" ON room_members FOR ALL TO authenticated USING (true);
CREATE POLICY "Public messages" ON messages FOR ALL TO authenticated USING (true);

-- Enable Realtime for messages table
ALTER PUBLICATION supabase_realtime ADD TABLE messages;
ALTER PUBLICATION supabase_realtime ADD TABLE profiles;
  `;
}

// ===================================================
// UTILITIES
// ===================================================

/**
 * Generate a random 6-character invite code.
 */
function generateInviteCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

/**
 * Check if Supabase is configured (not placeholder values).
 */
export function isSupabaseConfigured() {
  return (
    SUPABASE_CONFIG.url !== "YOUR_SUPABASE_URL" &&
    SUPABASE_CONFIG.anonKey !== "YOUR_SUPABASE_ANON_KEY" &&
    SUPABASE_CONFIG.url.startsWith("https://")
  );
}
