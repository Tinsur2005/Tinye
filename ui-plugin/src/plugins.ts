import { axiosInstance } from "@halo-dev/api-client";
import { ref } from "vue";

export interface RequiredPlugin {
  name: string;
  displayName: string;
  purpose: string;
  minVersion: string;
}

export interface PluginCheckItem extends RequiredPlugin {
  installedVersion?: string;
}

export interface RecommendedPlugin {
  name: string;
  displayName: string;
  purpose: string;
  url: string;
  benefit: string;
}

export interface RecommendedPluginCheckItem extends RecommendedPlugin {
  enabled: boolean;
  installedVersion?: string;
}

export const REQUIRED_PLUGINS: RequiredPlugin[] = [
  {
    name: "PluginLinks",
    displayName: "链接管理",
    purpose: "友链页面（/links）与友链申请功能",
    minVersion: "2.3.0",
  },
  {
    name: "portfolio",
    displayName: "项目集",
    purpose: "项目列表（/portfolio）、项目详情与关于页项目卡片",
    minVersion: "1.3.1",
  },
  {
    name: "PluginSearchWidget",
    displayName: "搜索组件",
    purpose: "主题顶部搜索入口与全站搜索弹窗",
    minVersion: "1.8.0",
  },
  {
    name: "PluginCommentWidget",
    displayName: "评论组件",
    purpose: "文章页评论区展示与评论交互",
    minVersion: "3.0.0",
  },
];

export const RECOMMENDED_PLUGINS: RecommendedPlugin[] = [
  {
    name: "auth-connect",
    displayName: "AuthConnect 第三方登录",
    purpose: "接入 GitHub、Gitee、QQ 等官方 OAuth2 登录，支持登录页展示、已登录用户绑定与解绑，并可扩展更多第三方登录方式。",
    url: "https://github.com/Tinsur2005/auth-connect",
    benefit: "第三方登录与账号绑定功能",
  },
];

const loading = ref(true);
const error = ref("");
const missing = ref<PluginCheckItem[]>([]);
const outdated = ref<PluginCheckItem[]>([]);
const installed = ref<PluginCheckItem[]>([]);
const recommended = ref<RecommendedPluginCheckItem[]>([]);
const refreshed = ref("");
let loaded = false;

interface PluginResource {
  metadata?: { name?: string };
  spec?: { version?: string };
  status?: { phase?: string };
}

interface PluginState {
  version: string;
  started: boolean;
}

function parseVersion(value: string) {
  const cleaned = value.trim().replace(/^v/i, "");
  const [core, prerelease = null] = cleaned.split("-", 2);
  const parts = core.split(".").map(part => {
    const parsed = Number.parseInt(part, 10);
    return Number.isFinite(parsed) ? parsed : 0;
  });
  while (parts.length < 3) parts.push(0);
  return { parts, prerelease };
}

export function isVersionAtLeast(version: string, minimum: string) {
  const current = parseVersion(version);
  const required = parseVersion(minimum);
  for (let index = 0; index < 3; index += 1) {
    if (current.parts[index] !== required.parts[index]) {
      return current.parts[index] > required.parts[index];
    }
  }
  if (current.prerelease && !required.prerelease) return false;
  if (!current.prerelease && required.prerelease) return true;
  if (current.prerelease && required.prerelease) {
    return current.prerelease.localeCompare(required.prerelease) >= 0;
  }
  return true;
}

async function fetchPlugins() {
  const plugins = new Map<string, PluginState>();
  let page = 1;
  let totalPages = 1;
  do {
    const { data } = await axiosInstance.get("/apis/plugin.halo.run/v1alpha1/plugins", {
      params: { page, size: 100 },
    });
    const items: PluginResource[] = Array.isArray(data?.items) ? data.items : [];
    items.forEach(item => {
      const name = item?.metadata?.name;
      if (!name) return;
      plugins.set(name, {
        version: item.spec?.version || "",
        started: item.status?.phase === "STARTED",
      });
    });
    totalPages = Math.max(1, Number(data?.totalPages || 1));
    page += 1;
  } while (page <= totalPages && page <= 10);
  return plugins;
}

async function refresh() {
  loading.value = true;
  error.value = "";
  try {
    const plugins = await fetchPlugins();
    const missingItems: PluginCheckItem[] = [];
    const outdatedItems: PluginCheckItem[] = [];
    const readyItems: PluginCheckItem[] = [];
    REQUIRED_PLUGINS.forEach(plugin => {
      const state = plugins.get(plugin.name);
      if (!state?.started) {
        missingItems.push(plugin);
        return;
      }
      if (!state.version || !isVersionAtLeast(state.version, plugin.minVersion)) {
        outdatedItems.push({ ...plugin, installedVersion: state.version || "未知" });
        return;
      }
      readyItems.push({ ...plugin, installedVersion: state.version });
    });
    missing.value = missingItems;
    outdated.value = outdatedItems;
    installed.value = readyItems;
    recommended.value = RECOMMENDED_PLUGINS.map(plugin => {
      const state = plugins.get(plugin.name);
      return {
        ...plugin,
        enabled: Boolean(state?.started),
        installedVersion: state?.version || undefined,
      };
    });
    refreshed.value = new Date().toLocaleTimeString("zh-CN", { hour12: false });
  } catch (cause: unknown) {
    const status = (cause as { response?: { status?: number } })?.response?.status;
    error.value = status === 403
      ? "当前账号没有查看插件列表的权限，请联系管理员确认功能插件是否已安装。"
      : "暂时无法读取插件状态，请稍后重试。";
    missing.value = REQUIRED_PLUGINS.slice();
    outdated.value = [];
    installed.value = [];
    recommended.value = RECOMMENDED_PLUGINS.map(plugin => ({ ...plugin, enabled: false }));
  } finally {
    loading.value = false;
  }
}

export function usePluginCheck() {
  if (!loaded) {
    loaded = true;
    void refresh();
  }
  return { loading, error, missing, outdated, installed, recommended, refreshed, refresh };
}