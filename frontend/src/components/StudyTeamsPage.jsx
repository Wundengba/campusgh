import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  IoAttachOutline,
  IoMicOutline,
  IoSend,
  IoStopCircleOutline,
  IoCloseOutline,
  IoArrowBackOutline,
  IoAddOutline,
  IoInformationCircleOutline,
  IoSearchOutline,
} from "react-icons/io5";
import { supabase } from "../lib/supabaseClient.js";
import { fetchStudentVerificationFlags } from "../utils/verificationBadge.js";
import { StudentVerifiedBadge } from "./StudentVerifiedBadge.jsx";
import "./StudyTeamsPage.css";

const MAX_FILE_SIZE = 20 * 1024 * 1024;
const MAX_VOICE_NOTE_SECONDS = 120;
const CHAT_MESSAGE_PAGE_SIZE = 500;
const MESSAGE_REACTIONS = [
  ["like", "👍"],
  ["love", "❤️"],
  ["laugh", "😂"],
  ["celebrate", "🎉"],
  ["helpful", "💡"],
];
const FILE_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const panelStyle = {
  background: "#fff",
  border: "1px solid #e2e8f0",
  borderRadius: 18,
  padding: "clamp(14px, 2.5vw, 22px)",
  boxShadow: "0 12px 32px rgba(15, 23, 42, .06)",
  minWidth: 0,
  boxSizing: "border-box",
};

const normalizeEducationLevel = (className = "") => {
  const value = className.toLowerCase();
  if (/(jhs|junior|basic)/.test(value)) return "JHS";
  if (/(shs|senior)/.test(value)) return "SHS";
  if (/(university|tertiary|college|level\s*[1-9])/.test(value)) {
    return "University";
  }
  return "Other";
};

const getErrorMessage = (error) =>
  error?.message || "The request could not be completed.";

const isMissingChatReceiptMigration = (error) =>
  /delivered_at|read_at|mark_collaborative_study_direct_messages_delivered/i.test(
    String(error?.message || ""),
  );

const CHAT_MIGRATION_MESSAGE =
  "Accurate unanswered filtering and read/delivery receipts require backend migration 080_study_chat_receipts_and_unanswered.sql.";

const displayNameOrFallback = (value, fallback) => {
  const displayName = String(value || "").trim();
  return displayName && !displayName.includes("@") ? displayName : fallback;
};

const formatConversationTime = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const isToday = date.toDateString() === new Date().toDateString();
  return isToday
    ? date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
    : date.toLocaleDateString([], { month: "short", day: "numeric" });
};

const fetchAllChatMessages = async (createQuery) => {
  const allMessages = [];
  for (let offset = 0; ; offset += CHAT_MESSAGE_PAGE_SIZE) {
    const { data, error } = await createQuery().range(
      offset,
      offset + CHAT_MESSAGE_PAGE_SIZE - 1,
    );
    if (error) return { data: null, error };
    const page = data || [];
    allMessages.push(...page);
    if (page.length < CHAT_MESSAGE_PAGE_SIZE) {
      return { data: allMessages, error: null };
    }
  }
};

const mergeMessages = (current, incoming) => {
  const messagesById = new Map(
    [...current, ...incoming].map((message) => [message.id, message]),
  );
  return [...messagesById.values()]
    .sort(
      (left, right) =>
        new Date(left.created_at) - new Date(right.created_at) ||
        left.id.localeCompare(right.id),
    );
};

const signMessageAttachments = async (rows = []) =>
  Promise.all(
    rows.map(async (message) => {
      if (!message.attachment_path) return message;
      const { data, error } = await supabase.storage
        .from("study-team-resources")
        .createSignedUrl(message.attachment_path, 60 * 60);
      return {
        ...message,
        attachment_url: error ? "" : data?.signedUrl || "",
        attachment_error: error?.message || "",
      };
    }),
  );

function MemberAvatar({ src, name, className = "" }) {
  const initial = displayNameOrFallback(name, "Member").trim().slice(0, 1).toUpperCase();
  return (
    <span className={`study-chat-avatar ${className}${src ? "" : " is-placeholder"}`} aria-label={name || "Member"}>
      {initial}
      {src && (
        <img
          src={src}
          alt=""
          onError={(event) => event.currentTarget.remove()}
        />
      )}
    </span>
  );
}

export default function StudyTeamsPage({
  user,
  studentData,
  view = "teams",
  initialTab,
  messageTarget,
  onMessageTargetHandled,
  onOpenChat,
  onOpenMemberProfile,
}) {
  const actorRole = String(user?.role || "").toLowerCase();
  const isStudent = actorRole === "student";
  const canCreateTeams = [
    "student",
    "admin",
    "school_admin",
    "teacher",
    "staff",
  ].includes(actorRole);
  const showTeams = view !== "chats";
  const startingTab =
    initialTab === "teams" || (initialTab !== "chats" && view === "teams")
      ? "teams"
      : "chats";
  const studentClass = String(studentData?.class || studentData?.class_name || "").trim();
  const [memberships, setMemberships] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [verificationError, setVerificationError] = useState("");
  const [verificationFlags, setVerificationFlags] = useState(new Map());
  const [successMessage, setSuccessMessage] = useState("");
  const [selectedTeamId, setSelectedTeamId] = useState("");
  const [activeTab, setActiveTab] = useState(startingTab);
  const [directConversations, setDirectConversations] = useState([]);
  const [teamPreviews, setTeamPreviews] = useState({});
  const [selectedConversationId, setSelectedConversationId] = useState("");
  const [availableMembers, setAvailableMembers] = useState([]);
  const [teamMembers, setTeamMembers] = useState([]);
  const [teamTasks, setTeamTasks] = useState([]);
  const [teamSessions, setTeamSessions] = useState([]);
  const [joinRequests, setJoinRequests] = useState([]);
  const [directoryTeams, setDirectoryTeams] = useState([]);
  const [directorySearch, setDirectorySearch] = useState("");
  const [directoryClass, setDirectoryClass] = useState("");
  const [directorySubject, setDirectorySubject] = useState("");
  const [inboxSearch, setInboxSearch] = useState("");
  const [inboxFilter, setInboxFilter] = useState("all");
  const [messageSearch, setMessageSearch] = useState("");
  const [chatStates, setChatStates] = useState([]);
  const [messageReactions, setMessageReactions] = useState([]);
  const [reactionMenuMessageId, setReactionMenuMessageId] = useState("");
  const [replyToMessage, setReplyToMessage] = useState(null);
  const [editingMessageId, setEditingMessageId] = useState("");
  const [messageFile, setMessageFile] = useState(null);
  const [manageInviteEmails, setManageInviteEmails] = useState("");
  const [taskForm, setTaskForm] = useState({ title: "", description: "", due_at: "" });
  const [sessionForm, setSessionForm] = useState({ title: "", description: "", starts_at: "", ends_at: "" });
  const [messages, setMessages] = useState([]);
  const [typingMembers, setTypingMembers] = useState([]);
  const [onlineUserIds, setOnlineUserIds] = useState([]);
  const [resources, setResources] = useState([]);
  const [messageText, setMessageText] = useState("");
  const [resourceTitle, setResourceTitle] = useState("");
  const [resourceDescription, setResourceDescription] = useState("");
  const [resourceUrl, setResourceUrl] = useState("");
  const [resourceFile, setResourceFile] = useState(null);
  const [voiceNoteBlob, setVoiceNoteBlob] = useState(null);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [inviteEmails, setInviteEmails] = useState("");
  const [form, setForm] = useState({
    name: "",
    description: "",
    class_level: "",
    subject: "",
  });
  const realtimeChannelRef = useRef(null);
  const typingTimerRef = useRef(null);
  const receiptTimerRef = useRef(null);
  const reactionHoldTimerRef = useRef(null);
  const reactionHoldPointerRef = useRef(null);
  const reactionMenuRef = useRef(null);
  const messagesTeamIdRef = useRef("");
  const activeChatContextRef = useRef("");
  const messagesContainerRef = useRef(null);
  const voiceRecorderRef = useRef(null);
  const voiceStreamRef = useRef(null);
  const voiceChunksRef = useRef([]);
  const voiceTimerRef = useRef(null);
  const recordingSecondsRef = useRef(0);
  const discardVoiceRef = useRef(false);
  const hasInitializedTeamSelectionRef = useRef(false);
  const handledMessageTargetRef = useRef("");
  const fileInputRef = useRef(null);
  const messageFileInputRef = useRef(null);
  const resourceDetailsRef = useRef(null);

  useEffect(() => {
    if (!reactionMenuMessageId) return undefined;
    const handlePointerDown = (event) => {
      const reactionPicker = reactionMenuRef.current;
      const activeBubble = reactionPicker
        ?.closest(".study-chat-message")
        ?.querySelector(".study-chat-bubble");
      if (
        reactionPicker?.contains(event.target) ||
        activeBubble?.contains(event.target)
      ) {
        return;
      }
      setReactionMenuMessageId("");
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [reactionMenuMessageId]);

  useEffect(() => {
    setActiveTab(startingTab);
  }, [startingTab]);

  useEffect(() => {
    if (!isStudent || !studentClass) return;
    setForm((current) => ({
      ...current,
      class_level: studentClass,
    }));
  }, [isStudent, studentClass]);

  const loadMemberships = useCallback(async () => {
    if (view === "chats") {
      setMemberships([]);
      setLoading(false);
      return;
    }
    if (!supabase || !user?.authUserId) {
      setMemberships([]);
      setErrorMessage(
        !supabase
          ? "Study teams are unavailable because Supabase is not configured."
          : "Sign in again to load study teams.",
      );
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage("");
    const { data, error } = await supabase
      .from("collaborative_study_team_members")
      .select(
        "id, team_id, role_key, team_role, invitation_status, invited_at, team:collaborative_study_teams(id, name, description, class_level, subject, created_by, created_by_role, discoverable)",
      )
      .eq("user_id", user.authUserId)
      .order("invited_at", { ascending: false });

    if (error) {
      setMemberships([]);
      setErrorMessage(`Study teams could not be loaded: ${error.message}`);
    } else {
      setMemberships((data || []).filter((item) => item.team));
    }
    setLoading(false);
  }, [user?.authUserId, view]);

  useEffect(() => {
    loadMemberships();
  }, [loadMemberships]);

  const loadDirectConversations = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase.rpc(
      "get_collaborative_study_direct_conversations",
    );
    if (error) {
      setErrorMessage(`Direct chats could not be loaded: ${error.message}`);
      return;
    }
    if (data?.length && !("last_message_sender_id" in data[0])) {
      setErrorMessage(CHAT_MIGRATION_MESSAGE);
    }
    setDirectConversations(
      (data || []).map((conversation) => ({
        ...conversation,
        display_name: displayNameOrFallback(
          conversation.display_name,
          "Team member",
        ),
      })),
    );
  }, []);

  const loadChatStates = useCallback(async () => {
    if (!supabase || !user?.authUserId) {
      setChatStates([]);
      return;
    }
    const { data, error } = await supabase.rpc(
      "get_collaborative_study_chat_states",
    );
    if (error) {
      setErrorMessage(`Chat inbox state could not be loaded: ${error.message}`);
      return;
    }
    setChatStates(data || []);
  }, [user?.authUserId]);

  useEffect(() => {
    loadDirectConversations();
    const timer = window.setInterval(loadDirectConversations, 30000);
    return () => window.clearInterval(timer);
  }, [loadDirectConversations]);

  useEffect(() => {
    loadChatStates();
    const timer = window.setInterval(loadChatStates, 30000);
    return () => window.clearInterval(timer);
  }, [loadChatStates]);

  const activeMemberships = useMemo(
    () => memberships.filter((item) => item.invitation_status === "accepted"),
    [memberships],
  );
  useEffect(() => {
    let active = true;
    const loadTeamPreviews = async () => {
      if (view === "chats" || !supabase || activeMemberships.length === 0) {
        setTeamPreviews({});
        return;
      }

      const results = await Promise.all(
        activeMemberships.map(async ({ team_id }) => {
          const { data, error } = await supabase
            .from("collaborative_study_team_messages")
            .select("content, attachment_type, created_at, sender_id")
            .eq("team_id", team_id)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();
          return { team_id, data, error };
        }),
      );
      if (!active) return;
      const failedResult = results.find((result) => result.error);
      if (failedResult) {
        setErrorMessage(
          `Team previews could not be loaded: ${failedResult.error.message}`,
        );
        return;
      }
      setTeamPreviews((current) => {
        const next = {};
        results
          .filter((result) => result.data)
          .forEach(({ team_id, data }) => {
            const preview = {
              text:
                data.attachment_type === "audio"
                  ? "Voice message"
                  : data.content,
              created_at: data.created_at,
              sender_id: data.sender_id,
            };
            const existing = current[team_id];
            next[team_id] =
              existing &&
              new Date(existing.created_at) > new Date(preview.created_at)
                ? existing
                : preview;
          });
        return next;
      });
    };
    loadTeamPreviews();
    const timer = window.setInterval(loadTeamPreviews, 30000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [activeMemberships, view]);
  const pendingInvitations = useMemo(
    () => memberships.filter((item) => item.invitation_status === "pending"),
    [memberships],
  );
  const chatStateMap = useMemo(
    () =>
      new Map(
        chatStates.map((state) => [`${state.chat_type}:${state.chat_id}`, state]),
      ),
    [chatStates],
  );
  const getChatState = (type, id) => chatStateMap.get(`${type}:${id}`);
  const filteredTeamMemberships = useMemo(() => {
    const query = inboxSearch.trim().toLowerCase();
    return activeMemberships
      .filter(({ team }) => {
        const state = chatStateMap.get(`team:${team.id}`);
        const unread = Number(state?.unread_count || 0) > 0;
        const unanswered =
          !!teamPreviews[team.id]?.sender_id &&
          teamPreviews[team.id].sender_id !== user?.authUserId;
        const matchesFilter =
          inboxFilter === "all" ||
          (inboxFilter === "unread" && unread) ||
          (inboxFilter === "unanswered" && unanswered) ||
          (inboxFilter === "pinned" && !!state?.is_pinned);
        const matchesSearch =
          !query ||
          [team.name, team.subject, team.class_level, teamPreviews[team.id]?.text]
            .some((value) => String(value || "").toLowerCase().includes(query));
        return matchesFilter && matchesSearch;
      })
      .sort((left, right) => {
        const leftState = chatStateMap.get(`team:${left.team_id}`);
        const rightState = chatStateMap.get(`team:${right.team_id}`);
        if (leftState?.is_pinned !== rightState?.is_pinned) {
          return Number(rightState?.is_pinned) - Number(leftState?.is_pinned);
        }
        return new Date(teamPreviews[right.team_id]?.created_at || 0) -
          new Date(teamPreviews[left.team_id]?.created_at || 0);
      });
  }, [activeMemberships, chatStateMap, inboxFilter, inboxSearch, teamPreviews, user?.authUserId]);
  const filteredDirectConversations = useMemo(() => {
    const query = inboxSearch.trim().toLowerCase();
    return directConversations
      .filter((conversation) => {
        const state = chatStateMap.get(`direct:${conversation.conversation_id}`);
        const unread = Number(state?.unread_count || 0) > 0;
        const unanswered =
          !!conversation.last_message_sender_id &&
          conversation.last_message_sender_id !== user?.authUserId;
        const matchesFilter =
          inboxFilter === "all" ||
          (inboxFilter === "unread" && unread) ||
          (inboxFilter === "unanswered" && unanswered) ||
          (inboxFilter === "pinned" && !!state?.is_pinned);
        const matchesSearch =
          !query ||
          `${conversation.display_name} ${conversation.last_message || ""}`
            .toLowerCase()
            .includes(query);
        return matchesFilter && matchesSearch;
      })
      .sort((left, right) => {
        const leftState = chatStateMap.get(`direct:${left.conversation_id}`);
        const rightState = chatStateMap.get(`direct:${right.conversation_id}`);
        if (leftState?.is_pinned !== rightState?.is_pinned) {
          return Number(rightState?.is_pinned) - Number(leftState?.is_pinned);
        }
        return new Date(right.last_message_at || 0) - new Date(left.last_message_at || 0);
      });
  }, [chatStateMap, directConversations, inboxFilter, inboxSearch, user?.authUserId]);
  const filteredMessages = useMemo(() => {
    const query = messageSearch.trim().toLowerCase();
    return messages.filter((message) =>
      !query || String(message.content || "").toLowerCase().includes(query),
    );
  }, [messageSearch, messages]);
  const inboxCounts = useMemo(() => {
    const conversations =
      activeTab === "teams"
        ? activeMemberships.map(({ team_id }) => ({
            id: team_id,
            state: getChatState("team", team_id),
            unanswered: !!teamPreviews[team_id]?.sender_id &&
              teamPreviews[team_id].sender_id !== user?.authUserId,
          }))
        : directConversations.map((conversation) => ({
            id: conversation.conversation_id,
            state: getChatState("direct", conversation.conversation_id),
            unanswered: !!conversation.last_message_sender_id &&
              conversation.last_message_sender_id !== user?.authUserId,
          }));
    return {
      unread: conversations.filter((item) => Number(item.state?.unread_count || 0) > 0).length,
      unanswered: conversations.filter((item) => item.unanswered).length,
      pinned: conversations.filter((item) => !!item.state?.is_pinned).length,
    };
  }, [activeMemberships, activeTab, chatStateMap, directConversations, teamPreviews, user?.authUserId]);

  useEffect(() => {
    let active = true;
    const loadDirectory = async () => {
      if (!showTeams || activeTab !== "teams" || !supabase) {
        setDirectoryTeams([]);
        return;
      }
      const { data, error } = await supabase.rpc(
        "discover_collaborative_study_teams",
        {
          p_query: directorySearch.trim(),
          p_class_level: directoryClass.trim() || null,
          p_subject: directorySubject.trim() || null,
          p_limit: 50,
        },
      );
      if (!active) return;
      if (error) {
        setErrorMessage(`Study teams could not be discovered: ${error.message}`);
      } else {
        setDirectoryTeams(data || []);
      }
    };
    const debounce = window.setTimeout(loadDirectory, 250);
    return () => {
      active = false;
      window.clearTimeout(debounce);
    };
  }, [
    activeTab,
    directoryClass,
    directorySearch,
    directorySubject,
    view,
  ]);
  useEffect(() => {
    if (!loading && !hasInitializedTeamSelectionRef.current && activeMemberships.length > 0) {
      hasInitializedTeamSelectionRef.current = true;
      setSelectedTeamId(activeMemberships[0].team_id);
    }
  }, [activeMemberships, loading]);
  const selectedTeam = activeMemberships.find(
    (item) => item.team_id === selectedTeamId,
  )?.team;
  const selectedMembership = activeMemberships.find(
    (item) => item.team_id === selectedTeamId,
  );
  const isTeamOwner = selectedTeam?.created_by === user?.authUserId;
  const canManageTeam = Boolean(
    selectedTeam &&
      (isTeamOwner ||
        ["owner", "moderator"].includes(selectedMembership?.team_role)),
  );
  const selectedConversation = directConversations.find(
    (item) => item.conversation_id === selectedConversationId,
  );
  const isSelectedPeerOnline = Boolean(
    selectedConversation &&
    onlineUserIds.includes(selectedConversation.other_user_id),
  );
  const activeChatId =
    activeTab === "teams" ? selectedTeamId : selectedConversationId;
  const activeChatTopic =
    activeTab === "teams"
      ? `study-team:${activeChatId}`
      : `study-direct:${activeChatId}`;
  useEffect(() => {
    setMessageSearch("");
    setReplyToMessage(null);
    setEditingMessageId("");
    setReactionMenuMessageId("");
    setMessageText("");
    setMessageFile(null);
    setVoiceNoteBlob(null);
    if (reactionHoldTimerRef.current) {
      window.clearTimeout(reactionHoldTimerRef.current);
      reactionHoldTimerRef.current = null;
    }
    reactionHoldPointerRef.current = null;
    if (messageFileInputRef.current) messageFileInputRef.current.value = "";
  }, [activeChatId, activeTab]);
  activeChatContextRef.current = `${activeTab}:${activeChatId}`;
  const memberNames = useMemo(
    () =>
      new Map(
        teamMembers.map((member) => [
          member.user_id,
          displayNameOrFallback(member.display_name, "Team member"),
        ]),
      ),
    [teamMembers],
  );
  const verificationUserIds = useMemo(
    () => [...new Set([
      user?.authUserId,
      ...directConversations.map((conversation) => conversation.other_user_id),
      ...teamMembers.map((member) => member.user_id),
      ...availableMembers.map((member) => member.user_id),
      ...joinRequests.map((request) => request.user_id),
      ...messages.map((message) => message.sender_id),
    ].filter(Boolean))],
    [user?.authUserId, directConversations, teamMembers, availableMembers, joinRequests, messages],
  );
  const verificationUserIdKey = verificationUserIds.join(",");
  useEffect(() => {
    let active = true;
    if (!verificationUserIds.length) {
      setVerificationFlags(new Map());
      setVerificationError("");
      return () => {
        active = false;
      };
    }

    fetchStudentVerificationFlags(supabase, verificationUserIds)
      .then((flags) => {
        if (active) {
          setVerificationFlags(flags);
          setVerificationError("");
        }
      })
      .catch((error) => {
        if (active) {
          setVerificationError(
            `Verified chat names could not be loaded: ${error.message || "Please try again."}`,
          );
        }
      });

    return () => {
      active = false;
    };
  }, [verificationUserIdKey]);
  const isUserVerified = (userId) =>
    verificationFlags.get(userId)?.isVerified === true;
  useEffect(() => {
    let active = true;
    const loadMembers = async () => {
      if (view === "chats" || !supabase || activeMemberships.length === 0) {
        setAvailableMembers([]);
        return;
      }
      const results = await Promise.all(
        activeMemberships.map(({ team_id }) =>
          supabase.rpc("get_collaborative_study_team_members", {
            p_team_id: team_id,
          }),
        ),
      );
      const failedResult = results.find((result) => result.error);
      if (failedResult) {
        if (active) {
          setErrorMessage(
            `Team participants could not be loaded: ${failedResult.error.message}`,
          );
        }
        return;
      }
      if (!active) return;
      const memberMap = new Map();
      results.flatMap((result) => result.data || []).forEach((member) => {
        if (member.user_id !== user?.authUserId) {
          memberMap.set(member.user_id, {
            ...member,
            display_name: displayNameOrFallback(
              member.display_name,
              "Team member",
            ),
          });
        }
      });
      setAvailableMembers([...memberMap.values()]);
    };
    loadMembers();
    return () => {
      active = false;
    };
  }, [activeMemberships, user?.authUserId, view]);

  const currentDisplayName = displayNameOrFallback(
    user?.username ||
      user?.name ||
      user?.full_name ||
      user?.display_name ||
      memberNames.get(user?.authUserId),
    "Team member",
  );
  const getSenderDisplayName = (message) =>
    message.sender_id === user?.authUserId
      ? currentDisplayName
      : selectedConversation?.other_user_id === message.sender_id
        ? selectedConversation.display_name
      : memberNames.get(message.sender_id) ||
        displayNameOrFallback(message.sender_name, "Team member");
  const openChatMemberProfile = (member) => {
    if (!onOpenMemberProfile || !member?.user_id) return;
    onOpenMemberProfile(member);
  };

  const loadChatReactions = useCallback(async (chatType, chatId) => {
    if (!supabase || !chatId) {
      setMessageReactions([]);
      return;
    }
    const column = chatType === "teams" ? "team_id" : "conversation_id";
    const { data, error } = await supabase
      .from("collaborative_study_chat_reactions")
      .select("id, team_message_id, direct_message_id, user_id, reaction")
      .eq(column, chatId);
    if (error) {
      setErrorMessage(`Message reactions could not be loaded: ${error.message}`);
      return;
    }
    setMessageReactions(data || []);
  }, []);

  useEffect(() => {
    if (!supabase || !activeChatId || !user?.authUserId) return;
    let active = true;
    let readTimer;
    const markRead = async () => {
      if (activeTab === "chats") {
        const { error: deliveryError } = await supabase.rpc(
          "mark_collaborative_study_direct_messages_delivered",
          { p_conversation_id: activeChatId },
        );
        if (!active) return;
        if (deliveryError) {
          if (isMissingChatReceiptMigration(deliveryError)) {
            setErrorMessage(CHAT_MIGRATION_MESSAGE);
            const { error: readError } = await supabase.rpc(
              "mark_collaborative_study_chat_read",
              { p_chat_type: "direct", p_chat_id: activeChatId },
            );
            if (readError) {
              setErrorMessage(`Chat could not be marked as read: ${readError.message}`);
              return;
            }
            await loadChatStates();
            return;
          }
          setErrorMessage(`Message delivery could not be acknowledged: ${deliveryError.message}`);
          return;
        }
        await loadChatStates();
        readTimer = window.setTimeout(async () => {
          if (!active) return;
          const { error: readError } = await supabase.rpc(
            "mark_collaborative_study_chat_read",
            { p_chat_type: "direct", p_chat_id: activeChatId },
          );
          if (!active) return;
          if (readError) {
            setErrorMessage(`Chat could not be marked as read: ${readError.message}`);
            return;
          }
          await loadChatStates();
        }, 700);
        return;
      }

      const { error } = await supabase.rpc(
        "mark_collaborative_study_chat_read",
        { p_chat_type: "team", p_chat_id: activeChatId },
      );
      if (!active) return;
      if (error) {
        setErrorMessage(`Chat could not be marked as read: ${error.message}`);
        return;
      }
      await loadChatStates();
    };
    markRead();
    return () => {
      active = false;
      if (readTimer) window.clearTimeout(readTimer);
    };
  }, [activeChatId, activeTab, loadChatStates, user?.authUserId]);

  useEffect(() => {
    const container = messagesContainerRef.current;
    if (container) container.scrollTop = container.scrollHeight;
  }, [messages, activeChatId, activeTab]);

  useEffect(() => {
    discardVoiceRef.current = true;
    if (voiceRecorderRef.current?.state !== "inactive") {
      voiceRecorderRef.current?.stop();
    }
    voiceStreamRef.current?.getTracks().forEach((track) => track.stop());
    voiceStreamRef.current = null;
    if (voiceTimerRef.current) clearInterval(voiceTimerRef.current);
    voiceTimerRef.current = null;
    setIsRecordingVoice(false);
    setVoiceNoteBlob(null);
    recordingSecondsRef.current = 0;
    setRecordingSeconds(0);
  }, [activeTab, activeChatId]);

  useEffect(() => {
    if (!supabase || !activeChatId || !user?.authUserId) {
      setTypingMembers([]);
      setOnlineUserIds([]);
      return undefined;
    }

    setTypingMembers([]);
    setOnlineUserIds([]);
    const messagesContext = `${activeTab}:${activeChatId}`;
    if (messagesTeamIdRef.current !== messagesContext) {
      messagesTeamIdRef.current = messagesContext;
      setMessages([]);
    }
    let isActive = true;
    const isTeamChat = activeTab === "teams";
    const messageTable = isTeamChat
      ? "collaborative_study_team_messages"
      : "collaborative_study_direct_messages";
    const filterColumn = isTeamChat ? "team_id" : "conversation_id";
    const channel = supabase.channel(activeChatTopic, {
      config: { private: true, presence: { key: user.authUserId } },
    });
    realtimeChannelRef.current = channel;

    channel
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: messageTable,
          filter: `${filterColumn}=eq.${activeChatId}`,
        },
        async ({ eventType, new: message, old: deletedMessage }) => {
          if (eventType === "DELETE") {
            const deletedId = deletedMessage?.id;
            if (!deletedId || !isActive) return;
            setMessages((current) =>
              current.filter((item) => item.id !== deletedId),
            );
            setMessageReactions((current) =>
              current.filter(
                (item) =>
                  item.team_message_id !== deletedId &&
                  item.direct_message_id !== deletedId,
              ),
            );
            if (!isTeamChat) loadDirectConversations();
            return;
          }
          const [signedMessage] = await signMessageAttachments([message]);
          if (isActive) {
            setMessages((current) => mergeMessages(current, [signedMessage]));
            if (isTeamChat) {
              setTeamPreviews((current) => ({
                ...current,
                [activeChatId]: {
                  text:
                    message.attachment_type === "audio"
                      ? "Voice message"
                      : message.content,
                  created_at: message.created_at,
                  sender_id: message.sender_id,
                },
              }));
            }
            if (!isTeamChat) loadDirectConversations();
            if (isTeamChat) {
              const { error: readError } = await supabase.rpc(
                "mark_collaborative_study_chat_read",
                { p_chat_type: "team", p_chat_id: activeChatId },
              );
              if (readError) {
                setErrorMessage(`Chat could not be marked as read: ${readError.message}`);
              } else {
                loadChatStates();
              }
            } else if (
              message.sender_id !== user.authUserId &&
              !message.read_at
            ) {
              if (!message.delivered_at) {
                const { error: deliveryError } = await supabase.rpc(
                  "mark_collaborative_study_direct_messages_delivered",
                  { p_conversation_id: activeChatId },
                );
                if (deliveryError) {
                  if (isMissingChatReceiptMigration(deliveryError)) {
                    setErrorMessage(CHAT_MIGRATION_MESSAGE);
                    const { error: readError } = await supabase.rpc(
                      "mark_collaborative_study_chat_read",
                      { p_chat_type: "direct", p_chat_id: activeChatId },
                    );
                    if (readError) {
                      setErrorMessage(`Chat could not be marked as read: ${readError.message}`);
                    } else {
                      loadChatStates();
                    }
                    return;
                  }
                  setErrorMessage(`Message delivery could not be acknowledged: ${deliveryError.message}`);
                  return;
                }
              }
              if (receiptTimerRef.current) {
                window.clearTimeout(receiptTimerRef.current);
              }
              receiptTimerRef.current = window.setTimeout(async () => {
                if (!isActive) return;
                const { error: readError } = await supabase.rpc(
                  "mark_collaborative_study_chat_read",
                  { p_chat_type: "direct", p_chat_id: activeChatId },
                );
                if (readError) {
                  setErrorMessage(`Chat could not be marked as read: ${readError.message}`);
                } else {
                  loadChatStates();
                }
              }, 700);
            }
          }
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "collaborative_study_chat_reactions",
          filter: `${isTeamChat ? "team_id" : "conversation_id"}=eq.${activeChatId}`,
        },
        () => loadChatReactions(activeTab, activeChatId),
      )
      .on("presence", { event: "sync" }, () => {
        const members = Object.values(channel.presenceState()).flat();
        setOnlineUserIds([
          ...new Set(
            members
              .filter((member) => member.user_id !== user.authUserId)
              .map((member) => member.user_id),
          ),
        ]);
        const activeTypers = members
          .filter(
            (member) =>
              member.user_id !== user.authUserId &&
              member.typing &&
              Date.now() - member.typing_at < 6000,
          )
          .map((member) =>
            displayNameOrFallback(member.display_name, "A team member"),
          );
        setTypingMembers([...new Set(activeTypers)]);
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          channel.track({
            user_id: user.authUserId,
            display_name: currentDisplayName,
            typing: false,
            typing_at: Date.now(),
          });
          fetchAllChatMessages(() =>
            supabase
              .from(messageTable)
              .select(
                "id, sender_id, sender_name, content, attachment_path, attachment_type, reply_to_message_id, edited_at, created_at",
              )
              .eq(filterColumn, activeChatId)
              .order("created_at", { ascending: true })
              .order("id", { ascending: true }),
          )
            .then(({ data, error }) => {
              if (!isActive) return;
              if (error) {
                setErrorMessage(`Live messages could not be synchronized: ${error.message}`);
              } else if (data) {
                signMessageAttachments(data).then((signedMessages) => {
                  if (isActive) {
                    setMessages((current) =>
                      mergeMessages(current, signedMessages),
                    );
                  }
                });
          loadChatReactions(activeTab, activeChatId);
              }
            });
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setErrorMessage(
            "Live chat updates could not connect. Confirm the latest Study Teams database migrations have been applied.",
          );
        }
      });

    return () => {
      isActive = false;
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      if (receiptTimerRef.current) clearTimeout(receiptTimerRef.current);
      if (realtimeChannelRef.current === channel) {
        realtimeChannelRef.current = null;
      }
      supabase.removeChannel(channel);
    };
  }, [
    activeTab,
    activeChatId,
    activeChatTopic,
    user?.authUserId,
    currentDisplayName,
    loadDirectConversations,
    loadChatReactions,
    loadChatStates,
  ]);

  const updateTypingStatus = (typing) => {
    const channel = realtimeChannelRef.current;
    if (!channel || !user?.authUserId) return;
    channel.track({
      user_id: user.authUserId,
      display_name: currentDisplayName,
      typing,
      typing_at: Date.now(),
    });
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    if (typing) {
      typingTimerRef.current = setTimeout(() => {
        channel.track({
          user_id: user.authUserId,
          display_name: currentDisplayName,
          typing: false,
          typing_at: Date.now(),
        });
      }, 2500);
    }
  };

  const startDirectChat = async (member) => {
    if (!supabase || !member?.user_id) return;
    setBusy(true);
    setErrorMessage("");
    try {
      const { data: conversationId, error } = await supabase.rpc(
        "start_collaborative_study_direct_conversation",
        { p_other_user_id: member.user_id },
      );
      if (error) throw error;
      if (onOpenChat) {
        onOpenChat(member);
        return;
      }
      await loadDirectConversations();
      setSelectedConversationId(conversationId);
      setActiveTab("chats");
    } catch (error) {
      setErrorMessage(`Chat could not be opened: ${getErrorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const memberId = String(messageTarget?.user_id || "");
    if (!memberId) {
      handledMessageTargetRef.current = "";
      return;
    }
    if (handledMessageTargetRef.current === memberId) return;
    handledMessageTargetRef.current = memberId;
    void startDirectChat(messageTarget).finally(() => onMessageTargetHandled?.());
  }, [messageTarget, onMessageTargetHandled, startDirectChat]);

  const stopVoiceRecording = () => {
    const recorder = voiceRecorderRef.current;
    if (recorder && recorder.state !== "inactive") recorder.stop();
    if (voiceTimerRef.current) clearInterval(voiceTimerRef.current);
    voiceTimerRef.current = null;
    voiceStreamRef.current?.getTracks().forEach((track) => track.stop());
    voiceStreamRef.current = null;
    setIsRecordingVoice(false);
  };

  const startVoiceRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setErrorMessage("Voice recording is not supported by this browser.");
      return;
    }
    try {
      setErrorMessage("");
      setVoiceNoteBlob(null);
      setMessageFile(null);
      if (messageFileInputRef.current) messageFileInputRef.current.value = "";
      const requestContext = activeChatContextRef.current;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (requestContext !== activeChatContextRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      voiceStreamRef.current = stream;
      voiceChunksRef.current = [];
      discardVoiceRef.current = false;
      const mimeType = [
        "audio/webm;codecs=opus",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ].find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(
        stream,
        mimeType ? { mimeType } : undefined,
      );
      voiceRecorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (event.data.size) voiceChunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        if (!discardVoiceRef.current) {
          const blobType = recorder.mimeType || "audio/webm";
          setVoiceNoteBlob(
            new Blob(voiceChunksRef.current, { type: blobType }),
          );
        }
        voiceChunksRef.current = [];
      };
      recorder.start();
      recordingSecondsRef.current = 0;
      setRecordingSeconds(0);
      setIsRecordingVoice(true);
      voiceTimerRef.current = setInterval(() => {
        const seconds = recordingSecondsRef.current + 1;
        recordingSecondsRef.current = seconds;
        setRecordingSeconds(Math.min(seconds, MAX_VOICE_NOTE_SECONDS));
        if (seconds >= MAX_VOICE_NOTE_SECONDS) stopVoiceRecording();
      }, 1000);
    } catch (error) {
      voiceStreamRef.current?.getTracks().forEach((track) => track.stop());
      voiceStreamRef.current = null;
      setErrorMessage(`Microphone could not be started: ${getErrorMessage(error)}`);
    }
  };

  const discardVoiceNote = () => {
    discardVoiceRef.current = true;
    stopVoiceRecording();
    setVoiceNoteBlob(null);
    recordingSecondsRef.current = 0;
    setRecordingSeconds(0);
  };

  useEffect(
    () => () => {
      if (voiceTimerRef.current) clearInterval(voiceTimerRef.current);
      if (voiceRecorderRef.current?.state !== "inactive") {
        voiceRecorderRef.current?.stop();
      }
      voiceStreamRef.current?.getTracks().forEach((track) => track.stop());
      if (reactionHoldTimerRef.current) {
        window.clearTimeout(reactionHoldTimerRef.current);
      }
    },
    [],
  );

  const loadSelectedTeamData = useCallback(async () => {
    if (!supabase || !selectedTeamId || activeTab !== "teams") {
      setMessages([]);
      setResources([]);
      setTeamMembers([]);
      setTeamTasks([]);
      setTeamSessions([]);
      setJoinRequests([]);
      return;
    }
    const requestContext = `teams:${selectedTeamId}`;

    const requestResult = canManageTeam
      ? supabase.rpc("get_collaborative_study_team_join_requests", {
          p_team_id: selectedTeamId,
        })
      : Promise.resolve({ data: [], error: null });
    const [messageResult, resourceResult, memberResult, taskResult, sessionResult, requests] = await Promise.all([
      fetchAllChatMessages(() =>
        supabase
          .from("collaborative_study_team_messages")
          .select("id, sender_id, sender_name, content, attachment_path, attachment_type, reply_to_message_id, edited_at, created_at")
          .eq("team_id", selectedTeamId)
          .order("created_at", { ascending: true })
          .order("id", { ascending: true }),
      ),
      supabase
        .from("collaborative_study_team_resources")
        .select("id, shared_by_name, title, description, resource_type, resource_url, storage_path, is_pinned, created_at")
        .eq("team_id", selectedTeamId)
        .order("created_at", { ascending: false }),
      supabase.rpc("get_collaborative_study_team_members", {
        p_team_id: selectedTeamId,
      }),
      supabase
        .from("collaborative_study_team_tasks")
        .select("id, title, description, due_at, status, created_by, created_at")
        .eq("team_id", selectedTeamId)
        .order("due_at", { ascending: true, nullsFirst: false }),
      supabase
        .from("collaborative_study_team_sessions")
        .select("id, title, description, starts_at, ends_at, created_by")
        .eq("team_id", selectedTeamId)
        .order("starts_at", { ascending: true }),
      requestResult,
    ]);

    const resultError =
      messageResult.error ||
      resourceResult.error ||
      memberResult.error ||
      taskResult.error ||
      sessionResult.error ||
      requests.error;
    if (activeChatContextRef.current !== requestContext) return;
    if (resultError) {
      setErrorMessage(`Team content could not be loaded: ${resultError.message}`);
      setMessages([]);
      setResources([]);
      setTeamMembers([]);
      setTeamTasks([]);
      setTeamSessions([]);
      setJoinRequests([]);
      return;
    }

    if (activeTab === "teams") {
      const signedMessages = await signMessageAttachments(messageResult.data || []);
      if (activeChatContextRef.current !== requestContext) return;
      setMessages((current) => mergeMessages(current, signedMessages));
    }
    setTeamMembers(memberResult.data || []);
    setTeamTasks(taskResult.data || []);
    setTeamSessions(sessionResult.data || []);
    setJoinRequests(requests.data || []);
    const signedResources = await Promise.all(
      (resourceResult.data || []).map(async (resource) => {
        if (resource.resource_type !== "file") {
          return { ...resource, signed_url: resource.resource_url };
        }
        const { data, error } = await supabase.storage
          .from("study-team-resources")
          .createSignedUrl(resource.storage_path, 60 * 60);
        if (error) {
          return { ...resource, signed_url: "", signing_error: error.message };
        }
        return { ...resource, signed_url: data?.signedUrl || "" };
      }),
    );
    if (activeChatContextRef.current !== requestContext) return;
    setResources(
      signedResources.sort((left, right) =>
        Number(right.is_pinned) - Number(left.is_pinned),
      ),
    );
  }, [selectedTeamId, activeTab, canManageTeam]);

  useEffect(() => {
    loadSelectedTeamData();
  }, [loadSelectedTeamData]);

  useEffect(() => {
    let active = true;
    const loadDirectMessages = async () => {
      if (!supabase || activeTab !== "chats" || !selectedConversationId) return;
      let { data, error } = await fetchAllChatMessages(() =>
        supabase
          .from("collaborative_study_direct_messages")
          .select("id, sender_id, sender_name, content, attachment_path, attachment_type, reply_to_message_id, edited_at, created_at, delivered_at, read_at")
          .eq("conversation_id", selectedConversationId)
          .order("created_at", { ascending: true })
          .order("id", { ascending: true }),
      );
      if (error && isMissingChatReceiptMigration(error)) {
        setErrorMessage(CHAT_MIGRATION_MESSAGE);
        ({ data, error } = await fetchAllChatMessages(() =>
          supabase
            .from("collaborative_study_direct_messages")
            .select("id, sender_id, sender_name, content, attachment_path, attachment_type, reply_to_message_id, edited_at, created_at")
            .eq("conversation_id", selectedConversationId)
            .order("created_at", { ascending: true })
            .order("id", { ascending: true }),
        ));
      }
      if (!active) return;
      if (error) {
        setErrorMessage(`Direct messages could not be loaded: ${error.message}`);
        return;
      }
      const signedMessages = await signMessageAttachments(data || []);
      if (active) setMessages((current) => mergeMessages(current, signedMessages));
    };
    loadDirectMessages();
    return () => {
      active = false;
    };
  }, [activeTab, selectedConversationId]);

  const createTeam = async (event) => {
    event.preventDefault();
    if (!supabase || !canCreateTeams) return;
    setBusy(true);
    setErrorMessage("");
    setSuccessMessage("");
    const emails = inviteEmails
      .split(/[\s,;]+/)
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean);

    try {
      const { data, error } = await supabase.rpc(
        "create_collaborative_study_team",
        {
          p_name: form.name,
          p_description: form.description,
          p_education_level: normalizeEducationLevel(form.class_level),
          p_class_level: form.class_level,
          p_subject: form.subject,
          p_invited_emails: emails,
        },
      );
      if (error) throw error;

      setSuccessMessage("Study team created and invitations sent.");
      setForm((current) => ({
        ...current,
        name: "",
        description: "",
        subject: "",
      }));
      setInviteEmails("");
      await loadMemberships();
      if (data) setSelectedTeamId(data);
    } catch (error) {
      setErrorMessage(`Study team could not be created: ${getErrorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const respondToInvitation = async (membershipId, response) => {
    setBusy(true);
    setErrorMessage("");
    setSuccessMessage("");
    try {
      const { error } = await supabase.rpc(
        "respond_to_collaborative_study_team_invitation",
        { p_membership_id: membershipId, p_response: response },
      );
      if (error) throw error;
      setSuccessMessage(
        response === "accepted"
          ? "Invitation accepted. You are now a team member."
          : "Invitation declined.",
      );
      await loadMemberships();
    } catch (error) {
      setErrorMessage(`Invitation could not be updated: ${getErrorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const requestTeamMembership = async (teamId) => {
    setBusy(true);
    setErrorMessage("");
    try {
      const { error } = await supabase.rpc(
        "request_collaborative_study_team_join",
        { p_team_id: teamId },
      );
      if (error) throw error;
      setSuccessMessage("Join request sent to the team moderators.");
      const { data, error: directoryError } = await supabase.rpc(
        "discover_collaborative_study_teams",
        {
          p_query: directorySearch.trim(),
          p_class_level: directoryClass.trim() || null,
          p_subject: directorySubject.trim() || null,
          p_limit: 50,
        },
      );
      if (directoryError) throw directoryError;
      setDirectoryTeams(data || []);
    } catch (error) {
      setErrorMessage(`Join request could not be sent: ${getErrorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const cancelTeamJoinRequest = async (teamId) => {
    setBusy(true);
    setErrorMessage("");
    try {
      const { error } = await supabase.rpc(
        "cancel_collaborative_study_team_join_request",
        { p_team_id: teamId },
      );
      if (error) throw error;
      setDirectoryTeams((current) =>
        current.map((team) =>
          team.id === teamId ? { ...team, request_status: "cancelled" } : team,
        ),
      );
    } catch (error) {
      setErrorMessage(`Join request could not be cancelled: ${getErrorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const respondToJoinRequest = async (requestId, response) => {
    setBusy(true);
    setErrorMessage("");
    try {
      const { error } = await supabase.rpc(
        "respond_to_collaborative_study_team_join_request",
        { p_request_id: requestId, p_response: response },
      );
      if (error) throw error;
      setSuccessMessage(response === "accepted" ? "Join request accepted." : "Join request declined.");
      await loadSelectedTeamData();
    } catch (error) {
      setErrorMessage(`Join request could not be updated: ${getErrorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const toggleTeamDiscovery = async () => {
    if (!selectedTeam || !canManageTeam) return;
    setBusy(true);
    setErrorMessage("");
    const nextValue = !selectedTeam.discoverable;
    try {
      const { error } = await supabase.rpc(
        "set_collaborative_study_team_discoverable",
        { p_team_id: selectedTeam.id, p_discoverable: nextValue },
      );
      if (error) throw error;
      setMemberships((current) =>
        current.map((membership) =>
          membership.team_id === selectedTeam.id
            ? { ...membership, team: { ...membership.team, discoverable: nextValue } }
            : membership,
        ),
      );
      setSuccessMessage(nextValue ? "Team is now listed in discovery." : "Team is private.");
    } catch (error) {
      setErrorMessage(`Team visibility could not be changed: ${getErrorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const inviteTeamMembers = async (event) => {
    event.preventDefault();
    if (!selectedTeam || !canManageTeam || !manageInviteEmails.trim()) return;
    const emails = manageInviteEmails
      .split(/[\s,;]+/)
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean);
    setBusy(true);
    setErrorMessage("");
    try {
      const { data, error } = await supabase.rpc(
        "invite_collaborative_study_team_members",
        { p_team_id: selectedTeam.id, p_emails: emails },
      );
      if (error) throw error;
      setManageInviteEmails("");
      setSuccessMessage(`${Number(data) || 0} invitation(s) sent.`);
      await loadSelectedTeamData();
    } catch (error) {
      setErrorMessage(`Team invitations could not be sent: ${getErrorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const updateTeamMemberRole = async (memberId, teamRole) => {
    if (!selectedTeam || !canManageTeam) return;
    setBusy(true);
    setErrorMessage("");
    try {
      const { error } = await supabase.rpc(
        "set_collaborative_study_team_member_role",
        { p_team_id: selectedTeam.id, p_user_id: memberId, p_team_role: teamRole },
      );
      if (error) throw error;
      await loadSelectedTeamData();
    } catch (error) {
      setErrorMessage(`Member role could not be changed: ${getErrorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const transferTeamOwnership = async (memberId) => {
    if (!selectedTeam || selectedTeam.created_by !== user?.authUserId) return;
    if (!window.confirm("Transfer team ownership to this member? You will become a moderator.")) return;
    setBusy(true);
    setErrorMessage("");
    try {
      const { error } = await supabase.rpc(
        "transfer_collaborative_study_team_ownership",
        { p_team_id: selectedTeam.id, p_new_owner_id: memberId },
      );
      if (error) throw error;
      await loadMemberships();
      await loadSelectedTeamData();
      setSuccessMessage("Team ownership transferred.");
    } catch (error) {
      setErrorMessage(`Ownership could not be transferred: ${getErrorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const removeTeamMember = async (memberId) => {
    if (!selectedTeam || !canManageTeam) return;
    setBusy(true);
    setErrorMessage("");
    try {
      const { error } = await supabase.rpc(
        "remove_collaborative_study_team_member",
        { p_team_id: selectedTeam.id, p_user_id: memberId },
      );
      if (error) throw error;
      await loadSelectedTeamData();
      setSuccessMessage("Member removed from the team.");
    } catch (error) {
      setErrorMessage(`Member could not be removed: ${getErrorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const leaveTeam = async () => {
    if (!selectedTeam || selectedTeam.created_by === user?.authUserId) return;
    setBusy(true);
    setErrorMessage("");
    try {
      const { error } = await supabase.rpc(
        "remove_collaborative_study_team_member",
        { p_team_id: selectedTeam.id, p_user_id: user.authUserId },
      );
      if (error) throw error;
      setSelectedTeamId("");
      await loadMemberships();
      setSuccessMessage("You left the study team.");
    } catch (error) {
      setErrorMessage(`Could not leave the team: ${getErrorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const createTeamTask = async (event) => {
    event.preventDefault();
    if (!selectedTeam || !taskForm.title.trim()) return;
    setBusy(true);
    setErrorMessage("");
    try {
      const { error } = await supabase.rpc(
        "create_collaborative_study_team_task",
        {
          p_team_id: selectedTeam.id,
          p_title: taskForm.title.trim(),
          p_description: taskForm.description.trim(),
          p_due_at: taskForm.due_at ? new Date(taskForm.due_at).toISOString() : null,
        },
      );
      if (error) throw error;
      setTaskForm({ title: "", description: "", due_at: "" });
      await loadSelectedTeamData();
    } catch (error) {
      setErrorMessage(`Study task could not be added: ${getErrorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const setTaskStatus = async (taskId, status) => {
    setBusy(true);
    setErrorMessage("");
    try {
      const { error } = await supabase.rpc(
        "set_collaborative_study_team_task_status",
        { p_task_id: taskId, p_status: status },
      );
      if (error) throw error;
      await loadSelectedTeamData();
    } catch (error) {
      setErrorMessage(`Study task could not be updated: ${getErrorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const createTeamSession = async (event) => {
    event.preventDefault();
    if (!selectedTeam || !sessionForm.title.trim()) return;
    setBusy(true);
    setErrorMessage("");
    try {
      const { error } = await supabase.rpc(
        "create_collaborative_study_team_session",
        {
          p_team_id: selectedTeam.id,
          p_title: sessionForm.title.trim(),
          p_description: sessionForm.description.trim(),
          p_starts_at: new Date(sessionForm.starts_at).toISOString(),
          p_ends_at: new Date(sessionForm.ends_at).toISOString(),
        },
      );
      if (error) throw error;
      setSessionForm({ title: "", description: "", starts_at: "", ends_at: "" });
      await loadSelectedTeamData();
    } catch (error) {
      setErrorMessage(`Study session could not be scheduled: ${getErrorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const deleteTeamSession = async (sessionId) => {
    setBusy(true);
    setErrorMessage("");
    try {
      const { error } = await supabase.rpc(
        "delete_collaborative_study_team_session",
        { p_session_id: sessionId },
      );
      if (error) throw error;
      await loadSelectedTeamData();
    } catch (error) {
      setErrorMessage(`Study session could not be cancelled: ${getErrorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const toggleResourcePin = async (resource) => {
    setBusy(true);
    setErrorMessage("");
    try {
      const { error } = await supabase.rpc(
        "set_collaborative_study_team_resource_pinned",
        { p_resource_id: resource.id, p_is_pinned: !resource.is_pinned },
      );
      if (error) throw error;
      await loadSelectedTeamData();
    } catch (error) {
      setErrorMessage(`Resource pin could not be changed: ${getErrorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const updateChatPreference = async (type, id, key, value) => {
    setBusy(true);
    setErrorMessage("");
    const state = getChatState(type, id);
    try {
      const { error } = await supabase.rpc(
        "set_collaborative_study_chat_preferences",
        {
          p_chat_type: type,
          p_chat_id: id,
          p_is_muted: key === "is_muted" ? value : Boolean(state?.is_muted),
          p_is_pinned: key === "is_pinned" ? value : Boolean(state?.is_pinned),
        },
      );
      if (error) throw error;
      await loadChatStates();
    } catch (error) {
      setErrorMessage(`Chat preference could not be saved: ${getErrorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const cancelReactionHold = (pointerId) => {
    const activePointer = reactionHoldPointerRef.current;
    if (pointerId !== undefined && activePointer?.pointerId !== pointerId) return;
    if (reactionHoldTimerRef.current) {
      window.clearTimeout(reactionHoldTimerRef.current);
      reactionHoldTimerRef.current = null;
    }
    reactionHoldPointerRef.current = null;
  };

  const beginReactionHold = (messageId, event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (event.target?.closest?.("a, button, audio, video, input, textarea")) return;
    cancelReactionHold();
    reactionHoldPointerRef.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
    };
    reactionHoldTimerRef.current = window.setTimeout(() => {
      toggleReactionMenu(messageId);
      reactionHoldTimerRef.current = null;
      reactionHoldPointerRef.current = null;
    }, 550);
  };

  const moveReactionHold = (event) => {
    const pointer = reactionHoldPointerRef.current;
    if (
      pointer?.pointerId === event.pointerId &&
      Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) > 10
    ) {
      cancelReactionHold(event.pointerId);
    }
  };

  const toggleReactionMenu = (messageId) => {
    setReactionMenuMessageId((current) =>
      current === messageId ? "" : messageId,
    );
  };

  const openReactionMenuFromContext = (messageId, event) => {
    if (event.target?.closest?.("a, button, audio, video, input, textarea")) return;
    event.preventDefault();
    cancelReactionHold();
    toggleReactionMenu(messageId);
  };

  const toggleMessageReaction = async (message, reaction) => {
    const column = activeTab === "teams" ? "team_message_id" : "direct_message_id";
    const existing = messageReactions.find(
      (item) => item[column] === message.id && item.user_id === user?.authUserId,
    );
    setBusy(true);
    setErrorMessage("");
    try {
      const { error } = await supabase.rpc(
        existing?.reaction === reaction
          ? "remove_collaborative_study_chat_reaction"
          : "set_collaborative_study_chat_reaction",
        existing?.reaction === reaction
          ? {
              p_chat_type: activeTab === "teams" ? "team" : "direct",
              p_message_id: message.id,
            }
          : {
              p_chat_type: activeTab === "teams" ? "team" : "direct",
              p_message_id: message.id,
              p_reaction: reaction,
            },
      );
      if (error) throw error;
      await loadChatReactions(activeTab, activeChatId);
      setReactionMenuMessageId("");
    } catch (error) {
      setErrorMessage(`Reaction could not be saved: ${getErrorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const updateMessage = async (event) => {
    event.preventDefault();
    const content = messageText.trim();
    if (!editingMessageId || !content) return;
    setBusy(true);
    setErrorMessage("");
    try {
      const { error } = await supabase.rpc(
        "edit_collaborative_study_chat_message",
        {
          p_chat_type: activeTab === "teams" ? "team" : "direct",
          p_message_id: editingMessageId,
          p_content: content,
        },
      );
      if (error) throw error;
      setMessages((current) =>
        current.map((message) =>
          message.id === editingMessageId
            ? { ...message, content, edited_at: new Date().toISOString() }
            : message,
        ),
      );
      setMessageText("");
      setEditingMessageId("");
    } catch (error) {
      setErrorMessage(`Message could not be edited: ${getErrorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const deleteMessage = async (message) => {
    if (!window.confirm("Delete this message? This cannot be undone.")) return;
    setBusy(true);
    setErrorMessage("");
    let messageDeleted = false;
    try {
      const { error } = await supabase.rpc(
        "delete_collaborative_study_chat_message",
        {
          p_chat_type: activeTab === "teams" ? "team" : "direct",
          p_message_id: message.id,
        },
      );
      if (error) throw error;
      messageDeleted = true;
      setMessages((current) => current.filter((item) => item.id !== message.id));
      setMessageReactions((current) =>
        current.filter(
          (item) =>
            item.team_message_id !== message.id &&
            item.direct_message_id !== message.id,
        ),
      );
      if (message.attachment_path) {
        const { error: cleanupError } = await supabase.storage
        .from("study-team-resources")
        .remove([message.attachment_path]);
        if (cleanupError) {
        setErrorMessage(`Message deleted, but attachment cleanup failed: ${cleanupError.message}`);
        return;
        }
      }
    } catch (error) {
      setErrorMessage(
        messageDeleted
        ? `Message deleted, but attachment cleanup failed: ${getErrorMessage(error)}`
        : `Message could not be deleted: ${getErrorMessage(error)}`,
      );
    } finally {
      setBusy(false);
    }
  };

  const sendMessage = async (event) => {
    event.preventDefault();
    const content = messageText.trim();
    const attachment = voiceNoteBlob || messageFile;
    if (editingMessageId) {
      await updateMessage(event);
      return;
    }
    if ((!content && !attachment) || !activeChatId || !supabase) return;
    if (
      attachment &&
      (attachment.size > MAX_FILE_SIZE ||
        (messageFile && !FILE_TYPES.has(messageFile.type)))
    ) {
      setErrorMessage("Choose a supported attachment no larger than 20 MB.");
      return;
    }
    setBusy(true);
    setErrorMessage("");
    let uploadedPath = "";
    let messageCreated = false;
    const attachmentType = voiceNoteBlob
      ? "audio"
      : messageFile?.type.startsWith("image/")
        ? "image"
        : messageFile
          ? "file"
          : null;
    try {
      if (attachment) {
        const extension = voiceNoteBlob
          ? voiceNoteBlob.type.includes("mp4")
            ? "m4a"
            : voiceNoteBlob.type.includes("ogg")
              ? "ogg"
              : "webm"
          : messageFile.name.split(".").pop() || "file";
        const directory =
          activeTab === "teams"
            ? `${selectedTeamId}/${user.authUserId}`
            : `direct/${selectedConversationId}/${user.authUserId}`;
        const safeName = messageFile
          ? messageFile.name.replace(/[^\w.-]/g, "_")
          : `voice-note.${extension}`;
        uploadedPath = `${directory}/${Date.now()}-${safeName}`;
        const { error: uploadError } = await supabase.storage
          .from("study-team-resources")
          .upload(uploadedPath, attachment, {
            contentType: (attachment.type || "audio/webm").split(";")[0],
            upsert: false,
          });
        if (uploadError) throw uploadError;
      }

      const { data: messageId, error } = await supabase.rpc(
        activeTab === "teams"
          ? "send_collaborative_study_team_message"
          : "send_collaborative_study_direct_message",
        activeTab === "teams"
          ? {
              p_team_id: selectedTeamId,
              p_content: content || messageFile?.name || "",
              p_attachment_path: uploadedPath || null,
              p_attachment_type: attachmentType,
              p_reply_to_message_id: replyToMessage?.id || null,
            }
          : {
              p_conversation_id: selectedConversationId,
              p_content: content || messageFile?.name || "",
              p_attachment_path: uploadedPath || null,
              p_attachment_type: attachmentType,
              p_reply_to_message_id: replyToMessage?.id || null,
            },
      );
      if (error) throw error;
      messageCreated = true;

      const table =
        activeTab === "teams"
          ? "collaborative_study_team_messages"
          : "collaborative_study_direct_messages";
      const filterColumn =
        activeTab === "teams" ? "team_id" : "conversation_id";
      const { data: message, error: messageError } = await supabase
        .from(table)
        .select(
          "id, sender_id, sender_name, content, attachment_path, attachment_type, reply_to_message_id, edited_at, created_at",
        )
        .eq("id", messageId)
        .eq(filterColumn, activeChatId)
        .single();
      if (messageError) throw messageError;
      const [signedMessage] = await signMessageAttachments([message]);
      setMessages((current) => mergeMessages(current, [signedMessage]));
      setMessageText("");
      setMessageFile(null);
      if (messageFileInputRef.current) messageFileInputRef.current.value = "";
      setReplyToMessage(null);
      setVoiceNoteBlob(null);
      recordingSecondsRef.current = 0;
      setRecordingSeconds(0);
      updateTypingStatus(false);
      if (activeTab === "chats") loadDirectConversations();
      loadChatStates();
    } catch (error) {
      if (uploadedPath && !messageCreated) {
        const { error: cleanupError } = await supabase.storage
          .from("study-team-resources")
          .remove([uploadedPath]);
        if (cleanupError) {
          setErrorMessage(
            `Message could not be sent: ${getErrorMessage(error)} Attachment cleanup failed: ${cleanupError.message}`,
          );
          setBusy(false);
          return;
        }
      }
      setErrorMessage(
        messageCreated
          ? `Message sent, but it could not be loaded: ${getErrorMessage(error)}`
          : `Message could not be sent: ${getErrorMessage(error)}`,
      );
    } finally {
      setBusy(false);
    }
  };

  const shareResource = async (event) => {
    event.preventDefault();
    if (!selectedTeam || !supabase || !resourceTitle.trim()) return;
    if (resourceFile && resourceUrl.trim()) {
      setErrorMessage("Share either a link or a file, not both.");
      return;
    }
    if (!resourceFile && !/^https?:\/\/\S+$/i.test(resourceUrl.trim())) {
      setErrorMessage("Enter a complete http or https resource link.");
      return;
    }
    if (
      resourceFile &&
      (!FILE_TYPES.has(resourceFile.type) || resourceFile.size > MAX_FILE_SIZE)
    ) {
      setErrorMessage("Choose a supported file type no larger than 20 MB.");
      return;
    }

    setBusy(true);
    setErrorMessage("");
    let uploadedPath = "";
    try {
      let resourceType = "link";
      if (resourceFile) {
        resourceType = "file";
        const safeName = resourceFile.name.replace(/[^\w.-]/g, "_");
        uploadedPath = `${selectedTeam.id}/${user.authUserId}/${Date.now()}-${safeName}`;
        const { error: uploadError } = await supabase.storage
          .from("study-team-resources")
          .upload(uploadedPath, resourceFile, {
            contentType: resourceFile.type,
            upsert: false,
          });
        if (uploadError) throw uploadError;
      }

      const { error } = await supabase.rpc(
        "share_collaborative_study_team_resource",
        {
          p_team_id: selectedTeam.id,
          p_title: resourceTitle.trim(),
          p_description: resourceDescription.trim(),
          p_resource_type: resourceType,
          p_resource_url: resourceType === "link" ? resourceUrl.trim() : null,
          p_storage_path: resourceType === "file" ? uploadedPath : null,
        },
      );
      if (error) throw error;

      setResourceTitle("");
      setResourceDescription("");
      setResourceUrl("");
      setResourceFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      await loadSelectedTeamData();
      setSuccessMessage("Resource shared with the team.");
    } catch (error) {
      if (uploadedPath) {
        const { error: cleanupError } = await supabase.storage
          .from("study-team-resources")
          .remove([uploadedPath]);
        if (cleanupError) {
          setErrorMessage(
            `Resource could not be saved: ${getErrorMessage(error)} File cleanup also failed: ${cleanupError.message}`,
          );
          setBusy(false);
          return;
        }
      }
      setErrorMessage(
        `Resource could not be shared: ${getErrorMessage(error)}`,
      );
    } finally {
      setBusy(false);
    }
  };

  const updateForm = (key, value) =>
    setForm((current) => ({ ...current, [key]: value }));

  return (
    <div className={`study-teams-page${view !== "teams" ? " is-chats-view" : ""}`}>
      <div className="study-teams-toolbar">
        <header className="study-teams-heading">
          <h1>{activeTab === "chats" ? "Chats" : "Study Teams"}</h1>
          {showTeams && activeTab === "teams" && (
            <p>Create a group to study and share resources together.</p>
          )}
        </header>
        {showTeams && activeTab === "teams" && canCreateTeams && (
          <details className="study-chat-create">
            <summary aria-label="Create a study team" title="Create a study team">
              <IoAddOutline aria-hidden="true" />
            </summary>
            <div className="study-chat-create-body">
              <form onSubmit={createTeam} className="study-chat-create-form">
                <div className="study-chat-create-fields">
                  <label className="form-group">
                    <span className="form-label">Team name</span>
                    <input className="form-control" required minLength={3} maxLength={100} value={form.name} onChange={(event) => updateForm("name", event.target.value)} />
                  </label>
                  <label className="form-group">
                    <span className="form-label">Class / year</span>
                    <input className="form-control" required minLength={1} maxLength={80} disabled={isStudent} value={form.class_level} onChange={(event) => updateForm("class_level", event.target.value)} placeholder="e.g. JHS 2 or SHS 1" />
                  </label>
                  <label className="form-group">
                    <span className="form-label">Subject</span>
                    <input className="form-control" required maxLength={100} value={form.subject} onChange={(event) => updateForm("subject", event.target.value)} placeholder="e.g. Mathematics" />
                  </label>
                </div>
                <label className="form-group">
                  <span className="form-label">Description</span>
                  <textarea className="form-control" rows={2} maxLength={1000} value={form.description} onChange={(event) => updateForm("description", event.target.value)} />
                </label>
                <label className="form-group">
                  <span className="form-label">Invite participants by account email</span>
                  <textarea
                    className="form-control"
                    rows={2}
                    value={inviteEmails}
                    onChange={(event) => setInviteEmails(event.target.value)}
                    placeholder="Separate email addresses with commas or spaces"
                  />
                </label>
                <button className="btn btn-blue" type="submit" disabled={busy || loading || (isStudent && !studentClass)}>
                  {busy ? "Creating..." : "Create team"}
                </button>
              </form>
            </div>
          </details>
        )}
      </div>
      {view === "all" && (
        <nav className="study-chat-mode-switcher" aria-label="Chats and study teams">
          <button
            type="button"
            className={activeTab === "chats" ? "is-active" : ""}
            aria-pressed={activeTab === "chats"}
            onClick={() => setActiveTab("chats")}
          >
            Chats
          </button>
          <button
            type="button"
            className={activeTab === "teams" ? "is-active" : ""}
            aria-pressed={activeTab === "teams"}
            onClick={() => setActiveTab("teams")}
          >
            Study teams
          </button>
        </nav>
      )}

      {errorMessage && (
        <div role="alert" style={{ ...panelStyle, color: "#991b1b", background: "#fef2f2", borderColor: "#fecaca" }}>
          {errorMessage}
        </div>
      )}
      {verificationError && (
        <div role="status" style={{ ...panelStyle, color: "#92400e", background: "#fffbeb", borderColor: "#fde68a" }}>
          {verificationError}
        </div>
      )}
      {successMessage && (
        <div role="status" style={{ ...panelStyle, color: "#166534", background: "#f0fdf4", borderColor: "#bbf7d0" }}>
          {successMessage}
        </div>
      )}

      {showTeams && activeTab === "teams" && pendingInvitations.length > 0 && (
        <details className="study-chat-create study-chat-invitations">
          <summary>
            Invitations ({pendingInvitations.length})
            <span>Review team invitations</span>
          </summary>
          <div className="study-chat-create-body">
            <div style={{ display: "grid", gap: 10 }}>
              {pendingInvitations.map((membership) => (
                <div
                  key={membership.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 14,
                    flexWrap: "wrap",
                    padding: 12,
                    border: "1px solid #e2e8f0",
                    borderRadius: 12,
                  }}
                >
                  <div style={{ minWidth: 0, overflowWrap: "anywhere" }}>
                    <strong>{membership.team.name}</strong>
                    <div style={{ color: "#64748b", fontSize: ".88rem", marginTop: 4 }}>
                      {membership.team.class_level}   {membership.team.subject}
                    </div>
                    <div style={{ color: "#64748b", fontSize: ".85rem" }}>
                      {membership.team.description}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      className="btn btn-blue"
                      type="button"
                      disabled={busy}
                      onClick={() => respondToInvitation(membership.id, "accepted")}
                    >
                      Accept
                    </button>
                    <button
                      className="btn btn-outline"
                      type="button"
                      disabled={busy}
                      onClick={() => respondToInvitation(membership.id, "declined")}
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </details>
      )}

      {showTeams && activeTab === "teams" && (
        <section className="study-team-discovery" aria-label="Discover study teams">
          <header className="study-team-section-heading">
            <div>
              <h2>Discover teams</h2>
              <p>Find a study group by subject or class.</p>
            </div>
            <span>{directoryTeams.length} teams</span>
          </header>
          <div className="study-team-discovery-filters">
            <input
              className="form-control"
              type="search"
              value={directorySearch}
              onChange={(event) => setDirectorySearch(event.target.value)}
              placeholder="Search teams or subjects"
              aria-label="Search discoverable teams"
            />
            <input
              className="form-control"
              value={directoryClass}
              onChange={(event) => setDirectoryClass(event.target.value)}
              placeholder="Class / year"
              aria-label="Filter by class or year"
            />
            <input
              className="form-control"
              value={directorySubject}
              onChange={(event) => setDirectorySubject(event.target.value)}
              placeholder="Subject"
              aria-label="Filter by subject"
            />
          </div>
          {directoryTeams.length === 0 ? (
            <p className="study-chat-muted">No public teams match these filters yet. Owners can list a private team from its team information panel.</p>
          ) : (
            <div className="study-team-discovery-grid">
              {directoryTeams.map((team) => (
                <article className="study-team-discovery-card" key={team.id}>
                  <div className="study-team-discovery-card-heading">
                    <MemberAvatar name={team.name} className="is-team" />
                    <div>
                      <h3>{team.name}</h3>
                      <p>{team.subject} · {team.class_level}</p>
                    </div>
                  </div>
                  {team.description && <p className="study-team-discovery-description">{team.description}</p>}
                  <div className="study-team-discovery-meta">
                    <span>By {team.owner_name}</span>
                    <span>{team.member_count}/{team.max_members} members</span>
                  </div>
                  {team.is_member ? (
                    <button className="study-team-action" type="button" disabled>Joined</button>
                  ) : team.request_status === "pending" ? (
                    <button
                      className="study-team-action is-secondary"
                      type="button"
                      disabled={busy}
                      onClick={() => cancelTeamJoinRequest(team.id)}
                    >
                      Cancel request
                    </button>
                  ) : (
                    <button
                      className="study-team-action"
                      type="button"
                      disabled={busy || team.member_count >= team.max_members}
                      onClick={() => requestTeamMembership(team.id)}
                    >
                      {team.member_count >= team.max_members ? "Team full" : "Request to join"}
                    </button>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      <section
        className={`study-chat-workspace${(activeTab === "teams" && selectedTeam) || (activeTab === "chats" && selectedConversation) ? " is-chat-open" : ""}`}
        aria-label="Study conversations"
      >
        <aside className="study-chat-sidebar">
          <div className="study-chat-inbox-search">
            <label className="study-chat-inbox-search-field">
              <IoSearchOutline aria-hidden="true" focusable="false" />
              <span className="visually-hidden">Search chats</span>
              <input
                type="search"
                value={inboxSearch}
                onChange={(event) => setInboxSearch(event.target.value)}
                placeholder="Search teams and chats"
              />
            </label>
            {inboxSearch && (
              <button
                type="button"
                className="study-chat-search-clear"
                aria-label="Clear chat search"
                onClick={() => setInboxSearch("")}
              >
                <IoCloseOutline aria-hidden="true" focusable="false" />
              </button>
            )}
          </div>
          <nav className="study-chat-inbox-tabs" aria-label="Conversation filters">
            {[
              ["all", "All"],
              ["unread", "Unread"],
              ["unanswered", "Unanswered"],
              ["pinned", "Pinned"],
            ].map(([filter, label]) => (
              <button
                type="button"
                key={filter}
                className={inboxFilter === filter ? "is-active" : ""}
                aria-current={inboxFilter === filter ? "page" : undefined}
                onClick={() => setInboxFilter(filter)}
              >
                <span>{label}</span>
                {filter !== "all" && inboxCounts[filter] > 0 && (
                  <span className="study-chat-tab-count">
                    {inboxCounts[filter]}
                  </span>
                )}
              </button>
            ))}
          </nav>
          {loading && activeTab === "teams" ? (
            <p className="study-chat-muted" role="status">Loading your teams...</p>
          ) : activeTab === "teams" && activeMemberships.length === 0 ? (
            <p className="study-chat-muted">Create a team or accept an invitation to get started.</p>
          ) : activeTab === "teams" ? (
            <div className="study-chat-team-list">
              {filteredTeamMemberships.map((membership) => {
                const team = membership.team;
                const active = selectedTeamId === team.id;
                const state = getChatState("team", team.id);
                return (
                  <div className="study-chat-list-row" key={team.id}>
                    <button
                      type="button"
                      className={`study-chat-team${active ? " is-active" : ""}${state?.unread_count > 0 ? " is-unread" : ""}`}
                      aria-current={active ? "true" : undefined}
                      onClick={() => setSelectedTeamId(team.id)}
                    >
                      <MemberAvatar name={team.name} className="is-team" />
                      <span className="study-chat-team-copy">
                        <strong>{team.name}</strong>
                        <span className="study-chat-team-preview">
                          {teamPreviews[team.id]?.text || `${team.subject}   ${team.class_level}`}
                        </span>
                      </span>
                      {state?.unread_count > 0 && (
                        <span className="study-chat-unread-wrap">
                          <span className="study-chat-unread-dot" aria-hidden="true" />
                          <span className="study-chat-unread-count" aria-label={`${state.unread_count} unread messages`}>
                            {state.unread_count}
                          </span>
                        </span>
                      )}
                      <time className="study-chat-list-time">
                        {formatConversationTime(teamPreviews[team.id]?.created_at)}
                      </time>
                    </button>
                    <div className="study-chat-row-actions">
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`${state?.is_pinned ? "Unpin" : "Pin"} ${team.name}`}
                        title={`${state?.is_pinned ? "Unpin" : "Pin"} chat`}
                        onClick={() => updateChatPreference("team", team.id, "is_pinned", !state?.is_pinned)}
                      >
                        {state?.is_pinned ? "★" : "☆"}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`${state?.is_muted ? "Unmute" : "Mute"} ${team.name}`}
                        title={`${state?.is_muted ? "Unmute" : "Mute"} chat`}
                        onClick={() => updateChatPreference("team", team.id, "is_muted", !state?.is_muted)}
                      >
                        {state?.is_muted ? "Unmute" : "Mute"}
                      </button>
                    </div>
                  </div>
                );
              })}
              {activeMemberships.length > 0 && filteredTeamMemberships.length === 0 && (
                <p className="study-chat-muted">No teams match your search.</p>
              )}
            </div>
          ) : (
            <div className="study-chat-contact-list">
              {filteredDirectConversations.map((conversation) => {
                const state = getChatState("direct", conversation.conversation_id);
                return (
                  <div className="study-chat-list-row" key={conversation.conversation_id}>
                    <button
                      type="button"
                      className={`study-chat-team${selectedConversationId === conversation.conversation_id ? " is-active" : ""}${state?.unread_count > 0 ? " is-unread" : ""}`}
                      onClick={() => setSelectedConversationId(conversation.conversation_id)}
                    >
                      <MemberAvatar src={conversation.avatar_url} name={conversation.display_name} />
                      <span className="study-chat-team-copy">
                        <strong>
                          {conversation.display_name}
                          {isUserVerified(conversation.other_user_id) && <StudentVerifiedBadge />}
                        </strong>
                        <span className="study-chat-team-preview">
                          {conversation.last_message || "Start a conversation"}
                        </span>
                      </span>
                      {state?.unread_count > 0 && (
                        <span className="study-chat-unread-wrap">
                          <span className="study-chat-unread-dot" aria-hidden="true" />
                          <span className="study-chat-unread-count" aria-label={`${state.unread_count} unread messages`}>
                            {state.unread_count}
                          </span>
                        </span>
                      )}
                      <time className="study-chat-list-time">
                        {formatConversationTime(conversation.last_message_at)}
                      </time>
                    </button>
                    <div className="study-chat-row-actions">
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`${state?.is_pinned ? "Unpin" : "Pin"} ${conversation.display_name}`}
                        title={`${state?.is_pinned ? "Unpin" : "Pin"} chat`}
                        onClick={() => updateChatPreference("direct", conversation.conversation_id, "is_pinned", !state?.is_pinned)}
                      >
                        {state?.is_pinned ? "★" : "☆"}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`${state?.is_muted ? "Unmute" : "Mute"} ${conversation.display_name}`}
                        title={`${state?.is_muted ? "Unmute" : "Mute"} chat`}
                        onClick={() => updateChatPreference("direct", conversation.conversation_id, "is_muted", !state?.is_muted)}
                      >
                        {state?.is_muted ? "Unmute" : "Mute"}
                      </button>
                    </div>
                  </div>
                );
              })}
              {showTeams && availableMembers.length > 0 && (
                <>
                  <h3 className="study-chat-list-label">Team members</h3>
                  {availableMembers.map((member) => (
                    <button
                      type="button"
                      key={member.user_id}
                      className="study-chat-team"
                      disabled={busy}
                      onClick={() => startDirectChat(member)}
                    >
                      <MemberAvatar src={member.avatar_url} name={member.display_name} />
                      <span className="study-chat-team-copy">
                        <strong>
                          {member.display_name}
                          {isUserVerified(member.user_id) && <StudentVerifiedBadge />}
                        </strong>
                        <span>Start a private chat</span>
                      </span>
                    </button>
                  ))}
                </>
              )}
              {directConversations.length === 0 && (activeTab === "chats" || availableMembers.length === 0) && (
                <p className="study-chat-muted">
                  Find someone in Campus Social and choose Message to start a private chat.
                </p>
              )}
            </div>
          )}
        </aside>

        <section
          className="study-chat-main"
          aria-label={
            activeTab === "teams"
              ? selectedTeam
                ? `${selectedTeam.name} team chat`
                : "Team chat"
              : selectedConversation
                ? `Chat with ${selectedConversation.display_name}`
                : "Private chats"
          }
        >
          {(activeTab === "teams" && selectedTeam) ||
          (activeTab === "chats" && selectedConversation) ? (
            <>
              <header className={`study-chat-header${activeTab === "chats" ? " is-direct-chat-header" : ""}`}>
                <button
                  type="button"
                  className="study-chat-back-button"
                  onClick={() =>
                    activeTab === "teams"
                      ? setSelectedTeamId("")
                      : setSelectedConversationId("")
                  }
                  aria-label={`Back to ${activeTab === "teams" ? "teams" : "chats"}`}
                >
                  {activeTab === "chats"
                    ? <IoCloseOutline aria-hidden="true" />
                    : <IoArrowBackOutline aria-hidden="true" />}
                </button>
                {activeTab === "teams" ? (
                  <MemberAvatar name={selectedTeam.name} className="is-large is-team" />
                ) : (
                  onOpenMemberProfile ? (
                    <button
                      type="button"
                      className="study-chat-profile-avatar-link"
                      aria-label={`View ${selectedConversation.display_name}'s profile`}
                      onClick={() =>
                        openChatMemberProfile({
                          user_id: selectedConversation.other_user_id,
                          display_name: selectedConversation.display_name,
                          avatar_url: selectedConversation.avatar_url,
                        })
                      }
                    >
                      <MemberAvatar
                        src={selectedConversation.avatar_url}
                        name={selectedConversation.display_name}
                        className="is-large"
                      />
                    </button>
                  ) : (
                    <MemberAvatar
                      src={selectedConversation.avatar_url}
                      name={selectedConversation.display_name}
                      className="is-large"
                    />
                  )
                )}
                <div className="study-chat-header-copy">
                  <h2>
                    {activeTab === "teams"
                      ? selectedTeam.name
                      : onOpenMemberProfile ? (
                        <button
                          type="button"
                          className="study-chat-profile-name-link"
                          onClick={() =>
                            openChatMemberProfile({
                              user_id: selectedConversation.other_user_id,
                              display_name: selectedConversation.display_name,
                              avatar_url: selectedConversation.avatar_url,
                            })
                          }
                        >
                          {selectedConversation.display_name}
                          {isUserVerified(selectedConversation.other_user_id) && <StudentVerifiedBadge />}
                        </button>
                      ) : (
                        <>
                          {selectedConversation.display_name}
                          {isUserVerified(selectedConversation.other_user_id) && <StudentVerifiedBadge />}
                        </>
                      )}
                  </h2>
                  <p
                    className={`study-chat-presence${activeTab === "chats" && isSelectedPeerOnline ? " is-online" : ""}${typingMembers.length > 0 ? " is-typing" : ""}`}
                    aria-live="polite"
                  >
                    {activeTab === "chats" && (
                      <span className="study-chat-presence-dot" aria-hidden="true" />
                    )}
                    {activeTab === "teams"
                      ? `${teamMembers.length} members`
                      : typingMembers.length > 0
                        ? "Typing…"
                        : isSelectedPeerOnline
                          ? "Active now"
                          : "Offline"}
                  </p>
                </div>
                <div className="study-chat-header-tools">
                  <button
                    type="button"
                    className="study-chat-header-action"
                    disabled={busy}
                    onClick={() =>
                      updateChatPreference(
                        activeTab === "teams" ? "team" : "direct",
                        activeChatId,
                        "is_pinned",
                        !getChatState(activeTab === "teams" ? "team" : "direct", activeChatId)?.is_pinned,
                      )
                    }
                  >
                    {getChatState(activeTab === "teams" ? "team" : "direct", activeChatId)?.is_pinned ? "Unpin" : "Pin"}
                  </button>
                  <button
                    type="button"
                    className="study-chat-header-action"
                    disabled={busy}
                    onClick={() =>
                      updateChatPreference(
                        activeTab === "teams" ? "team" : "direct",
                        activeChatId,
                        "is_muted",
                        !getChatState(activeTab === "teams" ? "team" : "direct", activeChatId)?.is_muted,
                      )
                    }
                  >
                    {getChatState(activeTab === "teams" ? "team" : "direct", activeChatId)?.is_muted ? "Unmute" : "Mute"}
                  </button>
                  {activeTab === "teams" && (
                    <button
                      type="button"
                      className="study-chat-info-button"
                      onClick={() => resourceDetailsRef.current?.toggleAttribute("open")}
                      aria-label="Toggle team information and shared resources"
                      title="Team info"
                    >
                      <IoInformationCircleOutline aria-hidden="true" />
                    </button>
                  )}
                </div>
              </header>

              {activeTab === "teams" && (
                <details className="study-chat-details" ref={resourceDetailsRef}>
                  <summary aria-label="Close team information">Team information</summary>
                  <section className="study-chat-detail-section">
                    <div className="study-chat-team-about">
                      <strong>{selectedTeam.class_level}   {selectedTeam.subject}</strong>
                      {selectedTeam.description && <span>{selectedTeam.description}</span>}
                    </div>
                    <div className="study-team-management-actions">
                      {isTeamOwner && (
                        <button
                          className="study-chat-member-action"
                          type="button"
                          disabled={busy}
                          onClick={toggleTeamDiscovery}
                        >
                          {selectedTeam.discoverable ? "Make team private" : "List in discovery"}
                        </button>
                      )}
                      {selectedTeam.created_by !== user?.authUserId && (
                        <button
                          className="study-chat-member-action is-danger"
                          type="button"
                          disabled={busy}
                          onClick={leaveTeam}
                        >
                          Leave team
                        </button>
                      )}
                    </div>
                  </section>
                  {canManageTeam && (
                    <section className="study-chat-detail-section">
                      <div className="study-chat-detail-heading">
                        <h3>Join requests</h3>
                        <span>{joinRequests.length}</span>
                      </div>
                      {joinRequests.length === 0 ? (
                        <p className="study-chat-muted">No pending join requests.</p>
                      ) : (
                        <div className="study-team-request-list">
                          {joinRequests.map((request) => (
                            <div className="study-team-request" key={request.request_id}>
                              <MemberAvatar src={request.avatar_url} name={request.display_name} />
                              <span>
                                <strong>{request.display_name}{isUserVerified(request.user_id) && <StudentVerifiedBadge />}</strong>
                                <small>Requested {formatConversationTime(request.requested_at)}</small>
                              </span>
                              <button type="button" disabled={busy} onClick={() => respondToJoinRequest(request.request_id, "accepted")}>Accept</button>
                              <button type="button" className="is-secondary" disabled={busy} onClick={() => respondToJoinRequest(request.request_id, "declined")}>Decline</button>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  )}
                  <section className="study-chat-detail-section">
                    <div className="study-chat-detail-heading">
                      <h3>Members</h3>
                      <span>{teamMembers.length}</span>
                    </div>
                    <div className="study-chat-participants">
                      {teamMembers.map((member) => (
                        <div className="study-chat-participant" key={member.id}>
                          <MemberAvatar src={member.avatar_url} name={member.display_name} />
                          <span>
                            <strong>
                              {member.display_name}
                              {isUserVerified(member.user_id) && <StudentVerifiedBadge />}
                            </strong>
                            <small>{member.team_role} · {member.role_key.replaceAll("_", " ")}</small>
                          </span>
                          {isTeamOwner && member.user_id !== user?.authUserId && member.team_role !== "owner" && (
                            <select
                              className="study-chat-role-select"
                              value={member.team_role}
                              disabled={busy}
                              aria-label={`Set ${member.display_name}'s team role`}
                              onChange={(event) => updateTeamMemberRole(member.user_id, event.target.value)}
                            >
                              <option value="member">Member</option>
                              <option value="moderator">Moderator</option>
                            </select>
                          )}
                          {selectedTeam.created_by === user?.authUserId && member.user_id !== user?.authUserId && (
                            <button
                              type="button"
                              className="study-chat-member-action"
                              disabled={busy}
                              onClick={() => transferTeamOwnership(member.user_id)}
                            >
                              Make owner
                            </button>
                          )}
                          {member.user_id !== user?.authUserId && (
                            <button
                              type="button"
                              className="study-chat-member-action"
                              onClick={() => startDirectChat(member)}
                              disabled={busy}
                            >
                              Message
                            </button>
                          )}
                          {canManageTeam &&
                            member.user_id !== user?.authUserId &&
                            member.team_role !== "owner" &&
                            (isTeamOwner || member.team_role !== "moderator") && (
                            <button
                              type="button"
                              className="study-chat-member-action is-danger"
                              disabled={busy}
                              onClick={() => removeTeamMember(member.user_id)}
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                    {canManageTeam && (
                      <form onSubmit={inviteTeamMembers} className="study-team-invite-form">
                        <label>
                          Invite by account email
                          <input
                            className="form-control"
                            value={manageInviteEmails}
                            onChange={(event) => setManageInviteEmails(event.target.value)}
                            placeholder="Separate emails with commas"
                          />
                        </label>
                        <button type="submit" className="study-chat-share-button" disabled={busy || !manageInviteEmails.trim()}>
                          Send invite
                        </button>
                      </form>
                    )}
                  </section>

                  <section className="study-chat-detail-section">
                    <div className="study-chat-detail-heading">
                      <h3>Study tasks</h3>
                      <span>{teamTasks.filter((task) => task.status === "open").length} open</span>
                    </div>
                    {teamTasks.length > 0 && (
                      <div className="study-team-planner-list">
                        {teamTasks.map((task) => (
                          <article className={`study-team-planner-item${task.status === "completed" ? " is-complete" : ""}`} key={task.id}>
                            <div>
                              <strong>{task.title}</strong>
                              {task.description && <p>{task.description}</p>}
                              {task.due_at && <small>Due {new Date(task.due_at).toLocaleString()}</small>}
                            </div>
                            <button
                              type="button"
                              className="study-chat-member-action"
                              disabled={busy}
                              onClick={() => setTaskStatus(task.id, task.status === "open" ? "completed" : "open")}
                            >
                              {task.status === "open" ? "Complete" : "Reopen"}
                            </button>
                          </article>
                        ))}
                      </div>
                    )}
                    <form onSubmit={createTeamTask} className="study-team-planner-form">
                      <input className="form-control" required maxLength={160} value={taskForm.title} onChange={(event) => setTaskForm((current) => ({ ...current, title: event.target.value }))} placeholder="New task" aria-label="Task title" />
                      <input className="form-control" maxLength={1000} value={taskForm.description} onChange={(event) => setTaskForm((current) => ({ ...current, description: event.target.value }))} placeholder="Details (optional)" aria-label="Task details" />
                      <label>Due date<input className="form-control" type="datetime-local" value={taskForm.due_at} onChange={(event) => setTaskForm((current) => ({ ...current, due_at: event.target.value }))} /></label>
                      <button type="submit" className="study-chat-share-button" disabled={busy}>Add task</button>
                    </form>
                  </section>

                  <section className="study-chat-detail-section">
                    <div className="study-chat-detail-heading">
                      <h3>Study sessions</h3>
                      <span>{teamSessions.length}</span>
                    </div>
                    {teamSessions.length > 0 && (
                      <div className="study-team-planner-list">
                        {teamSessions.map((session) => (
                          <article className="study-team-planner-item" key={session.id}>
                            <div>
                              <strong>{session.title}</strong>
                              {session.description && <p>{session.description}</p>}
                              <small>{new Date(session.starts_at).toLocaleString()} – {new Date(session.ends_at).toLocaleString()}</small>
                            </div>
                            {(session.created_by === user?.authUserId || canManageTeam) && (
                              <button type="button" className="study-chat-member-action is-danger" disabled={busy} onClick={() => deleteTeamSession(session.id)}>Cancel</button>
                            )}
                          </article>
                        ))}
                      </div>
                    )}
                    <form onSubmit={createTeamSession} className="study-team-planner-form">
                      <input className="form-control" required maxLength={160} value={sessionForm.title} onChange={(event) => setSessionForm((current) => ({ ...current, title: event.target.value }))} placeholder="Session title" aria-label="Session title" />
                      <input className="form-control" maxLength={1000} value={sessionForm.description} onChange={(event) => setSessionForm((current) => ({ ...current, description: event.target.value }))} placeholder="Details (optional)" aria-label="Session details" />
                      <label>Starts<input className="form-control" type="datetime-local" required value={sessionForm.starts_at} onChange={(event) => setSessionForm((current) => ({ ...current, starts_at: event.target.value }))} /></label>
                      <label>Ends<input className="form-control" type="datetime-local" required value={sessionForm.ends_at} onChange={(event) => setSessionForm((current) => ({ ...current, ends_at: event.target.value }))} /></label>
                      <button type="submit" className="study-chat-share-button" disabled={busy}>Schedule session</button>
                    </form>
                  </section>

                  <section className="study-chat-detail-section">
                    <div className="study-chat-detail-heading">
                      <h3>Shared resources</h3>
                      <span>{resources.length}</span>
                    </div>
                    {resources.length === 0 ? (
                      <p className="study-chat-muted">No resources shared yet.</p>
                    ) : (
                      <div className="study-chat-resources">
                        {resources.map((resource) => (
                          <article className="study-chat-resource" key={resource.id}>
                            <span className="study-chat-resource-icon">
                              {resource.resource_type === "file" ? "FILE" : "LINK"}
                            </span>
                            <span>
                              {resource.signed_url ? (
                                <a href={resource.signed_url} target="_blank" rel="noreferrer">
                                  {resource.is_pinned ? "★ " : ""}{resource.title}
                                </a>
                              ) : (
                                <strong>{resource.is_pinned ? "★ " : ""}{resource.title}</strong>
                              )}
                              {resource.description && <small>{resource.description}</small>}
                              {resource.signing_error && (
                                <small>Download unavailable: {resource.signing_error}</small>
                              )}
                            </span>
                            {canManageTeam && (
                              <button
                                type="button"
                                className="study-chat-member-action"
                                disabled={busy}
                                onClick={() => toggleResourcePin(resource)}
                              >
                                {resource.is_pinned ? "Unpin" : "Pin"}
                              </button>
                            )}
                          </article>
                        ))}
                      </div>
                    )}
                    <form onSubmit={shareResource} className="study-chat-share-form">
                      <strong>Share a file or link</strong>
                      <input
                        className="form-control"
                        required
                        maxLength={160}
                        value={resourceTitle}
                        onChange={(event) => setResourceTitle(event.target.value)}
                        placeholder="Resource title"
                        aria-label="Resource title"
                      />
                      <input
                        className="form-control"
                        maxLength={1000}
                        value={resourceDescription}
                        onChange={(event) => setResourceDescription(event.target.value)}
                        placeholder="Description (optional)"
                        aria-label="Resource description (optional)"
                      />
                      <input
                        className="form-control"
                        type="url"
                        value={resourceUrl}
                        onChange={(event) => {
                          setResourceUrl(event.target.value);
                          if (event.target.value) setResourceFile(null);
                        }}
                        placeholder="https:// link"
                        aria-label="Resource link"
                      />
                      <label className="study-chat-file-label">
                        Or upload a file (20 MB max)
                        <input
                          ref={fileInputRef}
                          className="form-control"
                          type="file"
                          accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.jpg,.jpeg,.png,.webp"
                          onChange={(event) => {
                            const file = event.target.files?.[0] || null;
                            setResourceFile(file);
                            if (file) {
                              setResourceTitle(file.name.replace(/\.[^.]+$/, ""));
                              setResourceUrl("");
                            }
                          }}
                        />
                      </label>
                      <button
                        className="study-chat-share-button"
                        type="submit"
                        disabled={busy || (!resourceUrl.trim() && !resourceFile)}
                      >
                        {busy ? "Sharing..." : "Share resource"}
                      </button>
                    </form>
                  </section>
                </details>
              )}

              <label className="study-chat-message-search">
                <span className="visually-hidden">Search messages</span>
                <input
                  type="search"
                  value={messageSearch}
                  onChange={(event) => setMessageSearch(event.target.value)}
                  placeholder="Search this conversation"
                />
              </label>
              <div ref={messagesContainerRef} className="study-chat-messages" role="log" aria-live="polite" aria-relevant="additions">
                {messages.length === 0 ? (
                  <div className="study-chat-empty">
                    <span className="study-chat-empty-icon">*</span>
                    <strong>Start the conversation</strong>
                    <p>Share a question, idea, or helpful resource with your team.</p>
                  </div>
                ) : filteredMessages.length === 0 ? (
                  <div className="study-chat-empty"><strong>No matching messages</strong></div>
                ) : filteredMessages.map((message) => {
                  const ownMessage = message.sender_id === user?.authUserId;
                  const senderName = getSenderDisplayName(message);
                  const replyMessage = messages.find(
                    (item) => item.id === message.reply_to_message_id,
                  );
                  const reactionMessageColumn = activeTab === "teams"
                    ? "team_message_id"
                    : "direct_message_id";
                  const reactionOptions = MESSAGE_REACTIONS.map(([reaction, emoji]) => {
                    const matchingReactions = messageReactions.filter(
                      (item) =>
                        item[reactionMessageColumn] === message.id &&
                        item.reaction === reaction,
                    );
                    return {
                      reaction,
                      emoji,
                      matchingReactions,
                      reacted: matchingReactions.some(
                        (item) => item.user_id === user?.authUserId,
                      ),
                    };
                  });
                  const reactionMenuOpen = reactionMenuMessageId === message.id;
                  const isMessageModerator = activeTab === "teams" && canManageTeam;
                  const canEditMessage = ownMessage &&
                    !message.attachment_path &&
                    Date.now() - new Date(message.created_at).getTime() < 15 * 60 * 1000;
                  const senderAvatar =
                    selectedConversation?.other_user_id === message.sender_id
                      ? selectedConversation.avatar_url
                      : teamMembers.find(
                          (member) => member.user_id === message.sender_id,
                        )?.avatar_url ||
                        availableMembers.find(
                          (member) => member.user_id === message.sender_id,
                        )?.avatar_url ||
                        (ownMessage ? studentData?.photo_url : "");
                  return (
                    <article
                      key={message.id}
                      className={`study-chat-message${ownMessage ? " is-own" : ""}`}
                    >
                      {onOpenMemberProfile && message.sender_id &&
                      !(activeTab === "chats" && ownMessage) ? (
                        <button
                          type="button"
                          className="study-chat-profile-avatar-link"
                          aria-label={`View ${senderName}'s profile`}
                          onClick={() =>
                            openChatMemberProfile({
                              user_id: message.sender_id,
                              display_name: senderName,
                              avatar_url: senderAvatar,
                            })
                          }
                        >
                          <MemberAvatar src={senderAvatar} name={senderName} />
                        </button>
                      ) : (
                        <MemberAvatar src={senderAvatar} name={senderName} />
                      )}
                      <div className="study-chat-message-content">
                        <div className="study-chat-message-meta">
                          <strong>
                            {onOpenMemberProfile && message.sender_id ? (
                              <button
                                type="button"
                                className="study-chat-profile-name-link"
                                onClick={() =>
                                  openChatMemberProfile({
                                    user_id: message.sender_id,
                                    display_name: senderName,
                                    avatar_url: senderAvatar,
                                  })
                                }
                              >
                                {senderName}
                                {isUserVerified(message.sender_id) && <StudentVerifiedBadge />}
                              </button>
                            ) : (
                              <>
                                {senderName}
                                {isUserVerified(message.sender_id) && <StudentVerifiedBadge />}
                              </>
                            )}
                          </strong>
                          <time dateTime={message.created_at}>
                            {new Date(message.created_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                          </time>
                          {message.edited_at && <span>Edited</span>}
                        </div>
                        <div
                          className="study-chat-bubble"
                          onPointerDown={(event) => beginReactionHold(message.id, event)}
                          onPointerMove={moveReactionHold}
                          onPointerUp={(event) => cancelReactionHold(event.pointerId)}
                          onPointerCancel={(event) => cancelReactionHold(event.pointerId)}
                          onPointerLeave={(event) => cancelReactionHold(event.pointerId)}
                          onContextMenu={(event) =>
                            openReactionMenuFromContext(message.id, event)
                          }
                          onKeyDown={(event) => {
                            if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
                              event.preventDefault();
                              toggleReactionMenu(message.id);
                            }
                          }}
                          tabIndex={0}
                          role="group"
                          aria-label={`Message from ${senderName}. Hold to show reactions.`}
                        >
                          {replyMessage && (
                            <blockquote className="study-chat-reply-preview">
                              <strong>{getSenderDisplayName(replyMessage)}</strong>
                              <span>{replyMessage.content}</span>
                            </blockquote>
                          )}
                          {message.attachment_type === "audio" ? (
                            message.attachment_url ? (
                              <audio
                                controls
                                preload="none"
                                src={message.attachment_url}
                                aria-label={`Voice note from ${senderName}`}
                              />
                            ) : (
                              <span>
                                Voice note unavailable
                                {message.attachment_error
                                  ? `: ${message.attachment_error}`
                                  : ""}
                              </span>
                            )
                          ) : message.attachment_type === "image" ? (
                            message.attachment_url ? (
                              <a href={message.attachment_url} target="_blank" rel="noreferrer">
                                <img className="study-chat-image" src={message.attachment_url} alt={message.content} />
                              </a>
                            ) : <span>Image unavailable{message.attachment_error ? `: ${message.attachment_error}` : ""}</span>
                          ) : message.attachment_type === "file" ? (
                            message.attachment_url ? (
                              <a href={message.attachment_url} target="_blank" rel="noreferrer" download>
                                {message.content || "Download attachment"}
                              </a>
                            ) : <span>Attachment unavailable{message.attachment_error ? `: ${message.attachment_error}` : ""}</span>
                          ) : message.content}
                        </div>
                        {activeTab === "chats" && ownMessage && (
                          <span
                            className={`study-chat-message-status${message.read_at ? " is-seen" : ""}`}
                            aria-label={
                              message.read_at
                                ? "Seen"
                                : message.delivered_at
                                  ? "Delivered"
                                  : "Sent"
                            }
                          >
                            <span aria-hidden="true">
                              {message.delivered_at ? "✓✓" : "✓"}
                            </span>
                            {message.read_at
                              ? "Seen"
                              : message.delivered_at
                                ? "Delivered"
                                : "Sent"}
                          </span>
                        )}
                        <div
                          className={`study-chat-message-actions${reactionMenuOpen ? " is-reactions-open" : ""}`}
                          onKeyDown={(event) => {
                            if (event.key === "Escape") setReactionMenuMessageId("");
                          }}
                        >
                          <button type="button" disabled={busy} onClick={() => setReplyToMessage(message)}>Reply</button>
                          {canEditMessage && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                setEditingMessageId(message.id);
                                setReplyToMessage(null);
                                setMessageText(message.content);
                                setMessageFile(null);
                              }}
                            >
                              Edit
                            </button>
                          )}
                          {(ownMessage || isMessageModerator) && (
                            <button type="button" className="is-danger" disabled={busy} onClick={() => deleteMessage(message)}>Delete</button>
                          )}
                          {reactionOptions.some(
                            ({ matchingReactions }) => matchingReactions.length > 0,
                          ) && (
                            <div
                              className="study-chat-reaction-summary"
                              role="group"
                              aria-label="Existing message reactions"
                            >
                              {reactionOptions
                                .filter(
                                  ({ matchingReactions }) =>
                                    matchingReactions.length > 0,
                                )
                                .map(({ reaction, emoji, matchingReactions, reacted }) => (
                                  <span
                                    key={reaction}
                                    className={reacted ? "is-reacted" : ""}
                                    role="img"
                                    aria-label={`${matchingReactions.length} ${reaction} reaction${matchingReactions.length === 1 ? "" : "s"}`}
                                    title={`${matchingReactions.length} ${reaction} reaction${matchingReactions.length === 1 ? "" : "s"}`}
                                  >
                                    {emoji}<small>{matchingReactions.length}</small>
                                  </span>
                                ))}
                            </div>
                          )}
                          <div
                            id={`study-chat-reactions-${message.id}`}
                            className="study-chat-reactions"
                            ref={reactionMenuOpen ? reactionMenuRef : null}
                            role="group"
                            aria-label="Choose a reaction"
                          >
                            {reactionOptions.map(
                              ({ reaction, emoji, matchingReactions, reacted }) => (
                                <button
                                  key={reaction}
                                  type="button"
                                  className={reacted ? "is-reacted" : ""}
                                  aria-label={`React with ${reaction}; ${matchingReactions.length} reactions`}
                                  title={`React with ${reaction}`}
                                  disabled={busy}
                                  onClick={() => toggleMessageReaction(message, reaction)}
                                >
                                  {emoji}
                                </button>
                              ),
                            )}
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              <div className="study-chat-typing" aria-live="polite">
                {typingMembers.length > 0
                  ? `${typingMembers.slice(0, 2).join(", ")}${typingMembers.length > 2 ? ` and ${typingMembers.length - 2} more` : ""} ${typingMembers.length > 1 ? "are" : "is"} typing...`
                  : ""}
              </div>
              <form className="study-chat-composer-wrap" onSubmit={sendMessage}>
                <input
                  ref={messageFileInputRef}
                  className="study-chat-file-input"
                  type="file"
                  accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.jpg,.jpeg,.png,.webp"
                  onChange={(event) => {
                    const file = event.target.files?.[0] || null;
                    setMessageFile(file);
                    if (file) setVoiceNoteBlob(null);
                  }}
                />
                {(replyToMessage || editingMessageId || messageFile) && (
                  <div className="study-chat-composer-context">
                    <span>
                      {editingMessageId
                        ? "Editing message"
                        : replyToMessage
                          ? `Replying to ${getSenderDisplayName(replyToMessage)}`
                          : `Attachment: ${messageFile?.name}`}
                      {replyToMessage && ` — ${replyToMessage.content}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setReplyToMessage(null);
                        setEditingMessageId("");
                        setMessageFile(null);
                        setMessageText("");
                        if (messageFileInputRef.current) messageFileInputRef.current.value = "";
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                )}
                <div className="study-chat-composer">
                  {!editingMessageId && !voiceNoteBlob && (
                    <button
                      className="study-chat-icon-button is-attachment"
                      type="button"
                      onClick={() => messageFileInputRef.current?.click()}
                      aria-label="Attach an image or file"
                      title="Attach an image or file"
                    >
                      <IoAttachOutline aria-hidden="true" />
                    </button>
                  )}
                  {isRecordingVoice ? (
                    <div className="study-chat-recording" role="status">
                      <span className="study-chat-recording-dot" />
                      Recording {String(Math.floor(recordingSeconds / 60)).padStart(2, "0")}:{String(recordingSeconds % 60).padStart(2, "0")}
                    </div>
                  ) : voiceNoteBlob ? (
                    <div className="study-chat-recording is-ready">
                      Voice note ready ({Math.floor(recordingSeconds)}s)
                      <button
                        type="button"
                        className="study-chat-icon-button"
                        onClick={discardVoiceNote}
                        aria-label="Discard voice note"
                        title="Discard"
                      >
                        <IoCloseOutline aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <textarea
                      rows={1}
                      maxLength={4000}
                      value={messageText}
                      onChange={(event) => {
                        setMessageText(event.target.value);
                        updateTypingStatus(Boolean(event.target.value.trim()));
                      }}
                      onBlur={() => updateTypingStatus(false)}
                      onKeyDown={(event) => {
                        if (
                          event.key === "Enter" &&
                          !event.shiftKey &&
                          !event.nativeEvent.isComposing
                        ) {
                          event.preventDefault();
                          event.currentTarget.form?.requestSubmit();
                        }
                      }}
                      placeholder={editingMessageId ? "Edit your message" : activeTab === "chats" ? "Type a message" : "Write a message"}
                      aria-label="Write a message"
                    />
                  )}
                  {isRecordingVoice ? (
                    <button
                      type="button"
                      className="study-chat-icon-button is-recording"
                      onClick={stopVoiceRecording}
                      aria-label="Stop voice recording"
                      title="Stop recording"
                    >
                      <IoStopCircleOutline aria-hidden="true" />
                    </button>
                  ) : voiceNoteBlob || messageFile || messageText.trim() ? (
                    <button
                      type="submit"
                      className="study-chat-send-button"
                      disabled={busy}
                      aria-label={editingMessageId ? "Save edited message" : "Send message"}
                      title={editingMessageId ? "Save" : "Send"}
                    >
                      <IoSend aria-hidden="true" />
                    </button>
                  ) : !editingMessageId && !messageFile ? (
                    <button
                      type="button"
                      className="study-chat-icon-button is-voice-note"
                      onClick={startVoiceRecording}
                      aria-label="Record a voice note"
                      title="Record a voice note"
                    >
                      <IoMicOutline aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </form>
            </>
          ) : (
            <div className="study-chat-empty study-chat-no-selection">
              <strong>
                {activeTab === "teams"
                  ? "Select a team to open its group chat"
                  : "Choose a conversation or start one from Campus Social"}
              </strong>
              <p>
                {activeTab === "teams"
                  ? "Your team messages, shared files, and participants will appear here."
                  : "Choose a profile in Campus Social and select Message to start a private chat."}
              </p>
            </div>
          )}
        </section>
      </section>

    </div>
  );
}
