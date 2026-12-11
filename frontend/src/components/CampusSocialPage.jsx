import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  IoAdd,
  IoArrowBack,
  IoBookmark,
  IoBookmarkOutline,
  IoCalendarOutline,
  IoCheckmarkCircle,
  IoChatbubbleEllipses,
  IoChatbubbleOutline,
  IoClose,
  IoEyeOutline,
  IoExpandOutline,
  IoFlagOutline,
  IoHeart,
  IoHeartOutline,
  IoHome,
  IoPaperPlaneOutline,
  IoPersonCircle,
  IoPeople,
  IoPlay,
  IoEllipsisHorizontal,
  IoTrendingUp,
  IoRepeat,
  IoSearch,
  IoTrashOutline,
  IoVolumeMuteOutline,
} from "react-icons/io5";
import { supabase } from "../lib/supabaseClient.js";
import { getUserDisplayName, withUsernameAsDisplayName } from "../utils/userDisplayName.js";
import { isVerificationBadgeEligible } from "../utils/verificationBadge.js";
import { Ico } from "./Ico.jsx";
import { StudentAdBanner } from "./StudentAdBanner.jsx";
import { StudentVerifiedBadge } from "./StudentVerifiedBadge.jsx";
import "./CampusSocialPage.css";

const REACTION_LABELS = {
  like: "Like",
  love: "Love",
  celebrate: "Celebrate",
  support: "Support",
};
const MEDIA_BUCKET = "campus-social-media";
const FEED_PAGE_SIZE = 30;
const SOCIAL_NAV_ITEMS = [
  ["feed", "My Feed", IoHome],
  ["trending", "Trending", IoTrendingUp],
  ["videos", "Videos", IoPlay],
  ["events", "Events", IoCalendarOutline],
  ["discover", "Discover", IoSearch],
  ["library", "Library", IoBookmarkOutline],
  ["hidden", "Hidden posts", IoEyeOutline],
  ["muted", "Muted students", IoVolumeMuteOutline],
  ["create", "Create", IoAdd],
  ["communities", "Communities", IoChatbubbleEllipses],
  ["social-profile", "My social profile", IoPersonCircle],
  ["profile", "My profile", IoPersonCircle],
];
const SOCIAL_BOTTOM_NAV_ITEMS = [
  ["feed", "Home", IoHome],
  ["discover", "Discover", IoSearch],
  ["create", "Create", IoAdd],
  ["communities", "Communities", IoChatbubbleEllipses],
  ["social-profile", "Profile", IoPersonCircle],
];
const POPULAR_TOPICS = [
  { label: "Study Tips", terms: ["study", "exam", "revision", "assignment", "homework"] },
  { label: "WASSCE", terms: ["wassce", "bece", "waec", "shs"] },
  { label: "Campus Life", terms: ["campus", "hall", "lecture", "student", "university"] },
  { label: "Technology", terms: ["tech", "python", "react", "coding", "app", "ai"] },
  { label: "Events", terms: ["event", "meetup", "club", "workshop", "conference"] },
];

const getPostTopic = (post) => {
  if (POPULAR_TOPICS.some((topic) => topic.label === post.topic)) return post.topic;
  const content = `${post.body || ""} ${post.community?.name || ""}`.toLowerCase();
  return POPULAR_TOPICS.find((topic) =>
    topic.terms.some((term) => content.includes(term)),
  )?.label || "Campus Life";
};

const initialsFor = (value) =>
  String(value || "ST")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

const formatDate = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Just now";
  return new Intl.DateTimeFormat("en-GH", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
};

const formatRelativeTime = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Just now";

  const elapsedSeconds = Math.round((date.getTime() - Date.now()) / 1000);
  const elapsedMinutes = Math.round(elapsedSeconds / 60);
  const elapsedHours = Math.round(elapsedMinutes / 60);
  const elapsedDays = Math.round(elapsedHours / 24);
  const elapsedWeeks = Math.round(elapsedDays / 7);
  const elapsedMonths = Math.round(elapsedDays / 30);
  const elapsedYears = Math.round(elapsedDays / 365);
  const formatter = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

  if (Math.abs(elapsedSeconds) < 60) return formatter.format(elapsedSeconds, "second");
  if (Math.abs(elapsedMinutes) < 60) return formatter.format(elapsedMinutes, "minute");
  if (Math.abs(elapsedHours) < 24) return formatter.format(elapsedHours, "hour");
  if (Math.abs(elapsedDays) < 7) return formatter.format(elapsedDays, "day");
  if (Math.abs(elapsedWeeks) < 5) return formatter.format(elapsedWeeks, "week");
  if (Math.abs(elapsedMonths) < 12) return formatter.format(elapsedMonths, "month");
  return formatter.format(elapsedYears, "year");
};

const getErrorMessage = (error) =>
  error?.message || "Something went wrong. Please try again.";

function NameTags({ tags = [] }) {
  if (!tags.length) return null;
  return (
    <span className="campus-social-name-tags">
      {tags.map((tag) => <span key={tag}>{tag}</span>)}
    </span>
  );
}

function Avatar({ name, src, size = "medium" }) {
  return (
    <div className={`campus-social-avatar campus-social-avatar-${size}`}>
      {src ? <img src={src} alt="" /> : <span>{initialsFor(name)}</span>}
    </div>
  );
}

function mergeSocialAuthors(...groups) {
  const authorsById = new Map();
  groups.flat().forEach((author) => {
    if (!author?.user_id) return;
    const previous = authorsById.get(author.user_id);
    const normalizedAuthor = withUsernameAsDisplayName(author);
    const mergedAuthor = { ...previous, ...normalizedAuthor };
    authorsById.set(author.user_id, {
      ...mergedAuthor,
      display_name: getUserDisplayName(mergedAuthor, "Campus student"),
      is_verified: author.is_verified === true || previous?.is_verified === true,
    });
  });
  return [...authorsById.values()];
}

const getSafeStudentProjectUrl = (value) => {
  try {
    const url = new URL(String(value || ""));
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password
      ? url.toString()
      : "";
  } catch {
    return "";
  }
};

export default function CampusSocialPage({
  user,
  studentData,
  onOpenStudentProfile,
  onMessageStudent,
  socialNotificationToOpen,
  memberToOpen,
  onMemberProfileOpened,
}) {
  const [account, setAccount] = useState(null);
  const [profile, setProfile] = useState(null);
  const [activeView, setActiveViewState] = useState("feed");
  const activeViewRef = useRef("feed");
  const socialViewHistoryRef = useRef([]);
  const [feedScope, setFeedScope] = useState("for-you");
  const [feedPageSize, setFeedPageSize] = useState(10);
  const [feedBatch, setFeedBatch] = useState(0);
  const [feedHasMoreGlobal, setFeedHasMoreGlobal] = useState(true);
  const [feedHasMoreFollowing, setFeedHasMoreFollowing] = useState(true);
  const [feedLoadingMore, setFeedLoadingMore] = useState(false);
  const [selectedTopic, setSelectedTopic] = useState("");
  const [composerOpen, setComposerOpen] = useState(false);
  const setActiveView = (nextView) => {
    const resolvedView = typeof nextView === "function"
      ? nextView(activeViewRef.current)
      : nextView;
    if (resolvedView === activeViewRef.current) return;
    socialViewHistoryRef.current.push(activeViewRef.current);
    activeViewRef.current = resolvedView;
    setActiveViewState(resolvedView);
  };
  const goBackWithinSocial = () => {
    const previousView = socialViewHistoryRef.current.pop() || "feed";
    activeViewRef.current = previousView;
    setActiveViewState(previousView);
    setComposerOpen(false);
  };
  const [posts, setPosts] = useState([]);
  const [postViewCounts, setPostViewCounts] = useState({});
  const [postViewCountsReady, setPostViewCountsReady] = useState(false);
  const [comments, setComments] = useState([]);
  const [commentReactions, setCommentReactions] = useState([]);
  const [reactions, setReactions] = useState([]);
  const [reposts, setReposts] = useState([]);
  const [people, setPeople] = useState([]);
  const [commentAuthorProfiles, setCommentAuthorProfiles] = useState([]);
  const [communities, setCommunities] = useState([]);
  const [events, setEvents] = useState([]);
  const [eventRsvps, setEventRsvps] = useState([]);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [showEventForm, setShowEventForm] = useState(false);
  const [eventForm, setEventForm] = useState({
    title: "",
    description: "",
    location: "",
    startsAt: "",
    endsAt: "",
    communityId: "",
  });
  const [peoplePage, setPeoplePage] = useState(0);
  const [peopleHasMore, setPeopleHasMore] = useState(true);
  const [peopleLoading, setPeopleLoading] = useState(false);
  const [peopleFilter, setPeopleFilter] = useState("all");
  const [schoolRegion, setSchoolRegion] = useState("");
  const [mutedUserIds, setMutedUserIds] = useState(() => new Set());
  const [hiddenPostIds, setHiddenPostIds] = useState(() => new Set());
  const [mutedControlsAvailable, setMutedControlsAvailable] = useState(false);
  const [hiddenControlsAvailable, setHiddenControlsAvailable] = useState(false);
  const [communityRequests, setCommunityRequests] = useState([]);
  const [communityInvitations, setCommunityInvitations] = useState([]);
  const [communitySentInvitations, setCommunitySentInvitations] = useState([]);
  const [communityRoles, setCommunityRoles] = useState([]);
  const [communityRoleApplications, setCommunityRoleApplications] = useState([]);
  const [communityManagedMembers, setCommunityManagedMembers] = useState([]);
  const [communityManagedApplications, setCommunityManagedApplications] = useState([]);
  const [communityInviteCandidates, setCommunityInviteCandidates] = useState([]);
  const [communityManagementOpenId, setCommunityManagementOpenId] = useState("");
  const [communityInviteSearch, setCommunityInviteSearch] = useState("");
  const [communityRoleForm, setCommunityRoleForm] = useState({
    name: "",
    description: "",
    applicationsOpen: false,
  });
  const [communityApplicationMessages, setCommunityApplicationMessages] = useState({});
  const [communityManagementAvailable, setCommunityManagementAvailable] = useState(false);
  const [communityManagementLoading, setCommunityManagementLoading] = useState(false);
  const [communityManagementError, setCommunityManagementError] = useState("");
  const [schools, setSchools] = useState([]);
  const [memberships, setMemberships] = useState([]);
  const [follows, setFollows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [discoveryLoading, setDiscoveryLoading] = useState(true);
  const [feedInitialized, setFeedInitialized] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [postText, setPostText] = useState("");
  const [postTopic, setPostTopic] = useState("");
  const [postFile, setPostFile] = useState(null);
  const [postMediaAltText, setPostMediaAltText] = useState("");
  const [postMentionSearch, setPostMentionSearch] = useState("");
  const [postMentionUserIds, setPostMentionUserIds] = useState(() => new Set());
  const [draftLoadedFor, setDraftLoadedFor] = useState("");
  const [selectedCommunityId, setSelectedCommunityId] = useState("");
  const [commentDrafts, setCommentDrafts] = useState({});
  const [replyDrafts, setReplyDrafts] = useState({});
  const [replyingToComment, setReplyingToComment] = useState(null);
  const [expandedReplyThreads, setExpandedReplyThreads] = useState({});
  const [openComments, setOpenComments] = useState({});
  const [reportTarget, setReportTarget] = useState(null);
  const [blockTarget, setBlockTarget] = useState(null);
  const [blockedUserIds, setBlockedUserIds] = useState(() => new Set());
  const [blockedPeopleAvailable, setBlockedPeopleAvailable] = useState(false);
  const [networkListType, setNetworkListType] = useState("");
  const [networkListPeople, setNetworkListPeople] = useState([]);
  const [networkListSearch, setNetworkListSearch] = useState("");
  const [networkListLoading, setNetworkListLoading] = useState(false);
  const [networkListError, setNetworkListError] = useState("");
  const [memberFollowsYou, setMemberFollowsYou] = useState(false);
  const [memberSafetyMenuOpen, setMemberSafetyMenuOpen] = useState(false);
  const memberSafetyMenuRef = useRef(null);
  const [viewedMemberProfile, setViewedMemberProfile] = useState(null);
  const [memberProfilePortfolio, setMemberProfilePortfolio] = useState(null);
  const [memberProfilePortfolioLoading, setMemberProfilePortfolioLoading] = useState(false);
  const [memberProfilePortfolioError, setMemberProfilePortfolioError] = useState("");
  const [memberProfileTab, setMemberProfileTab] = useState("activity");
  const [memberProfilePosts, setMemberProfilePosts] = useState([]);
  const [memberPendingMentions, setMemberPendingMentions] = useState([]);
  const [memberProfilePostCount, setMemberProfilePostCount] = useState(null);
  const [memberProfilePostsLoading, setMemberProfilePostsLoading] = useState(false);
  const [memberProfilePostsError, setMemberProfilePostsError] = useState("");
  const [memberProfileStats, setMemberProfileStats] = useState({
    followerCount: null,
    followingCount: null,
    mutualUserIds: [],
    loading: false,
    error: "",
    mutualError: "",
  });
  const [reportCategory, setReportCategory] = useState("spam");
  const [reportDetails, setReportDetails] = useState("");
  const [pendingNotificationPostId, setPendingNotificationPostId] = useState("");
  const [bookmarkedPostIds, setBookmarkedPostIds] = useState(() => new Set());
  const [sharedPostIds, setSharedPostIds] = useState(() => new Set());
  const [reactorPost, setReactorPost] = useState(null);
  const [fullPost, setFullPost] = useState(null);
  const [mediaViewer, setMediaViewer] = useState(null);
  const [reactors, setReactors] = useState([]);
  const [loadingReactors, setLoadingReactors] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [showCommunityForm, setShowCommunityForm] = useState(false);
  const [communityForm, setCommunityForm] = useState({
    name: "",
    description: "",
    kind: "community",
    visibility: "public",
  });
  const postObserverRef = useRef(null);
  const fullPostOpenerRef = useRef(null);
  const postElementsRef = useRef(new Map());
  const postRefCallbacksRef = useRef(new Map());
  const viewedPostIdsRef = useRef(new Set());
  const feedCursorsRef = useRef({ global: null, following: null });
  const feedFollowsKeyRef = useRef(null);
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const peopleSearchRef = useRef("");

  useEffect(() => {
    feedCursorsRef.current = { global: null, following: null };
    setFeedBatch(0);
    setFeedPageSize(10);
    setFeedHasMoreGlobal(true);
    setFeedHasMoreFollowing(true);
  }, [account?.id]);

  useEffect(() => {
    if (!account?.id) return;
    const key = `campus-social-draft:${account.id}`;
    setDraftLoadedFor("");
    setPostText("");
    setPostTopic("");
    setPostMediaAltText("");
    setPostMentionSearch("");
    setPostMentionUserIds(new Set());
    setSelectedCommunityId("");
    try {
      const saved = window.localStorage.getItem(key);
      if (saved) {
        const draft = JSON.parse(saved);
        setPostText(typeof draft.body === "string" ? draft.body : "");
        setPostTopic(typeof draft.topic === "string" ? draft.topic : "");
        setPostMediaAltText(typeof draft.mediaAltText === "string" ? draft.mediaAltText : "");
        setSelectedCommunityId(typeof draft.communityId === "string" ? draft.communityId : "");
        setPostMentionUserIds(new Set(Array.isArray(draft.mentionUserIds)
          ? draft.mentionUserIds.filter((userId) => typeof userId === "string")
          : []));
      }
    } catch (error) {
      setNotice(`Saved draft could not be restored: ${getErrorMessage(error)}`);
    } finally {
      setDraftLoadedFor(account.id);
    }
  }, [account?.id]);

  useEffect(() => {
    if (!account?.id || draftLoadedFor !== account.id) return;
    const key = `campus-social-draft:${account.id}`;
    const draft = {
      body: postText,
      topic: postTopic,
      mediaAltText: postMediaAltText,
      communityId: selectedCommunityId,
      mentionUserIds: [...postMentionUserIds],
    };
    try {
      if (!draft.body && !draft.topic && !draft.mediaAltText && !draft.communityId && !draft.mentionUserIds.length) {
        window.localStorage.removeItem(key);
      } else {
        window.localStorage.setItem(key, JSON.stringify(draft));
      }
    } catch (error) {
      setNotice(`Draft could not be saved on this device: ${getErrorMessage(error)}`);
    }
  }, [account?.id, draftLoadedFor, postText, postTopic, postMediaAltText, selectedCommunityId, postMentionUserIds]);

  const observePost = (postId) => {
    if (!postRefCallbacksRef.current.has(postId)) {
      postRefCallbacksRef.current.set(postId, (element) => {
        if (element) {
          postElementsRef.current.set(postId, element);
          postObserverRef.current?.observe(element);
        } else {
          const previousElement = postElementsRef.current.get(postId);
          if (previousElement) postObserverRef.current?.unobserve(previousElement);
          postElementsRef.current.delete(postId);
        }
      });
    }
    return postRefCallbacksRef.current.get(postId);
  };

  useEffect(() => {
    if (!supabase || !account?.id) return undefined;
    setPostViewCounts({});
    setPostViewCountsReady(false);
    if (typeof IntersectionObserver === "undefined") {
      setNotice("Post view tracking is unavailable in this browser.");
      return undefined;
    }

    viewedPostIdsRef.current.clear();
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting || entry.intersectionRatio < 0.1) return;
        const postId = entry.target.dataset.postId;
        if (!postId || viewedPostIdsRef.current.has(postId)) return;
        viewedPostIdsRef.current.add(postId);
        observer.unobserve(entry.target);
        supabase.rpc("record_campus_social_post_view", { p_post_id: postId })
          .then(({ data, error }) => {
            if (error) {
              setNotice("Post views require database migration 049_campus_social_post_views.sql.");
              return;
            }
            setPostViewCounts((current) => ({ ...current, [postId]: Number(data) || 0 }));
          })
          .catch((error) => {
            setNotice(`Post view could not be recorded: ${getErrorMessage(error)}`);
          });
      });
    }, { threshold: 0.1 });

    postObserverRef.current = observer;
    postElementsRef.current.forEach((element) => observer.observe(element));
    return () => {
      observer.disconnect();
      postObserverRef.current = null;
      viewedPostIdsRef.current.clear();
    };
  }, [account?.id]);

  useEffect(() => {
    if (!mediaViewer) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setMediaViewer(null);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [mediaViewer]);

  useEffect(() => {
    if (!fullPost) {
      fullPostOpenerRef.current?.focus();
      fullPostOpenerRef.current = null;
      return undefined;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !mediaViewer) setFullPost(null);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [fullPost, mediaViewer]);

  useEffect(() => {
    setFeedPageSize(10);
  }, [activeView, feedScope, selectedTopic]);

  useEffect(() => {
    let active = true;

    async function loadCurrentProfile() {
      if (!supabase) {
        setLoadError("Social features need a Supabase connection.");
        setLoading(false);
        return;
      }

      const { data: authData, error: authError } = await supabase.auth.getSession();
      if (authError || !authData?.session?.user) {
        if (active) {
          setLoadError("Sign in to open Campus Social.");
          setLoading(false);
        }
        return;
      }

      const authUser = authData.session.user;
      if (active) setAccount(authUser);
      const { data: existingProfile, error: profileError } = await supabase
        .from("campus_social_profiles")
        .select("user_id, display_name, username, name_tags, display_name_changed_at, username_changed_at, bio, avatar_url, discoverable")
        .eq("user_id", authUser.id)
        .maybeSingle();

      if (profileError) {
        if (active) {
          setLoadError(getErrorMessage(profileError));
          setLoading(false);
        }
        return;
      }

      let nextProfile = existingProfile;
      if (!nextProfile) {
        const username = String(user?.username || authUser.user_metadata?.username || "")
          .trim()
          .replace(/^@/, "")
          .toLowerCase();
        if (!username) {
          if (active) {
            setLoadError("Choose a username before opening Campus Social.");
            setLoading(false);
          }
          return;
        }
        const { data: createdProfile, error: createError } = await supabase
          .from("campus_social_profiles")
          .insert({
            user_id: authUser.id,
            display_name: username,
            username,
            discoverable: true,
            avatar_url: studentData?.photo_url || null,
          })
          .select("user_id, display_name, username, name_tags, display_name_changed_at, username_changed_at, bio, avatar_url, discoverable")
          .single();

        if (createError) {
          if (active) {
            setLoadError(getErrorMessage(createError));
            setLoading(false);
          }
          return;
        }
        nextProfile = createdProfile;
      } else if (studentData?.photo_url && existingProfile.avatar_url !== studentData.photo_url) {
        const { data: updatedProfile, error: updateError } = await supabase
          .from("campus_social_profiles")
          .update({ avatar_url: studentData.photo_url })
          .eq("user_id", authUser.id)
          .select("user_id, display_name, username, name_tags, display_name_changed_at, username_changed_at, bio, avatar_url, discoverable")
          .single();
        if (!updateError && updatedProfile) nextProfile = updatedProfile;
        else nextProfile = { ...existingProfile, avatar_url: studentData.photo_url };
      }

      const { data: approvedApplication, error: verificationError } = await supabase
        .from("student_verification_applications")
        .select("id")
        .eq("user_id", authUser.id)
        .eq("status", "approved")
        .limit(1)
        .maybeSingle();
      if (verificationError) {
        if (active) {
          setLoadError(getErrorMessage(verificationError));
          setLoading(false);
        }
        return;
      }

      if (active) {
        setAccount(authUser);
        setProfile(withUsernameAsDisplayName({
          ...nextProfile,
          is_verified: isVerificationBadgeEligible(
            Boolean(approvedApplication),
            studentData?.status,
            studentData?.is_manually_verified === true,
          ),
        }));
      }
    }

    loadCurrentProfile();
    return () => {
      active = false;
    };
  }, [
    studentData?.id,
    studentData?.full_name,
    studentData?.photo_url,
    studentData?.status,
    studentData?.is_manually_verified,
    user?.name,
    user?.username,
  ]);

  useEffect(() => {
    if (!supabase || !account?.id || discoveryLoading) return undefined;
    let active = true;

    async function loadSocialData() {
      const currentFollowsKey = follows
        .map((follow) => follow.followed_user_id)
        .filter(Boolean)
        .sort()
        .join(",");
      if (feedFollowsKeyRef.current !== null
        && feedFollowsKeyRef.current !== currentFollowsKey) {
        feedCursorsRef.current = { global: null, following: null };
        if (feedBatch > 0) {
          feedFollowsKeyRef.current = currentFollowsKey;
          setFeedBatch(0);
          setFeedPageSize(10);
          setFeedLoadingMore(false);
          return;
        }
      }
      feedFollowsKeyRef.current = currentFollowsKey;
      setLoadError("");
      setPostViewCountsReady(false);
      try {
        const postSelect = "id, author_id, body, topic, media_path, media_type, media_alt_text, community_id, created_at";
        const followedUserIds = follows.map((follow) => follow.followed_user_id).filter(Boolean);
        const getPostPage = (authorIds, cursor) => {
          let query = supabase.from("campus_social_posts")
            .select(postSelect)
            .order("created_at", { ascending: false })
            .order("id", { ascending: false })
            .limit(FEED_PAGE_SIZE);
          if (authorIds) query = query.in("author_id", authorIds);
          if (cursor) {
            query = query.or(
              `created_at.lt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.lt.${cursor.id})`,
            );
          }
          return query;
        };
        const loadBookmarks = async () => {
          const rows = [];
          for (let offset = 0; ; offset += 500) {
            const { data, error } = await supabase.from("campus_social_bookmarks")
              .select("post_id")
              .eq("user_id", account.id)
              .order("created_at", { ascending: false })
              .range(offset, offset + 499);
            if (error) throw error;
            rows.push(...(data || []));
            if (!data || data.length < 500) return rows;
          }
        };
        const [postResult, followedPostResult, bookmarkRows, hiddenResult] = await Promise.all([
          getPostPage(null, feedCursorsRef.current.global),
          followedUserIds.length
            ? getPostPage(followedUserIds, feedCursorsRef.current.following)
            : Promise.resolve({ data: [], error: null }),
          feedBatch === 0
            ? loadBookmarks()
            : Promise.resolve([...bookmarkedPostIds].map((post_id) => ({ post_id }))),
          feedBatch === 0
            ? supabase.from("campus_social_hidden_posts")
                .select("post_id").eq("user_id", account.id).limit(500)
            : Promise.resolve({ data: [...hiddenPostIds].map((post_id) => ({ post_id })), error: null }),
        ]);
        if (postResult.error) throw postResult.error;
        if (followedPostResult.error) throw followedPostResult.error;

        const globalRows = postResult.data || [];
        const followedRows = followedPostResult.data || [];
        const nextCursor = (rows) => rows.length
          ? { created_at: rows[rows.length - 1].created_at, id: rows[rows.length - 1].id }
          : null;
        if (active && globalRows.length) feedCursorsRef.current.global = nextCursor(globalRows);
        if (active && followedRows.length) feedCursorsRef.current.following = nextCursor(followedRows);
        if (active) {
          const followingCommunityIds = follows
            .map((follow) => follow.followed_community_id)
            .filter(Boolean);
          setFeedHasMoreGlobal(globalRows.length === FEED_PAGE_SIZE);
          setFeedHasMoreFollowing(
            (followedUserIds.length > 0 && followedRows.length === FEED_PAGE_SIZE)
            || (followingCommunityIds.length > 0 && globalRows.length === FEED_PAGE_SIZE),
          );
        }
        const bookmarkIds = bookmarkRows.map((bookmark) => bookmark.post_id);
        const hiddenIds = hiddenResult.error
          ? [...hiddenPostIds]
          : (hiddenResult.data || []).map((hidden) => hidden.post_id);
        const savedRows = [];
        const retainedIds = feedBatch === 0
          ? [...new Set([...bookmarkIds, ...hiddenIds])]
          : [];
        for (let offset = 0; offset < retainedIds.length; offset += 200) {
          const { data, error } = await supabase.from("campus_social_posts")
              .select(postSelect)
              .in("id", retainedIds.slice(offset, offset + 200));
          if (error) throw error;
          savedRows.push(...(data || []));
        }
        const savedPostIds = new Set(bookmarkIds);
        const hiddenPostIdSet = new Set(hiddenIds);
        const globalPostIds = new Set(globalRows.map((post) => post.id));
        const feedRows = [...new Map(
          [...globalRows, ...followedRows, ...savedRows].map((post) => [post.id, post]),
        ).values()]
          .sort((left, right) => new Date(right.created_at) - new Date(left.created_at)
            || String(right.id).localeCompare(String(left.id)))
          .map((post) => ({
            ...post,
            following_only: !globalPostIds.has(post.id)
              && !savedPostIds.has(post.id)
              && !hiddenPostIdSet.has(post.id),
            bookmarked_only: !globalPostIds.has(post.id)
              && !followedRows.some((followedPost) => followedPost.id === post.id)
              && savedPostIds.has(post.id),
          }));
        if (active) {
          const incoming = feedRows.map((post) => ({ ...post, author: null, media_url: "" }));
          setPosts((current) => {
            const rows = new Map((feedBatch === 0 ? [] : current).map((post) => [post.id, post]));
            incoming.forEach((post) => rows.set(post.id, { ...rows.get(post.id), ...post }));
            return [...rows.values()].sort((left, right) =>
              new Date(right.created_at) - new Date(left.created_at)
              || String(right.id).localeCompare(String(left.id)),
            );
          });
          if (feedBatch === 0) {
            setBookmarkedPostIds(new Set(bookmarkIds));
            setHiddenPostIds(new Set(hiddenIds));
          }
          if (feedBatch === 0) {
            if (hiddenResult.error) {
              setHiddenControlsAvailable(false);
              setNotice("Hide and mute controls need database migration 069.");
            } else {
              setHiddenControlsAvailable(true);
            }
          }
          setLoading(false);
        }

        const postIds = feedRows.map((post) => post.id);
        const authorIds = [...new Set(feedRows.map((post) => post.author_id))];
        const mediaPaths = feedRows.map((post) => post.media_path).filter(Boolean);
        const [commentResult, reactionResult, repostResult, authorResult, mediaResult, viewCountResult] = postIds.length
          ? await Promise.all([
              supabase.from("campus_social_comments")
                .select("id, post_id, parent_comment_id, author_id, body, created_at")
                .in("post_id", postIds).order("created_at", { ascending: true }),
              supabase.from("campus_social_reactions")
                .select("post_id, user_id, reaction_type").in("post_id", postIds),
              supabase.from("campus_social_reposts")
                .select("id, post_id, user_id, created_at").in("post_id", postIds),
              authorIds.length
                ? supabase.rpc("get_campus_social_post_authors", { p_user_ids: authorIds })
                : Promise.resolve({ data: [], error: null }),
              mediaPaths.length
                ? supabase.storage.from(MEDIA_BUCKET).createSignedUrls(mediaPaths, 3600)
                : Promise.resolve({ data: [], error: null }),
              supabase.rpc("get_campus_social_post_view_counts", { p_post_ids: postIds }),
            ])
          : [
              { data: [], error: null },
              { data: [], error: null },
              { data: [], error: null },
              { data: [], error: null },
              { data: [], error: null },
              { data: [], error: null },
            ];

        const childResults = [commentResult, reactionResult, repostResult];
        const failedChild = childResults.find((result) => result.error);
        if (failedChild) throw failedChild.error;
        if (authorResult.error) throw authorResult.error;
        const commentIds = (commentResult.data || []).map((comment) => comment.id);
        const commentReactionResult = commentIds.length
          ? await supabase.from("campus_social_comment_reactions")
              .select("comment_id, user_id, reaction_type").in("comment_id", commentIds)
          : { data: [], error: null };
        if (commentReactionResult.error) throw commentReactionResult.error;

        const authorMap = new Map((authorResult.data || []).map((item) => [item.user_id, item]));
        if (authorIds.length && (authorResult.data || []).some((item) =>
          !Object.prototype.hasOwnProperty.call(item, "is_verified"),
        )) {
          if (active) setNotice("Verified author badges need database migration 046.");
        }
        if (profileRef.current) {
          const currentAuthor = authorMap.get(profileRef.current.user_id);
          authorMap.set(profileRef.current.user_id, {
            ...currentAuthor,
            ...profileRef.current,
            is_verified: currentAuthor?.is_verified === true
              || profileRef.current.is_verified === true,
          });
        }
        const commentAuthorIds = [...new Set(
          (commentResult.data || []).map((comment) => comment.author_id).filter(Boolean),
        )].filter((userId) => !authorMap.has(userId));
        const commentAuthorResult = commentAuthorIds.length
          ? await supabase.rpc("get_campus_social_post_authors", {
              p_user_ids: commentAuthorIds,
            })
          : { data: [], error: null };
        if (commentAuthorResult.error) throw commentAuthorResult.error;
        if (commentAuthorIds.length && (commentAuthorResult.data || []).some((author) =>
          !Object.prototype.hasOwnProperty.call(author, "is_verified"),
        )) {
          if (active) setNotice("Verified author badges need database migration 046.");
        }
        (commentAuthorResult.data || []).forEach((author) => {
          authorMap.set(author.user_id, author);
        });
        if (viewCountResult.error) {
          if (active) {
            setPostViewCounts({});
            setPostViewCountsReady(false);
            setNotice("Post views require database migration 049_campus_social_post_views.sql.");
          }
        } else if (active) {
          setPostViewCounts((current) => (viewCountResult.data || []).reduce(
            (counts, item) => ({
              ...counts,
              [item.post_id]: Math.max(
                counts[item.post_id] || 0,
                Number(item.view_count) || 0,
              ),
            }),
            current,
          ));
          setPostViewCountsReady(true);
        }
        const mediaUrlMap = new Map((mediaResult.data || []).map((item) => [item.path, item.signedUrl]));
        const signedPosts = feedRows.map((post) => ({
          ...post,
          author: authorMap.get(post.author_id),
          media_url: post.media_path ? mediaUrlMap.get(post.media_path) || "" : "",
        }));

        if (active) {
          setPosts((current) => {
            const rows = new Map((feedBatch === 0 ? [] : current).map((post) => [post.id, post]));
            signedPosts.forEach((post) => rows.set(post.id, { ...rows.get(post.id), ...post }));
            return [...rows.values()].sort((left, right) =>
              new Date(right.created_at) - new Date(left.created_at)
              || String(right.id).localeCompare(String(left.id)),
            );
          });
          const mergeRows = (current, incoming, getKey) => {
            const rows = new Map(current.map((item) => [getKey(item), item]));
            incoming.forEach((item) => rows.set(getKey(item), item));
            return [...rows.values()];
          };
          setComments((current) => feedBatch === 0
            ? commentResult.data || []
            : mergeRows(current, commentResult.data || [], (item) => item.id));
          setCommentAuthorProfiles((current) =>
            mergeSocialAuthors(current, [...authorMap.values()]),
          );
          setCommentReactions((current) => feedBatch === 0
            ? commentReactionResult.data || []
            : mergeRows(current, commentReactionResult.data || [], (item) => `${item.comment_id}:${item.user_id}`));
          setReactions((current) => feedBatch === 0
            ? reactionResult.data || []
            : mergeRows(current, reactionResult.data || [], (item) => `${item.post_id}:${item.user_id}`));
          setReposts((current) => feedBatch === 0
            ? repostResult.data || []
            : mergeRows(current, repostResult.data || [], (item) => item.id));
        }
      } catch (error) {
        if (active) setLoadError(getErrorMessage(error));
      } finally {
        if (active) {
          setLoading(false);
          setFeedLoadingMore(false);
        }
      }
    }

    loadSocialData();
    return () => {
      active = false;
    };
  }, [account?.id, discoveryLoading, follows, feedBatch]);

  useEffect(() => {
    if (!supabase || !account?.id) return undefined;
    let active = true;
    setPeople([]);
    setMutedControlsAvailable(false);
    setHiddenControlsAvailable(false);

    async function loadDiscoveryData() {
      try {
        const [followResult, communityResult, membershipResult, schoolResult, requestResult, blockedResult, mutedResult] = await Promise.all([
          supabase.from("campus_social_follows")
            .select("follower_id, followed_user_id, followed_community_id, followed_school_id")
            .eq("follower_id", account.id),
          supabase.from("campus_social_communities")
            .select("id, name, description, kind, visibility, created_by, created_at")
            .order("created_at", { ascending: false }).limit(80),
          supabase.from("campus_social_community_members")
            .select("community_id, user_id, role, status")
            .eq("user_id", account.id),
          supabase.from("registered_schools")
            .select("id, name, region, category")
            .eq("active", true).order("name").limit(80),
          supabase.rpc("get_campus_social_community_requests"),
          supabase.from("campus_social_user_blocks")
            .select("blocked_user_id")
            .eq("blocker_id", account.id)
            .limit(500),
          supabase.from("campus_social_muted_users")
            .select("muted_user_id")
            .eq("muter_id", account.id)
            .limit(500),
        ]);

        const failedResult = [followResult, communityResult, membershipResult]
          .find((result) => result.error);
        if (failedResult) throw failedResult.error;
        if (blockedResult.error) {
          setBlockedPeopleAvailable(false);
          setBlockedUserIds(new Set());
          setNotice("Apply migration 067 to enable member blocking and profile reports.");
        } else {
          setBlockedPeopleAvailable(true);
          setBlockedUserIds(new Set((blockedResult.data || [])
            .map((row) => row.blocked_user_id).filter(Boolean)));
        }
        if (mutedResult.error) {
          setMutedControlsAvailable(false);
          setMutedUserIds(new Set());
          setNotice("Mute controls need database migration 069.");
        } else {
          setMutedControlsAvailable(true);
          setMutedUserIds(new Set((mutedResult.data || [])
            .map((row) => row.muted_user_id).filter(Boolean)));
        }
        if (!active) return;
        if (active) {
          setFollows(followResult.data || []);
          setCommunities(communityResult.data || []);
          setMemberships(membershipResult.data || []);
          setSchools(schoolResult.error ? [] : schoolResult.data || []);
          setCommunityRequests(requestResult.error ? [] : requestResult.data || []);
        }
      } catch (error) {
        if (active) setNotice(getErrorMessage(error));
      } finally {
        if (active) setDiscoveryLoading(false);
      }
    }

    loadDiscoveryData();
    return () => {
      active = false;
    };
  }, [account?.id]);

  useEffect(() => {
    if (!supabase || !account?.id) return undefined;
    let active = true;
    const communityIds = [...new Set(communities.map((community) => community.id))];
    setCommunityManagementLoading(true);
    setCommunityManagementError("");

    async function loadCommunityManagementData() {
      const rolesQuery = communityIds.length
        ? supabase.from("campus_social_community_roles")
          .select("id, community_id, name, description, applications_open, created_at")
          .in("community_id", communityIds)
          .order("created_at", { ascending: true })
        : Promise.resolve({ data: [], error: null });
      try {
        const [
          rolesResult,
          invitationsResult,
          sentInvitationsResult,
          applicationsResult,
        ] = await Promise.all([
          rolesQuery,
          supabase.rpc("get_campus_social_community_invitations"),
          supabase.from("campus_social_community_invitations")
            .select("id, community_id, invitee_id, inviter_id, status, created_at")
            .eq("inviter_id", account.id)
            .eq("status", "pending"),
          supabase.from("campus_social_community_role_applications")
            .select("id, role_id, status")
            .eq("applicant_id", account.id),
        ]);
        const failedResult = [
          rolesResult,
          invitationsResult,
          sentInvitationsResult,
          applicationsResult,
        ].find((result) => result.error);
        if (failedResult) throw failedResult.error;
        if (!active) return;

        setCommunityManagementAvailable(true);
        setCommunityRoles(rolesResult.data || []);
        setCommunityInvitations(invitationsResult.data || []);
        setCommunitySentInvitations(sentInvitationsResult.data || []);
        setCommunityRoleApplications(applicationsResult.data || []);
      } catch (error) {
        if (!active) return;
        const message = getErrorMessage(error);
        setCommunityManagementAvailable(false);
        setCommunityManagementError(message);
        setCommunityRoles([]);
        setCommunityInvitations([]);
        setCommunitySentInvitations([]);
        setCommunityRoleApplications([]);
        setNotice(`Community management could not be loaded: ${message}. Apply migration 102_campus_social_community_management.sql.`);
      } finally {
        if (active) setCommunityManagementLoading(false);
      }
    }

    loadCommunityManagementData();
    return () => {
      active = false;
    };
  }, [account?.id, communities]);

  useEffect(() => {
    if (
      !supabase ||
      !account?.id ||
      !communityManagementAvailable ||
      activeView !== "communities" ||
      !communityManagementOpenId
    ) {
      setCommunityInviteCandidates([]);
      return undefined;
    }
    let active = true;
    setCommunityInviteCandidates([]);
    const query = communityInviteSearch.trim();
    const timer = window.setTimeout(async () => {
      try {
        const { data, error } = await supabase.rpc("search_campus_social_profiles", {
          p_query: query,
          p_limit: 30,
          p_offset: 0,
        });
        if (error) throw error;
        if (active) setCommunityInviteCandidates(data || []);
      } catch (error) {
        if (active) {
          setCommunityInviteCandidates([]);
          setNotice(`Students could not be loaded for invitations: ${getErrorMessage(error)}`);
        }
      }
    }, 220);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [
    account?.id,
    activeView,
    communityInviteSearch,
    communityManagementAvailable,
    communityManagementOpenId,
  ]);

  useEffect(() => {
    if (!supabase || !account?.id || !communityManagementOpenId) {
      setCommunityManagedMembers([]);
      setCommunityManagedApplications([]);
      return undefined;
    }
    let active = true;
    setCommunityManagedMembers([]);
    setCommunityManagedApplications([]);
    async function loadManagedCommunity() {
      const [membersResult, applicationsResult] = await Promise.all([
        supabase.rpc("get_campus_social_community_members", {
          p_community_id: communityManagementOpenId,
        }),
        supabase.rpc("get_campus_social_community_role_applications", {
          p_community_id: communityManagementOpenId,
        }),
      ]);
      const failedResult = [membersResult, applicationsResult]
        .find((result) => result.error);
      if (failedResult) {
        if (active) setNotice(`Community management could not be loaded: ${getErrorMessage(failedResult.error)}`);
        return;
      }
      if (!active) return;
      setCommunityManagedMembers(membersResult.data || []);
      setCommunityManagedApplications(applicationsResult.data || []);
    }
    loadManagedCommunity();
    return () => {
      active = false;
    };
  }, [account?.id, communityManagementOpenId]);

  useEffect(() => {
    if (!supabase || !account?.id) return undefined;
    let active = true;
    const query = (activeView === "feed" && composerOpen && postMentionSearch
      ? postMentionSearch
      : search).trim();
    const searchChanged = peopleSearchRef.current !== query;
    if (searchChanged) {
      peopleSearchRef.current = query;
      setPeoplePage(0);
      setPeople([]);
      setPeopleHasMore(true);
    }
    const page = searchChanged ? 0 : peoplePage;
    const timer = window.setTimeout(async () => {
      setPeopleLoading(true);
      try {
        let { data, error } = await supabase.rpc("search_campus_social_profiles", {
          p_query: query,
          p_limit: 40,
          p_offset: page * 40,
        });
        if (error) {
          setNotice("Server-side student discovery needs migration 069; using the available profile list.");
          const fallback = await supabase.from("campus_social_profiles")
            .select("user_id, display_name, username, name_tags, bio, avatar_url")
            .eq("discoverable", true)
            .order("display_name")
            .range(page * 40, page * 40 + 39);
          if (fallback.error) throw fallback.error;
          data = fallback.data || [];
        }
        const userIds = (data || []).map((person) => person.user_id).filter(Boolean);
        const authorResult = userIds.length
          ? await supabase.rpc("get_campus_social_post_authors", { p_user_ids: userIds })
          : { data: [], error: null };
        if (!active) return;
        if (authorResult.error) {
          setNotice("Verified profile badges need database migration 046.");
        } else {
          setCommentAuthorProfiles((current) =>
            mergeSocialAuthors(current, authorResult.data || []),
          );
        }
        const verifiedById = new Map((authorResult.data || [])
          .map((author) => [author.user_id, author]));
        const loadedPeople = (data || []).map((person) => ({
          ...withUsernameAsDisplayName(person),
          display_name: getUserDisplayName(person, "Campus student"),
          is_verified: verifiedById.get(person.user_id)?.is_verified === true,
        }));
        setPeople((current) => {
          const rows = new Map((page === 0 ? [] : current).map((person) => [person.user_id, person]));
          loadedPeople.forEach((person) => rows.set(person.user_id, person));
          return [...rows.values()];
        });
        setPeopleHasMore(loadedPeople.length === 40);
      } catch (error) {
        if (active) setNotice(`Student discovery could not be loaded: ${getErrorMessage(error)}`);
      } finally {
        if (active) setPeopleLoading(false);
      }
    }, 220);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [account?.id, activeView, composerOpen, peoplePage, postMentionSearch, search]);

  useEffect(() => {
    if (!supabase || !account?.id || activeView !== "events") return undefined;
    let active = true;
    const loadEvents = async () => {
      setEventsLoading(true);
      try {
        const { data, error } = await supabase.from("campus_social_events")
          .select("id, created_by, community_id, title, description, location, starts_at, ends_at, created_at")
          .gte("ends_at", new Date().toISOString())
          .order("starts_at", { ascending: true })
          .limit(100);
        if (error) throw error;
        const eventRows = data || [];
        const rsvpResult = eventRows.length
          ? await supabase.from("campus_social_event_rsvps")
              .select("event_id, response")
              .eq("user_id", account.id)
              .in("event_id", eventRows.map((event) => event.id))
          : { data: [], error: null };
        if (rsvpResult.error) throw rsvpResult.error;
        if (!active) return;
        setEvents(eventRows);
        setEventRsvps(rsvpResult.data || []);
      } catch (error) {
        if (active) setNotice(`Campus events need migration 069 or could not be loaded: ${getErrorMessage(error)}`);
      } finally {
        if (active) setEventsLoading(false);
      }
    };
    void loadEvents();
    return () => {
      active = false;
    };
  }, [account?.id, activeView]);

  const followingIds = useMemo(
    () => new Set(follows.map((follow) => follow.followed_user_id).filter(Boolean)),
    [follows],
  );

  const loadNetworkList = async (type) => {
    if (!account?.id || !viewedMemberProfile?.user_id) return;
    setNetworkListType(type);
    setNetworkListPeople([]);
    setNetworkListSearch("");
    setNetworkListError("");
    setNetworkListLoading(true);
    try {
      const isFollowers = type === "followers";
      const { data: followRows, error: followError } = await supabase
        .from("campus_social_follows")
        .select("follower_id, followed_user_id")
        .eq(isFollowers ? "followed_user_id" : "follower_id", viewedMemberProfile.user_id)
        .limit(500);
      if (followError) throw followError;
      const userIds = [...new Set((followRows || [])
        .map((row) => isFollowers ? row.follower_id : row.followed_user_id)
        .filter((id) => id && !blockedUserIds.has(id)))].slice(0, 100);
      if (!userIds.length) return;
      const { data, error } = await supabase.from("campus_social_profiles")
        .select("user_id, display_name, username, name_tags, bio, avatar_url")
        .eq("discoverable", true)
        .in("user_id", userIds)
        .limit(100);
      if (error) throw error;
      setNetworkListPeople((data || []).map((person) => ({
        ...withUsernameAsDisplayName(person),
        display_name: getUserDisplayName(person, "Campus student"),
      })));
    } catch (error) {
      setNetworkListError(`Could not load ${type}: ${getErrorMessage(error)}`);
    } finally {
      setNetworkListLoading(false);
    }
  };

  const toggleMemberBlock = async (member, shouldBlock) => {
    if (!member?.user_id) return;
    if (!blockedPeopleAvailable) {
      setNotice("Apply migration 067 to enable member blocking and profile reports.");
      return;
    }
    await runAction(async () => {
      const { error } = await supabase.rpc(
        shouldBlock ? "block_campus_social_user" : "unblock_campus_social_user",
        { p_user_id: member.user_id },
      );
      if (error) throw error;
      setBlockedUserIds((current) => {
        const next = new Set(current);
        if (shouldBlock) next.add(member.user_id);
        else next.delete(member.user_id);
        return next;
      });
      setFollows((current) => current.filter((follow) =>
        follow.followed_user_id !== member.user_id));
      setBlockTarget(null);
      setMemberSafetyMenuOpen(false);
      if (shouldBlock) {
        setActiveView("feed");
        setViewedMemberProfile(null);
        setNotice(`${member.display_name || "This student"} is blocked in Campus Social.`);
      }
    }, shouldBlock ? "" : `${member.display_name || "Student"} was unblocked.`, false);
  };

  useEffect(() => {
    const memberId = viewedMemberProfile?.user_id;
    if (activeView !== "member-profile" || !account?.id || !memberId) return undefined;
    let active = true;
    setMemberProfilePortfolio(null);
    setMemberProfilePortfolioError("");
    setMemberProfilePortfolioLoading(true);
    const loadPortfolio = async () => {
      try {
        const { data, error } = await supabase.rpc("get_student_profile_portfolio", {
          p_user_id: memberId,
        });
        if (error) throw error;
        if (active) setMemberProfilePortfolio(data?.[0] || null);
      } catch (error) {
        if (active) {
          setMemberProfilePortfolioError(
            `This student's shared portfolio could not be loaded: ${getErrorMessage(error)}`,
          );
        }
      } finally {
        if (active) setMemberProfilePortfolioLoading(false);
      }
    };
    loadPortfolio();
    return () => { active = false; };
  }, [account?.id, activeView, viewedMemberProfile?.user_id]);

  useEffect(() => {
    const memberId = viewedMemberProfile?.user_id;
    if (activeView !== "member-profile" || !account?.id || !memberId || discoveryLoading) return undefined;
    let active = true;
    setMemberFollowsYou(false);
    setMemberProfileStats({
      followerCount: null,
      followingCount: null,
      mutualUserIds: [],
      loading: true,
      error: "",
      mutualError: "",
    });

    const loadMemberProfileStats = async () => {
      try {
        const [followersResult, followingResult, mutualFollowingResult, followsYouResult] = await Promise.all([
          supabase.from("campus_social_follows")
            .select("follower_id", { count: "exact", head: true })
            .eq("followed_user_id", memberId),
          supabase.from("campus_social_follows")
            .select("followed_user_id", { count: "exact", head: true })
            .eq("follower_id", memberId),
          supabase.from("campus_social_follows")
            .select("followed_user_id")
            .eq("follower_id", memberId)
            .limit(500),
          supabase.from("campus_social_follows")
            .select("follower_id")
            .eq("follower_id", memberId)
            .eq("followed_user_id", account.id)
            .maybeSingle(),
        ]);
        if (!active) return;

        const followingErrors = [followersResult, followingResult]
          .filter((result) => result.error)
          .map((result) => result.error.message);
        const mutualError = mutualFollowingResult.error
          ? `Shared campus connections could not be loaded: ${mutualFollowingResult.error.message}`
          : "";
        setMemberProfileStats({
          followerCount: followersResult.error ? null : followersResult.count ?? 0,
          followingCount: followingResult.error ? null : followingResult.count ?? 0,
          mutualUserIds: (mutualFollowingResult.data || [])
            .map((follow) => follow.followed_user_id)
            .filter(Boolean),
          loading: false,
          error: followingErrors.length
            ? `Profile counts could not be loaded: ${followingErrors.join("; ")}`
            : "",
          mutualError,
        });
        setMemberFollowsYou(!followsYouResult.error && Boolean(followsYouResult.data));
      } catch (error) {
        if (!active) return;
        const message = getErrorMessage(error);
        setMemberProfileStats({
          followerCount: null,
          followingCount: null,
          mutualUserIds: [],
          loading: false,
          error: `Profile statistics could not be loaded: ${message}`,
          mutualError: `Shared campus connections could not be loaded: ${message}`,
        });
        setMemberFollowsYou(false);
      }
    };

    loadMemberProfileStats();
    return () => {
      active = false;
    };
  }, [account?.id, activeView, discoveryLoading, viewedMemberProfile?.user_id]);

  useEffect(() => {
    const memberProfile = viewedMemberProfile;
    const memberId = memberProfile?.user_id;
    if (activeView !== "member-profile" || !account?.id || !memberId) return undefined;
    let active = true;
    setMemberProfilePosts([]);
    if (memberProfileTab !== "tagged") setMemberProfilePostCount(null);
    setMemberProfilePostsError("");
    setMemberProfilePostsLoading(true);

    const loadMemberProfilePosts = async () => {
      try {
        const isTaggedTab = memberProfileTab === "tagged";
        let mentions = [];
        let postResult;
        let postCount = null;
        if (isTaggedTab) {
          let mentionQuery = supabase.from("campus_social_post_mentions")
            .select("post_id, created_by, status, created_at")
            .eq("mentioned_user_id", memberId)
            .order("created_at", { ascending: false })
            .limit(100);
          mentionQuery = memberId === account.id
            ? mentionQuery.in("status", ["accepted", "pending"])
            : mentionQuery.eq("status", "accepted");
          const [mentionResult, countResult] = await Promise.all([
            mentionQuery,
            supabase.from("campus_social_posts")
              .select("id", { count: "exact", head: true })
              .eq("author_id", memberId),
          ]);
          if (mentionResult.error) throw mentionResult.error;
          if (countResult.error) throw countResult.error;
          mentions = mentionResult.data || [];
          postCount = Number.isInteger(countResult.count) ? countResult.count : null;
          setMemberPendingMentions(memberId === account.id
            ? mentions.filter((mention) => mention.status === "pending")
            : []);
          const taggedPostIds = mentions.map((mention) => mention.post_id);
          postResult = taggedPostIds.length
            ? await supabase.from("campus_social_posts")
                .select("id, author_id, body, topic, media_path, media_type, media_alt_text, community_id, created_at", { count: "exact" })
                .in("id", taggedPostIds)
                .order("created_at", { ascending: false })
                .limit(100)
            : { data: [], count: 0, error: null };
        } else {
          setMemberPendingMentions([]);
          postResult = await supabase.from("campus_social_posts")
            .select("id, author_id, body, topic, media_path, media_type, media_alt_text, community_id, created_at", { count: "exact" })
            .eq("author_id", memberId)
            .order("created_at", { ascending: false })
            .limit(30);
          postCount = Number.isInteger(postResult.count) ? postResult.count : null;
        }
        if (postResult.error) throw postResult.error;

        const rows = postResult.data || [];
        const postIds = rows.map((post) => post.id);
        const mediaPaths = rows.map((post) => post.media_path).filter(Boolean);
        const postAuthorIds = [...new Set(rows.map((post) => post.author_id).filter(Boolean))];
        const [commentResult, reactionResult, repostResult, mediaResult, postAuthorResult] = postIds.length
          ? await Promise.all([
              supabase.from("campus_social_comments")
                .select("id, post_id, parent_comment_id, author_id, body, created_at")
                .in("post_id", postIds).order("created_at", { ascending: true }),
              supabase.from("campus_social_reactions")
                .select("post_id, user_id, reaction_type").in("post_id", postIds),
              supabase.from("campus_social_reposts")
                .select("id, post_id, user_id, created_at").in("post_id", postIds),
              mediaPaths.length
                ? supabase.storage.from(MEDIA_BUCKET).createSignedUrls(mediaPaths, 3600)
                : Promise.resolve({ data: [], error: null }),
              isTaggedTab && postAuthorIds.length
                ? supabase.rpc("get_campus_social_post_authors", { p_user_ids: postAuthorIds })
                : Promise.resolve({ data: [], error: null }),
            ])
          : [
              { data: [], error: null },
              { data: [], error: null },
              { data: [], error: null },
              { data: [], error: null },
              { data: [], error: null },
            ];

        const commentIds = (commentResult.data || []).map((comment) => comment.id);
        const commentReactionResult = commentIds.length
          ? await supabase.from("campus_social_comment_reactions")
              .select("comment_id, user_id, reaction_type").in("comment_id", commentIds)
          : { data: [], error: null };
        const commentAuthorIds = [...new Set(
          (commentResult.data || []).map((comment) => comment.author_id).filter(Boolean),
        )];
        const commentAuthorResult = commentAuthorIds.length
          ? await supabase.rpc("get_campus_social_post_authors", {
              p_user_ids: commentAuthorIds,
            })
          : { data: [], error: null };
        if (!active) return;
        if (commentAuthorIds.length && (commentAuthorResult.data || []).some((author) =>
          !Object.prototype.hasOwnProperty.call(author, "is_verified"),
        )) {
          setNotice("Verified author badges need database migration 046.");
        }

        const detailErrors = [
          commentResult.error,
          reactionResult.error,
          repostResult.error,
          mediaResult.error,
          commentReactionResult.error,
          commentAuthorResult.error,
          postAuthorResult.error,
        ].filter(Boolean).map((error) => error.message);
        const postIdSet = new Set(postIds);
        const commentIdSet = new Set(commentIds);
        const mediaUrlMap = new Map((mediaResult.data || []).map((item) => [item.path, item.signedUrl]));
        const postAuthorMap = new Map((postAuthorResult.data || [])
          .map((author) => [author.user_id, author]));
        const mentionByPostId = new Map(mentions.map((mention) => [mention.post_id, mention]));

        setMemberProfilePosts(rows.map((post) => ({
          ...post,
          author: isTaggedTab ? postAuthorMap.get(post.author_id) : memberProfile,
          tagged_status: mentionByPostId.get(post.id)?.status,
          media_url: post.media_path ? mediaUrlMap.get(post.media_path) || "" : "",
        })));
        if (postCount !== null) setMemberProfilePostCount(postCount);
        if (!commentResult.error) {
          setComments((current) => [
            ...current.filter((comment) => !postIdSet.has(comment.post_id)),
            ...(commentResult.data || []),
          ]);
        }
        if (!reactionResult.error) {
          setReactions((current) => [
            ...current.filter((reaction) => !postIdSet.has(reaction.post_id)),
            ...(reactionResult.data || []),
          ]);
        }
        if (!repostResult.error) {
          setReposts((current) => [
            ...current.filter((repost) => !postIdSet.has(repost.post_id)),
            ...(repostResult.data || []),
          ]);
        }
        if (!commentReactionResult.error) {
          setCommentReactions((current) => [
            ...current.filter((reaction) => !commentIdSet.has(reaction.comment_id)),
            ...(commentReactionResult.data || []),
          ]);
        }
        if (!commentAuthorResult.error) {
          setCommentAuthorProfiles((current) =>
            mergeSocialAuthors(current, [
              ...(commentAuthorResult.data || []),
              ...(postAuthorResult.data || []),
            ]),
          );
        }
        if (detailErrors.length) {
          setMemberProfilePostsError(`Some profile activity details could not be loaded: ${detailErrors.join("; ")}`);
        }
      } catch (error) {
        if (active) setMemberProfilePostsError(`Profile posts could not be loaded: ${getErrorMessage(error)}`);
      } finally {
        if (active) setMemberProfilePostsLoading(false);
      }
    };

    loadMemberProfilePosts();
    return () => {
      active = false;
    };
  }, [
    account?.id,
    activeView,
    viewedMemberProfile?.avatar_url,
    viewedMemberProfile?.display_name,
    viewedMemberProfile?.is_verified,
    viewedMemberProfile?.name_tags,
    viewedMemberProfile?.user_id,
    viewedMemberProfile?.username,
    memberProfileTab,
  ]);

  const openMemberProfile = (member) => {
    if (!member?.user_id) return;
    if (member.user_id === account?.id) {
      setViewedMemberProfile({
        ...profile,
        ...member,
        user_id: account.id,
        isFollowable: false,
      });
      setMemberProfileTab("tagged");
      setMemberSafetyMenuOpen(false);
      setActiveView("member-profile");
      setComposerOpen(false);
      return;
    }
    if (blockedUserIds.has(member.user_id)) return;
    const discoverableProfile = people.find((person) => person.user_id === member.user_id);
    setViewedMemberProfile({
      ...discoverableProfile,
      ...member,
      isFollowable: Boolean(discoverableProfile),
    });
    setMemberProfileTab("activity");
    setMemberSafetyMenuOpen(false);
    setActiveView("member-profile");
    setComposerOpen(false);
  };
  const followedCommunityIds = useMemo(
    () => new Set(follows.map((follow) => follow.followed_community_id).filter(Boolean)),
    [follows],
  );
  const followedSchoolIds = useMemo(
    () => new Set(follows.map((follow) => String(follow.followed_school_id)).filter(Boolean)),
    [follows],
  );
  const memberByCommunity = useMemo(
    () => new Map(memberships.map((member) => [member.community_id, member])),
    [memberships],
  );
  const communityById = useMemo(
    () => new Map(communities.map((community) => [community.id, community])),
    [communities],
  );
  const socialAuthorById = useMemo(() => {
    const authors = mergeSocialAuthors(
      people,
      commentAuthorProfiles,
      profile ? [{
        ...profile,
        is_verified: profile.is_verified === true,
      }] : [],
      viewedMemberProfile ? [viewedMemberProfile] : [],
    );
    return new Map(authors.map((author) => [author.user_id, author]));
  }, [people, commentAuthorProfiles, profile, studentData?.status, viewedMemberProfile]);
  const visiblePeople = useMemo(() => {
    const query = search.trim().toLowerCase();
    return people.filter((person) => person.user_id !== account?.id
      && !blockedUserIds.has(person.user_id)
      && !mutedUserIds.has(person.user_id) && (
    !query || [person.display_name, person.username, ...(person.name_tags || []), person.bio]
        .some((value) => String(value || "").toLowerCase().includes(query))
    ) && (
      peopleFilter === "all"
      || (peopleFilter === "following" && followingIds.has(person.user_id))
      || (peopleFilter === "not-following" && !followingIds.has(person.user_id))
      || (peopleFilter === "with-interests" && (person.name_tags || []).length > 0)
      || (peopleFilter === "with-bio" && Boolean(String(person.bio || "").trim()))
    ));
  }, [people, search, account?.id, blockedUserIds, mutedUserIds, peopleFilter, followingIds]);
  const visibleCommunities = useMemo(() => {
    const query = search.trim().toLowerCase();
    return communities.filter((community) => (
      !query || [community.name, community.description, community.kind]
        .some((value) => String(value || "").toLowerCase().includes(query))
    ));
  }, [communities, search]);
  const visibleSchools = useMemo(() => {
    const query = search.trim().toLowerCase();
    return schools.filter((school) => (
      (!schoolRegion || school.region === schoolRegion) && (
      !query || [school.name, school.region, school.category]
        .some((value) => String(value || "").toLowerCase().includes(query))
      )
    ));
  }, [schools, search, schoolRegion]);
  const visibleSocialPosts = useMemo(
    () => posts.filter((post) => !blockedUserIds.has(post.author_id)
      && !mutedUserIds.has(post.author_id)
      && !hiddenPostIds.has(post.id)),
    [posts, blockedUserIds, mutedUserIds, hiddenPostIds],
  );
  const hiddenSocialPosts = useMemo(
    () => posts.filter((post) => hiddenPostIds.has(post.id) && !blockedUserIds.has(post.author_id)),
    [posts, hiddenPostIds, blockedUserIds],
  );
  const mutedSocialUsers = useMemo(
    () => [...mutedUserIds].map((userId) => people.find((person) => person.user_id === userId)
      || { user_id: userId, display_name: "Campus student", avatar_url: "" }),
    [mutedUserIds, people],
  );
  const trendingPosts = useMemo(() => [...visibleSocialPosts].sort((left, right) => {
    const score = (post) =>
      reactions.filter((item) => item.post_id === post.id).length * 2
      + comments.filter((item) => item.post_id === post.id).length * 3
      + reposts.filter((item) => item.post_id === post.id).length * 4;
    return score(right) - score(left) || new Date(right.created_at) - new Date(left.created_at);
  }).filter((post) => !post.following_only && !post.bookmarked_only
    && Date.now() - new Date(post.created_at).getTime() <= 7 * 24 * 60 * 60 * 1000), [visibleSocialPosts, reactions, comments, reposts]);
  const repostFeedItems = reposts
    .filter((repost) => !blockedUserIds.has(repost.user_id)
      && !mutedUserIds.has(repost.user_id)
      && (repost.user_id === account?.id || followingIds.has(repost.user_id)))
    .map((repost) => {
      const post = visibleSocialPosts.find((item) => item.id === repost.post_id);
      if (!post) return null;
      const sharedBy = repost.user_id === account?.id
        ? { ...profile, user_id: account.id }
        : people.find((person) => person.user_id === repost.user_id);
      return {
        ...post,
        feed_item_key: `repost-${repost.id}`,
        repost_id: repost.id,
        is_repost: true,
        shared_by: sharedBy,
        shared_at: repost.created_at,
      };
    })
    .filter(Boolean);
  const feedPosts = activeView === "trending" ? trendingPosts : feedScope === "following"
    ? [
        ...visibleSocialPosts.filter((post) => !post.bookmarked_only && (followingIds.has(post.author_id) || (post.community_id && followedCommunityIds.has(post.community_id)))),
        ...repostFeedItems,
      ].sort((left, right) => new Date(right.shared_at || right.created_at) - new Date(left.shared_at || left.created_at))
    : [
        ...visibleSocialPosts.filter((post) => !post.following_only && !post.bookmarked_only),
        ...repostFeedItems,
      ].sort((left, right) => new Date(right.shared_at || right.created_at) - new Date(left.shared_at || left.created_at));
  const libraryPosts = visibleSocialPosts
    .filter((post) => bookmarkedPostIds.has(post.id))
    .sort((left, right) => new Date(right.created_at) - new Date(left.created_at));
  const visibleFeedPosts = activeView === "videos"
    ? visibleSocialPosts.filter((post) => !post.bookmarked_only && post.media_type === "video")
    : activeView === "library"
      ? libraryPosts
      : activeView === "hidden"
        ? hiddenSocialPosts
        : feedPosts;
  const topicFilteredPosts = selectedTopic && activeView !== "library" && activeView !== "hidden"
    ? visibleFeedPosts.filter((post) => getPostTopic(post) === selectedTopic)
    : visibleFeedPosts;
  const displayedPosts = topicFilteredPosts;
  const visiblePosts = displayedPosts.slice(0, feedPageSize);
  const hasMoreFeed = activeView === "feed" && feedScope === "following"
    ? feedHasMoreFollowing
    : feedHasMoreGlobal;
  const canLoadMorePosts = visiblePosts.length < displayedPosts.length
    || (activeView !== "library" && activeView !== "hidden" && hasMoreFeed);
  const contentControlsAvailable = mutedControlsAvailable && hiddenControlsAvailable;

  const runAction = async (action, successMessage = "") => {
    if (!supabase || !account?.id) return;
    setBusy(true);
    setNotice("");
    try {
      await action();
      if (successMessage) setNotice(successMessage);
    } catch (error) {
      setNotice(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const loadMorePosts = () => {
    if (visiblePosts.length >= displayedPosts.length
      && activeView !== "library"
      && activeView !== "hidden"
      && hasMoreFeed) {
      setFeedLoadingMore(true);
      setFeedBatch((current) => current + 1);
    }
    setFeedPageSize((current) => current + 10);
  };

  const togglePostHidden = (post) => runAction(async () => {
    if (!contentControlsAvailable) throw new Error("Hide controls need database migration 069.");
    const isHidden = hiddenPostIds.has(post.id);
    const query = supabase.from("campus_social_hidden_posts");
    const result = isHidden
      ? await query.delete().eq("user_id", account.id).eq("post_id", post.id)
      : await query.insert({ user_id: account.id, post_id: post.id });
    if (result.error) throw result.error;
    setHiddenPostIds((current) => {
      const next = new Set(current);
      if (isHidden) next.delete(post.id);
      else next.add(post.id);
      return next;
    });
  }, hiddenPostIds.has(post.id) ? "Post restored to your feed." : "Post hidden from your feed.");

  const toggleUserMute = (person) => runAction(async () => {
    if (!mutedControlsAvailable) throw new Error("Mute controls need database migration 069.");
    const isMuted = mutedUserIds.has(person.user_id);
    const query = supabase.from("campus_social_muted_users");
    const result = isMuted
      ? await query.delete().eq("muter_id", account.id).eq("muted_user_id", person.user_id)
      : await query.insert({ muter_id: account.id, muted_user_id: person.user_id });
    if (result.error) throw result.error;
    setMutedUserIds((current) => {
      const next = new Set(current);
      if (isMuted) next.delete(person.user_id);
      else next.add(person.user_id);
      return next;
    });
  }, mutedUserIds.has(person.user_id) ? "Student unmuted." : "Student muted.");

  const createPost = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const body = postText.trim();
    if (!supabase || !account?.id || (!body && !postFile)) return;
    if (body.length > 3000) {
      setNotice("Posts must be 3,000 characters or fewer.");
      return;
    }
    if (postFile && postFile.size > 50 * 1024 * 1024) {
      setNotice("Media files must be 50 MB or smaller.");
      return;
    }

    setBusy(true);
    setNotice("");
    let mediaPath = null;
    let createdPostId = null;
    try {
      let mediaType = null;
      if (postFile) {
        const safeName = postFile.name.replace(/[^a-zA-Z0-9._-]/g, "-").slice(-100);
        mediaPath = `${account.id}/${crypto.randomUUID()}-${safeName}`;
        mediaType = postFile.type.startsWith("video/") ? "video" : "image";
        const { error: uploadError } = await supabase.storage.from(MEDIA_BUCKET).upload(mediaPath, postFile, {
          contentType: postFile.type,
          upsert: false,
        });
        if (uploadError) throw uploadError;
      }

      const { data: createdPost, error } = await supabase.from("campus_social_posts").insert({
        author_id: account.id,
        body,
        topic: postTopic || "",
        media_path: mediaPath,
        media_type: mediaType,
        media_alt_text: mediaPath ? postMediaAltText.trim() : "",
        community_id: selectedCommunityId || null,
      }).select("id, author_id, body, topic, media_path, media_type, media_alt_text, community_id, created_at").single();
      if (error) throw error;
      createdPostId = createdPost.id;
      if (postMentionUserIds.size) {
        const { error: mentionError } = await supabase.from("campus_social_post_mentions")
          .insert([...postMentionUserIds].map((mentionedUserId) => ({
            post_id: createdPost.id,
            mentioned_user_id: mentionedUserId,
            created_by: account.id,
          })));
        if (mentionError) throw mentionError;
      }
      const { data: signedMedia, error: signedMediaError } = mediaPath
        ? await supabase.storage.from(MEDIA_BUCKET).createSignedUrl(mediaPath, 3600)
        : { data: null, error: null };
      if (signedMediaError) throw signedMediaError;
      setPosts((current) => [{
        ...createdPost,
        author: profile,
        media_url: signedMedia?.signedUrl || "",
      }, ...current]);
      setPostText("");
      setPostTopic("");
      setPostFile(null);
      setPostMediaAltText("");
      setPostMentionSearch("");
      setPostMentionUserIds(new Set());
      setSelectedCommunityId("");
      setComposerOpen(false);
      form.reset();
      setNotice("Your update is live.");
    } catch (error) {
      let failureMessage = getErrorMessage(error);
      if (createdPostId) {
        const { error: rollbackError } = await supabase.from("campus_social_posts")
          .delete().eq("id", createdPostId).eq("author_id", account.id);
        if (rollbackError) {
          failureMessage += ` The partial post could not be removed: ${getErrorMessage(rollbackError)}`;
        } else {
          createdPostId = null;
        }
      }
      if (mediaPath) {
        const { error: cleanupError } = await supabase.storage.from(MEDIA_BUCKET).remove([mediaPath]);
        if (cleanupError) failureMessage += ` Uploaded media could not be cleaned up: ${getErrorMessage(cleanupError)}`;
      }
      setNotice(failureMessage);
    } finally {
      setBusy(false);
    }
  };

  const createCampusEvent = async (event) => {
    event.preventDefault();
    if (!supabase || !account?.id) return;
    const startsAt = new Date(eventForm.startsAt);
    const endsAt = new Date(eventForm.endsAt);
    if (!eventForm.title.trim() || Number.isNaN(startsAt.getTime())
      || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) {
      setNotice("Enter an event title and a valid end time after the start.");
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      const { data, error } = await supabase.from("campus_social_events").insert({
        created_by: account.id,
        community_id: eventForm.communityId || null,
        title: eventForm.title.trim(),
        description: eventForm.description.trim(),
        location: eventForm.location.trim(),
        starts_at: startsAt.toISOString(),
        ends_at: endsAt.toISOString(),
      }).select("id, created_by, community_id, title, description, location, starts_at, ends_at, created_at").single();
      if (error) throw error;
      setEvents((current) => [...current, data].sort(
        (left, right) => new Date(left.starts_at) - new Date(right.starts_at),
      ));
      setEventForm({
        title: "",
        description: "",
        location: "",
        startsAt: "",
        endsAt: "",
        communityId: "",
      });
      setShowEventForm(false);
      setNotice("Campus event created.");
    } catch (error) {
      setNotice(`Event could not be created: ${getErrorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const toggleEventRsvp = (eventId, response) => runAction(async () => {
    const current = eventRsvps.find((rsvp) => rsvp.event_id === eventId);
    if (current?.response === response) {
      const { error } = await supabase.from("campus_social_event_rsvps")
        .delete().eq("event_id", eventId).eq("user_id", account.id);
      if (error) throw error;
      setEventRsvps((rows) => rows.filter((rsvp) => rsvp.event_id !== eventId));
      return;
    }
    const { error } = await supabase.from("campus_social_event_rsvps")
      .upsert({
        event_id: eventId,
        user_id: account.id,
        response,
        updated_at: new Date().toISOString(),
      }, { onConflict: "event_id,user_id" });
    if (error) throw error;
    setEventRsvps((rows) => [
      ...rows.filter((rsvp) => rsvp.event_id !== eventId),
      { event_id: eventId, response },
    ]);
  }, eventRsvps.find((rsvp) => rsvp.event_id === eventId)?.response === response
    ? "RSVP removed."
    : "Your RSVP was saved.");

  const deleteCampusEvent = (eventId) => {
    const target = events.find((event) => event.id === eventId);
    if (!target || !window.confirm(`Delete "${target.title}"?`)) return;
    return runAction(async () => {
    const { error } = await supabase.from("campus_social_events")
      .delete().eq("id", eventId).eq("created_by", account.id);
    if (error) throw error;
    setEvents((current) => current.filter((event) => event.id !== eventId));
    setEventRsvps((current) => current.filter((rsvp) => rsvp.event_id !== eventId));
    }, "Event deleted.");
  };

  const respondToPostMention = (postId, response) => runAction(async () => {
    const { data, error } = await supabase.from("campus_social_post_mentions")
      .update({ status: response, responded_at: new Date().toISOString() })
      .eq("post_id", postId)
      .eq("mentioned_user_id", account.id)
      .eq("status", "pending")
      .select("post_id")
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new Error("This tag request is no longer available.");
    setMemberPendingMentions((current) => current.filter((mention) => mention.post_id !== postId));
    setMemberProfilePosts((current) => response === "declined"
      ? current.filter((post) => post.id !== postId)
      : current.map((post) => post.id === postId ? { ...post, tagged_status: "accepted" } : post));
  }, response === "accepted" ? "Tag approved." : "Tag declined.");

  const toggleFollow = async (targetType, targetId) => {
    const targetKey = targetType === "student" ? "followed_user_id"
      : targetType === "club" ? "followed_community_id" : "followed_school_id";
    const existing = follows.find((follow) => String(follow[targetKey]) === String(targetId));
    await runAction(async () => {
      if (existing) {
        const { error } = await supabase.from("campus_social_follows")
          .delete().eq("follower_id", account.id).eq(targetKey, targetId);
        if (error) throw error;
        setFollows((current) => current.filter((follow) => String(follow[targetKey]) !== String(targetId)));
        return;
      }
      const payload = { follower_id: account.id, followed_user_id: null, followed_community_id: null, followed_school_id: null };
      payload[targetKey] = targetId;
      const { data, error } = await supabase.from("campus_social_follows").insert(payload)
        .select("follower_id, followed_user_id, followed_community_id, followed_school_id")
        .single();
      if (error) throw error;
      setFollows((current) => [...current, data]);
    }, existing ? "Removed from your network." : "Added to your network.", false);
  };

  const toggleReaction = (postId, reactionType) => {
    const existing = reactions.find((item) => item.post_id === postId && item.user_id === account?.id);
    return runAction(async () => {
      if (existing?.reaction_type === reactionType) {
        const { error } = await supabase.from("campus_social_reactions")
          .delete().eq("post_id", postId).eq("user_id", account.id);
        if (error) throw error;
        setReactions((current) => current.filter((item) => !(item.post_id === postId && item.user_id === account.id)));
        return;
      }
      const { data, error } = await supabase.from("campus_social_reactions").upsert({
        post_id: postId,
        user_id: account.id,
        reaction_type: reactionType,
      }, { onConflict: "post_id,user_id" }).select("post_id, user_id, reaction_type").single();
      if (error) throw error;
      setReactions((current) => [
        ...current.filter((item) => !(item.post_id === postId && item.user_id === account.id)),
        data,
      ]);
    }, "", false);
  };

  const addComment = (event, postId, parentCommentId = null) => {
    event.preventDefault();
    const draftKey = parentCommentId || postId;
    const body = String(parentCommentId ? replyDrafts[draftKey] : commentDrafts[draftKey] || "").trim();
    if (!body) return;
    return runAction(async () => {
      const { data, error } = await supabase.from("campus_social_comments").insert({
        post_id: postId,
        parent_comment_id: parentCommentId,
        author_id: account.id,
        body: body.slice(0, 1000),
      }).select("id, post_id, parent_comment_id, author_id, body, created_at").single();
      if (error) throw error;
      setComments((current) => [...current, data]);
      if (parentCommentId) {
        setReplyDrafts((current) => ({ ...current, [draftKey]: "" }));
        setExpandedReplyThreads((current) => ({ ...current, [parentCommentId]: true }));
        setReplyingToComment(null);
      } else {
        setCommentDrafts((current) => ({ ...current, [postId]: "" }));
      }
    }, "Comment added.", false);
  };

  const toggleCommentReaction = (commentId, reactionType = "like") => {
    const existing = commentReactions.find((item) =>
      item.comment_id === commentId && item.user_id === account?.id,
    );
    return runAction(async () => {
      if (existing?.reaction_type === reactionType) {
        const { error } = await supabase.from("campus_social_comment_reactions")
          .delete().eq("comment_id", commentId).eq("user_id", account.id);
        if (error) throw error;
        setCommentReactions((current) => current.filter((item) =>
          !(item.comment_id === commentId && item.user_id === account.id),
        ));
        return;
      }
      const { data, error } = await supabase.from("campus_social_comment_reactions")
        .upsert({ comment_id: commentId, user_id: account.id, reaction_type: reactionType }, {
          onConflict: "comment_id,user_id",
        })
        .select("comment_id, user_id, reaction_type")
        .single();
      if (error) throw error;
      setCommentReactions((current) => [
        ...current.filter((item) => !(item.comment_id === commentId && item.user_id === account.id)),
        data,
      ]);
    }, "", false);
  };

  const toggleRepost = (postId) => runAction(async () => {
    const existing = reposts.find((item) => item.post_id === postId && item.user_id === account.id);
    if (existing) {
      const { error } = await supabase.from("campus_social_reposts")
        .delete().eq("id", existing.id).eq("user_id", account.id);
      if (error) throw error;
      setReposts((current) => current.filter((item) => item.id !== existing.id));
      return;
    }

    const { data, error } = await supabase.from("campus_social_reposts")
      .insert({ post_id: postId, user_id: account.id })
      .select("id, post_id, user_id, created_at")
      .single();
    if (error) throw error;
    setReposts((current) => [...current, data]);
  }, reposts.some((item) => item.post_id === postId && item.user_id === account?.id)
    ? "Reshare removed."
    : "Shared with your followers.", false);

  const deleteComment = (comment) => runAction(async () => {
    const { error } = await supabase.from("campus_social_comments")
      .delete()
      .eq("id", comment.id)
      .eq("author_id", account.id);
    if (error) throw error;

    const removedIds = new Set([comment.id]);
    let foundChild = true;
    while (foundChild) {
      foundChild = false;
      comments.forEach((item) => {
        if (item.parent_comment_id && removedIds.has(item.parent_comment_id) && !removedIds.has(item.id)) {
          removedIds.add(item.id);
          foundChild = true;
        }
      });
    }
    setComments((current) => current.filter((item) => !removedIds.has(item.id)));
    setCommentReactions((current) => current.filter((item) => !removedIds.has(item.comment_id)));
  }, "Comment deleted.", false);

  const submitPostReport = (event) => {
    event.preventDefault();
    if (!reportTarget) return;
    const successMessage = reportTarget.type === "profile"
      ? "Report sent to the moderation team. The person reported will not see who submitted it."
      : "Report sent to the moderation team. The content owner will not see who submitted it.";
    return runAction(async () => {
      const { error } = await supabase.rpc(
        reportTarget.type === "profile"
          ? "submit_campus_social_user_report"
          : reportTarget.type === "comment"
          ? "submit_campus_social_comment_report"
          : "submit_campus_social_post_report",
        {
          ...(reportTarget.type === "profile"
            ? { p_reported_user_id: reportTarget.id }
            : reportTarget.type === "comment"
              ? { p_comment_id: reportTarget.id }
              : { p_post_id: reportTarget.id }),
          p_category: reportCategory,
          p_details: reportDetails.trim(),
        },
      );
      if (error) throw error;
      setReportTarget(null);
      setReportDetails("");
      setReportCategory("spam");
    }, successMessage, false);
  };

  const createCommunity = (event) => {
    event.preventDefault();
    const name = communityForm.name.trim();
    if (!name) return;
    return runAction(async () => {
      const { data: communityId, error } = await supabase.rpc("create_campus_social_community", {
        p_name: name,
        p_description: communityForm.description.trim(),
        p_kind: communityForm.kind,
        p_visibility: communityForm.visibility,
      });
      if (error) throw error;
      const community = {
        id: communityId,
        name,
        description: communityForm.description.trim(),
        kind: communityForm.kind,
        visibility: communityForm.visibility,
        created_by: account.id,
        created_at: new Date().toISOString(),
      };
      setCommunities((current) => [community, ...current]);
      setMemberships((current) => [...current, {
        community_id: communityId,
        user_id: account.id,
        role: "owner",
        status: "accepted",
      }]);
      setCommunityForm({ name: "", description: "", kind: "community", visibility: "public" });
      setShowCommunityForm(false);
    }, "Community created.", false);
  };

  const joinCommunity = (community) => runAction(async () => {
    const { data, error } = await supabase.rpc("join_campus_social_community", {
      p_community_id: community.id,
    });
    if (error) throw error;
    const status = data === "pending" ? "pending" : "accepted";
    setMemberships((current) => [
      ...current.filter((member) => member.community_id !== community.id),
      { community_id: community.id, user_id: account.id, role: "member", status },
    ]);
  }, "", false);

  const leaveCommunity = (communityId) => runAction(async () => {
    const { error } = await supabase.from("campus_social_community_members")
      .delete().eq("community_id", communityId).eq("user_id", account.id);
    if (error) throw error;
    setMemberships((current) => current.filter((member) => member.community_id !== communityId));
  }, "Membership updated.", false);

  const reviewCommunityRequest = (communityId, userId, approve) => runAction(async () => {
    const { error } = await supabase.rpc("review_campus_social_community_request", {
      p_community_id: communityId,
      p_user_id: userId,
      p_approve: approve,
    });
    if (error) throw error;
    setCommunityRequests((current) => current.filter((request) => !(request.community_id === communityId && request.user_id === userId)));
    if (approve) {
      setMemberships((current) => [
        ...current.filter((member) => !(member.community_id === communityId && member.user_id === userId)),
        { community_id: communityId, user_id: userId, role: "member", status: "accepted" },
      ]);
    }
  }, approve ? "Student added to the community." : "Request declined.", false);

  const respondToCommunityInvitation = (invitation, accept) => runAction(async () => {
    const { error } = await supabase.rpc("respond_campus_social_community_invitation", {
      p_invitation_id: invitation.invitation_id,
      p_accept: accept,
    });
    if (error) throw error;
    setCommunityInvitations((current) =>
      current.filter((item) => item.invitation_id !== invitation.invitation_id),
    );
    if (accept) {
      setCommunities((current) => current.some((item) => item.id === invitation.community_id)
        ? current
        : [{
          id: invitation.community_id,
          name: invitation.community_name,
          description: invitation.community_description || "",
          kind: invitation.community_kind,
          visibility: invitation.community_visibility,
          created_by: invitation.community_created_by,
          created_at: invitation.invited_at,
        }, ...current]);
      setMemberships((current) => [
        ...current.filter((item) => item.community_id !== invitation.community_id),
        {
          community_id: invitation.community_id,
          user_id: account.id,
          role: "member",
          status: "accepted",
        },
      ]);
    }
  }, accept ? "Invitation accepted." : "Invitation declined.");

  const inviteCommunityMember = (communityId, person) => runAction(async () => {
    if (!communityManagementAvailable) {
      throw new Error("Apply migration 102_campus_social_community_management.sql first.");
    }
    const { data, error } = await supabase.rpc("invite_campus_social_community_member", {
      p_community_id: communityId,
      p_invitee_id: person.user_id,
    });
    if (error) throw error;
    setCommunitySentInvitations((current) => [
      ...current.filter((item) => !(
        item.community_id === communityId && item.invitee_id === person.user_id
      )),
      {
        id: data,
        community_id: communityId,
        invitee_id: person.user_id,
        inviter_id: account.id,
        status: "pending",
        created_at: new Date().toISOString(),
      },
    ]);
  }, "Invitation sent.");

  const createCommunityRole = (event, communityId) => {
    event.preventDefault();
    const name = communityRoleForm.name.trim();
    if (!name) return;
    return runAction(async () => {
      const { data, error } = await supabase.rpc("create_campus_social_community_role", {
        p_community_id: communityId,
        p_name: name,
        p_description: communityRoleForm.description.trim(),
        p_applications_open: communityRoleForm.applicationsOpen,
      });
      if (error) throw error;
      setCommunityRoles((current) => [...current, {
        id: data,
        community_id: communityId,
        name,
        description: communityRoleForm.description.trim(),
        applications_open: communityRoleForm.applicationsOpen,
        created_at: new Date().toISOString(),
      }]);
      setCommunityRoleForm({ name: "", description: "", applicationsOpen: false });
    }, "Community role created.");
  };

  const setCommunityRoleApplicationsOpen = (role, open) => runAction(async () => {
    const { error } = await supabase.rpc("set_campus_social_community_role_applications", {
      p_role_id: role.id,
      p_open: open,
    });
    if (error) throw error;
    setCommunityRoles((current) => current.map((item) =>
      item.id === role.id ? { ...item, applications_open: open } : item,
    ));
  }, open ? "Applications opened for this role." : "Applications closed for this role.");

  const deleteCommunityRole = (role) => {
    if (!window.confirm(`Delete the "${role.name}" role and its applications?`)) return;
    return runAction(async () => {
      const { error } = await supabase.rpc("delete_campus_social_community_role", {
        p_role_id: role.id,
      });
      if (error) throw error;
      setCommunityRoles((current) => current.filter((item) => item.id !== role.id));
      setCommunityRoleApplications((current) => current.filter((item) => item.role_id !== role.id));
      setCommunityManagedApplications((current) =>
        current.filter((item) => item.role_id !== role.id),
      );
      setCommunityManagedMembers((current) => current.map((item) =>
        item.assigned_role_id === role.id
          ? { ...item, assigned_role_id: null, assigned_role_name: null }
          : item,
      ));
    }, "Community role deleted.");
  };

  const assignCommunityRole = (communityId, userId, roleId) => runAction(async () => {
    const { error } = await supabase.rpc("assign_campus_social_community_role", {
      p_community_id: communityId,
      p_user_id: userId,
      p_role_id: roleId || null,
    });
    if (error) throw error;
    const role = communityRoles.find((item) => item.id === roleId);
    setCommunityManagedMembers((current) => current.map((item) =>
      item.user_id === userId
        ? {
          ...item,
          assigned_role_id: roleId || null,
          assigned_role_name: role?.name || null,
        }
        : item,
    ));
  }, "Member role updated.");

  const applyForCommunityRole = (role) => runAction(async () => {
    const { data, error } = await supabase.rpc("apply_campus_social_community_role", {
      p_role_id: role.id,
      p_message: communityApplicationMessages[role.id]?.trim() || "",
    });
    if (error) throw error;
    setCommunityRoleApplications((current) => [
      ...current.filter((item) => item.role_id !== role.id),
      { id: data, role_id: role.id, status: "pending" },
    ]);
    setCommunityApplicationMessages((current) => ({ ...current, [role.id]: "" }));
  }, "Role application sent.");

  const reviewCommunityRoleApplication = (application, approve) => runAction(async () => {
    const { error } = await supabase.rpc("review_campus_social_community_role_application", {
      p_application_id: application.application_id,
      p_approve: approve,
    });
    if (error) throw error;
    setCommunityManagedApplications((current) => current.map((item) =>
      item.application_id === application.application_id
        ? { ...item, status: approve ? "approved" : "declined" }
        : item,
    ));
    if (approve) {
      const role = communityRoles.find((item) => item.id === application.role_id);
      setCommunityManagedMembers((current) => current.map((member) =>
        member.user_id === application.applicant_id
          ? {
            ...member,
            assigned_role_id: application.role_id,
            assigned_role_name: role?.name || application.role_name,
          }
          : member,
      ));
    }
  }, approve ? "Role application approved." : "Role application declined.");

  const deleteCommunity = (community) => {
    if (!window.confirm(`Delete "${community.name}" and its posts, events, and memberships?`)) {
      return;
    }
    return runAction(async () => {
      const { error } = await supabase.rpc("delete_campus_social_community", {
        p_community_id: community.id,
      });
      if (error) throw error;
      setCommunities((current) => current.filter((item) => item.id !== community.id));
      setMemberships((current) => current.filter((item) => item.community_id !== community.id));
      setFollows((current) => current.filter((item) => item.followed_community_id !== community.id));
      setCommunityRequests((current) => current.filter((item) => item.community_id !== community.id));
      const removedPostIds = new Set(
        posts.filter((post) => post.community_id === community.id).map((post) => post.id),
      );
      setPosts((current) => current.filter((post) => post.community_id !== community.id));
      setComments((current) => current.filter((comment) => !removedPostIds.has(comment.post_id)));
      setCommentReactions((current) =>
        current.filter((reaction) => !removedPostIds.has(reaction.post_id)),
      );
      setReactions((current) => current.filter((reaction) => !removedPostIds.has(reaction.post_id)));
      setReposts((current) => current.filter((repost) => !removedPostIds.has(repost.post_id)));
      const removedEventIds = new Set(
        events.filter((event) => event.community_id === community.id).map((event) => event.id),
      );
      setEvents((current) => current.filter((event) => event.community_id !== community.id));
      setEventRsvps((current) => current.filter((rsvp) => !removedEventIds.has(rsvp.event_id)));
      setCommunitySentInvitations((current) =>
        current.filter((item) => item.community_id !== community.id),
      );
      setCommunityRoles((current) => current.filter((item) => item.community_id !== community.id));
      setSelectedCommunityId((current) => current === community.id ? "" : current);
      setCommunityManagementOpenId("");
    }, "Community deleted.");
  };

  const loadReactors = async (post) => {
    setReactorPost(post);
    setReactors([]);
    setLoadingReactors(true);
    const { data, error } = await supabase.rpc("get_campus_social_post_reactors", {
      p_post_id: post.id,
    });
    if (error) setNotice(getErrorMessage(error));
    else setReactors(data || []);
    setLoadingReactors(false);
  };

  const toggleBookmark = (post) => {
    const isBookmarked = bookmarkedPostIds.has(post.id);
    return runAction(async () => {
      const request = isBookmarked
        ? supabase.from("campus_social_bookmarks").delete()
            .eq("post_id", post.id).eq("user_id", account.id)
        : supabase.from("campus_social_bookmarks").insert({
            post_id: post.id,
            user_id: account.id,
          });
      const { error } = await request;
      if (error) throw error;
      setBookmarkedPostIds((current) => {
        const next = new Set(current);
        if (isBookmarked) next.delete(post.id);
        else next.add(post.id);
        return next;
      });
    }, isBookmarked ? "Bookmark removed." : "Post bookmarked.", false);
  };

  const sharePost = async (post) => {
    const shareData = {
      title: "CampusGhana",
      text: post.body?.trim() || "See this post on CampusGhana.",
      url: window.location.href,
    };

    try {
      if (typeof navigator.share === "function") {
        await navigator.share(shareData);
        setSharedPostIds((current) => new Set(current).add(post.id));
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareData.url);
        setSharedPostIds((current) => new Set(current).add(post.id));
        setNotice("Link copied to clipboard.");
      } else {
        setNotice("Sharing is not supported in this browser.");
      }
    } catch (error) {
      if (error?.name !== "AbortError") setNotice(getErrorMessage(error));
    }
  };

  const deletePost = () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    return runAction(async () => {
      if (target.delete_kind === "repost") {
        const { error } = await supabase.from("campus_social_reposts")
          .delete().eq("id", target.repost_id).eq("user_id", account.id);
        if (error) throw error;
        setReposts((current) => current.filter((repost) => repost.id !== target.repost_id));
        if (fullPost?.repost_id === target.repost_id) setFullPost(null);
        setDeleteTarget(null);
        return;
      }
      const { error } = await supabase.from("campus_social_posts")
        .delete().eq("id", target.id).eq("author_id", account.id || profile?.user_id);
      if (error) throw error;
      if (fullPost?.id === target.id) setFullPost(null);
      setPosts((current) => current.filter((post) => post.id !== target.id));
      setMemberProfilePosts((current) => current.filter((post) => post.id !== target.id));
      setComments((current) => current.filter((item) => item.post_id !== target.id));
      setReactions((current) => current.filter((item) => item.post_id !== target.id));
      setReposts((current) => current.filter((item) => item.post_id !== target.id));
      setBookmarkedPostIds((current) => {
        const next = new Set(current);
        next.delete(target.id);
        return next;
      });
      if (target.media_path) {
        const { error: mediaError } = await supabase.storage.from(MEDIA_BUCKET).remove([target.media_path]);
        if (mediaError) console.error("Could not remove deleted social post media:", mediaError);
      }
      setDeleteTarget(null);
    }, "Post deleted.", false);
  };

  useEffect(() => {
    if (!socialNotificationToOpen?.requestKey || !socialNotificationToOpen.post_id) return;
    const notification = socialNotificationToOpen;
    setPendingNotificationPostId(notification.post_id);
    if (notification.event_type === "comment" || notification.comment_id) {
      setOpenComments((current) => ({ ...current, [notification.post_id]: true }));
    }
    if (notification.parent_comment_id) {
      setExpandedReplyThreads((current) => ({
        ...current,
        [notification.parent_comment_id]: true,
      }));
    }
    setActiveView("feed");
    setFeedScope("for-you");
    setComposerOpen(false);
  }, [socialNotificationToOpen]);

  useEffect(() => {
    if (activeView !== "feed" || !pendingNotificationPostId) return;
    const target = document.getElementById(`campus-social-post-${pendingNotificationPostId}`);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      setPendingNotificationPostId("");
    }
  }, [activeView, pendingNotificationPostId, posts]);

  const postCount = (postId, rows) => rows.filter((item) => item.post_id === postId).length;

  useEffect(() => {
    if (!memberToOpen?.user_id) return;
    setViewedMemberProfile({ ...memberToOpen, isFollowable: true });
    setMemberProfileTab("activity");
    setActiveView("member-profile");
    setComposerOpen(false);
    onMemberProfileOpened?.();
  }, [memberToOpen]);

  const followButton = (type, id, label = "Connect") => {
    const key = type === "student" ? "followed_user_id" : type === "club" ? "followed_community_id" : "followed_school_id";
    const active = follows.some((follow) => String(follow[key]) === String(id));
    return (
      <button className={`campus-social-follow${active ? " is-following" : ""}`} type="button" onClick={() => toggleFollow(type, id)} disabled={busy}>
        {active ? (label === "Follow" ? "Following" : type === "student" ? "Connected" : label === "Connect" ? "Connected" : "Following") : label}
      </button>
    );
  };

  const openFullPost = (post, opener) => {
    if (opener) fullPostOpenerRef.current = opener;
    setFullPost(post);
    setOpenComments((current) => ({ ...current, [post.id]: true }));
  };

  const renderPost = (post, fullMode = false) => {
    const postTimestamp = activeView === "feed"
      ? post.shared_at || post.created_at
      : post.created_at;
    const rawLink = post.body?.match(/https?:\/\/[^\s<]+/i)?.[0] || "";
    const linkPreview = getSafeStudentProjectUrl(rawLink.replace(/[),.!?]+$/, ""));
    const ownReaction = reactions.find((item) => item.post_id === post.id && item.user_id === account?.id);
    const hasReposted = reposts.some((item) => item.post_id === post.id && item.user_id === account?.id);
    const postComments = comments.filter((item) => item.post_id === post.id);
    const rootComments = postComments.filter((item) => !item.parent_comment_id);
    const postReactions = reactions.filter((item) => item.post_id === post.id);
    const commentAuthors = new Map(
      [...people, ...commentAuthorProfiles].map((person) => [person.user_id, person]),
    );
    const isOwnPost = !post.is_repost && [account?.id, profile?.user_id, user?.authUserId]
      .some((userId) => userId && String(userId) === String(post.author_id));
    const isOwnRepost = post.is_repost && post.shared_by?.user_id === account?.id;
    const renderComment = (comment, depth = 0) => {
      const resolvedAuthor = commentAuthors.get(comment.author_id);
      const isOwnComment = comment.author_id === account?.id;
      const author = isOwnComment
        ? {
            ...resolvedAuthor,
            ...profile,
            is_verified: resolvedAuthor?.is_verified === true || profile?.is_verified === true,
          }
        : resolvedAuthor;
      const commentReplies = postComments.filter((item) => item.parent_comment_id === comment.id);
      const repliesExpanded = expandedReplyThreads[comment.id] === true;
      const ownCommentReaction = commentReactions.find((item) =>
        item.comment_id === comment.id && item.user_id === account?.id,
      );
      const commentReactionCount = commentReactions.filter((item) => item.comment_id === comment.id).length;
      const commentDisplayName =
        author?.display_name ||
        (comment.author_id === account?.id ? profile?.display_name || user?.name : "") ||
        "Campus student";
      const repliesId = `campus-social-replies-${post.feed_item_key || post.id}-${comment.id}${fullMode ? "-full" : ""}`;
      return (
        <div className="campus-social-comment-thread" key={comment.id} style={{ "--comment-depth": Math.min(depth, 5) }}>
          <div className="campus-social-comment">
            <Avatar name={commentDisplayName} src={author?.avatar_url} size="small" />
            <div className="campus-social-comment-meta">
              <strong className="campus-social-name-with-badge">
                {author?.user_id && comment.author_id !== account?.id ? (
                  <button
                    type="button"
                    className="campus-social-profile-link"
                    onClick={() => openMemberProfile(author)}
                  >
                    {commentDisplayName}
                  </button>
                ) : commentDisplayName}
                {author?.is_verified && <StudentVerifiedBadge />}
              </strong>
              <time
                className="campus-social-comment-time"
                dateTime={comment.created_at}
                title={formatDate(comment.created_at)}
              >
                {formatRelativeTime(comment.created_at)}
              </time>
            </div>
            <span>{comment.body}</span>
            <div className="campus-social-comment-actions">
              <button
                type="button"
                className={ownCommentReaction ? "is-active" : ""}
                onClick={() => toggleCommentReaction(comment.id, ownCommentReaction?.reaction_type || "like")}
                disabled={busy}
              >
                {ownCommentReaction ? "Liked" : "Like"}{commentReactionCount ? ` · ${commentReactionCount}` : ""}
              </button>
              <button type="button" onClick={() => setReplyingToComment((current) => current === comment.id ? null : comment.id)}>
                Reply{commentReplies.length ? ` · ${commentReplies.length}` : ""}
              </button>
              {comment.author_id === account?.id ? (
                <button type="button" onClick={() => deleteComment(comment)} disabled={busy}>Delete</button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setReportTarget({ ...comment, type: "comment", post_id: post.id });
                    setReportCategory("spam");
                    setReportDetails("");
                  }}
                  disabled={busy}
                >
                  Report
                </button>
              )}
            </div>
            {commentReplies.length > 0 && (
              <button
                className="campus-social-comment-replies-toggle"
                type="button"
                aria-expanded={repliesExpanded}
                aria-controls={repliesId}
                onClick={() => setExpandedReplyThreads((current) => ({
                  ...current,
                  [comment.id]: !current[comment.id],
                }))}
              >
                <span aria-hidden="true">{repliesExpanded ? "−" : "+"}</span>
                {repliesExpanded
                  ? "Hide replies"
                  : `View ${commentReplies.length} ${commentReplies.length === 1 ? "reply" : "replies"}`}
              </button>
            )}
            {replyingToComment === comment.id && (
              <form className="campus-social-comment-form campus-social-reply-form" onSubmit={(event) => addComment(event, post.id, comment.id)}>
                <input
                  aria-label={`Reply to ${author?.display_name || "comment"}`}
                  maxLength={1000}
                  value={replyDrafts[comment.id] || ""}
                  onChange={(event) => setReplyDrafts((current) => ({ ...current, [comment.id]: event.target.value }))}
                  placeholder="Write a reply"
                />
                <button type="submit" disabled={busy || !String(replyDrafts[comment.id] || "").trim()}>Reply</button>
              </form>
            )}
          </div>
          {commentReplies.length > 0 && (
            <div className="campus-social-comment-replies" id={repliesId} hidden={!repliesExpanded}>
              {commentReplies.map((reply) => renderComment(reply, depth + 1))}
            </div>
          )}
        </div>
      );
    };
    return (
      <article
        className={`campus-social-post${fullMode ? " is-full-mode" : ""}`}
        id={`campus-social-post${fullMode ? "-full" : ""}-${post.id}`}
        data-post-id={post.id}
        ref={fullMode ? undefined : observePost(post.id)}
        key={post.feed_item_key || post.id}
      >
        {post.is_repost && (
          <div className="campus-social-repost-label">
            <IoRepeat size={15} />
            <span>
              <strong className="campus-social-name-with-badge">
                {post.shared_by?.display_name || (post.author_id === account?.id ? "You" : "Someone you follow")}
                {(post.shared_by?.is_verified
                  || (post.shared_by?.user_id === account?.id && profile?.is_verified))
                  && <StudentVerifiedBadge />}
              </strong>{" "}
              shared this
            </span>
          </div>
        )}
        <header className="campus-social-post-head">
          <button
            type="button"
            className="campus-social-profile-avatar-link"
            aria-label={`View ${post.author?.display_name || "Campus student"} profile`}
            onClick={() => openMemberProfile(post.author)}
          >
            <Avatar name={post.author?.display_name || "Campus student"} src={post.author?.avatar_url} />
          </button>
          <div className="campus-social-post-author">
            <strong className="campus-social-name-with-badge">
              <button
                type="button"
                className="campus-social-profile-link"
                onClick={() => openMemberProfile(post.author)}
              >
                {post.author?.display_name || "Campus student"}
              </button>
              {post.author?.is_verified && <StudentVerifiedBadge />}
            </strong>
            {post.author?.name_tags?.length > 0 && (
              <span className="campus-social-post-handle">
                <NameTags tags={post.author.name_tags} />
              </span>
            )}
            <time dateTime={postTimestamp} title={formatDate(postTimestamp)}>
              {formatRelativeTime(postTimestamp)}
            </time>
          </div>
          <div className="campus-social-post-controls">
            {!fullMode && (
              <button
                className="campus-social-post-control campus-social-post-open-full"
                type="button"
                aria-label="Open full post"
                title="Open full post"
                onClick={(event) => {
                  openFullPost(post, event.currentTarget);
                }}
              >
                <IoExpandOutline size={18} />
              </button>
            )}
            {contentControlsAvailable && hiddenPostIds.has(post.id) && (
              <button
                className="campus-social-post-control campus-social-post-control-text"
                type="button"
                aria-label="Restore post"
                title="Restore post"
                onClick={() => togglePostHidden(post)}
                disabled={busy}
              >
                <IoEyeOutline size={17} />
              </button>
            )}
            {!isOwnPost && !isOwnRepost && (
              <>
                {post.author_id !== account?.id && !followingIds.has(post.author_id)
                  && people.some((person) => person.user_id === post.author_id)
                  && followButton("student", post.author_id)}
              {contentControlsAvailable && !hiddenPostIds.has(post.id) && (
                <>
                  <button
                    className="campus-social-post-control campus-social-post-control-text"
                    type="button"
                    aria-label={hiddenPostIds.has(post.id) ? "Restore post" : "Hide post"}
                    title={hiddenPostIds.has(post.id) ? "Restore post" : "Hide post"}
                    onClick={() => togglePostHidden(post)}
                    disabled={busy}
                  >
                    <IoEyeOutline size={17} />
                  </button>
                  <button
                    className="campus-social-post-control campus-social-post-control-text"
                    type="button"
                    aria-label={mutedUserIds.has(post.author_id) ? "Unmute student" : "Mute student"}
                    title={mutedUserIds.has(post.author_id) ? "Unmute student" : "Mute student"}
                    onClick={() => toggleUserMute(post.author || { user_id: post.author_id })}
                    disabled={busy}
                  >
                    <IoVolumeMuteOutline size={17} />
                  </button>
                </>
              )}
                <button
                  className="campus-social-post-control campus-social-post-control-report"
                  type="button"
                  aria-label="Report post"
                  title="Report post"
                  onClick={() => {
                    setReportTarget({ ...post, type: "post" });
                    setReportCategory("spam");
                    setReportDetails("");
                  }}
                  disabled={busy}
                >
                  <IoFlagOutline size={18} />
                </button>
              </>
            )}
            {(isOwnPost || isOwnRepost) && (
              <button
                className="campus-social-post-control campus-social-post-control-delete"
                type="button"
                aria-label={isOwnRepost ? "Remove reshare" : "Delete post"}
                title={isOwnRepost ? "Remove reshare" : "Delete post"}
                onClick={() => setDeleteTarget(isOwnRepost ? { ...post, delete_kind: "repost" } : post)}
                disabled={busy}
              >
                <IoTrashOutline size={19} />
              </button>
            )}
          </div>
        </header>
        {post.topic && <span className="campus-social-post-topic">#{post.topic.replace(/\s+/g, "")}</span>}
        {post.body && (fullMode ? (
          <p className="campus-social-post-body">{post.body}</p>
        ) : (
          <button
            className="campus-social-post-body campus-social-post-body-trigger"
            type="button"
            aria-label={`Open full post by ${post.author?.display_name || "Campus student"}`}
            title="Open full post"
            onClick={(event) => openFullPost(post, event.currentTarget)}
          >
            {post.body}
          </button>
        ))}
        {linkPreview && (
          <a className="campus-social-link-preview" href={linkPreview} target="_blank" rel="noreferrer">
            <span>LINK PREVIEW</span>
            <strong>{new URL(linkPreview).hostname}</strong>
            <small>{linkPreview}</small>
          </a>
        )}
        {post.media_url && post.media_type === "image" && (
          <button
            className="campus-social-media-trigger"
            type="button"
            aria-label={fullMode ? "View photo fullscreen" : "Open full post with photo"}
            onClick={(event) => fullMode
              ? setMediaViewer({ url: post.media_url, type: "image", alt: post.media_alt_text || "Shared by a student" })
              : openFullPost(post, event.currentTarget)}
          >
            <img className="campus-social-post-media" src={post.media_url} alt={post.media_alt_text || "Shared by a student"} />
          </button>
        )}
        {post.media_url && post.media_type === "video" && (
          <button
            className="campus-social-media-trigger campus-social-video-trigger"
            type="button"
            aria-label={fullMode ? "Play video fullscreen" : "Open full post with video"}
            onClick={(event) => fullMode
              ? setMediaViewer({ url: post.media_url, type: "video", alt: post.media_alt_text || "Video shared by a student" })
              : openFullPost(post, event.currentTarget)}
          >
            <video
              className="campus-social-post-media campus-social-video-preview"
              src={post.media_url}
              muted
              playsInline
              preload="metadata"
              onLoadedMetadata={(event) => {
                const video = event.currentTarget;
                if (Number.isFinite(video.duration) && video.duration > 0) {
                  video.currentTime = Math.min(1, video.duration * 0.1);
                }
              }}
            />
            <span className="campus-social-video-play" aria-hidden="true">▶</span>
          </button>
        )}
        <div className={`campus-social-post-stats${isOwnPost ? " is-own-post" : ""}`}>
          <span
            className="campus-social-post-views"
            aria-label={
              postViewCountsReady
                ? (postViewCounts[post.id] ?? 0) >= 50
                  ? `${postViewCounts[post.id]} views`
                  : "New"
                : "View count unavailable"
            }
            title="Counts unique signed-in viewers; the author's own view is excluded"
          >
            <IoEyeOutline size={15} aria-hidden="true" />
            {postViewCountsReady
              ? (postViewCounts[post.id] ?? 0) >= 50
                ? `${postViewCounts[post.id]} views`
                : "New"
              : "Views unavailable"}
          </span>
          <button type="button" className="campus-social-count-link" onClick={() => isOwnPost && loadReactors(post)} disabled={!isOwnPost || postReactions.length === 0} title={isOwnPost ? "See who reacted" : "Reaction count"}>
            {postReactions.length} {postReactions.length === 1 ? "reaction" : "reactions"}
          </button>
        </div>
        <div className="campus-social-post-actions">
          <button type="button" className={ownReaction ? "is-active" : ""} aria-label={ownReaction ? "Unlike post" : "Like post"} aria-pressed={Boolean(ownReaction)} onClick={() => toggleReaction(post.id, ownReaction?.reaction_type || "like")} disabled={busy}>
            {ownReaction ? <IoHeart size={21} /> : <IoHeartOutline size={21} />}
            <span>{postReactions.length ? postReactions.length : "Like"}</span>
          </button>
          <button type="button" className={openComments[post.id] ? "is-active" : ""} aria-label="Show comments" aria-expanded={Boolean(openComments[post.id])} onClick={() => setOpenComments((current) => ({ ...current, [post.id]: !current[post.id] }))}>
            <IoChatbubbleOutline size={21} />
            <span>{postComments.length ? postComments.length : "Comment"}</span>
          </button>
          <button type="button" className={sharedPostIds.has(post.id) ? "is-active" : ""} aria-label="Share post" title="Share post" onClick={() => sharePost(post)}>
            <IoPaperPlaneOutline size={21} />
            <span>Share</span>
          </button>
          <button type="button" className={hasReposted ? "is-active" : ""} aria-label={hasReposted ? "Remove reshare" : "Reshare"} aria-pressed={hasReposted} onClick={() => toggleRepost(post.id)} disabled={busy}>
            <IoRepeat size={21} />
            <span>{postCount(post.id, reposts) || "Reshare"}</span>
          </button>
          <button
            type="button"
            className={bookmarkedPostIds.has(post.id) ? "is-active" : ""}
            aria-label={bookmarkedPostIds.has(post.id) ? "Remove bookmark" : "Bookmark post"}
            aria-pressed={bookmarkedPostIds.has(post.id)}
            title={bookmarkedPostIds.has(post.id) ? "Remove bookmark" : "Bookmark"}
            onClick={() => toggleBookmark(post)}
            disabled={busy}
          >
            {bookmarkedPostIds.has(post.id) ? <IoBookmark size={21} /> : <IoBookmarkOutline size={21} />}
            <span>{bookmarkedPostIds.has(post.id) ? "Saved" : "Save"}</span>
          </button>
        </div>
        {openComments[post.id] && (
          <section className="campus-social-comments" aria-label="Post discussion">
            <header className="campus-social-comments-heading">
              <span>Campus discussion</span>
              <span>{postComments.length} {postComments.length === 1 ? "comment" : "comments"}</span>
            </header>
            <div className="campus-social-comment-list" role="region" aria-label="Comments" tabIndex={0}>
              {rootComments.length ? rootComments.map((comment) => renderComment(comment)) : (
                <p className="campus-social-comments-empty">Start the conversation with a thoughtful comment.</p>
              )}
            </div>
            <form className="campus-social-comment-form" onSubmit={(event) => addComment(event, post.id)}>
              <input aria-label="Write a comment" maxLength={1000} value={commentDrafts[post.id] || ""} onChange={(event) => setCommentDrafts((current) => ({ ...current, [post.id]: event.target.value }))} placeholder="Add to the discussion" />
              <button type="submit" disabled={busy || !String(commentDrafts[post.id] || "").trim()}>Send</button>
            </form>
          </section>
        )}
      </article>
    );
  };

  const memberProfileActivity = viewedMemberProfile
    ? [
        ...memberProfilePosts,
        ...reposts.filter((repost) => repost.user_id === viewedMemberProfile.user_id)
          .map((repost) => {
            const post = posts.find((item) => item.id === repost.post_id);
            return post ? {
              ...post,
              feed_item_key: `repost-${repost.id}`,
              repost_id: repost.id,
              is_repost: true,
              shared_by: viewedMemberProfile,
              shared_at: repost.created_at,
            } : null;
          })
          .filter(Boolean),
      ].sort((left, right) => new Date(right.shared_at || right.created_at) - new Date(left.shared_at || left.created_at))
    : [];
  const memberProfileMedia = memberProfilePosts.filter((post) => post.media_path);
  const memberProfileVisiblePosts = (memberProfileTab === "activity"
    ? memberProfileActivity
    : memberProfileTab === "media"
      ? memberProfileMedia
      : memberProfileTab === "posts"
        ? memberProfilePosts
        : memberProfileTab === "tagged"
          ? memberProfilePosts.filter((post) => post.tagged_status === "accepted")
          : []).filter((post) => !blockedUserIds.has(post.author_id)
            && !mutedUserIds.has(post.author_id)
            && !hiddenPostIds.has(post.id));
  const memberFollowedIds = useMemo(
    () => new Set(memberProfileStats.mutualUserIds),
    [memberProfileStats.mutualUserIds],
  );
  const memberProfileConnections = people.filter((person) =>
    person.user_id !== account?.id
    && person.user_id !== viewedMemberProfile?.user_id
    && !blockedUserIds.has(person.user_id)
    && followingIds.has(person.user_id)
    && memberFollowedIds.has(person.user_id),
  ).slice(0, 5);
  const memberProfileMutualCount = new Set(memberProfileStats.mutualUserIds
    .filter((userId) => userId !== account?.id
      && userId !== viewedMemberProfile?.user_id
      && followingIds.has(userId)
      && !blockedUserIds.has(userId))).size;
  const filteredNetworkListPeople = networkListPeople.filter((person) =>
    [person.display_name, person.username, ...(person.name_tags || []), person.bio]
      .some((value) => String(value || "").toLowerCase().includes(networkListSearch.trim().toLowerCase())),
  );
  const migrationRequired = /Could not find (?:the )?(?:table|function) .*campus_social_.*schema cache|Could not find .*column.*campus_social_.*schema cache|relation .*campus_social_.* does not exist|column campus_social_.* does not exist/i.test(loadError);

  useEffect(() => {
    if (!memberSafetyMenuOpen) return undefined;
    const handlePointerDown = (event) => {
      if (!memberSafetyMenuRef.current?.contains(event.target)) {
        setMemberSafetyMenuOpen(false);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [memberSafetyMenuOpen]);

  if (!supabase || loadError === "Sign in to open Campus Social.") {
    return <div className="campus-social-state"><h2>Campus Social</h2><p>{loadError || "Social features need a Supabase connection."}</p></div>;
  }

  return (
    <div className={`campus-social-page${["feed", "trending"].includes(activeView) ? " campus-social-home-screen" : ""}${["feed", "trending"].includes(activeView) ? " campus-social-has-feed-tabs" : ""}`}>
      {activeView !== "member-profile" && (
        <header className={`campus-social-header${["feed", "trending"].includes(activeView) ? " campus-social-header-with-tabs" : ""}`}>
            <div className="campus-social-brand-lockup" aria-label="CampusGhana">
              <strong>CampusGhana</strong>
            </div>
            {["feed", "trending"].includes(activeView) ? (
              <nav className="campus-social-top-tabs campus-social-feed-tabs" aria-label="Social feeds">
                <button aria-current={activeView === "feed" && feedScope === "for-you" ? "page" : undefined} className={activeView === "feed" && feedScope === "for-you" ? "is-active" : ""} type="button" onClick={() => { setActiveView("feed"); setFeedScope("for-you"); setComposerOpen(false); }}>My Feed</button>
                <button aria-current={activeView === "feed" && feedScope === "following" ? "page" : undefined} className={activeView === "feed" && feedScope === "following" ? "is-active" : ""} type="button" onClick={() => { setActiveView("feed"); setFeedScope("following"); setComposerOpen(false); }}>Following</button>
                <button aria-current={activeView === "trending" ? "page" : undefined} className={activeView === "trending" ? "is-active" : ""} type="button" onClick={() => { setActiveView("trending"); setComposerOpen(false); }}>Trend</button>
              </nav>
            ) : (
              <div className="campus-social-page-heading">
                <button
                  className="campus-social-back-button"
                  type="button"
                  aria-label="Go back"
                  onClick={goBackWithinSocial}
                >
                  <IoArrowBack size={19} />
                </button>
                <h1>{activeView === "discover" ? "Search"
                  : activeView === "communities" ? "Communities"
                    : activeView === "videos" ? "Videos"
                      : activeView === "library" ? "Library"
                        : activeView === "events" ? "Events"
                          : activeView === "hidden" ? "Hidden posts"
                            : activeView === "muted" ? "Muted students"
                            : activeView === "trending" ? "Trending"
                              : "Notifications"}</h1>
              </div>
            )}
        {["feed", "trending"].includes(activeView) && (
          <div className="campus-social-header-actions">
            <button
              className="campus-social-profile-shortcut"
              type="button"
              aria-label="Open profile"
              onClick={onOpenStudentProfile}
            >
              <IoPersonCircle size={20} />
              <span>Profile</span>
            </button>
            <button
              className="campus-social-add-post"
              type="button"
              onClick={() => { setActiveView("feed"); setComposerOpen(true); }}
            >
              <IoAdd size={19} />
              <span>Add post</span>
            </button>
          </div>
        )}
        </header>
      )}

      {notice && <div className="campus-social-notice" role="status">{notice}</div>}
      {migrationRequired ? (
        <section className="campus-social-setup-card" role="alert">
          <span className="campus-social-kicker">DATABASE SETUP</span>
          <h2>One setup step remains</h2>
          <p>{/get_campus_social_post_authors/i.test(loadError)
            ? "Apply backend/supabase/migrations/046_verified_campus_social_authors.sql and 047_campus_social_interactions_and_identity.sql to the connected Supabase project, then reload Campus Social."
            : /campus_social_bookmarks/i.test(loadError)
              ? "Apply backend/supabase/migrations/048_campus_social_bookmarks.sql after migration 047, then reload Campus Social."
              : "Apply backend/supabase/migrations/041_campus_social_platform.sql, 042_campus_social_activity.sql, and 047_campus_social_interactions_and_identity.sql to the connected Supabase project, then reload Campus Social."}</p>
        </section>
      ) : loadError ? (
        <div className="campus-social-error" role="alert">{loadError}</div>
      ) : null}

      {!migrationRequired && ["feed", "trending"].includes(activeView) && (
        <section className="campus-social-topics" aria-label="Popular topics">
          <div className="campus-social-topics-heading">
            <h2>Popular This Week</h2>
            <button type="button" onClick={() => setSelectedTopic("")}>View all</button>
          </div>
          <div className="campus-social-topic-list">
            {POPULAR_TOPICS.slice(0, 4).map((topic) => (
              <button
                className={selectedTopic === topic.label ? "is-active" : ""}
                type="button"
                key={topic.label}
                aria-pressed={selectedTopic === topic.label}
                onClick={() => setSelectedTopic((current) => current === topic.label ? "" : topic.label)}
              >
                #{topic.label.replace(/\s+/g, "")}
              </button>
            ))}
          </div>
        </section>
      )}

      {!migrationRequired && <div className="campus-social-layout">
        <aside className="campus-social-rail" aria-label="Campus Social views">
          <div className="campus-social-brand"><strong>Campus Connect</strong></div>
          <nav className="campus-social-nav">
            {SOCIAL_NAV_ITEMS.map(([view, label, Icon]) => (
              <button
                className={[
                  activeView === view
                    || (view === "feed" && activeView === "trending")
                    || (view === "profile" && activeView === "member-profile")
                    || (view === "social-profile" && activeView === "member-profile" && viewedMemberProfile?.user_id === account?.id)
                    ? "is-active" : "",
                  view === "create" ? "campus-social-rail-create" : "",
                ].filter(Boolean).join(" ")}
                key={view}
                type="button"
                onClick={() => {
                  if (view === "social-profile") {
                    openMemberProfile({ ...profile, user_id: account?.id });
                    setSearch("");
                    setComposerOpen(false);
                    return;
                  }
                  if (view === "profile") {
                    onOpenStudentProfile();
                    return;
                  }
                  if (view === "create") {
                    setActiveView("feed");
                    setComposerOpen(true);
                    return;
                  }
                  setActiveView(view);
                  setSearch("");
                  setComposerOpen(false);
                }}
              >
                <Icon size={19} />
                <span>{label}</span>
              </button>
            ))}
          </nav>
          <div className="campus-social-rail-note">
            <span>YOUR CAMPUS, CONNECTED</span>
            <p>Share ideas, meet classmates, and learn from your campus community.</p>
          </div>
        </aside>

        <main className={`campus-social-main campus-social-main-${activeView}`}>
          {activeView === "member-profile" && viewedMemberProfile && (
            <section className="campus-social-member-profile" aria-label={`${viewedMemberProfile.display_name || "Student"} profile`}>
              <div className="campus-social-member-profile-card">
                <div className="campus-social-member-profile-summary">
                  <Avatar name={viewedMemberProfile.display_name} src={viewedMemberProfile.avatar_url} size="large" />
                  <div className="campus-social-member-profile-stats" aria-label="Profile statistics">
                    <div>
                      <strong>{memberProfilePostCount === null ? (memberProfilePostsLoading ? "…" : "—") : memberProfilePostCount}</strong>
                      <span>Posts</span>
                    </div>
                    <button type="button" onClick={() => loadNetworkList("followers")} disabled={memberProfileStats.loading || memberProfileStats.followerCount === null} aria-label={`View ${memberProfileStats.followerCount ?? "all"} followers`}>
                      <strong>{memberProfileStats.followerCount === null ? (memberProfileStats.loading ? "…" : "—") : memberProfileStats.followerCount}</strong>
                      <span>Followers</span>
                    </button>
                    <button type="button" onClick={() => loadNetworkList("following")} disabled={memberProfileStats.loading || memberProfileStats.followingCount === null} aria-label={`View ${memberProfileStats.followingCount ?? "all"} following`}>
                      <strong>{memberProfileStats.followingCount === null ? (memberProfileStats.loading ? "…" : "—") : memberProfileStats.followingCount}</strong>
                      <span>Following</span>
                    </button>
                  </div>
                </div>
                <div className="campus-social-member-profile-identity">
                  <h2>
                    <span className="campus-social-name-with-badge">
                      {viewedMemberProfile.display_name || "Campus student"}
                      {viewedMemberProfile.is_verified && <StudentVerifiedBadge />}
                    </span>
                    <NameTags tags={viewedMemberProfile.name_tags || []} />
                  </h2>
                  {viewedMemberProfile.username && <p className="campus-social-member-profile-handle">@{viewedMemberProfile.username}</p>}
                  {memberFollowsYou && <span className="campus-social-follows-you"><IoCheckmarkCircle size={14} /> Follows you</span>}
                  <p className="campus-social-mutual-count">
                    <IoPeople size={15} />
                    {memberProfileStats.loading
                      ? "Checking shared campus connections..."
                      : `${memberProfileMutualCount} shared ${memberProfileMutualCount === 1 ? "connection" : "connections"}`}
                  </p>
                  {viewedMemberProfile.bio && <p>{viewedMemberProfile.bio}</p>}
                </div>
                {memberProfilePortfolioLoading && (
                  <p className="campus-social-member-profile-portfolio-message" role="status">
                    Loading shared portfolio...
                  </p>
                )}
                {memberProfilePortfolioError && (
                  <p className="campus-social-member-profile-portfolio-message is-error" role="status">
                    {memberProfilePortfolioError}
                  </p>
                )}
                {memberProfilePortfolio && (
                  <section className="campus-social-member-portfolio" aria-label="Shared student portfolio">
                    <span className="campus-social-member-portfolio-eyebrow">STUDENT PORTFOLIO</span>
                    {memberProfilePortfolio.achievements?.[0] && (
                      <div className="campus-social-member-featured-achievement">
                        <IoCheckmarkCircle size={20} />
                        <span>
                          <strong>{memberProfilePortfolio.achievements[0].course_title}</strong>
                          <small>
                            {memberProfilePortfolio.achievements[0].certificate_issued_at
                              ? "Certificate earned"
                              : `${memberProfilePortfolio.achievements[0].completed_chapters} of ${memberProfilePortfolio.achievements[0].total_chapters} chapters passed`}
                          </small>
                        </span>
                      </div>
                    )}
                    {memberProfilePortfolio.goal_title && (
                      <div className="campus-social-member-portfolio-goal">
                        <strong>{memberProfilePortfolio.goal_title}</strong>
                        {memberProfilePortfolio.goal_target != null && (
                          <span>
                            Target {memberProfilePortfolio.goal_type === "cgpa"
                              ? `course CGPA ${Number(memberProfilePortfolio.goal_target).toFixed(2)}`
                              : `${memberProfilePortfolio.goal_target} ${memberProfilePortfolio.goal_type}`}
                            {memberProfilePortfolio.goal_due_date
                              ? ` · by ${new Date(`${memberProfilePortfolio.goal_due_date}T00:00:00`).toLocaleDateString()}`
                              : ""}
                          </span>
                        )}
                      </div>
                    )}
                    {memberProfilePortfolio.skills?.length > 0 && (
                      <div className="campus-social-member-portfolio-skills">
                        {memberProfilePortfolio.skills.map((skill, index) => (
                          <span key={`${skill}-${index}`}>{skill}</span>
                        ))}
                      </div>
                    )}
                    {memberProfilePortfolio.projects?.length > 0 && (
                      <div className="campus-social-member-portfolio-projects">
                        {memberProfilePortfolio.projects.map((project, index) => {
                          const safeUrl = getSafeStudentProjectUrl(project.url);
                          return (
                            <article key={`${project.title}-${index}`}>
                              <strong>{project.title}</strong>
                              {project.description && <p>{project.description}</p>}
                              {safeUrl && <a href={safeUrl} target="_blank" rel="noopener noreferrer">View project</a>}
                            </article>
                          );
                        })}
                      </div>
                    )}
                    {memberProfilePortfolio.achievements?.length > 0 && (
                      <div className="campus-social-member-portfolio-achievements">
                        <strong>Course progress &amp; certificates</strong>
                        {memberProfilePortfolio.achievements.map((achievement, index) => (
                          <div key={`${achievement.course_title}-${index}`}>
                            <span>{achievement.course_title}</span>
                            <small>
                              {achievement.completed_chapters} of {achievement.total_chapters} chapters passed
                              {achievement.certificate_issued_at ? " · Certificate earned" : ""}
                            </small>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                )}
                {(memberProfileStats.error || memberProfilePostsError) && (
                  <p className="campus-social-member-profile-error" role="status">
                    {[memberProfileStats.error, memberProfilePostsError].filter(Boolean).join(" ")}
                  </p>
                )}
                <div className="campus-social-member-profile-actions">
                  {viewedMemberProfile.isFollowable && (
                    followButton("student", viewedMemberProfile.user_id, "Follow")
                  )}
                  {viewedMemberProfile.user_id !== account?.id && (
                    <>
                      <button
                        className="campus-social-member-profile-message"
                        type="button"
                        disabled={!onMessageStudent}
                        onClick={() => onMessageStudent?.(viewedMemberProfile)}
                      >
                        <IoChatbubbleEllipses size={17} />
                        Message
                      </button>
                      <div className="campus-social-member-safety" ref={memberSafetyMenuRef}>
                    <button
                      className="campus-social-member-profile-more"
                      type="button"
                      aria-label="More profile actions"
                      aria-expanded={memberSafetyMenuOpen}
                      onClick={() => setMemberSafetyMenuOpen((open) => !open)}
                    >
                      <IoEllipsisHorizontal size={19} />
                    </button>
                    {memberSafetyMenuOpen && (
                      <div className="campus-social-member-safety-menu">
                        <button
                          type="button"
                          disabled={!blockedPeopleAvailable}
                          onClick={() => {
                            setReportTarget({
                              type: "profile",
                              id: viewedMemberProfile.user_id,
                              displayName: viewedMemberProfile.display_name,
                            });
                            setReportCategory("other");
                            setReportDetails("");
                            setMemberSafetyMenuOpen(false);
                          }}
                        >
                          <IoFlagOutline size={16} /> Report profile
                        </button>
                        <button
                          type="button"
                          disabled={!blockedPeopleAvailable || busy}
                          onClick={() => {
                            setBlockTarget(viewedMemberProfile);
                            setMemberSafetyMenuOpen(false);
                          }}
                        >
                          Block student
                        </button>
                        <button
                          type="button"
                          disabled={!mutedControlsAvailable || busy}
                          onClick={() => {
                            toggleUserMute(viewedMemberProfile);
                            setMemberSafetyMenuOpen(false);
                          }}
                        >
                          {mutedUserIds.has(viewedMemberProfile.user_id) ? "Unmute student" : "Mute student"}
                        </button>
                      </div>
                    )}
                      </div>
                    </>
                  )}
                </div>
              </div>
              <nav className="campus-social-member-profile-tabs" role="tablist" aria-label="Profile sections">
                {["activity", "posts", "tagged", "media"].map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={memberProfileTab === tab}
                    className={memberProfileTab === tab ? "is-active" : ""}
                    onClick={() => setMemberProfileTab(tab)}
                  >
                    {tab.charAt(0).toUpperCase() + tab.slice(1)}
                  </button>
                ))}
              </nav>
              {memberProfileTab === "tagged"
                && viewedMemberProfile.user_id === account?.id
                && memberPendingMentions.length > 0 && (
                  <section className="campus-social-tag-requests" aria-label="Pending tag approvals">
                    <h2>Tag requests</h2>
                    <p>Approve a request to show the post in your Tagged profile tab.</p>
                    {memberPendingMentions.map((mention) => {
                      const author = socialAuthorById.get(mention.created_by);
                      const taggedPost = memberProfilePosts.find((post) => post.id === mention.post_id);
                      return (
                        <article className="campus-social-tag-request" key={mention.post_id}>
                          <Avatar name={author?.display_name || "Campus student"} src={author?.avatar_url} size="small" />
                          <span>
                            <strong>{author?.display_name || "A student"} tagged you</strong>
                            <small>{taggedPost?.body || "in a media post"}</small>
                          </span>
                          <button type="button" onClick={() => respondToPostMention(mention.post_id, "accepted")} disabled={busy}>Approve</button>
                          <button type="button" onClick={() => respondToPostMention(mention.post_id, "declined")} disabled={busy}>Decline</button>
                        </article>
                      );
                    })}
                  </section>
                )}
              <section className="campus-social-member-network" aria-label="Shared campus circle">
                  <div className="campus-social-member-network-heading">
                    <h2>Shared campus circle</h2>
                    <span>People you both follow</span>
                  </div>
                  {memberProfileStats.mutualError ? (
                    <p className="campus-social-member-network-message" role="status">{memberProfileStats.mutualError}</p>
                  ) : memberProfileStats.loading ? (
                    <p className="campus-social-member-network-message" role="status">Loading shared campus connections...</p>
                  ) : memberProfileConnections.length ? (
                    <div className="campus-social-member-network-list">
                      {memberProfileConnections.map((person) => (
                        <div className="campus-social-member-network-person" key={person.user_id}>
                          <button type="button" className="campus-social-member-network-profile" onClick={() => openMemberProfile(person)}>
                            <Avatar name={person.display_name} src={person.avatar_url} />
                            <span>
                              <strong className="campus-social-name-with-badge">
                                {person.display_name || "Campus student"}
                                {(person.is_verified || socialAuthorById.get(person.user_id)?.is_verified)
                                  && <StudentVerifiedBadge />}
                              </strong>
                              <small>@{person.username || "student"}</small>
                            </span>
                          </button>
                          {followButton("student", person.user_id, "Follow")}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="campus-social-member-network-message">No shared campus connections yet.</p>
                  )}
                </section>
              <section className="campus-social-member-profile-content" role="tabpanel" aria-label={`${memberProfileTab} posts`}>
                <div className="campus-social-member-profile-content-heading">
                  <div>
                    <span>STUDENT ACTIVITY</span>
                    <h2>{memberProfileTab === "activity" ? "Recent activity" : `${memberProfileTab.charAt(0).toUpperCase()}${memberProfileTab.slice(1)}`}</h2>
                    <p>{memberProfileTab === "tagged"
                      ? viewedMemberProfile.user_id === account?.id
                        ? "Posts you approve will appear here."
                        : `Posts ${viewedMemberProfile.display_name || "this student"} has approved.`
                      : `Recent public ${memberProfileTab} shared by ${viewedMemberProfile.display_name || "this student"}.`}</p>
                  </div>
                </div>
                {memberProfilePostsLoading && memberProfileVisiblePosts.length === 0 ? (
                  <div className="campus-social-member-profile-empty" role="status">
                    <p>Loading profile activity...</p>
                  </div>
                ) : memberProfileVisiblePosts.length > 0 ? (
                  <div className="campus-social-post-list">
                    {memberProfileVisiblePosts.map((post) => renderPost(post))}
                  </div>
                ) : (
                  <div className="campus-social-member-profile-empty">
                    <h3>{memberProfileTab === "tagged" ? "No tagged posts" : memberProfileTab === "media" ? "No media yet" : "No recent posts"}</h3>
                    <p>{memberProfileTab === "tagged"
                      ? viewedMemberProfile.user_id === account?.id
                        ? "Approved posts that tag you will appear here."
                        : "This student has no approved tagged posts yet."
                      : memberProfileTab === "media"
                        ? "Photos and videos shared publicly by this student will appear here."
                        : memberProfilePostsError
                          ? "Profile activity could not be displayed."
                          : "This profile has no public updates to show yet."}</p>
                  </div>
                )}
              </section>
            </section>
          )}

          {(activeView === "feed" || activeView === "trending" || activeView === "videos" || activeView === "library" || activeView === "hidden") && (
            <>
              {activeView === "library" && (
                <div className="campus-social-feed-heading">
                  <div><h2>Library</h2><p>Your collection of posts saved for later.</p></div>
                </div>
              )}
              {activeView === "hidden" && (
                <div className="campus-social-feed-heading">
                  <div><h2>Hidden posts</h2><p>Restore any post to include it in your feed again.</p></div>
                </div>
              )}
              {activeView === "feed" && composerOpen && (
                <form className="campus-social-composer" onSubmit={createPost}>
                  <div className="campus-social-composer-heading">
                    <strong>Share an update</strong>
                    <button type="button" aria-label="Close composer" onClick={() => setComposerOpen(false)}>Cancel</button>
                  </div>
                  <div className="campus-social-composer-row">
                    <Avatar name={profile?.display_name} src={profile?.avatar_url} />
                    <textarea aria-label="Share an update" maxLength={3000} value={postText} onChange={(event) => setPostText(event.target.value)} placeholder="What is happening on your campus?" />
                  </div>
                  {postFile && <div className="campus-social-file-name">{postFile.name}<button type="button" onClick={() => setPostFile(null)}>Remove</button></div>}
                  {postFile && (
                    <label className="campus-social-composer-label">
                      Describe this media for screen readers
                      <input maxLength={300} value={postMediaAltText}
                        onChange={(event) => setPostMediaAltText(event.target.value)}
                        placeholder="A short description of the photo or video" />
                    </label>
                  )}
                  <section className="campus-social-mention-picker" aria-label="Mention students">
                    <label className="campus-social-composer-label">
                      Mention students
                      <input value={postMentionSearch}
                        onChange={(event) => setPostMentionSearch(event.target.value)}
                        placeholder="Search discoverable students" />
                    </label>
                    <p>Tagged students must approve before this post appears in their Tagged profile tab.</p>
                    <div className="campus-social-mention-results">
                      {people.filter((person) => !blockedUserIds.has(person.user_id)
                        && !mutedUserIds.has(person.user_id)
                        && !postMentionUserIds.has(person.user_id))
                        .slice(0, 5)
                        .map((person) => (
                          <button key={person.user_id} type="button"
                            onClick={() => setPostMentionUserIds((current) => new Set(current).add(person.user_id))}>
                            <Avatar name={person.display_name} src={person.avatar_url} size="small" />
                            <span>{person.display_name || "Campus student"}</span>
                            <IoAdd size={16} />
                          </button>
                        ))}
                    </div>
                    {postMentionUserIds.size > 0 && (
                      <div className="campus-social-mention-tags">
                        {[...postMentionUserIds].map((userId) => {
                          const person = people.find((item) => item.user_id === userId);
                          return (
                            <button key={userId} type="button" onClick={() => setPostMentionUserIds((current) => {
                              const next = new Set(current);
                              next.delete(userId);
                              return next;
                            })}>
                              {person?.display_name || "Tagged student"} <IoClose size={14} />
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </section>
                  <div className="campus-social-composer-footer">
                    <select className="campus-social-post-audience" aria-label="Post topic" value={postTopic}
                      onChange={(event) => setPostTopic(event.target.value)}>
                      <option value="">Choose a topic</option>
                      {POPULAR_TOPICS.map((topic) => <option value={topic.label} key={topic.label}>{topic.label}</option>)}
                    </select>
                    <label className="campus-social-upload">
                      <Ico name="docs" size={16} />Photo or video
                      <input type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" onChange={(event) => setPostFile(event.target.files?.[0] || null)} />
                    </label>
                    <select className="campus-social-post-audience" aria-label="Post audience" value={selectedCommunityId} onChange={(event) => setSelectedCommunityId(event.target.value)}>
                      <option value="">Everyone</option>
                      {memberships.filter((member) => member.status === "accepted").map((member) => {
                        const community = communityById.get(member.community_id);
                        return community ? <option value={community.id} key={community.id}>Group: {community.name}</option> : null;
                      })}
                    </select>
                    <span>{postText.length}/3000</span>
                    <button className="campus-social-primary" type="submit" disabled={busy || (!postText.trim() && !postFile)}>Share update</button>
                  </div>
                </form>
              )}
              {loading ? <div className="campus-social-empty">Loading campus updates...</div> : visiblePosts.length ? (
                <>
                  <div className="campus-social-post-list">
                    {visiblePosts.map((post, index) => (
                      <Fragment key={post.id}>
                        {renderPost(post)}
                        {((visiblePosts.length >= 3 && index === 2)
                          || (visiblePosts.length < 3 && index === visiblePosts.length - 1)) && (
                          <StudentAdBanner
                            placement="social_feed"
                            studentStatus={studentData?.status}
                          />
                        )}
                      </Fragment>
                    ))}
                  </div>
                  {canLoadMorePosts && (
                    <div style={{ display: "flex", justifyContent: "center", padding: 14 }}>
                      <button className="campus-social-primary" style={{ minWidth: 180 }} type="button" onClick={loadMorePosts} disabled={feedLoadingMore}>
                        {feedLoadingMore ? "Loading more posts..." : "Show more posts"}
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="campus-social-empty">
                  <h3>{activeView === "library" ? "Your Library is empty" : activeView === "hidden" ? "No hidden posts" : selectedTopic ? `No ${selectedTopic.toLowerCase()} posts yet` : activeView === "videos" ? "No videos yet" : feedScope === "following" ? "Your following feed is quiet" : "Start the conversation"}</h3>
                  <p>{activeView === "library" ? "Bookmark posts from your feed to keep them here." : activeView === "hidden" ? "Posts you hide from your feed will appear here." : selectedTopic ? "Try another topic or view all campus updates." : activeView === "videos" ? "Videos shared by your campus community will appear here." : feedScope === "following" ? "Connect with students, clubs, or institutions to see their updates here." : "Share a question, a campus update, or a recent win."}</p>
                  {canLoadMorePosts && (
                    <button className="campus-social-primary" type="button" onClick={loadMorePosts} disabled={feedLoadingMore}>
                      {feedLoadingMore ? "Loading more posts..." : "Load more"}
                    </button>
                  )}
                  <StudentAdBanner
                    placement="social_feed"
                    studentStatus={studentData?.status}
                  />
                </div>
              )}
            </>
          )}

          {activeView === "discover" && (
            <>
              <div className="campus-social-feed-heading">
                <div><h2>Discover your campus network</h2><p>Find students, clubs, and institutions to follow.</p></div>
              </div>
              <nav className="campus-social-discover-shortcuts" aria-label="More Social sections">
                <button type="button" onClick={() => setActiveView("trending")}>
                  <IoTrendingUp size={17} /> Trending
                </button>
                <button type="button" onClick={() => setActiveView("events")}>
                  <IoCalendarOutline size={17} /> Events
                </button>
                <button type="button" onClick={() => setActiveView("videos")}>
                  <IoPlay size={17} /> Videos
                </button>
                <button type="button" onClick={() => setActiveView("library")}>
                  <IoBookmarkOutline size={17} /> Library
                </button>
                <button type="button" onClick={() => setActiveView("hidden")}>
                  <IoEyeOutline size={17} /> Hidden posts
                </button>
                <button type="button" onClick={() => setActiveView("muted")}>
                  <IoVolumeMuteOutline size={17} /> Muted students
                </button>
              </nav>
              <label className="campus-social-search">
                <Ico name="search" size={17} />
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search names and interests" />
              </label>
              <label className="campus-social-discover-filter">
                Student filters
                <select value={peopleFilter} onChange={(event) => setPeopleFilter(event.target.value)}>
                  <option value="all">All discoverable students</option>
                  <option value="following">Students you follow</option>
                  <option value="not-following">Not yet following</option>
                  <option value="with-interests">With listed interests</option>
                  <option value="with-bio">With a profile bio</option>
                </select>
              </label>
              <section className="campus-social-discover-section">
                <h3>Students <span>{visiblePeople.length}</span></h3>
                <div className="campus-social-discover-grid">
                  {visiblePeople.map((person) => (
                    <article className="campus-social-person" key={person.user_id}>
                      <button
                        type="button"
                        className="campus-social-person-profile-link"
                        onClick={() => openMemberProfile(person)}
                        aria-label={`View ${person.display_name}'s profile`}
                      >
                        <Avatar name={person.display_name} src={person.avatar_url} size="large" />
                      </button>
                      <strong className="campus-social-name-with-badge">
                        <button type="button" className="campus-social-profile-link" onClick={() => openMemberProfile(person)}>
                          {person.display_name}
                        </button>
                        {person.is_verified && <StudentVerifiedBadge />}
                        <NameTags tags={person.name_tags || []} />
                      </strong>
                      {person.username && <span>@{person.username}</span>}
                      <span>Campus Ghana member</span>
                      {person.bio && <p>{person.bio}</p>}
                      {followButton("student", person.user_id)}
                    </article>
                  ))}
                  {!discoveryLoading && !peopleLoading && visiblePeople.length === 0 && <p className="campus-social-muted">No discoverable students match your filters yet.</p>}
                </div>
              </section>
              {peopleLoading && <p className="campus-social-muted" role="status">Searching students...</p>}
              {peopleHasMore && !peopleLoading && (
                <button className="campus-social-aside-link" type="button" onClick={() => setPeoplePage((page) => page + 1)}>
                  Show more students
                </button>
              )}
              {blockedUserIds.size > 0 && (
                <section className="campus-social-discover-section campus-social-blocked-section">
                  <h3>Blocked students <span>{blockedUserIds.size}</span></h3>
                  {[...blockedUserIds].map((userId) => {
                    const person = people.find((item) => item.user_id === userId)
                      || { user_id: userId, display_name: "Campus student", avatar_url: "" };
                    return (
                    <div className="campus-social-blocked-person" key={person.user_id}>
                      <div className="campus-social-blocked-identity">
                        <Avatar name={person.display_name} src={person.avatar_url} />
                        <span>
                          <strong>{person.display_name || "Campus student"}</strong>
                          <small>{person.username ? `@${person.username}` : "Campus Ghana member"}</small>
                        </span>
                      </div>
                      <button type="button" onClick={() => toggleMemberBlock(person, false)} disabled={busy}>
                        Unblock
                      </button>
                    </div>
                    );
                  })}
                </section>
              )}
              <section className="campus-social-discover-section">
                <h3>Clubs <span>{visibleCommunities.filter((item) => item.kind === "club").length}</span></h3>
                <div className="campus-social-discover-grid">
                  {visibleCommunities.filter((item) => item.kind === "club" && item.visibility === "public").map((club) => (
                    <article className="campus-social-person campus-social-club" key={club.id}>
                      <div className="campus-social-avatar campus-social-avatar-large">CL</div>
                      <strong>{club.name}</strong><span>Campus club</span>
                      {club.description && <p>{club.description}</p>}
                      {followButton("club", club.id)}
                    </article>
                  ))}
                </div>
              </section>
              <section className="campus-social-discover-section">
                <h3>Institutions <span>{visibleSchools.length}</span></h3>
                <label className="campus-social-discover-filter">
                  Region
                  <select value={schoolRegion} onChange={(event) => setSchoolRegion(event.target.value)}>
                    <option value="">All regions</option>
                    {[...new Set(schools.map((school) => school.region).filter(Boolean))]
                      .sort().map((region) => <option value={region} key={region}>{region}</option>)}
                  </select>
                </label>
                <div className="campus-social-discover-grid">
                  {visibleSchools.map((school) => (
                    <article className="campus-social-person campus-social-institution" key={school.id}>
                      <div className="campus-social-avatar campus-social-avatar-large">IN</div>
                      <strong>{school.name}</strong><span>{[school.region, school.category].filter(Boolean).join(" / ") || "Institution"}</span>
                      {followButton("institution", school.id)}
                    </article>
                  ))}
                  {!discoveryLoading && visibleSchools.length === 0 && <p className="campus-social-muted">No institutions match your search.</p>}
                </div>
              </section>
            </>
          )}

          {activeView === "muted" && (
            <section className="campus-social-discover-section campus-social-muted-page">
              <p className="campus-social-muted">Posts from muted students are hidden from your feeds. You can unmute them here.</p>
              {mutedSocialUsers.length ? (
                <div className="campus-social-blocked-section">
                  {mutedSocialUsers.map((person) => (
                    <div className="campus-social-blocked-person" key={person.user_id}>
                      <div className="campus-social-blocked-identity">
                        <Avatar name={person.display_name} src={person.avatar_url} />
                        <span>
                          <strong>{person.display_name || "Campus student"}</strong>
                          <small>{person.username ? `@${person.username}` : "Campus Ghana member"}</small>
                        </span>
                      </div>
                      <button type="button" onClick={() => toggleUserMute(person)} disabled={busy || !mutedControlsAvailable}>
                        Unmute
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="campus-social-empty">
                  <h3>No muted students</h3>
                  <p>Students you mute will appear here.</p>
                </div>
              )}
            </section>
          )}

          {activeView === "events" && (
            <section className="campus-social-events-page" aria-labelledby="campus-social-events-title">
              <div className="campus-social-feed-heading">
                <div>
                  <span className="campus-social-kicker">CAMPUS CALENDAR</span>
                  <h2 id="campus-social-events-title">Campus events</h2>
                  <p>Discover upcoming meetups, workshops, and community gatherings.</p>
                </div>
                <button className="campus-social-primary" type="button" onClick={() => setShowEventForm((open) => !open)}>
                  {showEventForm ? "Cancel" : "Create event"}
                </button>
              </div>
              {showEventForm && (
                <form className="campus-social-event-form" onSubmit={createCampusEvent}>
                  <label>
                    Event name
                    <input maxLength={120} required value={eventForm.title}
                      onChange={(event) => setEventForm((current) => ({ ...current, title: event.target.value }))} />
                  </label>
                  <label>
                    Details
                    <textarea maxLength={2000} value={eventForm.description}
                      onChange={(event) => setEventForm((current) => ({ ...current, description: event.target.value }))} />
                  </label>
                  <div className="campus-social-event-form-row">
                    <label>
                      Starts
                      <input type="datetime-local" required value={eventForm.startsAt}
                        onChange={(event) => setEventForm((current) => ({ ...current, startsAt: event.target.value }))} />
                    </label>
                    <label>
                      Ends
                      <input type="datetime-local" required value={eventForm.endsAt}
                        onChange={(event) => setEventForm((current) => ({ ...current, endsAt: event.target.value }))} />
                    </label>
                  </div>
                  <div className="campus-social-event-form-row">
                    <label>
                      Location or meeting link
                      <input maxLength={200} value={eventForm.location}
                        onChange={(event) => setEventForm((current) => ({ ...current, location: event.target.value }))} />
                    </label>
                    <label>
                      Community
                      <select value={eventForm.communityId}
                        onChange={(event) => setEventForm((current) => ({ ...current, communityId: event.target.value }))}>
                        <option value="">Campus-wide event</option>
                        {communities.filter((community) => community.visibility === "public"
                          || community.created_by === account?.id
                          || memberByCommunity.get(community.id)?.status === "accepted")
                          .map((community) => <option value={community.id} key={community.id}>{community.name}</option>)}
                      </select>
                    </label>
                  </div>
                  <button className="campus-social-primary" type="submit" disabled={busy}>
                    {busy ? "Creating..." : "Publish event"}
                  </button>
                </form>
              )}
              {eventsLoading ? (
                <div className="campus-social-empty" role="status">Loading campus events...</div>
              ) : events.length ? (
                <div className="campus-social-event-list">
                  {events.map((event, index) => {
                    const rsvp = eventRsvps.find((item) => item.event_id === event.id);
                    const community = communityById.get(event.community_id);
                    return (
                      <Fragment key={event.id}>
                        <article className="campus-social-event-card">
                          <div className="campus-social-event-date">
                            <IoCalendarOutline size={20} />
                            <span>{formatDate(event.starts_at)}</span>
                          </div>
                          <div className="campus-social-event-copy">
                            <span className="campus-social-event-audience">{community?.name || "Campus-wide"}</span>
                            <h3>{event.title}</h3>
                            {event.description && <p>{event.description}</p>}
                            <div className="campus-social-event-details">
                              <span>{event.location || "Location to be announced"}</span>
                              <span>Until {formatDate(event.ends_at)}</span>
                            </div>
                          </div>
                          <div className="campus-social-event-actions">
                            <button type="button" className={rsvp?.response === "interested" ? "is-active" : ""}
                              onClick={() => toggleEventRsvp(event.id, "interested")} disabled={busy}>
                              Interested
                            </button>
                            <button type="button" className={rsvp?.response === "attending" ? "is-active" : ""}
                              onClick={() => toggleEventRsvp(event.id, "attending")} disabled={busy}>
                              Going
                            </button>
                            {event.created_by === account?.id && (
                              <button type="button" onClick={() => deleteCampusEvent(event.id)} disabled={busy}>Delete</button>
                            )}
                          </div>
                        </article>
                        {index === 0 && (
                          <StudentAdBanner
                            placement="social_events"
                            studentStatus={studentData?.status}
                          />
                        )}
                      </Fragment>
                    );
                  })}
                </div>
              ) : (
                <>
                  <div className="campus-social-empty">
                    <h3>No upcoming events yet</h3>
                    <p>Create a campus event or check back later for new gatherings.</p>
                  </div>
                  {!eventsLoading && (
                    <StudentAdBanner
                      placement="social_events"
                      studentStatus={studentData?.status}
                    />
                  )}
                </>
              )}
            </section>
          )}

          {activeView === "communities" && (
            <>
              <div className="campus-social-feed-heading">
                <div><h2>Communities and groups</h2><p>Join conversations around your interests and campus life.</p></div>
                <button className="campus-social-primary" type="button" onClick={() => setShowCommunityForm(true)}>Create a community</button>
              </div>
              <label className="campus-social-search">
                <Ico name="search" size={17} />
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a community or club" />
              </label>
              {communityInvitations.length > 0 && (
                <section className="campus-social-community-invitations" aria-labelledby="community-invitations-heading">
                  <h3 id="community-invitations-heading">Invitations to join</h3>
                  {communityInvitations.map((invitation) => (
                    <div className="campus-social-community-invitation" key={invitation.invitation_id}>
                      <div>
                        <strong>{invitation.community_name}</strong>
                        <span>{invitation.community_kind === "club" ? "Club invitation" : "Community invitation"}</span>
                      </div>
                      <button type="button" onClick={() => respondToCommunityInvitation(invitation, true)} disabled={busy}>Accept</button>
                      <button type="button" onClick={() => respondToCommunityInvitation(invitation, false)} disabled={busy}>Decline</button>
                    </div>
                  ))}
                </section>
              )}
              {communityManagementLoading && visibleCommunities.some((community) => community.created_by === account?.id) && (
                <p className="campus-social-muted" role="status">Loading community management tools...</p>
              )}
              {communityManagementError && visibleCommunities.some((community) => community.created_by === account?.id) && (
                <p className="campus-social-community-management-error" role="status">
                  Community management requires migration 102. {communityManagementError}
                </p>
              )}
              <div className="campus-social-community-list">
                {visibleCommunities.map((community) => {
                  const membership = memberByCommunity.get(community.id);
                  const isOwner = community.created_by === account?.id;
                  const rolesForCommunity = communityRoles.filter((role) => role.community_id === community.id);
                  const communityApplications = communityRoleApplications.filter((application) =>
                    rolesForCommunity.some((role) => role.id === application.role_id),
                  );
                  const isManaging = communityManagementOpenId === community.id;
                  const pendingInvitations = communitySentInvitations.filter((invitation) =>
                    invitation.community_id === community.id,
                  );
                  const availableInvitees = communityInviteCandidates.filter((person) =>
                    person.user_id !== account?.id &&
                    !memberships.some((item) => item.community_id === community.id && item.user_id === person.user_id) &&
                    !communityRequests.some((item) => item.community_id === community.id && item.user_id === person.user_id) &&
                    !pendingInvitations.some((item) => item.invitee_id === person.user_id),
                  );
                  return (
                    <article className="campus-social-community" key={community.id}>
                      <div className="campus-social-community-mark">{community.kind === "club" ? "CL" : "CO"}</div>
                      <div className="campus-social-community-copy">
                        <div className="campus-social-community-meta">
                          <span>{community.kind === "club" ? "Club" : "Community"}</span>
                          <span>{community.visibility === "private" ? "Private" : "Public"}</span>
                        </div>
                        <h3>{community.name}</h3>
                        <p>{community.description || "A place for students to connect and share."}</p>
                      </div>
                      <div className="campus-social-community-actions">
                        {membership?.status === "accepted" || isOwner ? (
                          <button type="button" className="campus-social-follow is-following" onClick={() => !isOwner && leaveCommunity(community.id)} disabled={busy || isOwner}>Joined</button>
                        ) : membership?.status === "pending" ? (
                          <button type="button" className="campus-social-follow is-following" onClick={() => leaveCommunity(community.id)} disabled={busy}>Requested</button>
                        ) : (
                          <button type="button" className="campus-social-follow" onClick={() => joinCommunity(community)} disabled={busy}>{community.visibility === "private" ? "Request to join" : "Join"}</button>
                        )}
                        {(community.visibility === "public" || membership?.status === "accepted" || isOwner) && followButton("club", community.id, "Follow")}
                        {isOwner && communityRequests.filter((request) => request.community_id === community.id).length > 0 && (
                          <details className="campus-social-request-list">
                            <summary>Requests ({communityRequests.filter((request) => request.community_id === community.id).length})</summary>
                            {communityRequests.filter((request) => request.community_id === community.id).map((request) => (
                              <div className="campus-social-request" key={request.user_id}>
                                <span className="campus-social-name-with-badge">
                                  {request.display_name || "Student"}
                                  {socialAuthorById.get(request.user_id)?.is_verified
                                    && <StudentVerifiedBadge />}
                                </span>
                                <button type="button" onClick={() => reviewCommunityRequest(community.id, request.user_id, true)} disabled={busy}>Approve</button>
                                <button type="button" onClick={() => reviewCommunityRequest(community.id, request.user_id, false)} disabled={busy}>Decline</button>
                              </div>
                            ))}
                          </details>
                        )}
                        {isOwner && communityManagementAvailable && (
                          <button
                            type="button"
                            className="campus-social-community-manage-toggle"
                            aria-expanded={isManaging}
                            onClick={() => {
                              setCommunityManagementOpenId(isManaging ? "" : community.id);
                              setCommunityInviteSearch("");
                            }}
                          >
                            {isManaging ? "Close management" : "Manage community"}
                          </button>
                        )}
                      </div>
                      {rolesForCommunity.length > 0 && (
                        <section className="campus-social-community-roles" aria-label={`${community.name} roles`}>
                          <h4>Community roles</h4>
                          {rolesForCommunity.map((role) => {
                            const application = communityApplications.find((item) => item.role_id === role.id);
                            const isAcceptedMember = membership?.status === "accepted" || isOwner;
                            return (
                              <div className="campus-social-community-role" key={role.id}>
                                <div>
                                  <strong>{role.name}</strong>
                                  {role.description && <p>{role.description}</p>}
                                  {application && (
                                    <span className="campus-social-community-role-status">
                                      {application.status === "approved" ? "Role assigned"
                                        : application.status === "declined" ? "Application declined"
                                          : "Application pending"}
                                    </span>
                                  )}
                                </div>
                                {role.applications_open && !isOwner && isAcceptedMember && application?.status !== "pending" && application?.status !== "approved" && (
                                  <details className="campus-social-community-apply">
                                    <summary>Apply</summary>
                                    <label>
                                      Message (optional)
                                      <textarea
                                        maxLength={500}
                                        value={communityApplicationMessages[role.id] || ""}
                                        onChange={(event) => setCommunityApplicationMessages((current) => ({
                                          ...current,
                                          [role.id]: event.target.value,
                                        }))}
                                      />
                                    </label>
                                    <button type="button" onClick={() => applyForCommunityRole(role)} disabled={busy}>Send application</button>
                                  </details>
                                )}
                                {role.applications_open && !isAcceptedMember && (
                                  <span className="campus-social-community-role-status">Join the community to apply</span>
                                )}
                              </div>
                            );
                          })}
                        </section>
                      )}
                      {isOwner && isManaging && (
                        <section className="campus-social-community-management" aria-label={`Manage ${community.name}`}>
                          <button
                            type="button"
                            className="campus-social-community-back"
                            onClick={() => {
                              setCommunityManagementOpenId("");
                              setCommunityInviteSearch("");
                            }}
                          >
                            <IoArrowBack size={16} />
                            Back to community
                          </button>
                          <h4>Manage {community.name}</h4>
                          <div className="campus-social-community-management-section">
                            <h5>Invite students</h5>
                            <label className="campus-social-search">
                              <Ico name="search" size={17} />
                              <input
                                value={communityInviteSearch}
                                onChange={(event) => setCommunityInviteSearch(event.target.value)}
                                placeholder="Search discoverable students"
                              />
                            </label>
                            {pendingInvitations.length > 0 && (
                              <p className="campus-social-muted">Pending invitations: {pendingInvitations.length}</p>
                            )}
                            <div className="campus-social-community-invitees">
                              {availableInvitees.map((person) => (
                                <div className="campus-social-community-invitee" key={person.user_id}>
                                  <Avatar
                                    name={getUserDisplayName(person, "Campus student")}
                                    src={person.avatar_url}
                                    size="small"
                                  />
                                  <span>{getUserDisplayName(person, "Campus student")}</span>
                                  <button type="button" onClick={() => inviteCommunityMember(community.id, person)} disabled={busy}>Invite</button>
                                </div>
                              ))}
                              {communityInviteSearch.trim() && availableInvitees.length === 0 && (
                                <p className="campus-social-muted">No eligible students found.</p>
                              )}
                            </div>
                          </div>

                          <div className="campus-social-community-management-section">
                            <h5>Roles and applications</h5>
                            <form
                              className="campus-social-community-role-form"
                              onSubmit={(event) => createCommunityRole(event, community.id)}
                            >
                              <label>
                                Role name
                                <input
                                  required
                                  maxLength={60}
                                  value={communityRoleForm.name}
                                  onChange={(event) => setCommunityRoleForm((current) => ({
                                    ...current,
                                    name: event.target.value,
                                  }))}
                                />
                              </label>
                              <label>
                                Description
                                <textarea
                                  maxLength={280}
                                  value={communityRoleForm.description}
                                  onChange={(event) => setCommunityRoleForm((current) => ({
                                    ...current,
                                    description: event.target.value,
                                  }))}
                                />
                              </label>
                              <label className="campus-social-community-checkbox">
                                <input
                                  type="checkbox"
                                  checked={communityRoleForm.applicationsOpen}
                                  onChange={(event) => setCommunityRoleForm((current) => ({
                                    ...current,
                                    applicationsOpen: event.target.checked,
                                  }))}
                                />
                                Open this role for applications
                              </label>
                              <button type="submit" disabled={busy}>Create role</button>
                            </form>
                            {rolesForCommunity.map((role) => (
                              <div className="campus-social-community-role-admin" key={role.id}>
                                <span>{role.name}</span>
                                <button
                                  type="button"
                                  onClick={() => setCommunityRoleApplicationsOpen(role, !role.applications_open)}
                                  disabled={busy}
                                >
                                  {role.applications_open ? "Close applications" : "Open applications"}
                                </button>
                                <button type="button" onClick={() => deleteCommunityRole(role)} disabled={busy}>Delete role</button>
                              </div>
                            ))}
                            {communityManagedApplications
                              .filter((application) => rolesForCommunity.some((role) => role.id === application.role_id))
                              .map((application) => (
                                <div className="campus-social-community-application" key={application.application_id}>
                                  <Avatar name={application.display_name} src={application.avatar_url} size="small" />
                                  <div>
                                    <strong>{application.display_name}</strong>
                                    <span>{application.role_name} · {application.status}</span>
                                    {application.message && <p>{application.message}</p>}
                                  </div>
                                  {application.status === "pending" && (
                                    <>
                                      <button type="button" onClick={() => reviewCommunityRoleApplication(application, true)} disabled={busy}>Approve</button>
                                      <button type="button" onClick={() => reviewCommunityRoleApplication(application, false)} disabled={busy}>Decline</button>
                                    </>
                                  )}
                                </div>
                              ))}
                          </div>

                          <div className="campus-social-community-management-section">
                            <h5>Members ({communityManagedMembers.length})</h5>
                            {communityManagedMembers.map((member) => (
                              <div className="campus-social-community-member" key={member.user_id}>
                                <Avatar name={member.display_name} src={member.avatar_url} size="small" />
                                <span>{member.display_name}{member.role === "owner" ? " · Owner" : ""}</span>
                                {member.role === "member" && (
                                  <select
                                    aria-label={`Role for ${member.display_name}`}
                                    value={member.assigned_role_id || ""}
                                    onChange={(event) => assignCommunityRole(community.id, member.user_id, event.target.value)}
                                    disabled={busy}
                                  >
                                    <option value="">No assigned role</option>
                                    {rolesForCommunity.map((role) => (
                                      <option value={role.id} key={role.id}>{role.name}</option>
                                    ))}
                                  </select>
                                )}
                              </div>
                            ))}
                          </div>
                          <button
                            type="button"
                            className="campus-social-community-delete"
                            onClick={() => deleteCommunity(community)}
                            disabled={busy}
                          >
                            Delete community
                          </button>
                        </section>
                      )}
                      {isOwner && communityManagementLoading && !communityManagementAvailable && (
                        <p className="campus-social-muted" role="status">Loading management tools...</p>
                      )}
                    </article>
                  );
                })}
                {!discoveryLoading && visibleCommunities.length === 0 && <div className="campus-social-empty"><h3>No communities found</h3><p>Create one and invite students to join the conversation.</p></div>}
              </div>
            </>
          )}

        </main>

        <aside className="campus-social-aside">
          <section className="campus-social-aside-block">
            <div className="campus-social-aside-heading"><h2>Your network</h2><span>{followingIds.size}</span></div>
            {people.filter((person) => followingIds.has(person.user_id)).slice(0, 5).map((person) => (
              <button
                className="campus-social-following-person"
                key={person.user_id}
                type="button"
                onClick={() => openMemberProfile(person)}
              >
                <Avatar name={person.display_name} src={person.avatar_url} size="small" />
                <span className="campus-social-following-person-name">
                  <strong className="campus-social-name-with-badge">
                    {person.display_name}
                    {person.is_verified && <StudentVerifiedBadge />}
                  </strong>
                  <NameTags tags={person.name_tags || []} />
                </span>
              </button>
            ))}
            {followingIds.size === 0 && <p className="campus-social-muted">Connect with students to keep up with their campus updates.</p>}
            <button className="campus-social-aside-link" type="button" onClick={() => { setActiveView("discover"); setSearch(""); }}>Discover students</button>
          </section>
          <section className="campus-social-aside-block campus-social-campus-card">
            <span className="campus-social-campus-eyebrow">CAMPUS COMMUNITY</span>
            <h2>More than a feed.</h2>
            <p>A place to share ideas, celebrate progress, and discover what students are doing across Ghana.</p>
            <div className="campus-social-campus-stats">
              <span><strong>{people.length}</strong> students</span>
              <span><strong>{communities.length}</strong> groups</span>
            </div>
          </section>
        </aside>
      </div>}

      {!migrationRequired && (
        <>
          <nav className="campus-social-bottom-nav" aria-label="Social navigation">
            {SOCIAL_BOTTOM_NAV_ITEMS.map(([view, label, Icon]) => (
              <button
                className={[
                  activeView === view
                    || (view === "feed" && activeView === "trending")
                    || (view === "discover" && ["videos", "library", "events"].includes(activeView))
                    || (view === "profile" && activeView === "member-profile")
                    || (view === "social-profile" && activeView === "member-profile" && viewedMemberProfile?.user_id === account?.id)
                    ? "is-active" : "",
                  view === "create" ? "campus-social-bottom-create" : "",
                ].filter(Boolean).join(" ")}
                key={view}
                type="button"
                aria-label={view === "create" ? "Create a post" : label}
                aria-current={activeView === view || (view === "feed" && activeView === "trending")
                  || (view === "social-profile" && activeView === "member-profile" && viewedMemberProfile?.user_id === account?.id)
                  ? "page" : undefined}
                title={label}
                onClick={() => {
                  if (view === "create") {
                    setActiveView("feed");
                    setComposerOpen(true);
                    return;
                  }
                  if (view === "social-profile") {
                    openMemberProfile({ ...profile, user_id: account?.id });
                    setSearch("");
                    setComposerOpen(false);
                    return;
                  }
                  if (view === "profile") {
                    onOpenStudentProfile();
                    return;
                  }
                  setActiveView(view);
                  setSearch("");
                  setComposerOpen(false);
                }}
              >
                <Icon size={view === "create" ? 25 : 22} />
                <span>{label}</span>
              </button>
            ))}
          </nav>
        </>
      )}

      {mediaViewer && (
        <div className="campus-social-media-viewer" role="presentation" onClick={() => setMediaViewer(null)}>
          <section className="campus-social-media-viewer-content" role="dialog" aria-modal="true"
            aria-label={mediaViewer.type === "video" ? "Fullscreen video" : "Fullscreen photo"}
            onClick={(event) => event.stopPropagation()}>
            <button className="campus-social-media-viewer-close" type="button" aria-label="Close fullscreen media" onClick={() => setMediaViewer(null)}>×</button>
            {mediaViewer.type === "video"
              ? <video src={mediaViewer.url} controls autoPlay playsInline aria-label={mediaViewer.alt} />
              : <img src={mediaViewer.url} alt={mediaViewer.alt} />}
          </section>
        </div>
      )}

      {fullPost && (
        <div className="campus-social-full-post-backdrop" role="presentation" onClick={() => setFullPost(null)}>
          <section
            className="campus-social-full-post-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="campus-social-full-post-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="campus-social-full-post-header">
              <div>
                <span className="campus-social-kicker">CAMPUS DISCUSSION</span>
                <h2 id="campus-social-full-post-title">Full post</h2>
              </div>
              <button
                type="button"
                aria-label="Close full post"
                autoFocus
                onClick={() => setFullPost(null)}
              >
                ×
              </button>
            </header>
            <div className="campus-social-full-post-content">
              {renderPost(fullPost, true)}
            </div>
          </section>
        </div>
      )}

      {reactorPost && (
        <div className="campus-social-modal-backdrop" role="presentation" onClick={() => setReactorPost(null)}>
          <section className="campus-social-modal campus-social-roster-modal" role="dialog" aria-modal="true" aria-labelledby="campus-social-reactors-title" onClick={(event) => event.stopPropagation()}>
            <div className="campus-social-modal-head">
              <div><span className="campus-social-kicker">POST ACTIVITY</span><h2 id="campus-social-reactors-title">Reactions</h2></div>
              <button type="button" aria-label="Close reactions" onClick={() => setReactorPost(null)}>X</button>
            </div>
            {loadingReactors ? <p>Loading reactions...</p> : reactors.length ? (
              <div className="campus-social-reactor-list">
                {reactors.map((reactor) => (
                <button
                  className="campus-social-reactor"
                  key={reactor.user_id}
                  type="button"
                  onClick={() => openMemberProfile(reactor)}
                >
                  <Avatar name={reactor.display_name} src={reactor.avatar_url} />
                  <strong className="campus-social-name-with-badge">
                    {reactor.display_name}
                    {(reactor.is_verified || socialAuthorById.get(reactor.user_id)?.is_verified)
                      && <StudentVerifiedBadge />}
                  </strong>
                  <span>{REACTION_LABELS[reactor.reaction_type] || "Reacted"}</span>
                </button>
              ))}
              </div>
            ) : <p>No reactions yet.</p>}
          </section>
        </div>
      )}

      {deleteTarget && (
        <div className="campus-social-modal-backdrop" role="presentation" onClick={() => setDeleteTarget(null)}>
          <section className="campus-social-modal" role="alertdialog" aria-modal="true" aria-labelledby="campus-social-delete-title" onClick={(event) => event.stopPropagation()}>
            <div className="campus-social-modal-head">
              <div><span className="campus-social-kicker">{deleteTarget.delete_kind === "repost" ? "REMOVE RESHARE" : "REMOVE UPDATE"}</span><h2 id="campus-social-delete-title">{deleteTarget.delete_kind === "repost" ? "Remove this reshare?" : "Delete this post?"}</h2></div>
              <button type="button" aria-label="Close delete confirmation" onClick={() => setDeleteTarget(null)}>X</button>
            </div>
            <p>{deleteTarget.delete_kind === "repost" ? "This will remove the post from your reshares without affecting the original post." : "This will permanently remove the post, its media, and its reactions and comments."}</p>
            <div className="campus-social-modal-actions">
              <button type="button" onClick={() => setDeleteTarget(null)}>Cancel</button>
              <button className="campus-social-danger" type="button" onClick={deletePost} disabled={busy}>{deleteTarget.delete_kind === "repost" ? "Remove reshare" : "Delete post"}</button>
            </div>
          </section>
        </div>
      )}

      {reportTarget && (
        <div className="campus-social-modal-backdrop" role="presentation" onClick={() => !busy && setReportTarget(null)}>
          <form
            className="campus-social-modal campus-social-report-modal"
            onSubmit={submitPostReport}
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="campus-social-report-title"
          >
            <div className="campus-social-modal-head">
              <div><span className="campus-social-kicker">COMMUNITY SAFETY</span><h2 id="campus-social-report-title">Report this {reportTarget.type === "profile" ? "profile" : reportTarget.type === "comment" ? "comment" : "post"}</h2></div>
              <button type="button" aria-label="Close report dialog" onClick={() => setReportTarget(null)} disabled={busy}>X</button>
            </div>
            <p>
              {reportTarget.type === "profile" && reportTarget.displayName ? `${reportTarget.displayName} will not be told who submitted this report. ` : ""}
              Your report is private and will be sent to the moderation team.
            </p>
            <label>
              Reason
              <select value={reportCategory} onChange={(event) => setReportCategory(event.target.value)} disabled={busy}>
                <option value="spam">Spam or misleading content</option>
                <option value="harassment">Harassment or bullying</option>
                <option value="inappropriate">Inappropriate content</option>
                <option value="misinformation">False or harmful information</option>
                <option value="other">Something else</option>
              </select>
            </label>
            <label>
              Additional details (optional)
              <textarea maxLength={1000} value={reportDetails} onChange={(event) => setReportDetails(event.target.value)} placeholder="Tell the moderation team what they should review." disabled={busy} />
            </label>
            <div className="campus-social-modal-actions">
              <button type="button" onClick={() => setReportTarget(null)} disabled={busy}>Cancel</button>
              <button className="campus-social-primary" type="submit" disabled={busy}>{busy ? "Sending..." : "Submit report"}</button>
            </div>
          </form>
        </div>
      )}

      {networkListType && (
        <div
          className="campus-social-modal-backdrop campus-social-network-backdrop"
          role="presentation"
          onClick={() => setNetworkListType("")}
        >
          <section
            className="campus-social-modal campus-social-network-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="campus-social-network-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="campus-social-modal-head">
              <div>
                <span className="campus-social-kicker">STUDENT NETWORK</span>
                <h2 id="campus-social-network-title">
                  {networkListType === "followers" ? "Followers" : "Following"}
                </h2>
              </div>
              <button type="button" aria-label="Close network list" onClick={() => setNetworkListType("")}>
                <IoClose size={20} />
              </button>
            </div>
            <label className="campus-social-search">
              <Ico name="search" size={17} />
              <input
                autoFocus
                value={networkListSearch}
                onChange={(event) => setNetworkListSearch(event.target.value)}
                placeholder="Search students"
                aria-label={`Search ${networkListType}`}
              />
            </label>
            {networkListLoading ? (
              <p className="campus-social-network-message" role="status">Loading students...</p>
            ) : networkListError ? (
              <p className="campus-social-network-message is-error" role="alert">{networkListError}</p>
            ) : filteredNetworkListPeople.length ? (
              <div className="campus-social-network-list">
                {filteredNetworkListPeople.map((person) => (
                  <div className="campus-social-network-person" key={person.user_id}>
                    <button
                      type="button"
                      className="campus-social-network-profile"
                      onClick={() => {
                        setNetworkListType("");
                        openMemberProfile(person);
                      }}
                    >
                      <Avatar name={person.display_name} src={person.avatar_url} />
                      <span>
                        <strong className="campus-social-name-with-badge">
                          {person.display_name || "Campus student"}
                          {(person.is_verified || socialAuthorById.get(person.user_id)?.is_verified)
                            && <StudentVerifiedBadge />}
                        </strong>
                        <small>
                          {person.username ? `@${person.username}` : "Campus Ghana member"}
                          {followingIds.has(person.user_id) ? " · You follow" : ""}
                        </small>
                      </span>
                    </button>
                    {followButton("student", person.user_id, "Follow")}
                  </div>
                ))}
                {networkListPeople.length === 100 && (
                  <p className="campus-social-network-message">Showing the first 100 discoverable profiles.</p>
                )}
              </div>
            ) : (
              <p className="campus-social-network-message">
                {networkListSearch.trim()
                  ? "No students match your search."
                  : `No discoverable ${networkListType} yet.`}
              </p>
            )}
          </section>
        </div>
      )}

      {blockTarget && (
        <div
          className="campus-social-modal-backdrop"
          role="presentation"
          onClick={() => !busy && setBlockTarget(null)}
        >
          <section
            className="campus-social-modal"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="campus-social-block-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="campus-social-modal-head">
              <div>
                <span className="campus-social-kicker">COMMUNITY SAFETY</span>
                <h2 id="campus-social-block-title">Block this student?</h2>
              </div>
              <button type="button" aria-label="Close block confirmation" onClick={() => setBlockTarget(null)} disabled={busy}>
                <IoClose size={20} />
              </button>
            </div>
            <p>
              You won’t see {blockTarget.display_name || "this student"}’s Campus Social profile or posts, and they won’t see yours.
              You can unblock them later from Discover.
            </p>
            <div className="campus-social-modal-actions">
              <button type="button" onClick={() => setBlockTarget(null)} disabled={busy}>Cancel</button>
              <button className="campus-social-danger" type="button" onClick={() => toggleMemberBlock(blockTarget, true)} disabled={busy}>
                {busy ? "Blocking..." : "Block student"}
              </button>
            </div>
          </section>
        </div>
      )}

      {showCommunityForm && (
        <div className="campus-social-modal-backdrop" role="presentation" onClick={() => setShowCommunityForm(false)}>
          <form className="campus-social-modal" onSubmit={createCommunity} onClick={(event) => event.stopPropagation()}>
            <div className="campus-social-modal-head"><div><span className="campus-social-kicker">START A SPACE</span><h2>Create a community</h2></div><button type="button" aria-label="Close dialog" onClick={() => setShowCommunityForm(false)}>X</button></div>
            <label>Name<input required maxLength={80} value={communityForm.name} onChange={(event) => setCommunityForm((current) => ({ ...current, name: event.target.value }))} placeholder="Community name" /></label>
            <label>Description<textarea maxLength={600} value={communityForm.description} onChange={(event) => setCommunityForm((current) => ({ ...current, description: event.target.value }))} placeholder="What brings the group together?" /></label>
            <div className="campus-social-modal-row">
              <label>Space type<select value={communityForm.kind} onChange={(event) => setCommunityForm((current) => ({ ...current, kind: event.target.value }))}><option value="community">Community</option><option value="club">Club</option></select></label>
              <label>Access<select value={communityForm.visibility} onChange={(event) => setCommunityForm((current) => ({ ...current, visibility: event.target.value }))}><option value="public">Public</option><option value="private">Private</option></select></label>
            </div>
            <div className="campus-social-modal-actions"><button type="button" onClick={() => setShowCommunityForm(false)}>Cancel</button><button className="campus-social-primary" type="submit" disabled={busy}>Create community</button></div>
          </form>
        </div>
      )}
    </div>
  );
}