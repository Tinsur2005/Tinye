<script lang="ts" setup>
import { stores } from "@halo-dev/ui-shared";
import { onMounted, ref } from "vue";

const props = defineProps<{
  tab?: string;
}>();

const message = ref("正在前往个人主页…");
const TAB_ALIASES: Record<string, string> = {
  authentication: "security",
  security: "security",
  profile: "account",
  account: "account",
  notifications: "notifications",
  comment: "comments",
  comments: "comments",
  privacy: "privacy",
  private: "privacy",
  visibility: "privacy",
  home: "home",
};
let redirected = false;

function normalisePermalink(permalink: unknown, username: string) {
  const fallback = `/authors/${encodeURIComponent(username)}`;
  if (typeof permalink !== "string" || !permalink.trim()) {
    return fallback;
  }
  try {
    const url = new URL(permalink, window.location.origin);
    if (url.origin !== window.location.origin) {
      return fallback;
    }
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}

function resolveTab() {
  const fromQuery = new URLSearchParams(window.location.search).get("tab") || "";
  if (props.tab) return props.tab;
  if (fromQuery) return fromQuery;
  const pathname = window.location.pathname;
  if (/^\/uc\/profile(?:\/|$)/.test(pathname)) return "account";
  if (/^\/uc\/notifications(?:\/|$)/.test(pathname)) return "notifications";
  if (/^\/uc\/comments?(?:\/|$)/.test(pathname)) return "comments";
  if (/^\/uc\/privacy(?:\/|$)/.test(pathname)) return "privacy";
  return "";
}

function buildTarget(username: string, permalink?: unknown) {
  const target = new URL(normalisePermalink(permalink, username), window.location.origin);
  const rawTab = resolveTab();
  const tab = TAB_ALIASES[rawTab.toLowerCase()] || rawTab;
  if (tab && tab !== "home") {
    target.searchParams.set("tab", tab);
  } else {
    target.searchParams.delete("tab");
  }
  return `${target.pathname}${target.search}${target.hash}`;
}

async function resolveRedirect() {
  if (redirected) return;
  const currentUserStore = stores.currentUser();
  let detail = currentUserStore.currentUser;
  let username = detail?.user?.metadata?.name || "";
  let permalink = detail?.user?.status?.permalink;

  if (!username) {
    try {
      const response = await fetch("/apis/uc.api.halo.run/v1alpha1/users/-", {
        credentials: "same-origin",
        headers: { Accept: "application/json" },
        cache: "no-store",
      });
      if (response.ok) {
        const data = await response.json();
        const profile = data?.user ?? data;
        username = profile?.metadata?.name || "";
        permalink = profile?.status?.permalink;
      }
    } catch {
      // Fall back to the login page below.
    }
  }

  if (!username || username === "anonymousUser") {
    const redirect = encodeURIComponent(`${window.location.pathname}${window.location.search}`);
    redirected = true;
    window.location.replace(`/login?redirect_uri=${redirect}`);
    return;
  }

  redirected = true;
  message.value = "正在前往个人主页…";
  window.location.replace(buildTarget(username, permalink));
}

onMounted(() => {
  void resolveRedirect();
});
</script>

<template>
  <div class="tinye-uc-redirect" role="status" aria-live="polite">{{ message }}</div>
</template>

<style scoped>
.tinye-uc-redirect {
  display: grid;
  place-items: center;
  min-height: 100vh;
  padding: 24px;
  background: var(--ui-color-surface, #f7f9fc);
  color: var(--ui-color-foreground-muted, #586377);
  font-size: 14px;
}
</style>