import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabaseClient.js";
import { getAdminUserProfileSaveError } from "../utils/adminUserProfileError.js";
import { getSupabaseFunctionErrorMessage } from "../utils/supabaseFunctionError.js";
import { StudentVerifiedBadge } from "./StudentVerifiedBadge.jsx";
import "./AdminUsersPage.css";

const PAGE_SIZE = 25;

const ROLE_OPTIONS = [
  ["", "All roles"],
  ["admin", "Admin"],
  ["super_admin", "Super admin"],
  ["school_admin", "School admin"],
  ["teacher", "Teacher"],
  ["staff", "Staff"],
  ["student", "Student"],
  ["parent", "Parent"],
];

const getUserName = (user) =>
  String(user?.display_name || user?.full_name || user?.email || "Unnamed user").trim();

const formatJoinDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat("en-GH", { dateStyle: "medium" }).format(date);
};

const getDirectoryError = (error) => {
  if (error?.code === "PGRST202" || /admin_list_user_profiles/i.test(error?.message || "")) {
    return "The user directory is not set up yet. Apply backend/supabase/migrations/100_admin_user_directory_analytics.sql and refresh.";
  }
  return error?.message || "The user directory could not be loaded.";
};

export default function AdminUsersPage() {
  const [users, setUsers] = useState([]);
  const [totalUsers, setTotalUsers] = useState(0);
  const [page, setPage] = useState(0);
  const [roleFilter, setRoleFilter] = useState("");
  const [accountFilter, setAccountFilter] = useState("active");
  const [searchInput, setSearchInput] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const [updatingUserId, setUpdatingUserId] = useState("");
  const [accountActionUserId, setAccountActionUserId] = useState("");
  const [editingUser, setEditingUser] = useState(null);
  const [editDraft, setEditDraft] = useState({});
  const [savingUserId, setSavingUserId] = useState("");
  const requestIdRef = useRef(0);

  const loadUsers = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setError("");
    try {
      if (!supabase) {
        throw new Error("The user directory requires a Supabase connection.");
      }
      const { data, error: loadError } = await supabase.rpc("admin_list_user_profiles", {
        p_search: searchTerm,
        p_role: roleFilter || null,
        p_limit: PAGE_SIZE,
        p_offset: page * PAGE_SIZE,
        p_status: accountFilter,
      });
      if (loadError) throw loadError;
      if (requestId !== requestIdRef.current) return;
      const rows = Array.isArray(data) ? data : [];
      setUsers(rows);
      setTotalUsers(Number(rows[0]?.total_count || 0));
      if (!rows.length && page > 0) setPage(0);
    } catch (loadError) {
      if (requestId === requestIdRef.current) {
        setError(getDirectoryError(loadError));
      }
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, [accountFilter, page, roleFilter, searchTerm]);

  useEffect(() => {
    void loadUsers();
    return () => {
      requestIdRef.current += 1;
    };
  }, [loadUsers]);

  const updateManualVerification = async (user) => {
    const nextValue = !user.is_manually_verified;
    setUpdatingUserId(user.id);
    setActionError("");
    setActionMessage("");
    try {
      const { data, error: updateError } = await supabase.rpc(
        "set_profile_manual_verification",
        { p_user_id: user.id, p_is_verified: nextValue },
      );
      if (updateError) throw updateError;
      if (data !== nextValue) {
        throw new Error("The verification service did not confirm the requested change.");
      }
      setActionMessage(
        `${getUserName(user)} was ${nextValue ? "manually verified" : "removed from manual verification"}.`,
      );
      await loadUsers();
    } catch (updateError) {
      setActionError(getDirectoryError(updateError));
    } finally {
      setUpdatingUserId("");
    }
  };

  const openEditor = (user) => {
    setEditingUser(user);
    setEditDraft({
      full_name: user.full_name || "",
      display_name: user.display_name || "",
      gender: user.gender || "",
      date_of_birth: user.date_of_birth ? String(user.date_of_birth).slice(0, 10) : "",
      contact_email: user.contact_email || "",
      personal_contact: user.personal_contact || "",
      home_address: user.home_address || "",
    });
    setActionError("");
  };

  const saveUserProfile = async (event) => {
    event.preventDefault();
    if (!editingUser) return;
    const changes = {
      full_name: editDraft.full_name.trim(),
      display_name: editDraft.display_name.trim(),
    };
    if (editingUser.has_student_record) {
      Object.assign(changes, {
        gender: editDraft.gender,
        date_of_birth: editDraft.date_of_birth,
        contact_email: editDraft.contact_email.trim(),
        personal_contact: editDraft.personal_contact.trim(),
        home_address: editDraft.home_address.trim(),
      });
    }

    setSavingUserId(editingUser.id);
    setActionError("");
    setActionMessage("");
    try {
      const { error: saveError } = await supabase.rpc("admin_update_user_profile", {
        p_user_id: editingUser.id,
        p_changes: changes,
      });
      if (saveError) throw saveError;
      setActionMessage(`${getUserName(editingUser)}'s profile was updated.`);
      setEditingUser(null);
      await loadUsers();
    } catch (saveError) {
      setActionError(getAdminUserProfileSaveError(saveError));
    } finally {
      setSavingUserId("");
    }
  };

  const updateAccountState = async (user, action) => {
    const actionLabel = {
      suspend: "suspended",
      archive: "archived",
      restore: "restored",
    }[action];
    if (action !== "restore" && !window.confirm(
      action === "archive"
        ? `Archive ${getUserName(user)}? They will lose sign-in access, and their account can be restored later.`
        : `Suspend ${getUserName(user)}? They will lose sign-in access until restored.`,
    )) return;

    setAccountActionUserId(user.id);
    setActionError("");
    setActionMessage("");
    try {
      const { data, error: stateError } = await supabase.functions.invoke(
        "admin-manage-user",
        { body: { userId: user.id, action } },
      );
      if (stateError) throw stateError;
      if (!data?.status) throw new Error("The account service did not confirm the requested change.");
      setActionMessage(data.sign_in_available === false
        ? action === "restore"
          ? `${getUserName(user)}'s profile was restored in the directory, but sign-in remains unavailable because no sign-in account exists.`
          : `${getUserName(user)}'s profile was ${actionLabel} in the directory. No sign-in account exists, so sign-in access was already unavailable.`
        : `${getUserName(user)}'s account was ${actionLabel}.`);
      await loadUsers();
    } catch (stateError) {
      setActionError(await getSupabaseFunctionErrorMessage(
        stateError,
        "The account status could not be updated.",
      ));
    } finally {
      setAccountActionUserId("");
    }
  };

  const submitSearch = (event) => {
    event.preventDefault();
    setPage(0);
    setSearchTerm(searchInput.trim());
  };

  const pageCount = Math.max(1, Math.ceil(totalUsers / PAGE_SIZE));

  return (
    <div className="admin-users-page fade-in">
      <header className="admin-users-header">
        <div>
          <p className="admin-users-eyebrow">ACCOUNT ADMINISTRATION</p>
          <h1>User directory</h1>
          <p>Review registered profiles, update portal-visible details, and manage verification and account access.</p>
        </div>
        <button type="button" className="admin-users-refresh" onClick={() => void loadUsers()} disabled={loading}>
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </header>

      <section className="admin-users-toolbar" aria-label="User directory filters">
        <form onSubmit={submitSearch}>
          <label>
            <span>Search users</span>
            <input
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Name, email, or role"
            />
          </label>
          <button type="submit" disabled={loading}>Search</button>
        </form>
        <label>
          <span>Role</span>
          <select
            value={roleFilter}
            onChange={(event) => {
              setPage(0);
              setRoleFilter(event.target.value);
            }}
          >
            {ROLE_OPTIONS.map(([value, label]) => (
              <option value={value} key={value || "all"}>{label}</option>
            ))}
          </select>
        </label>
        <label>
          <span>Account status</span>
          <select
            value={accountFilter}
            onChange={(event) => {
              setPage(0);
              setAccountFilter(event.target.value);
            }}
          >
            <option value="active">Active accounts</option>
            <option value="suspended">Suspended</option>
            <option value="archived">Archived</option>
            <option value="all">All accounts</option>
          </select>
        </label>
        <p className="admin-users-count" role="status">
          {totalUsers.toLocaleString("en-GH")} {totalUsers === 1 ? "user" : "users"}
        </p>
      </section>

      {actionMessage && <p className="admin-users-message" role="status">{actionMessage}</p>}
      {actionError && <p className="admin-users-error" role="alert">{actionError}</p>}
      {error && <p className="admin-users-error" role="alert">{error}</p>}

      <section className="admin-users-table-wrap" aria-label="Registered users">
        {loading && !users.length ? (
          <p className="admin-users-empty" role="status">Loading users…</p>
        ) : error ? (
          <p className="admin-users-empty">User records are unavailable until the issue above is resolved.</p>
        ) : !users.length ? (
          <p className="admin-users-empty">No users match these filters.</p>
        ) : (
          <table className="admin-users-table">
            <thead>
              <tr>
                <th scope="col">User</th>
                <th scope="col">Role</th>
                <th scope="col">Joined</th>
                <th scope="col">Verification</th>
                <th scope="col">Account status</th>
                <th scope="col"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td data-label="User">
                    <strong className="admin-users-name">
                      <span className="admin-users-avatar" data-initials={getUserName(user).slice(0, 1).toUpperCase()}>
                        {user.photo_url && <img src={user.photo_url} alt="" />}
                      </span>
                      <span>{getUserName(user)}</span>
                      {user.is_verified && <StudentVerifiedBadge />}
                    </strong>
                    <span className="admin-users-email">{user.email || "No email recorded"}</span>
                  </td>
                  <td data-label="Role">
                    <span className="admin-users-role">{String(user.role || "student").replace(/_/g, " ")}</span>
                  </td>
                  <td data-label="Joined">{formatJoinDate(user.created_at)}</td>
                  <td data-label="Verification">
                    <span className={`admin-users-verification${user.is_verified ? " is-verified" : ""}`}>
                      {user.is_manually_verified
                        ? "Manually verified"
                        : user.has_approved_application
                          ? "Application approved"
                          : "Not verified"}
                    </span>
                  </td>
                  <td data-label="Account status">
                    <span className={`admin-users-status${user.account_status !== "active" ? " is-inactive" : ""}`}>
                      {user.account_status || "active"}
                    </span>
                  </td>
                  <td data-label="Action">
                    {["admin", "super_admin"].includes(user.role) ? (
                      <span className="admin-users-protected">Protected administrator account</span>
                    ) : (
                    <div className="admin-users-actions">
                      <button
                        type="button"
                        className="admin-users-verify"
                        onClick={() => openEditor(user)}
                        disabled={savingUserId === user.id || accountActionUserId === user.id}
                      >
                        Edit profile
                      </button>
                      <button
                        type="button"
                        className="admin-users-verify"
                        onClick={() => void updateManualVerification(user)}
                        disabled={updatingUserId === user.id || accountActionUserId === user.id || user.account_status !== "active" || (user.student_status === "suspended" && !user.is_manually_verified)}
                      >
                        {updatingUserId === user.id
                          ? "Saving…"
                          : user.is_manually_verified
                            ? "Remove verification"
                            : "Verify"}
                      </button>
                      {user.account_status === "archived" || user.account_status === "suspended" ? (
                        <button
                          type="button"
                          className="admin-users-verify"
                          onClick={() => void updateAccountState(user, "restore")}
                          disabled={accountActionUserId === user.id}
                        >
                          {accountActionUserId === user.id ? "Saving…" : "Restore access"}
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="admin-users-verify"
                            onClick={() => void updateAccountState(user, "suspend")}
                            disabled={accountActionUserId === user.id}
                          >
                            {accountActionUserId === user.id ? "Saving…" : "Suspend"}
                          </button>
                          <button
                            type="button"
                            className="admin-users-archive"
                            onClick={() => void updateAccountState(user, "archive")}
                            disabled={accountActionUserId === user.id}
                          >
                            {accountActionUserId === user.id ? "Saving…" : "Archive"}
                          </button>
                        </>
                      )}
                    </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <footer className="admin-users-pagination">
        <span>
          {totalUsers
            ? `Page ${page + 1} of ${pageCount}`
            : "No results"}
        </span>
        <div>
          <button type="button" onClick={() => setPage((current) => Math.max(0, current - 1))} disabled={loading || page === 0}>
            Previous
          </button>
          <button type="button" onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))} disabled={loading || page >= pageCount - 1}>
            Next
          </button>
        </div>
      </footer>
      {editingUser && (
        <div className="admin-users-modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !savingUserId) setEditingUser(null);
        }}>
          <section className="admin-users-editor" role="dialog" aria-modal="true" aria-labelledby="admin-user-editor-title">
            <header>
              <div>
                <p className="admin-users-eyebrow">USER PROFILE</p>
                <h2 id="admin-user-editor-title">Edit {getUserName(editingUser)}</h2>
              </div>
              <button type="button" className="admin-users-editor-close" onClick={() => setEditingUser(null)} disabled={Boolean(savingUserId)} aria-label="Close profile editor">×</button>
            </header>
            <div className="admin-users-editor-user">
              <span className="admin-users-avatar admin-users-avatar-large" data-initials={getUserName(editingUser).slice(0, 1).toUpperCase()}>
                {editingUser.photo_url && <img src={editingUser.photo_url} alt="" />}
              </span>
              <span>{editingUser.email || "No email recorded"}</span>
            </div>
            <form onSubmit={saveUserProfile}>
              <label>
                <span>Full name</span>
                <input maxLength={180} value={editDraft.full_name} onChange={(event) => setEditDraft((draft) => ({ ...draft, full_name: event.target.value }))} />
              </label>
              <label>
                <span>Display name</span>
                <input maxLength={32} value={editDraft.display_name} onChange={(event) => setEditDraft((draft) => ({ ...draft, display_name: event.target.value }))} />
              </label>
              {editingUser.has_student_record && (
                <>
                  <label>
                    <span>Gender</span>
                    <select value={editDraft.gender} onChange={(event) => setEditDraft((draft) => ({ ...draft, gender: event.target.value }))}>
                      <option value="">Not specified</option>
                      {editDraft.gender && !["Female", "Male", "Other"].includes(editDraft.gender) && (
                        <option value={editDraft.gender}>{editDraft.gender}</option>
                      )}
                      <option value="Female">Female</option>
                      <option value="Male">Male</option>
                      <option value="Other">Other</option>
                    </select>
                  </label>
                  <label>
                    <span>Date of birth</span>
                    <input type="date" value={editDraft.date_of_birth} onChange={(event) => setEditDraft((draft) => ({ ...draft, date_of_birth: event.target.value }))} />
                  </label>
                  <label>
                    <span>Contact email</span>
                    <input type="email" maxLength={254} value={editDraft.contact_email} onChange={(event) => setEditDraft((draft) => ({ ...draft, contact_email: event.target.value }))} />
                  </label>
                  <label>
                    <span>Phone number</span>
                    <input type="tel" maxLength={16} value={editDraft.personal_contact} onChange={(event) => setEditDraft((draft) => ({ ...draft, personal_contact: event.target.value }))} />
                  </label>
                  <label>
                    <span>Home address</span>
                    <textarea maxLength={1000} rows={3} value={editDraft.home_address} onChange={(event) => setEditDraft((draft) => ({ ...draft, home_address: event.target.value }))} />
                  </label>
                </>
              )}
              {actionError && <p className="admin-users-error" role="alert">{actionError}</p>}
              <footer>
                <button type="button" onClick={() => setEditingUser(null)} disabled={Boolean(savingUserId)}>Cancel</button>
                <button type="submit" disabled={savingUserId === editingUser.id}>{savingUserId === editingUser.id ? "Saving…" : "Save profile"}</button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
