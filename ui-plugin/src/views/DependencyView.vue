<script lang="ts" setup>
import { VAlert, VButton, VCard, VPageHeader } from "@halo-dev/components";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import { RECOMMENDED_PLUGINS, REQUIRED_PLUGINS, usePluginCheck } from "../plugins";

const route = useRoute();
const router = useRouter();
const { loading, error, missing, outdated, installed, recommended, refreshed, refresh } = usePluginCheck();

function recommendedState(name: string) {
  return recommended.value.find(item => item.name === name);
}

const hasIssues = computed(() => missing.value.length > 0 || outdated.value.length > 0);

const issueTitle = computed(() => {
  if (missing.value.length) {
    return `有 ${missing.value.length} 个功能插件未安装或未启用${outdated.value.length ? `，另有 ${outdated.value.length} 个版本偏低` : ""}`;
  }
  return `有 ${outdated.value.length} 个功能插件版本偏低`;
});

const issueDescription = computed(() => {
  if (missing.value.length && outdated.value.length) {
    return "未安装或未启用的插件对应功能将无法使用；版本偏低的插件建议升级，以免功能异常。";
  }
  if (missing.value.length) {
    return "以下插件用于扩展主题功能，未安装或未启用时对应功能将无法使用，但不影响其他功能正常使用。";
  }
  return "版本偏低的插件仍可使用，但可能出现功能异常，建议升级到要求版本。";
});

function goPlugins() {
  void router.push("/plugins");
}

function goAppStore(keyword: string) {
  void router.push({ path: "/app-store", query: { keyword } });
}

function backToThemeSettings() {
  const theme = typeof route.query.theme === "string" ? route.query.theme : undefined;
  void router.push({
    name: "ThemeSetting",
    params: { group: "appearance" },
    query: theme ? { theme } : undefined,
  });
}
</script>

<template>
  <div class="tinye-dependencies">
    <VPageHeader title="Tinye 功能插件检查" subtitle="检查主题可选功能插件是否已安装、启动并满足建议版本">
      <template #actions>
        <VButton size="sm" @click="backToThemeSettings">返回主题设置</VButton>
        <VButton size="sm" :loading="loading" @click="refresh">重新检查</VButton>
        <VButton v-if="!loading && hasIssues" size="sm" color="primary" @click="goPlugins">
          前往插件管理
        </VButton>
      </template>
    </VPageHeader>

    <div class="tinye-dependencies__body">
      <VAlert
        v-if="error"
        color="warning"
        variant="outline"
        :closable="false"
        title="无法读取插件状态"
        :description="error"
      />
      <template v-else>
        <VAlert
          v-if="!loading && hasIssues"
          color="warning"
          variant="outline"
          :closable="false"
          :title="issueTitle"
          :description="issueDescription"
        />
        <VAlert
          v-else-if="!loading"
          color="success"
          :closable="false"
          title="功能插件均已安装并启用"
          description="Tinye 主题关联的功能插件运行正常且版本满足建议要求。"
        />

        <VCard title="功能插件列表">
          <div class="tinye-dependency-list">
            <div v-for="plugin in REQUIRED_PLUGINS" :key="plugin.name" class="tinye-dependency-item">
              <div class="tinye-dependency-item__main">
                <div class="tinye-dependency-item__name">
                  {{ plugin.displayName }}
                  <code>{{ plugin.name }}</code>
                </div>
                <div class="tinye-dependency-item__desc">{{ plugin.purpose }} · 建议版本 ≥ {{ plugin.minVersion }}</div>
              </div>
              <div class="tinye-dependency-item__actions">
                <span v-if="loading" class="tinye-dependency-badge">检查中…</span>
                <span
                  v-else-if="missing.some(item => item.name === plugin.name)"
                  class="tinye-dependency-badge tinye-dependency-badge--warning"
                >
                  未安装 · 对应功能不可用
                </span>
                <span
                  v-else-if="outdated.some(item => item.name === plugin.name)"
                  class="tinye-dependency-badge tinye-dependency-badge--warning"
                >
                  版本偏低 · 当前 {{ outdated.find(item => item.name === plugin.name)?.installedVersion }}，建议 ≥ {{ plugin.minVersion }}
                </span>
                <span v-else class="tinye-dependency-badge tinye-dependency-badge--success">
                  已安装并启用 · v{{ installed.find(item => item.name === plugin.name)?.installedVersion }}
                </span>
                <button
                  v-if="!loading && missing.some(item => item.name === plugin.name)"
                  type="button"
                  class="tinye-dependency-item__market"
                  @click="goAppStore(plugin.displayName)"
                >
                  前往应用市场安装
                </button>
              </div>
            </div>
          </div>
        </VCard>

        <VCard title="推荐插件列表">
          <div class="tinye-dependency-list">
            <div v-for="plugin in RECOMMENDED_PLUGINS" :key="plugin.name" class="tinye-dependency-item">
              <div class="tinye-dependency-item__main">
                <div class="tinye-dependency-item__name">
                  {{ plugin.displayName }}
                  <code>{{ plugin.name }}</code>
                </div>
                <div class="tinye-dependency-item__desc">{{ plugin.purpose }}</div>
                <a
                  class="tinye-dependency-item__link"
                  :href="plugin.url"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  查看插件项目 ↗
                </a>
              </div>
              <span v-if="loading" class="tinye-dependency-badge">检查中…</span>
              <span
                v-else-if="recommendedState(plugin.name)?.enabled"
                class="tinye-dependency-badge tinye-dependency-badge--success"
              >
                已安装并启用 · v{{ recommendedState(plugin.name)?.installedVersion }}
              </span>
              <span v-else class="tinye-dependency-badge tinye-dependency-badge--warning">
                可选安装 · 未启用，安装后获得{{ plugin.benefit }}
              </span>
            </div>
          </div>
          <p class="tinye-dependency-recommend-note">
            推荐插件为可选项，未安装或未启用不影响主题基础功能；按需安装并启用后即可获得对应扩展能力。
          </p>
        </VCard>

        <p v-if="refreshed" class="tinye-dependencies__time">上次检查：{{ refreshed }}</p>
      </template>
    </div>
  </div>
</template>