import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabaseClient.js";
import {
  getStudentAdsForPlacement,
  isEligibleStudentAdStatus,
} from "../utils/adCampaigns.js";
import "./StudentAdBanner.css";

const CAMPAIGN_COLUMNS = "id,title,body,image_url,destination_url,placement,placements,starts_at,ends_at,status,created_at";
const CAMPAIGNS_PER_PLACEMENT = {
  student_dashboard: 2,
  social_feed: 1,
  social_events: 1,
};

function ReachTrackedCampaignCard({ campaign, placement, onReached }) {
  const cardRef = useRef(null);
  const reportedRef = useRef(false);

  const reportReach = useCallback(() => {
    if (reportedRef.current) return;
    reportedRef.current = true;
    void onReached(campaign.id);
  }, [campaign.id, onReached]);

  useEffect(() => {
    const card = cardRef.current;
    if (!card) return undefined;
    if (typeof IntersectionObserver !== "function") {
      reportReach();
      return undefined;
    }

    let visibilityTimer = null;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
        if (visibilityTimer === null) {
          visibilityTimer = window.setTimeout(reportReach, 1000);
        }
      } else if (visibilityTimer !== null) {
        window.clearTimeout(visibilityTimer);
        visibilityTimer = null;
      }
    }, { threshold: [0.5] });
    observer.observe(card);

    return () => {
      observer.disconnect();
      if (visibilityTimer !== null) window.clearTimeout(visibilityTimer);
    };
  }, [reportReach]);

  return (
    <article
      className={`student-ad-card${campaign.image_url ? " has-image" : ""}`}
      ref={cardRef}
    >
      <div className="student-ad-copy">
        <span className="student-ad-label">
          {placement === "social_events" ? "Sponsored opportunity" : "Sponsored"}
        </span>
        <h3>{campaign.title}</h3>
        <p>{campaign.body}</p>
        <a
          className="student-ad-cta"
          href={campaign.destination_url}
          onClick={reportReach}
        >
          Learn more
        </a>
      </div>
      {campaign.image_url && (
        <img
          className="student-ad-image"
          src={campaign.image_url}
          alt=""
          loading="lazy"
        />
      )}
    </article>
  );
}

export function StudentAdBanner({
  studentStatus,
  placement = "student_dashboard",
}) {
  const [campaigns, setCampaigns] = useState([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const isEligibleStudent = isEligibleStudentAdStatus(studentStatus);

  useEffect(() => {
    if (!supabase || !isEligibleStudent || !CAMPAIGNS_PER_PLACEMENT[placement]) {
      setCampaigns([]);
      return undefined;
    }
    let active = true;
    const now = new Date().toISOString();
    const loadCampaigns = async () => {
      setLoadFailed(false);
      const campaignResult = await supabase
        .from("ad_campaigns")
        .select(CAMPAIGN_COLUMNS)
        .eq("status", "active")
        .contains("placements", [placement])
        .lte("starts_at", now)
        .or(`ends_at.is.null,ends_at.gt.${now}`)
        .order("created_at", { ascending: false })
        .limit(20);

      if (!active) return;
      if (campaignResult.error) {
        console.error("Sponsored content could not be loaded:", campaignResult.error);
        setLoadFailed(true);
        return;
      }

      setCampaigns(getStudentAdsForPlacement(
        campaignResult.data || [],
        placement,
        new Date(),
        CAMPAIGNS_PER_PLACEMENT[placement],
      ));
    };

    void loadCampaigns().catch((error) => {
      if (!active) return;
      console.error("Sponsored content could not be loaded:", error);
      setLoadFailed(true);
    });

    return () => {
      active = false;
    };
  }, [isEligibleStudent, placement]);

  const recordReach = useCallback(async (campaignId) => {
    if (!supabase) return;
    try {
      const { data: recorded, error } = await supabase.rpc("record_ad_campaign_reach", {
        p_campaign_id: campaignId,
        p_placement: placement,
      });
      if (error) throw error;
      if (!recorded) {
        setCampaigns((current) =>
          current.filter((campaign) => campaign.id !== campaignId),
        );
      }
    } catch (error) {
      console.error("Sponsored content reach could not be recorded:", error);
      setLoadFailed(true);
    }
  }, [placement]);

  if (!isEligibleStudent) return null;
  if (loadFailed) {
    return (
      <p className="student-ads-load-error" role="status">
        Sponsored content is temporarily unavailable.
      </p>
    );
  }
  if (!campaigns.length) return null;

  return (
    <section
      className={`student-ad-list${placement === "student_dashboard" ? "" : " student-ad-list-inline"}`}
      aria-label="Sponsored content"
    >
      {campaigns.map((campaign) => (
        <ReachTrackedCampaignCard
          key={campaign.id}
          campaign={campaign}
          placement={placement}
          onReached={recordReach}
        />
      ))}
    </section>
  );
}
