export const getSocialNotificationAction = (notification) => {
  if (notification.event_type === "report_finalized") return "sent a moderation update";
  if (notification.event_type === "mention") return "tagged you in a post";
  if (notification.event_type === "follow") return "started following you";
  if (notification.event_type === "comment") {
    return notification.parent_comment_id ? "replied to your comment" : "commented on your post";
  }
  if (notification.event_type === "repost") return "reshared your post";
  const reaction = notification.reaction_type
    ? notification.reaction_type.charAt(0).toUpperCase() + notification.reaction_type.slice(1)
    : "a reaction";
  return notification.comment_id
    ? `reacted with ${reaction} to your comment`
    : `reacted with ${reaction} to your post`;
};
