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
    return `必须的插件未安装（${missing.value.length} 个）${outdated.value.length ? `，另有 ${outdated.value.length} 个版本过低` : ""}`;
  }
  return `必需插件版本过低（${outdated.value.length} 个）`;
});

const issueDescription = computed(() => {
  const details: string[] = [];
  if (missing.value.length) {
    details.push(`缺少：${missing.value.map(plugin => plugin.displayName).join("、")}`);
  }
  if (outdated.value.length) {
    details.push(
      `版本过低：${outdated.value
        .map(plugin => `${plugin.displayName}（需要 ≥ ${plugin.minVersion}，当前 ${plugin.installedVersion}）`)
        .join("、")}`
    );
  }
  return `${details.join("；")}。插件未就绪时，对应页面和功能无法使用。`;
});

function goPlugins() {
  void router.push("/plugins");
}
</script>

<template>
  <WidgetCard v-bind="$attrs">
    <template #title>
      <div class="tinye-dependency-widget__title">Tinye 必需插件检查</div>
    </template>
    <div class="tinye-dependency-widget">
      <p v-if="loading" class="tinye-dependency-widget__loading">正在检查必需插件…</p>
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
        color="danger"
        variant="outline"
        :closable="false"
        :title="issueTitle"
        :description="issueDescription"
      >
        <template #actions>
          <VButton size="sm" color="danger" @click="goPlugins">前往插件管理</VButton>
        </template>
      </VAlert>
      <VAlert
        v-else
        color="success"
        :closable="false"
        title="必需插件均已安装并启用"
        :description="`${REQUIRED_PLUGINS.map(plugin => `${plugin.displayName} ≥ ${plugin.minVersion}`).join('、')} 运行正常。`"
      />
    </div>
  </WidgetCard>
</template>