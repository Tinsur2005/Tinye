<script lang="ts" setup>
import { VAlert, VButton } from "@halo-dev/components";
import { computed } from "vue";
import { useRouter } from "vue-router";
import { REQUIRED_PLUGINS, usePluginCheck } from "../plugins";

defineProps<{
  editMode?: boolean;
  previewMode?: boolean;
  config?: Record<string, unknown>;
}>();

const router = useRouter();
const { loading, error, missing, outdated } = usePluginCheck();

const hasIssues = computed(() => missing.value.length > 0 || outdated.value.length > 0);

const issueTitle = computed(() => {
  if (missing.value.length) {
    return `有 ${missing.value.length} 个功能插件未安装或未启用${outdated.value.length ? `，另有 ${outdated.value.length} 个版本偏低` : ""}`;
  }
  return `有 ${outdated.value.length} 个功能插件版本偏低`;
});

const issueDescription = computed(() => {
  const details: string[] = [];
  if (missing.value.length) {
    details.push(`缺少：${missing.value.map(plugin => plugin.displayName).join("、")}`);
  }
  if (outdated.value.length) {
    details.push(
      `版本偏低：${outdated.value
        .map(plugin => `${plugin.displayName}（建议 ≥ ${plugin.minVersion}，当前 ${plugin.installedVersion}）`)
        .join("、")}`
    );
  }
  return `${details.join("；")}。未安装或未启用时，对应功能无法使用。`;
});

function goPlugins() {
  void router.push("/plugins");
}
</script>

<template>
  <WidgetCard v-bind="$attrs">
    <template #title>
      <div class="tinye-dependency-widget__title">Tinye 功能插件检查</div>
    </template>
    <div class="tinye-dependency-widget">
      <p v-if="loading" class="tinye-dependency-widget__loading">正在检查功能插件…</p>
      <VAlert
        v-else-if="error"
        color="warning"
        variant="outline"
        :closable="false"
        title="无法确认插件状态"
        :description="error"
      />
      <VAlert
        v-else-if="hasIssues"
        color="warning"
        variant="outline"
        :closable="false"
        :title="issueTitle"
        :description="issueDescription"
      >
        <template #actions>
          <VButton size="sm" @click="goPlugins">前往插件管理</VButton>
        </template>
      </VAlert>
      <VAlert
        v-else
        color="success"
        :closable="false"
        title="功能插件均已安装并启用"
        :description="`${REQUIRED_PLUGINS.map(plugin => `${plugin.displayName} ≥ ${plugin.minVersion}`).join('、')} 运行正常。`"
      />
    </div>
  </WidgetCard>
</template>