/**
 * app.js — LinkTalk Main Application
 * Real-time chat + WebRTC audio/video calls via Supabase
 */

import {
  getSupabase,
  signInWithGoogle,
  signOut,
  getSession,
  upsertProfile,
  updateStatus,
  createRoom,
  joinRoomByCode,
  getUserRooms,
  getRoomMembers,
  sendMessage,
  getRoomMessages,
  subscribeToMessages,
  subscribeToPresence,
  subscribeToSignaling,
  sendSignal,
  isSupabaseConfigured,
  getDatabaseSetupSQL,
} from "./supabase.js";

// =====================================================
// APP STATE
// =====================================================
const state = {
  user: null,          // Supabase user
  profile: null,       // Profile from DB
  rooms: [],           // User's rooms
  activeRoom: null,    // Currently open room
  messages: [],        // Messages in active room
  members: [],         // Members of active room
  // Subscriptions
  msgChannel: null,
  presenceChannel: null,
  signalingChannel: null,
  // WebRTC
  peerConnection: null,
  localStream: null,
  remoteStream: null,
  isInCall: false,
  callType: null,       // 'audio' | 'video'
  isMuted: false,
  isCamOff: false,
  callTimer: null,
  callSeconds: 0,
  // Pending call
  pendingCallFrom: null,
};

// =====================================================
// DOM REFERENCES
// =====================================================
const $ = (id) => document.getElementById(id);

const dom = {
  // Screens
  loadingScreen:     $("loading-screen"),
  loginPage:         $("login-page"),
  app:               $("app"),
  // Login
  googleLoginBtn:    $("google-login-btn"),
  // Sidebar / User
  userAvatar:        $("user-avatar"),
  userDisplayName:   $("user-display-name"),
  userStatusDot:     $("user-status-dot"),
  userStatusText:    $("user-status-text"),
  logoutBtn:         $("logout-btn"),
  settingsLogout:    $("settings-logout"),
  settingsAvatar:    $("settings-avatar"),
  settingsName:      $("settings-name"),
  settingsEmail:     $("settings-email"),
  // Nav
  navBtns:           document.querySelectorAll(".nav-btn"),
  // Rooms
  roomList:          $("room-list"),
  createRoomBtn:     $("create-room-btn"),
  joinRoomBtn:       $("join-room-btn"),
  welcomeCreateBtn:  $("welcome-create-btn"),
  // Chat
  welcomeScreen:     $("welcome-screen"),
  chatHeader:        $("chat-header"),
  chatRoomName:      $("chat-room-name"),
  chatMembersCount:  $("chat-members-count"),
  messagesArea:      $("messages-area"),
  messagesList:      $("messages-list"),
  messageInputArea:  $("message-input-area"),
  messageInput:      $("message-input"),
  sendBtn:           $("send-btn"),
  roomStartName:     $("room-start-name"),
  // Call buttons
  audioCallBtn:      $("audio-call-btn"),
  videoCallBtn:      $("video-call-btn"),
  inviteBtn:         $("invite-btn"),
  mobileBackBtn:     $("mobile-back-btn"),
  // Modals
  createRoomModal:   $("create-room-modal"),
  joinRoomModal:     $("join-room-modal"),
  inviteModal:       $("invite-modal"),
  roomNameInput:     $("room-name-input"),
  createRoomSubmit:  $("create-room-submit"),
  inviteCodeInput:   $("invite-code-input"),
  joinRoomSubmit:    $("join-room-submit"),
  inviteLinkDisplay: $("invite-link-display"),
  inviteCodeDisplay: $("invite-code-display"),
  copyInviteBtn:     $("copy-invite-btn"),
  // Call overlay
  callOverlay:       $("call-overlay"),
  callRoomName:      $("call-room-name"),
  callDuration:      $("call-duration"),
  localVideo:        $("local-video"),
  remoteVideo:       $("remote-video"),
  localLabel:        $("local-label"),
  remoteLabel:       $("remote-label"),
  localNoCam:        $("local-no-cam"),
  videoConnecting:   $("video-connecting"),
  videoGrid:         $("video-grid"),
  toggleMicBtn:      $("toggle-mic-btn"),
  toggleCamBtn:      $("toggle-cam-btn"),
  endCallBtn:        $("end-call-btn"),
  // Incoming call
  incomingCall:      $("incoming-call"),
  callerAvatar:      $("caller-avatar"),
  callerName:        $("caller-name"),
  callTypeLabel:     $("call-type"),
  acceptCallBtn:     $("accept-call-btn"),
  rejectCallBtn:     $("reject-call-btn"),
  // Mobile
  sidebar:           document.querySelector(".sidebar"),
  hamburgerBtn:      $("hamburger-btn"),
  mobileOverlay:     $("mobile-overlay"),
  // Status options
  statusOpts:        document.querySelectorAll(".status-opt"),
  // Toast
  toastContainer:    $("toast-container"),
};

// =====================================================
// INITIALIZATION
// =====================================================
async function init() {
  // Show config warning if Supabase not configured
  if (!isSupabaseConfigured()) {
    showConfigWarning();
    // Still show the loading/login screen for demo
  }

  // Wire up events
  bindEvents();

  // Wait for loading animation
  await delay(2200);

  // Check session
  try {
    const session = await getSession();
    if (session?.user) {
      await onLogin(session.user);
    } else {
      showScreen("login");
    }
  } catch (err) {
    console.error("Session error:", err);
    showScreen("login");
  }

  // Fade out loading screen
  dom.loadingScreen.classList.add("fade-out");
  setTimeout(() => dom.loadingScreen.classList.add("hidden"), 500);

  // Listen for auth changes
  const supabase = await getSupabase();
  supabase.auth.onAuthStateChange(async (event, session) => {
    if (event === "SIGNED_IN" && session?.user) {
      await onLogin(session.user);
    } else if (event === "SIGNED_OUT") {
      onLogout();
    }
  });
}

// =====================================================
// EVENT BINDING
// =====================================================
function bindEvents() {
  // Auth
  dom.googleLoginBtn?.addEventListener("click", handleGoogleLogin);
  dom.logoutBtn?.addEventListener("click", handleLogout);
  dom.settingsLogout?.addEventListener("click", handleLogout);

  // Sidebar nav
  dom.navBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      dom.navBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const section = btn.dataset.section;
      document.querySelectorAll(".section").forEach((s) => s.classList.remove("active"));
      $(`section-${section}`)?.classList.add("active");
    });
  });

  // Rooms
  dom.createRoomBtn?.addEventListener("click", () => openModal("create-room-modal"));
  dom.welcomeCreateBtn?.addEventListener("click", () => openModal("create-room-modal"));
  dom.joinRoomBtn?.addEventListener("click", () => openModal("join-room-modal"));
  dom.createRoomSubmit?.addEventListener("click", handleCreateRoom);
  dom.joinRoomSubmit?.addEventListener("click", handleJoinRoom);
  dom.roomNameInput?.addEventListener("keydown", (e) => { if (e.key === "Enter") handleCreateRoom(); });
  dom.inviteCodeInput?.addEventListener("keydown", (e) => { if (e.key === "Enter") handleJoinRoom(); });

  // Chat
  dom.sendBtn?.addEventListener("click", handleSendMessage);
  dom.messageInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  });

  // Invite
  dom.inviteBtn?.addEventListener("click", openInviteModal);
  dom.copyInviteBtn?.addEventListener("click", copyInviteLink);

  // Call buttons
  dom.audioCallBtn?.addEventListener("click", () => startCall("audio"));
  dom.videoCallBtn?.addEventListener("click", () => startCall("video"));
  dom.endCallBtn?.addEventListener("click", endCall);
  dom.toggleMicBtn?.addEventListener("click", toggleMic);
  dom.toggleCamBtn?.addEventListener("click", toggleCam);
  dom.acceptCallBtn?.addEventListener("click", acceptCall);
  dom.rejectCallBtn?.addEventListener("click", rejectCall);

  // Mobile
  dom.hamburgerBtn?.addEventListener("click", () => {
    dom.sidebar.classList.toggle("open");
    dom.mobileOverlay.classList.toggle("hidden");
  });
  dom.mobileOverlay?.addEventListener("click", closeMobileSidebar);
  dom.mobileBackBtn?.addEventListener("click", closeMobileSidebar);

  // Modal closes
  document.querySelectorAll(".modal-close, .secondary-btn[data-modal]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const modalId = btn.dataset.modal || btn.closest(".modal-overlay")?.id;
      if (modalId) closeModal(modalId);
    });
  });

  // Close modal on overlay click
  document.querySelectorAll(".modal-overlay").forEach((overlay) => {
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) closeModal(overlay.id);
    });
  });

  // Status options
  dom.statusOpts.forEach((btn) => {
    btn.addEventListener("click", () => {
      const status = btn.dataset.status;
      handleStatusChange(status);
      dom.statusOpts.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
    });
  });

  // Keyboard shortcut: Escape to close modals
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      document.querySelectorAll(".modal-overlay:not(.hidden)").forEach((m) => {
        closeModal(m.id);
      });
    }
  });
}

// =====================================================
// AUTH HANDLERS
// =====================================================
async function handleGoogleLogin() {
  if (!isSupabaseConfigured()) {
    showToast("يرجى إعداد Supabase أولاً — راجع README.md", "error");
    return;
  }
  try {
    dom.googleLoginBtn.textContent = "جارٍ تسجيل الدخول...";
    dom.googleLoginBtn.disabled = true;
    await signInWithGoogle();
  } catch (err) {
    showToast("فشل تسجيل الدخول: " + err.message, "error");
    dom.googleLoginBtn.disabled = false;
    dom.googleLoginBtn.textContent = "تسجيل الدخول بـ Google";
  }
}

async function handleLogout() {
  try {
    // Update status to offline
    if (state.user) await updateStatus(state.user.id, "offline");
    await cleanupSubscriptions();
    await signOut();
    onLogout();
  } catch (err) {
    showToast("حدث خطأ أثناء تسجيل الخروج", "error");
  }
}

async function onLogin(user) {
  state.user = user;
  showScreen("app");
  updateUserUI(user);

  // Upsert profile in DB
  await upsertProfile(user);

  // Load rooms
  await loadUserRooms();

  // Set user as online
  await updateStatus(user.id, "online");

  // Handle beacon to set offline when tab closes
  window.addEventListener("beforeunload", () => {
    if (state.user) {
      navigator.sendBeacon = navigator.sendBeacon || (() => {});
      updateStatus(state.user.id, "offline").catch(() => {});
    }
  });
}

function onLogout() {
  state.user = null;
  state.profile = null;
  state.activeRoom = null;
  state.rooms = [];
  state.messages = [];
  showScreen("login");
}

// =====================================================
// UI: SCREEN MANAGEMENT
// =====================================================
function showScreen(screen) {
  dom.loginPage.classList.toggle("hidden", screen !== "login");
  dom.app.classList.toggle("hidden", screen !== "app");
  if (screen === "app") {
    const isMobile = window.innerWidth <= 768;
    dom.hamburgerBtn.classList.toggle("hidden", !isMobile);
  }
}

function updateUserUI(user) {
  const name = user.user_metadata?.full_name || user.email?.split("@")[0] || "مستخدم";
  const avatar = user.user_metadata?.avatar_url || "";

  if (dom.userAvatar) { dom.userAvatar.src = avatar; dom.userAvatar.alt = name; }
  if (dom.userDisplayName) dom.userDisplayName.textContent = name;
  if (dom.settingsAvatar) { dom.settingsAvatar.src = avatar; dom.settingsAvatar.alt = name; }
  if (dom.settingsName) dom.settingsName.textContent = name;
  if (dom.settingsEmail) dom.settingsEmail.textContent = user.email || "";
  if (dom.localLabel) dom.localLabel.textContent = name;
}

// =====================================================
// ROOMS
// =====================================================
async function loadUserRooms() {
  if (!state.user) return;
  try {
    state.rooms = await getUserRooms(state.user.id);
    renderRoomList();
  } catch (err) {
    console.error("Error loading rooms:", err);
  }
}

function renderRoomList() {
  if (!dom.roomList) return;
  if (state.rooms.length === 0) {
    dom.roomList.innerHTML = `
      <div class="empty-state">
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.3">
          <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/>
        </svg>
        <p>لا توجد غرف بعد</p>
        <small>أنشئ غرفة أو انضم لإحداها</small>
      </div>
    `;
    return;
  }

  dom.roomList.innerHTML = state.rooms.map((room) => `
    <button class="room-item ${state.activeRoom?.id === room.id ? "active" : ""}" data-id="${room.id}">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/>
      </svg>
      <span class="room-item-name">${escapeHtml(room.name)}</span>
    </button>
  `).join("");

  // Add click handlers
  dom.roomList.querySelectorAll(".room-item").forEach((item) => {
    item.addEventListener("click", () => {
      const roomId = item.dataset.id;
      const room = state.rooms.find((r) => r.id === roomId);
      if (room) openRoom(room);
      closeMobileSidebar();
    });
  });
}

async function handleCreateRoom() {
  const name = dom.roomNameInput?.value.trim();
  if (!name) { showToast("أدخل اسماً للغرفة", "error"); return; }
  if (!isSupabaseConfigured()) { showToast("يرجى إعداد Supabase أولاً", "error"); return; }

  dom.createRoomSubmit.disabled = true;
  dom.createRoomSubmit.textContent = "جارٍ الإنشاء...";
  try {
    const room = await createRoom(name, state.user.id);
    dom.roomNameInput.value = "";
    closeModal("create-room-modal");
    state.rooms.unshift(room);
    renderRoomList();
    openRoom(room);
    showToast(`تم إنشاء غرفة "${room.name}" بنجاح`, "success");
  } catch (err) {
    showToast("فشل إنشاء الغرفة: " + err.message, "error");
  } finally {
    dom.createRoomSubmit.disabled = false;
    dom.createRoomSubmit.textContent = "إنشاء";
  }
}

async function handleJoinRoom() {
  const code = dom.inviteCodeInput?.value.trim();
  if (!code) { showToast("أدخل رمز الدعوة", "error"); return; }
  if (!isSupabaseConfigured()) { showToast("يرجى إعداد Supabase أولاً", "error"); return; }

  dom.joinRoomSubmit.disabled = true;
  dom.joinRoomSubmit.textContent = "جارٍ الانضمام...";
  try {
    const room = await joinRoomByCode(code, state.user.id);
    dom.inviteCodeInput.value = "";
    closeModal("join-room-modal");
    // Add if not already in list
    if (!state.rooms.find((r) => r.id === room.id)) {
      state.rooms.unshift(room);
    }
    renderRoomList();
    openRoom(room);
    showToast(`انضممت إلى غرفة "${room.name}"`, "success");
  } catch (err) {
    showToast(err.message || "رمز الدعوة غير صحيح", "error");
  } finally {
    dom.joinRoomSubmit.disabled = false;
    dom.joinRoomSubmit.textContent = "انضمام";
  }
}

async function openRoom(room) {
  // Cleanup previous subscriptions
  await cleanupRoomSubscriptions();

  state.activeRoom = room;
  state.messages = [];

  // Update UI
  if (dom.chatRoomName) dom.chatRoomName.textContent = room.name;
  if (dom.roomStartName) dom.roomStartName.textContent = room.name;
  if (dom.callRoomName) dom.callRoomName.textContent = room.name;

  // Show chat UI
  dom.welcomeScreen.classList.add("hidden");
  dom.chatHeader.classList.remove("hidden");
  dom.messagesArea.classList.remove("hidden");
  dom.messageInputArea.classList.remove("hidden");

  // Clear messages
  dom.messagesList.innerHTML = `
    <div class="messages-start">
      <div class="room-start-icon">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
          <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/>
        </svg>
      </div>
      <h3>مرحباً في ${escapeHtml(room.name)}!</h3>
      <p>هذه بداية المحادثة. قل مرحباً! 👋</p>
    </div>
  `;

  // Update active room in list
  renderRoomList();

  // Load messages and members
  if (isSupabaseConfigured()) {
    await loadRoomMessages(room.id);
    await loadRoomMembers(room.id);
    await setupRoomSubscriptions(room);
  }

  // Focus input
  dom.messageInput?.focus();
}

async function loadRoomMessages(roomId) {
  try {
    const messages = await getRoomMessages(roomId, 50);
    state.messages = messages;
    messages.forEach((msg) => appendMessage(msg, false));
    scrollToBottom(true);
  } catch (err) {
    console.error("Error loading messages:", err);
  }
}

async function loadRoomMembers(roomId) {
  try {
    state.members = await getRoomMembers(roomId);
    updateMembersCount();
  } catch (err) {
    console.error("Error loading members:", err);
  }
}

function updateMembersCount() {
  const count = state.members.length;
  if (dom.chatMembersCount) {
    dom.chatMembersCount.textContent = `${count} ${count === 1 ? "عضو" : "أعضاء"}`;
  }
}

// =====================================================
// SUBSCRIPTIONS
// =====================================================
async function setupRoomSubscriptions(room) {
  // Messages
  state.msgChannel = await subscribeToMessages(room.id, (message) => {
    // Don't re-render our own messages (already rendered optimistically)
    if (message.user_id !== state.user?.id) {
      appendMessage(message, true);
      scrollToBottom();
    }
  });

  // Presence
  if (state.user) {
    const name = state.user.user_metadata?.full_name || state.user.email?.split("@")[0];
    const avatar = state.user.user_metadata?.avatar_url || "";
    state.presenceChannel = await subscribeToPresence(
      room.id,
      { id: state.user.id, name, avatar },
      (presenceState, event) => {
        if (event?.type === "join") {
          event.presences.forEach((p) => {
            if (p.user_id !== state.user?.id) {
              showToast(`${p.name} انضم للغرفة`, "info");
            }
          });
        }
      }
    );
  }

  // WebRTC Signaling
  if (state.user) {
    state.signalingChannel = await subscribeToSignaling(
      room.id,
      state.user.id,
      handleIncomingSignal
    );
  }
}

async function cleanupRoomSubscriptions() {
  const supabase = await getSupabase().catch(() => null);
  if (!supabase) return;
  if (state.msgChannel) { await supabase.removeChannel(state.msgChannel); state.msgChannel = null; }
  if (state.presenceChannel) { await supabase.removeChannel(state.presenceChannel); state.presenceChannel = null; }
  if (state.signalingChannel) { await supabase.removeChannel(state.signalingChannel); state.signalingChannel = null; }
}

async function cleanupSubscriptions() {
  await cleanupRoomSubscriptions();
}

// =====================================================
// MESSAGING
// =====================================================
async function handleSendMessage() {
  const content = dom.messageInput?.textContent?.trim();
  if (!content) return;
  if (!state.activeRoom) { showToast("اختر غرفة أولاً", "error"); return; }
  if (!isSupabaseConfigured()) { showToast("يرجى إعداد Supabase أولاً", "error"); return; }

  // Clear input immediately
  dom.messageInput.textContent = "";

  // Optimistic render
  const optimisticMsg = {
    id: "optimistic-" + Date.now(),
    user_id: state.user.id,
    content,
    created_at: new Date().toISOString(),
    profiles: {
      full_name: state.user.user_metadata?.full_name || state.user.email?.split("@")[0],
      avatar_url: state.user.user_metadata?.avatar_url || "",
    },
  };
  appendMessage(optimisticMsg, true);
  scrollToBottom();

  try {
    await sendMessage(state.activeRoom.id, state.user.id, content);
  } catch (err) {
    showToast("فشل إرسال الرسالة", "error");
  }
}

function appendMessage(msg, animate = true) {
  const isOwn = msg.user_id === state.user?.id;
  const prevMsg = state.messages[state.messages.length - 1];
  const isConsecutive = prevMsg &&
    prevMsg.user_id === msg.user_id &&
    (new Date(msg.created_at) - new Date(prevMsg.created_at)) < 5 * 60 * 1000;

  if (!msg.id.startsWith("optimistic-")) {
    state.messages.push(msg);
  }

  const name = msg.profiles?.full_name || "مجهول";
  const avatar = msg.profiles?.avatar_url || "";
  const time = formatTime(msg.created_at);
  const content = escapeHtml(msg.content);

  const div = document.createElement("div");
  div.className = `message-group ${isOwn ? "own" : ""} ${isConsecutive ? "msg-consecutive" : ""}`;
  if (animate) div.style.animation = "messageIn 0.2s ease";

  div.innerHTML = `
    ${!isOwn ? `<img class="msg-avatar" src="${escapeHtml(avatar)}" alt="${escapeHtml(name)}" onerror="this.src='data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 32 32%22><rect width=%2232%22 height=%2232%22 rx=%2216%22 fill=%22%231a2437%22/><text x=%2216%22 y=%2221%22 text-anchor=%22middle%22 font-size=%2214%22 fill=%22%2394a3b8%22>${name[0]}</text></svg>'" />` : ""}
    <div class="msg-content">
      ${!isConsecutive ? `
        <div class="msg-header">
          <span class="msg-name">${escapeHtml(name)}</span>
          <span class="msg-time">${time}</span>
        </div>
      ` : ""}
      <div class="msg-bubble">${content}</div>
    </div>
  `;

  dom.messagesList.appendChild(div);
}

function scrollToBottom(instant = false) {
  const area = dom.messagesArea;
  if (!area) return;
  if (instant) {
    area.scrollTop = area.scrollHeight;
  } else {
    area.scrollTo({ top: area.scrollHeight, behavior: "smooth" });
  }
}

// =====================================================
// INVITE
// =====================================================
function openInviteModal() {
  if (!state.activeRoom) { showToast("اختر غرفة أولاً", "error"); return; }
  const code = state.activeRoom.invite_code;
  const link = `${window.location.origin}?join=${code}`;
  if (dom.inviteLinkDisplay) dom.inviteLinkDisplay.value = link;
  if (dom.inviteCodeDisplay) dom.inviteCodeDisplay.textContent = code;
  openModal("invite-modal");
}

async function copyInviteLink() {
  const link = dom.inviteLinkDisplay?.value;
  if (!link) return;
  try {
    await navigator.clipboard.writeText(link);
    dom.copyInviteBtn.textContent = "تم النسخ!";
    setTimeout(() => { dom.copyInviteBtn.textContent = "نسخ"; }, 2000);
    showToast("تم نسخ الرابط", "success");
  } catch {
    dom.inviteLinkDisplay.select();
    document.execCommand("copy");
    showToast("تم نسخ الرابط", "success");
  }
}

// Handle invite code in URL
function checkInviteInUrl() {
  const params = new URLSearchParams(window.location.search);
  const code = params.get("join");
  if (code && state.user) {
    window.history.replaceState({}, "", window.location.pathname);
    // Pre-fill join modal
    if (dom.inviteCodeInput) dom.inviteCodeInput.value = code;
    openModal("join-room-modal");
  }
}

// =====================================================
// STATUS
// =====================================================
async function handleStatusChange(status) {
  if (!state.user) return;
  try {
    await updateStatus(state.user.id, status);
    if (dom.userStatusDot) {
      dom.userStatusDot.className = `status-dot ${status}`;
    }
    if (dom.userStatusText) {
      const labels = { online: "متصل", away: "بعيد", offline: "غير متصل" };
      dom.userStatusText.textContent = labels[status] || status;
      dom.userStatusText.className = `user-status-text ${status}`;
    }
    showToast(`تم تغيير الحالة إلى "${status}"`, "success");
  } catch (err) {
    showToast("فشل تحديث الحالة", "error");
  }
}

// =====================================================
// WEBRTC CALLS
// =====================================================
const ICE_SERVERS = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun2.l.google.com:19302" },
  ],
};

async function startCall(type) {
  if (!state.activeRoom) { showToast("اختر غرفة أولاً", "error"); return; }
  if (state.isInCall) { showToast("أنت في مكالمة بالفعل", "error"); return; }
  if (!state.signalingChannel) { showToast("يرجى إعداد Supabase أولاً", "error"); return; }

  try {
    state.callType = type;
    const constraints = {
      audio: true,
      video: type === "video" ? { width: { ideal: 1280 }, height: { ideal: 720 } } : false,
    };

    state.localStream = await navigator.mediaDevices.getUserMedia(constraints);
    dom.localVideo.srcObject = state.localStream;

    if (type === "audio") {
      dom.localNoCam.classList.remove("hidden");
    }

    // Find another member to call
    const otherMember = state.members.find((m) => m.id !== state.user.id);
    if (!otherMember) {
      showToast("لا يوجد أعضاء آخرون في الغرفة", "error");
      stopLocalStream();
      return;
    }

    // Create peer connection
    state.peerConnection = new RTCPeerConnection(ICE_SERVERS);
    setupPeerConnectionListeners(otherMember.id);

    // Add local tracks
    state.localStream.getTracks().forEach((track) => {
      state.peerConnection.addTrack(track, state.localStream);
    });

    // Create offer
    const offer = await state.peerConnection.createOffer();
    await state.peerConnection.setLocalDescription(offer);

    // Send offer via Supabase Realtime
    await sendSignal(
      state.signalingChannel,
      state.user.id,
      otherMember.id,
      "offer",
      {
        sdp: offer,
        callType: type,
        callerName: state.user.user_metadata?.full_name || state.user.email?.split("@")[0],
        callerAvatar: state.user.user_metadata?.avatar_url || "",
      }
    );

    // Show call overlay
    showCallOverlay(type);
    state.isInCall = true;
    startCallTimer();

    showToast(`جارٍ الاتصال بـ ${otherMember.full_name}...`, "info");
  } catch (err) {
    console.error("Error starting call:", err);
    if (err.name === "NotAllowedError") {
      showToast("يرجى السماح بالوصول إلى الكاميرا والمايك", "error");
    } else {
      showToast("فشل بدء المكالمة: " + err.message, "error");
    }
    stopLocalStream();
  }
}

function setupPeerConnectionListeners(remoteUserId) {
  const pc = state.peerConnection;

  // ICE candidates
  pc.onicecandidate = async (event) => {
    if (event.candidate && state.signalingChannel) {
      await sendSignal(
        state.signalingChannel,
        state.user.id,
        remoteUserId,
        "ice-candidate",
        { candidate: event.candidate }
      );
    }
  };

  // Remote stream
  pc.ontrack = (event) => {
    state.remoteStream = event.streams[0];
    dom.remoteVideo.srcObject = state.remoteStream;
    dom.videoConnecting.classList.add("hidden");
  };

  // Connection state
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === "disconnected" || pc.connectionState === "failed") {
      endCall();
    }
  };
}

async function handleIncomingSignal(signal) {
  const { from, type, data } = signal;

  if (type === "offer") {
    // Show incoming call notification
    state.pendingCallFrom = { userId: from, offer: data.sdp, callType: data.callType };
    showIncomingCall(data.callerName, data.callerAvatar, data.callType);
    return;
  }

  if (type === "answer" && state.peerConnection) {
    await state.peerConnection.setRemoteDescription(new RTCSessionDescription(data.sdp));
    dom.videoConnecting.classList.add("hidden");
    return;
  }

  if (type === "ice-candidate" && state.peerConnection) {
    try {
      await state.peerConnection.addIceCandidate(new RTCIceCandidate(data.candidate));
    } catch (err) {
      console.error("Error adding ICE candidate:", err);
    }
    return;
  }

  if (type === "call-ended") {
    endCall(false);
    showToast("انتهت المكالمة", "info");
  }
}

async function acceptCall() {
  if (!state.pendingCallFrom) return;
  dom.incomingCall.classList.add("hidden");

  try {
    const { userId, offer, callType } = state.pendingCallFrom;
    state.callType = callType;

    const constraints = {
      audio: true,
      video: callType === "video" ? true : false,
    };

    state.localStream = await navigator.mediaDevices.getUserMedia(constraints);
    dom.localVideo.srcObject = state.localStream;

    state.peerConnection = new RTCPeerConnection(ICE_SERVERS);
    setupPeerConnectionListeners(userId);

    state.localStream.getTracks().forEach((track) => {
      state.peerConnection.addTrack(track, state.localStream);
    });

    await state.peerConnection.setRemoteDescription(new RTCSessionDescription(offer));
    const answer = await state.peerConnection.createAnswer();
    await state.peerConnection.setLocalDescription(answer);

    await sendSignal(
      state.signalingChannel,
      state.user.id,
      userId,
      "answer",
      { sdp: answer }
    );

    state.isInCall = true;
    state.pendingCallFrom = null;
    showCallOverlay(callType);
    startCallTimer();
  } catch (err) {
    console.error("Error accepting call:", err);
    showToast("فشل قبول المكالمة: " + err.message, "error");
    state.pendingCallFrom = null;
    stopLocalStream();
  }
}

function rejectCall() {
  dom.incomingCall.classList.add("hidden");
  if (state.pendingCallFrom && state.signalingChannel) {
    sendSignal(
      state.signalingChannel,
      state.user.id,
      state.pendingCallFrom.userId,
      "call-ended",
      {}
    );
  }
  state.pendingCallFrom = null;
}

function endCall(sendSignalToRemote = true) {
  if (!state.isInCall && !state.pendingCallFrom) return;

  // Notify remote
  if (sendSignalToRemote && state.signalingChannel && state.pendingCallFrom?.userId) {
    const remoteId = state.pendingCallFrom?.userId ||
      state.members.find((m) => m.id !== state.user?.id)?.id;
    if (remoteId) {
      sendSignal(state.signalingChannel, state.user.id, remoteId, "call-ended", {});
    }
  }

  // Cleanup WebRTC
  stopLocalStream();
  if (state.peerConnection) {
    state.peerConnection.close();
    state.peerConnection = null;
  }

  state.remoteStream = null;
  dom.remoteVideo.srcObject = null;
  dom.localVideo.srcObject = null;
  dom.videoConnecting.classList.remove("hidden");
  dom.localNoCam.classList.add("hidden");

  state.isInCall = false;
  state.callType = null;
  state.isMuted = false;
  state.isCamOff = false;
  stopCallTimer();

  // Hide overlay
  dom.callOverlay.classList.add("hidden");

  // Reset buttons
  dom.toggleMicBtn?.classList.remove("active");
  dom.toggleCamBtn?.classList.remove("active");
}

function showCallOverlay(type) {
  dom.callOverlay.classList.remove("hidden");
  if (dom.callRoomName) dom.callRoomName.textContent = state.activeRoom?.name || "مكالمة";

  if (type === "audio") {
    dom.videoGrid.style.display = "none";
    dom.localNoCam.classList.remove("hidden");
  } else {
    dom.videoGrid.style.display = "";
    dom.localNoCam.classList.add("hidden");
  }
}

function showIncomingCall(name, avatar, callType) {
  dom.incomingCall.classList.remove("hidden");
  if (dom.callerName) dom.callerName.textContent = name;
  if (dom.callerAvatar) dom.callerAvatar.src = avatar;
  if (dom.callTypeLabel) dom.callTypeLabel.textContent = callType === "video" ? "مكالمة فيديو" : "مكالمة صوتية";
}

function toggleMic() {
  if (!state.localStream) return;
  state.isMuted = !state.isMuted;
  state.localStream.getAudioTracks().forEach((t) => { t.enabled = !state.isMuted; });
  dom.toggleMicBtn?.classList.toggle("active", state.isMuted);
  showToast(state.isMuted ? "تم كتم المايك" : "تم تفعيل المايك", "info");
}

function toggleCam() {
  if (!state.localStream) return;
  state.isCamOff = !state.isCamOff;
  state.localStream.getVideoTracks().forEach((t) => { t.enabled = !state.isCamOff; });
  dom.toggleCamBtn?.classList.toggle("active", state.isCamOff);
  dom.localNoCam?.classList.toggle("hidden", !state.isCamOff);
  showToast(state.isCamOff ? "تم إيقاف الكاميرا" : "تم تفعيل الكاميرا", "info");
}

function stopLocalStream() {
  if (state.localStream) {
    state.localStream.getTracks().forEach((t) => t.stop());
    state.localStream = null;
  }
}

// =====================================================
// CALL TIMER
// =====================================================
function startCallTimer() {
  state.callSeconds = 0;
  updateCallTimer();
  state.callTimer = setInterval(() => {
    state.callSeconds++;
    updateCallTimer();
  }, 1000);
}

function stopCallTimer() {
  if (state.callTimer) {
    clearInterval(state.callTimer);
    state.callTimer = null;
  }
  state.callSeconds = 0;
  if (dom.callDuration) dom.callDuration.textContent = "00:00";
}

function updateCallTimer() {
  const m = Math.floor(state.callSeconds / 60).toString().padStart(2, "0");
  const s = (state.callSeconds % 60).toString().padStart(2, "0");
  if (dom.callDuration) dom.callDuration.textContent = `${m}:${s}`;
}

// =====================================================
// MODALS
// =====================================================
function openModal(id) {
  const modal = $(id);
  if (modal) modal.classList.remove("hidden");
}

function closeModal(id) {
  const modal = $(id);
  if (modal) modal.classList.add("hidden");
}

// =====================================================
// MOBILE
// =====================================================
function closeMobileSidebar() {
  dom.sidebar?.classList.remove("open");
  dom.mobileOverlay?.classList.add("hidden");
}

// =====================================================
// TOAST NOTIFICATIONS
// =====================================================
function showToast(message, type = "info") {
  const icons = {
    success: `<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>`,
    error: `<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`,
    info: `<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`,
  };

  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.innerHTML = `${icons[type] || icons.info}<span>${escapeHtml(message)}</span>`;
  dom.toastContainer.appendChild(toast);

  setTimeout(() => {
    toast.classList.add("fade-out");
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

// =====================================================
// CONFIG WARNING
// =====================================================
function showConfigWarning() {
  const warning = document.createElement("div");
  warning.className = "config-warning";
  warning.innerHTML = `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
      <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
    </svg>
    <span>Supabase غير مُعدَّل — المنصة تعمل بالوضع التجريبي. راجع <strong>README.md</strong> لإعداد المشروع.</span>
  `;
  document.body.prepend(warning);
}

// =====================================================
// UTILITIES
// =====================================================
function escapeHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function formatTime(dateStr) {
  try {
    const date = new Date(dateStr);
    return date.toLocaleTimeString("ar", { hour: "2-digit", minute: "2-digit", hour12: false });
  } catch {
    return "";
  }
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// =====================================================
// START
// =====================================================
document.addEventListener("DOMContentLoaded", () => {
  init().catch(console.error);
});
