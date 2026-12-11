const PRIMARY_NAV_LABELS = {
  dashboard: "Home",
  chat: "Chats",
  chats: "Chats",
  courses: "Study",
  messages: "Chats",
  progress: "Study",
};

export function buildPortalNavigation(navItems, primaryKeys) {
  const primary = primaryKeys.flatMap((key) => {
    const item = navItems.find((navItem) => navItem.key === key);
    return item
      ? [{ ...item, label: PRIMARY_NAV_LABELS[key] || item.label }]
      : [];
  });
  const primaryByKey = new Map(primary.map((item) => [item.key, item]));
  const sidebar = [];
  let pendingSection = null;

  navItems.forEach((item) => {
    if (item.section) {
      pendingSection = item;
      return;
    }
    if (!item.key || item.key === "more" || item.hidden) return;
    if (pendingSection) sidebar.push(pendingSection);
    pendingSection = null;
    sidebar.push(primaryByKey.get(item.key) || item);
  });

  return { primary, sidebar };
}

export function isPrimaryNavActive(tab, key) {
  return tab === key;
}
