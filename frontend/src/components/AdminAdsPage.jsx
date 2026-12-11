import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabaseClient.js";
import {
  getCampaignImageError,
  getAdCampaignStatus,
  getCampaignPlacements,
  isValidHttpsUrl,
} from "../utils/adCampaigns.js";
import { Ico } from "./Ico.jsx";
import "./AdminAdsPage.css";

const CAMPAIGN_COLUMNS = "id,title,body,image_url,destination_url,placement,placements,starts_at,ends_at,status,created_at";
const CAMPAIGN_IMAGE_BUCKET = "ad-campaign-images";
const CAMPAIGN_PLACEMENTS = [
  { value: "student_dashboard", label: "Student dashboard" },
  { value: "social_feed", label: "Campus Social feed" },
  { value: "social_events", label: "Campus Social events & opportunities" },
];
const CAMPAIGN_IMAGE_EXTENSIONS = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

const toLocalDateTimeValue = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
};

const createEmptyForm = () => ({
  title: "",
  body: "",
  imageUrl: "",
  destinationUrl: "",
  placements: ["student_dashboard"],
  reachTarget: "1000",
  costGhs: "0",
  startsAt: toLocalDateTimeValue(new Date()),
  endsAt: "",
});

const formatCampaignCost = (value) => new Intl.NumberFormat("en-GH", {
  style: "currency",
  currency: "GHS",
}).format(Number(value) || 0);

const getPlacementLabel = (placements) => {
  const selectedPlacements = Array.isArray(placements) ? placements : [placements];
  return selectedPlacements
    .map((placement) =>
      CAMPAIGN_PLACEMENTS.find((option) => option.value === placement)?.label || placement,
    )
    .filter(Boolean)
    .join(", ");
};

const formatDateTime = (value) => {
  if (!value) return "No end date";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Invalid date" : date.toLocaleString();
};

function getUploadedCampaignImagePath(imageUrl) {
  if (!supabase || !imageUrl) return "";
  try {
    const marker = "campaign-image-marker";
    const bucketUrl = new URL(
      supabase.storage.from(CAMPAIGN_IMAGE_BUCKET).getPublicUrl(marker).data.publicUrl,
    );
    const candidateUrl = new URL(imageUrl);
    const markerSuffix = `/${marker}`;
    if (
      candidateUrl.origin !== bucketUrl.origin ||
      !bucketUrl.pathname.endsWith(markerSuffix)
    ) {
      return "";
    }

    const prefix = bucketUrl.pathname.slice(0, -marker.length);
    if (!candidateUrl.pathname.startsWith(prefix)) return "";
    const path = decodeURIComponent(candidateUrl.pathname.slice(prefix.length));
    return /^[a-f0-9-]+\.(?:jpg|png|webp|gif)$/i.test(path) ? path : "";
  } catch {
    return "";
  }
}

export default function AdminAdsPage() {
  const [campaigns, setCampaigns] = useState([]);
  const [form, setForm] = useState(createEmptyForm);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState("");
  const [originalImageUrl, setOriginalImageUrl] = useState("");
  const [editingId, setEditingId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyCampaignId, setBusyCampaignId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const imageInputRef = useRef(null);
  const campaignReachTotal = campaigns.reduce(
    (total, campaign) => total + Number(campaign.reached_count || 0),
    0,
  );
  const campaignCostTotal = campaigns.reduce(
    (total, campaign) => total + Number(campaign.cost_ghs || 0),
    0,
  );
  const liveCampaignCount = campaigns.filter(
    (campaign) => getAdCampaignStatus(campaign) === "Live",
  ).length;

  useEffect(() => {
    if (!imageFile) {
      setImagePreviewUrl("");
      return undefined;
    }
    const previewUrl = URL.createObjectURL(imageFile);
    setImagePreviewUrl(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [imageFile]);

  const loadCampaigns = useCallback(async () => {
    if (!supabase) {
      setError("Ads require a configured Supabase connection.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");
    try {
      const [campaignResult, metricsResult] = await Promise.all([
        supabase
          .from("ad_campaigns")
          .select(CAMPAIGN_COLUMNS)
          .order("created_at", { ascending: false }),
        supabase.rpc("get_admin_ad_campaign_metrics"),
      ]);
      const queryError = campaignResult.error || metricsResult.error;
      if (queryError) {
        setError(`Ad campaigns could not be loaded: ${queryError.message}`);
        return;
      }
      const metricsById = new Map(
        (metricsResult.data || []).map((metrics) => [metrics.campaign_id, metrics]),
      );
      setCampaigns((campaignResult.data || []).map((campaign) => ({
        ...campaign,
        ...(metricsById.get(campaign.id) || {}),
      })));
    } catch (loadError) {
      console.error("Could not load ad campaigns:", loadError);
      setError(
        loadError instanceof Error
          ? `Ad campaigns could not be loaded: ${loadError.message}`
          : "Ad campaigns could not be loaded.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCampaigns();
  }, [loadCampaigns]);

  const updateForm = (event) => {
    const { name, value } = event.target;
    setError("");
    setNotice("");
    setForm((current) => ({ ...current, [name]: value }));
  };

  const togglePlacement = (placement) => {
    setError("");
    setNotice("");
    setForm((current) => ({
      ...current,
      placements: current.placements.includes(placement)
        ? current.placements.filter((selected) => selected !== placement)
        : [...current.placements, placement],
    }));
  };

  const resetForm = () => {
    setForm(createEmptyForm());
    setImageFile(null);
    setOriginalImageUrl("");
    if (imageInputRef.current) imageInputRef.current.value = "";
    setEditingId("");
    setError("");
    setNotice("");
  };

  const updateImageFile = (event) => {
    const file = event.target.files?.[0] || null;
    const imageError = getCampaignImageError(file);
    if (imageError) {
      setImageFile(null);
      event.target.value = "";
      setError(imageError);
      setNotice("");
      return;
    }
    setImageFile(file);
    setError("");
    setNotice("");
  };

  const removeUploadedCampaignImage = async (path) => {
    if (!path || !supabase) return "";
    try {
      const { error: cleanupError } = await supabase.storage
        .from(CAMPAIGN_IMAGE_BUCKET)
        .remove([path]);
      if (cleanupError) throw cleanupError;
      return "";
    } catch (cleanupError) {
      console.error("Could not remove a campaign image:", cleanupError);
      return cleanupError instanceof Error
        ? cleanupError.message
        : "The image could not be removed.";
    }
  };

  const saveCampaign = async (status) => {
    if (!supabase) {
      setError("Ads require a configured Supabase connection.");
      return;
    }
    const title = form.title.trim();
    const body = form.body.trim();
    const imageUrl = form.imageUrl.trim();
    const destinationUrl = form.destinationUrl.trim();
    const reachTarget = Number(form.reachTarget);
    const costGhs = Number(form.costGhs);
    const startsAt = new Date(form.startsAt);
    const endsAt = form.endsAt ? new Date(form.endsAt) : null;

    if (title.length < 2 || title.length > 100) {
      setError("Enter a headline between 2 and 100 characters.");
      return;
    }
    if (body.length < 2 || body.length > 500) {
      setError("Enter ad copy between 2 and 500 characters.");
      return;
    }
    if (!imageFile && imageUrl && !isValidHttpsUrl(imageUrl)) {
      setError("Use a valid HTTPS URL for the image.");
      return;
    }
    const imageError = getCampaignImageError(imageFile);
    if (imageError) {
      setError(imageError);
      return;
    }
    if (!isValidHttpsUrl(destinationUrl)) {
      setError("Enter a valid HTTPS destination link.");
      return;
    }
    if (
      !Array.isArray(form.placements) ||
      form.placements.length === 0 ||
      new Set(form.placements).size !== form.placements.length ||
      !form.placements.every((selected) =>
        CAMPAIGN_PLACEMENTS.some((option) => option.value === selected),
      )
    ) {
      setError("Choose at least one valid ad destination.");
      return;
    }
    if (!Number.isSafeInteger(reachTarget) || reachTarget < 1 || reachTarget > 2147483647) {
      setError("Enter a reach target between 1 and 2,147,483,647 students.");
      return;
    }
    const currentReach = Number(
      campaigns.find((campaign) => campaign.id === editingId)?.reached_count || 0,
    );
    if (status === "active" && reachTarget <= currentReach) {
      setError("Raise the reach target above the current reach before launching this campaign.");
      return;
    }
    if (
      !/^\d{1,10}(?:\.\d{1,2})?$/.test(form.costGhs.trim()) ||
      !Number.isFinite(costGhs) ||
      costGhs < 0 ||
      costGhs > 9999999999.99
    ) {
      setError("Enter a campaign cost from GHS 0 to GHS 9,999,999,999.99.");
      return;
    }
    if (Number.isNaN(startsAt.getTime())) {
      setError("Choose a valid campaign start date and time.");
      return;
    }
    if (endsAt && (
      Number.isNaN(endsAt.getTime()) ||
      endsAt.getTime() <= startsAt.getTime()
    )) {
      setError("The end date must be later than the start date.");
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");
    let uploadedImagePath = "";
    const oldImagePath = editingId
      ? getUploadedCampaignImagePath(originalImageUrl)
      : "";

    try {
      let savedImageUrl = imageUrl || null;
      if (imageFile) {
        const extension = CAMPAIGN_IMAGE_EXTENSIONS[imageFile.type];
        uploadedImagePath = `${globalThis.crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await supabase.storage
          .from(CAMPAIGN_IMAGE_BUCKET)
          .upload(uploadedImagePath, imageFile, {
            cacheControl: "31536000",
            contentType: imageFile.type,
            upsert: false,
          });
        if (uploadError) throw uploadError;
        savedImageUrl = supabase.storage
          .from(CAMPAIGN_IMAGE_BUCKET)
          .getPublicUrl(uploadedImagePath)
          .data.publicUrl;
        if (!isValidHttpsUrl(savedImageUrl)) {
          throw new Error("Campaign image storage returned an invalid URL.");
        }
      }

      const values = {
        title,
        body,
        image_url: savedImageUrl,
        destination_url: destinationUrl,
        placement: form.placements[0],
        placements: form.placements,
        reach_target: reachTarget,
        cost_ghs: Number(costGhs.toFixed(2)),
        starts_at: startsAt.toISOString(),
        ends_at: endsAt ? endsAt.toISOString() : null,
        status,
      };
      const result = editingId
        ? await supabase
          .from("ad_campaigns")
          .update(values)
          .eq("id", editingId)
        : await supabase
          .from("ad_campaigns")
          .insert(values);
      if (result.error) {
        const cleanupError = await removeUploadedCampaignImage(uploadedImagePath);
        setError(
          `The campaign could not be saved: ${result.error.message}` +
          (cleanupError ? ` The uploaded image could not be cleaned up: ${cleanupError}` : ""),
        );
        return;
      }
      const noticeText = status === "active" ? "Campaign launched." : "Draft saved.";
      const cleanupError = oldImagePath && savedImageUrl !== originalImageUrl
        ? await removeUploadedCampaignImage(oldImagePath)
        : "";
      resetForm();
      await loadCampaigns();
      setNotice(noticeText);
      if (cleanupError) {
        setError(`Campaign saved, but the previous image could not be removed: ${cleanupError}`);
      }
    } catch (saveError) {
      console.error("Could not save ad campaign:", saveError);
      const cleanupError = await removeUploadedCampaignImage(uploadedImagePath);
      setError(
        saveError instanceof Error
          ? `The campaign could not be saved: ${saveError.message}` +
            (cleanupError ? ` The uploaded image could not be cleaned up: ${cleanupError}` : "")
          : `The campaign could not be saved.` +
            (cleanupError ? ` The uploaded image could not be cleaned up: ${cleanupError}` : ""),
      );
    } finally {
      setSaving(false);
    }
  };

  const editCampaign = (campaign) => {
    setEditingId(campaign.id);
    setImageFile(null);
    setOriginalImageUrl(campaign.image_url || "");
    if (imageInputRef.current) imageInputRef.current.value = "";
    const placements = getCampaignPlacements(campaign)
      .filter((selected) =>
        CAMPAIGN_PLACEMENTS.some((option) => option.value === selected),
      );
    setForm({
      title: campaign.title || "",
      body: campaign.body || "",
      imageUrl: campaign.image_url || "",
      destinationUrl: campaign.destination_url || "",
      placements: placements.length ? placements : ["student_dashboard"],
      reachTarget: String(campaign.reach_target || 1000),
      costGhs: Number(campaign.cost_ghs || 0).toFixed(2),
      startsAt: toLocalDateTimeValue(campaign.starts_at),
      endsAt: toLocalDateTimeValue(campaign.ends_at),
    });
    setError("");
    setNotice("");
    document.getElementById("admin-ads-form")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  const updateCampaignStatus = async (campaign) => {
    if (!supabase) {
      setError("Ads require a configured Supabase connection.");
      return;
    }
    const status = campaign.status === "active" ? "paused" : "active";
    setBusyCampaignId(campaign.id);
    setError("");
    setNotice("");
    try {
      const { error: updateError } = await supabase
        .from("ad_campaigns")
        .update({ status })
        .eq("id", campaign.id);
      if (updateError) {
        setError(`The campaign status could not be changed: ${updateError.message}`);
        return;
      }
      setNotice(status === "active" ? "Campaign resumed." : "Campaign paused.");
      await loadCampaigns();
    } catch (statusError) {
      console.error("Could not update ad campaign status:", statusError);
      setError(
        statusError instanceof Error
          ? `The campaign status could not be changed: ${statusError.message}`
          : "The campaign status could not be changed.",
      );
    } finally {
      setBusyCampaignId("");
    }
  };

  const deleteCampaign = async (campaign) => {
    if (!supabase || !window.confirm(`Delete "${campaign.title}"? This cannot be undone.`)) {
      return;
    }
    setBusyCampaignId(campaign.id);
    setError("");
    setNotice("");
    try {
      const { error: deleteError } = await supabase
        .from("ad_campaigns")
        .delete()
        .eq("id", campaign.id);
      if (deleteError) {
        setError(`The campaign could not be deleted: ${deleteError.message}`);
        return;
      }
      if (editingId === campaign.id) resetForm();
      const cleanupError = await removeUploadedCampaignImage(
        getUploadedCampaignImagePath(campaign.image_url),
      );
      await loadCampaigns();
      setNotice("Campaign deleted.");
      if (cleanupError) {
        setError(`Campaign deleted, but its image could not be removed: ${cleanupError}`);
      }
    } catch (deleteError) {
      console.error("Could not delete ad campaign:", deleteError);
      setError(
        deleteError instanceof Error
          ? `The campaign could not be deleted: ${deleteError.message}`
          : "The campaign could not be deleted.",
      );
    } finally {
      setBusyCampaignId("");
    }
  };

  return (
    <div className="fade-in admin-ads-page">
      <header className="page-header admin-ads-header">
        <div className="admin-ads-header-copy">
          <span className="admin-ads-eyebrow">MARKETING WORKSPACE</span>
          <h1 className="page-title">Ads &amp; Campaigns</h1>
          <p className="page-sub">
            Create and monitor sponsored campaigns across student destinations.
          </p>
        </div>
        <div className="admin-ads-header-badge">
          <span className="admin-ads-header-icon"><Ico name="megaphone" size={19} /></span>
          <span>Student campaign management</span>
        </div>
      </header>

      <section className="admin-ads-overview" aria-label="Campaign overview">
        <article className="admin-ads-overview-card">
          <span className="admin-ads-overview-icon"><Ico name="megaphone" size={19} /></span>
          <div>
            <span className="admin-ads-overview-label">Campaigns</span>
            <strong>{loading ? "—" : campaigns.length.toLocaleString()}</strong>
            <small>Created and scheduled</small>
          </div>
        </article>
        <article className="admin-ads-overview-card">
          <span className="admin-ads-overview-icon is-live"><Ico name="eye" size={19} /></span>
          <div>
            <span className="admin-ads-overview-label">Live now</span>
            <strong>{loading ? "—" : liveCampaignCount.toLocaleString()}</strong>
            <small>Delivering to students</small>
          </div>
        </article>
        <article className="admin-ads-overview-card">
          <span className="admin-ads-overview-icon is-reach"><Ico name="students" size={19} /></span>
          <div>
            <span className="admin-ads-overview-label">Campaign reach</span>
            <strong>{loading ? "—" : campaignReachTotal.toLocaleString()}</strong>
            <small>Unique reach across campaigns</small>
          </div>
        </article>
        <article className="admin-ads-overview-card">
          <span className="admin-ads-overview-icon is-cost"><Ico name="finance" size={19} /></span>
          <div>
            <span className="admin-ads-overview-label">Recorded cost</span>
            <strong>{loading ? "—" : formatCampaignCost(campaignCostTotal)}</strong>
            <small>Manual GHS tracking</small>
          </div>
        </article>
      </section>

      <section className="card card-padded admin-ads-editor" id="admin-ads-form">
        <div className="admin-ads-section-heading">
          <div>
            <span className="admin-ads-kicker">CAMPAIGN BUILDER</span>
            <h2>{editingId ? "Edit campaign" : "Create a campaign"}</h2>
            <p>Reach counts each eligible student once after the ad is at least half visible for one second. Reaching the target pauses delivery. Campaign cost is recorded in GHS only; no payment is charged.</p>
          </div>
        </div>
        {error && <div className="alert alert-danger" role="alert">{error}</div>}
        {notice && <div className="alert alert-success" role="status">{notice}</div>}

        <form
          className="admin-ads-form"
          onSubmit={(event) => {
            event.preventDefault();
            void saveCampaign("active");
          }}
        >
          <label className="admin-ads-field">
            <span>Headline</span>
            <input
              name="title"
              value={form.title}
              onChange={updateForm}
              maxLength={100}
              required
            />
          </label>
          <label className="admin-ads-field admin-ads-field-wide">
            <span>Ad copy</span>
            <textarea
              name="body"
              value={form.body}
              onChange={updateForm}
              maxLength={500}
              rows={3}
              required
            />
          </label>
          <fieldset className="admin-ads-placement-field admin-ads-field-wide">
            <legend>Ad destinations</legend>
            <div className="admin-ads-placement-options">
              {CAMPAIGN_PLACEMENTS.map((placement) => (
                <label
                  className={`admin-ads-placement-option${form.placements.includes(placement.value) ? " is-selected" : ""}`}
                  key={placement.value}
                >
                  <input
                    type="checkbox"
                    checked={form.placements.includes(placement.value)}
                    onChange={() => togglePlacement(placement.value)}
                  />
                  <span>{placement.label}</span>
                </label>
              ))}
            </div>
            <small>Select every location where this campaign should appear.</small>
          </fieldset>
          <label className="admin-ads-field">
            <span>Reach target <small>(unique students)</small></span>
            <input
              name="reachTarget"
              type="number"
              min="1"
              max="2147483647"
              step="1"
              value={form.reachTarget}
              onChange={updateForm}
              required
            />
          </label>
          <label className="admin-ads-field">
            <span>Campaign cost <small>(GHS; manual record only)</small></span>
            <input
              name="costGhs"
              type="number"
              min="0"
              max="9999999999.99"
              step="0.01"
              value={form.costGhs}
              onChange={updateForm}
              required
            />
          </label>
          <label className="admin-ads-field admin-ads-field-wide">
            <span>Image URL <small>(optional, HTTPS; use a URL or upload an image)</small></span>
            <input
              name="imageUrl"
              type="url"
              value={form.imageUrl}
              onChange={updateForm}
              placeholder="https://example.com/ad-image.jpg"
              maxLength={2048}
            />
          </label>
          <label className="admin-ads-field admin-ads-field-wide">
            <span>Upload campaign image <small>(JPG, PNG, WebP, or GIF; up to 5 MB)</small></span>
            <input
              ref={imageInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={updateImageFile}
              disabled={saving}
            />
          </label>
          {(imagePreviewUrl || isValidHttpsUrl(form.imageUrl)) && (
            <div className="admin-ads-image-preview admin-ads-field-wide">
              <img
                src={imagePreviewUrl || form.imageUrl}
                alt="Campaign image preview"
              />
              <button
                className="btn btn-outline"
                type="button"
                onClick={() => {
                  setImageFile(null);
                  setForm((current) => ({ ...current, imageUrl: "" }));
                  if (imageInputRef.current) imageInputRef.current.value = "";
                }}
                disabled={saving}
              >
                Remove image
              </button>
            </div>
          )}
          <label className="admin-ads-field admin-ads-field-wide">
            <span>Destination link <small>(HTTPS)</small></span>
            <input
              name="destinationUrl"
              type="url"
              value={form.destinationUrl}
              onChange={updateForm}
              placeholder="https://example.com"
              maxLength={2048}
              required
            />
          </label>
          <label className="admin-ads-field">
            <span>Start date and time</span>
            <input
              name="startsAt"
              type="datetime-local"
              value={form.startsAt}
              onChange={updateForm}
              required
            />
          </label>
          <label className="admin-ads-field">
            <span>End date and time <small>(optional)</small></span>
            <input
              name="endsAt"
              type="datetime-local"
              value={form.endsAt}
              onChange={updateForm}
            />
          </label>
          <div className="admin-ads-form-actions admin-ads-field-wide">
            <button className="btn btn-blue" type="submit" disabled={saving}>
              {saving ? "Saving..." : editingId ? "Save and launch" : "Launch campaign"}
            </button>
            <button
              className="btn btn-outline"
              type="button"
              onClick={() => void saveCampaign("draft")}
              disabled={saving}
            >
              Save as draft
            </button>
            {editingId && (
              <button
                className="btn btn-outline"
                type="button"
                onClick={resetForm}
                disabled={saving}
              >
                Cancel edit
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="admin-ads-campaign-list" aria-labelledby="admin-ads-list-heading">
        <div className="admin-ads-section-heading">
          <div>
            <span className="admin-ads-kicker">DELIVERY OVERVIEW</span>
            <h2 id="admin-ads-list-heading">Campaigns</h2>
            <p>{campaigns.length} {campaigns.length === 1 ? "campaign" : "campaigns"}</p>
          </div>
          <button
            className="btn btn-outline"
            type="button"
            onClick={() => void loadCampaigns()}
            disabled={loading}
          >
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
        {loading && !campaigns.length ? (
          <div className="card card-padded" role="status">Loading ad campaigns...</div>
        ) : campaigns.length ? (
          <div className="admin-ads-list">
            {campaigns.map((campaign) => {
              const status = getAdCampaignStatus(campaign);
              const busy = busyCampaignId === campaign.id || saving;
              const reachTarget = Number(campaign.reach_target || 0);
              const reachedCount = Number(campaign.reached_count || 0);
              const reachProgress = reachTarget > 0
                ? Math.min(100, (reachedCount / reachTarget) * 100)
                : 0;
              return (
                <article
                  className={`card admin-ads-campaign${campaign.image_url ? " has-image" : ""}`}
                  key={campaign.id}
                >
                  {campaign.image_url && (
                    <img
                      className="admin-ads-campaign-image"
                      src={campaign.image_url}
                      alt=""
                      loading="lazy"
                    />
                  )}
                  <div className="admin-ads-campaign-content">
                    <div className="admin-ads-campaign-heading">
                      <div>
                        <span className={`admin-ads-status status-${status.toLowerCase().replace(/\s+/g, "-")}`}>
                          {status}
                        </span>
                        <h3>{campaign.title}</h3>
                      </div>
                      <a
                        href={campaign.destination_url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Preview link
                      </a>
                    </div>
                    <p className="admin-ads-campaign-body">{campaign.body}</p>
                    <p className="admin-ads-schedule">
                      Starts {formatDateTime(campaign.starts_at)}
                      {" · "}
                      Ends {formatDateTime(campaign.ends_at)}
                    </p>
                    <div className="admin-ads-performance">
                      <span>{getPlacementLabel(getCampaignPlacements(campaign))}</span>
                      <span>
                        Reach {Number(campaign.reached_count || 0).toLocaleString()}
                        {" / "}
                        {Number(campaign.reach_target || 0).toLocaleString()} students
                      </span>
                      <span>Cost {formatCampaignCost(campaign.cost_ghs)}</span>
                    </div>
                    <div className="admin-ads-reach">
                      <div className="admin-ads-reach-label">
                        <span>Unique student reach</span>
                        <strong>
                          {reachedCount.toLocaleString()} / {reachTarget.toLocaleString()}
                        </strong>
                      </div>
                      <div
                        className="admin-ads-reach-track"
                        role="progressbar"
                        aria-label={`Reach for ${campaign.title}`}
                        aria-valuemin={0}
                        aria-valuemax={reachTarget}
                        aria-valuenow={Math.min(reachedCount, reachTarget)}
                      >
                        <span style={{ width: `${reachProgress}%` }} />
                      </div>
                    </div>
                    <div className="admin-ads-campaign-actions">
                      <button
                        className="btn btn-outline"
                        type="button"
                        onClick={() => editCampaign(campaign)}
                        disabled={busy}
                      >
                        Edit
                      </button>
                      <button
                        className="btn btn-outline"
                        type="button"
                        onClick={() => void updateCampaignStatus(campaign)}
                        disabled={
                          busy ||
                          status === "Ended" ||
                          status === "Target reached"
                        }
                      >
                        {status === "Target reached"
                          ? "Increase target to resume"
                          : campaign.status === "active"
                            ? "Pause"
                            : campaign.status === "paused"
                              ? "Resume"
                              : "Launch"}
                      </button>
                      <button
                        className="btn btn-danger-outline"
                        type="button"
                        onClick={() => void deleteCampaign(campaign)}
                        disabled={busy}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="card card-padded admin-ads-empty">
            No campaigns yet. Create one above to promote a service, event, or opportunity.
          </div>
        )}
      </section>
    </div>
  );
}
