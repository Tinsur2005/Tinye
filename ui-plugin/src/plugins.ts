import { axiosInstance } from "@halo-dev/api-client";
import { ref } from "vue";

export interface RequiredPlugin {
  name: string;
  displayName: string;
  purpose: string;
}

export const REQUIRED_PLUGINS: RequiredPlugin[] = [
  {
    name: "PluginLinks",
    displayName: "链接管理",
    purpose: "友链页面（/links）与友链申请功能",
  },
  {
    name: "portfolio",
    displayName: "项目集",
    purpose: "项目列表（/portfolio）、项目详情与关于页项目卡片",
  },
];

const loading = ref(true);
const error = ref("");
const missing = ref<RequiredPlugin[]>([]);
const installed = ref<RequiredPlugin[]>([]);
const refreshed = ref("");
let loaded = false;

interface PluginResource {
  metadata?: { name?: string };
  status?: { phase?: string };
}

async function fetchStartedPlugins() {
  const started = new Set<string>();
  let page = 1;
  let totalPages = 1;
  do {
    const { data } = await axiosInstance.get("/apis/plugin.halo.run/v1alpha1/plugins", {
      params: { page, size: 100 },
    });
    const items: PluginResource[] = Array.isArray(data?.items) ? data.items : [];
    items.forEach(item => {
      if (item?.status?.phase === "STARTED" && item.metadata?.name) {
        started.add(item.metadata.name);
      }
    });
    totalPages = Math.max(1, Number(data?.totalPages || 1));
    page += 1;
  } while (page <= totalPages && page <= 10);
  return started;
}

async function refresh() {
  loading.value = true;
  error.value = "";
  try {
    const started = await fetchStartedPlugins();
    missing.value = REQUIRED_PLUGINS.filter(plugin => !started.has(plugin.name));
    installed.value = REQUIRED_PLUGINS.filter(plugin => started.has(plugin.name));
    refreshed.value = new Date().toLocaleTimeString("zh-CN", { hour12: false });
  } catch (cause: unknown) {
    const status = (cause as { response?: { status?: number } })?.response?.status;
    error.value = status === 403
      ? "当前账号没有查看插件列表的权限，请联系管理员确认必需插件是否已安装。"
      : "暂时无法读取插件状态，请稍后重试。";
    missing.value = REQUIRED_PLUGINS.slice();
    installed.value = [];
  } finally {
    loading.value = false;
  }
}

export function usePluginCheck() {
  if (!loaded) {
    loaded = true;
    void refresh();
  }
  return { loading, error, missing, installed, refreshed, refresh };
}